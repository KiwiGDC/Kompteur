import {
	Counter,
	CounterAction,
	CounterInput,
	CounterKind,
	CounterSortBy,
	CounterStorageMode,
	CURRENT_DATA_VERSION,
	DEFAULT_ACTIONS,
	DEFAULT_DATE_ACTIONS,
	DEFAULT_SETTINGS,
	KompteurData,
	KompteurSettings,
} from "./types";
import { getDefaultNumberLocale, setLanguage, t } from "./i18n";
import {
	applyDirectInput,
	applyExpression,
	calculateGoalProgress,
	clampValue,
	createActionId,
	isValidExpression,
	normalizeNumber,
	slugifyId,
} from "./math";
import {
	applyDateExpression,
	applyDirectDateInput,
	calculateDateProgress,
	clampIsoDate,
	diffInDays,
	getTodayIso,
	isValidDateExpression,
	normalizeIsoDate,
} from "./dateMath";

export interface CounterQuery {
	search?: string;
	category?: string;
	tag?: string;
	ids?: string[];
	sort?: CounterSortBy;
}

export interface ImportReport {
	imported: number;
	skipped: number;
	errors: string[];
}

export type StoreListener = () => void;

interface LegacyV1Controller {
	label?: string;
	name?: string;
	action?: {
		command?: string;
		calcul?: string;
	};
}

interface LegacyV1Counter {
	title?: string;
	type?: string;
	date_created?: string;
	element?: number | string;
	suffix?: string;
	controllers?: LegacyV1Controller[];
}

function cloneActions(actions: CounterAction[]): CounterAction[] {
	return actions.map((a) => ({ ...a }));
}

function sanitizeTags(tags?: string[]): string[] {
	if (!Array.isArray(tags)) return [];
	const seen = new Set<string>();
	const clean: string[] = [];
	for (const t of tags) {
		const normalized = String(t).trim().replace(/^#/, "");
		const key = normalized.toLowerCase();
		if (normalized && !seen.has(key)) {
			seen.add(key);
			clean.push(normalized);
		}
	}
	return clean;
}

function normalizeOptionalNumber(val: unknown): number | null {
	if (val === null || val === undefined || val === "") return null;
	const num = typeof val === "number" ? val : Number(val);
	return Number.isFinite(num) ? normalizeNumber(num) : null;
}

function normalizeOptionalDate(val: unknown): string | null {
	if (typeof val !== "string" || !val.trim()) return null;
	return normalizeIsoDate(val);
}

export function isDateCounter(counter: Pick<Counter, "kind">): boolean {
	return counter.kind === "date";
}

export interface StoreExternalHooks {
	onAfterSave?: () => Promise<void>;
	onAfterDelete?: (deleted: Counter) => Promise<void>;
}

const VALID_COUNTER_STORAGE_MODES: CounterStorageMode[] = [
	"inherit",
	"data-json",
	"markdown-file",
	"markdown-folder",
	"note-property",
];

function sanitizeStorageMode(raw: unknown): CounterStorageMode {
	if (
		typeof raw === "string" &&
		VALID_COUNTER_STORAGE_MODES.includes(raw as CounterStorageMode)
	) {
		return raw as CounterStorageMode;
	}
	return "inherit";
}

export class CounterStore {
	private data: KompteurData;
	private listeners: Set<StoreListener> = new Set();
	private externalHooks: StoreExternalHooks = {};

	constructor(
		private readonly loadRaw: () => Promise<unknown>,
		private readonly saveRaw: (data: KompteurData) => Promise<void>
	) {
		this.data = this.createDefaultData();
	}

	setExternalHooks(hooks: StoreExternalHooks): void {
		this.externalHooks = hooks;
	}

	getEffectiveNumberLocale(): string {
		return this.data.settings.numberLocale.trim() || getDefaultNumberLocale();
	}

	private createDefaultData(): KompteurData {
		return {
			version: CURRENT_DATA_VERSION,
			settings: {
				...DEFAULT_SETTINGS,
				defaultActions: cloneActions(DEFAULT_SETTINGS.defaultActions),
			},
			counters: [],
		};
	}

	subscribe(listener: StoreListener): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	private emit(): void {
		for (const listener of this.listeners) {
			try {
				listener();
			} catch (err) {
				console.error("[Kompteur] Store listener error:", err);
			}
		}
	}

	async load(): Promise<void> {
		const raw = await this.loadRaw();
		if (!raw || typeof raw !== "object") {
			this.data = this.createDefaultData();
			return;
		}

		const obj = raw as Partial<KompteurData>;
		const mergedSettings: KompteurSettings = {
			...DEFAULT_SETTINGS,
			...(obj.settings ?? {}),
			defaultActions:
				Array.isArray(obj.settings?.defaultActions) &&
				obj.settings.defaultActions.length > 0
					? cloneActions(obj.settings.defaultActions)
					: cloneActions(DEFAULT_ACTIONS),
		};

		const counters = Array.isArray(obj.counters)
			? obj.counters
					.map((c) => this.normalizeCounter(c))
					.filter((c): c is Counter => c !== null)
			: [];

		this.data = {
			version: CURRENT_DATA_VERSION,
			settings: mergedSettings,
			counters,
		};
		setLanguage(mergedSettings.language ?? "auto");
		this.emit();
	}

	async save(skipExternalSync = false): Promise<void> {
		await this.saveRaw(this.data);
		if (!skipExternalSync && this.externalHooks.onAfterSave) {
			await this.externalHooks.onAfterSave();
		}
		this.emit();
	}

	/**
	 * Merges counters loaded from external Markdown files (Kompteurs.md or Kompteurs/*.md)
	 * into the store without re-triggering external writes.
	 */
	mergeExternalCounters(rawCounters: unknown[], preferExternal = false): void {
		let changed = false;

		for (const raw of rawCounters) {
			const parsed = this.normalizeCounter(raw);
			if (!parsed) continue;

			const existingIdx = this.data.counters.findIndex(
				(c) => c.id.toLowerCase() === parsed.id.toLowerCase()
			);

			if (existingIdx === -1) {
				this.data.counters.push(parsed);
				changed = true;
			} else {
				const existing = this.data.counters[existingIdx];
				const externalIsNewer =
					preferExternal ||
					(parsed.updatedAt && parsed.updatedAt > existing.updatedAt);
				if (externalIsNewer) {
					const beforeJson = JSON.stringify(existing);
					const next: Counter = {
						...parsed,
						// Keep explicit storageMode if already set on existing counter
						storageMode:
							parsed.storageMode && parsed.storageMode !== "inherit"
								? parsed.storageMode
								: existing.storageMode ?? "inherit",
					};
					if (JSON.stringify(next) !== beforeJson) {
						this.data.counters[existingIdx] = next;
						changed = true;
					}
				}
			}
		}

		if (changed) {
			void this.save(true);
		}
	}

	/**
	 * Applies a value update coming from a linked Markdown note's YAML frontmatter
	 * without echoing back to external files.
	 */
	applyExternalValue(
		id: string,
		patch: { value?: number; dateValue?: string }
	): void {
		const counter = this.getById(id);
		if (!counter) return;

		let changed = false;
		if (patch.value !== undefined && counter.value !== patch.value) {
			counter.value = patch.value;
			changed = true;
		}
		if (patch.dateValue !== undefined && counter.dateValue !== patch.dateValue) {
			counter.dateValue = patch.dateValue;
			changed = true;
		}

		if (changed) {
			counter.updatedAt = new Date().toISOString();
			void this.save(true);
		}
	}

	getSettings(): KompteurSettings {
		return this.data.settings;
	}

	async updateSettings(patch: Partial<KompteurSettings>): Promise<void> {
		this.data.settings = {
			...this.data.settings,
			...patch,
		};
		if (patch.language !== undefined) {
			setLanguage(patch.language);
		}
		await this.save();
	}

	getAll(): Counter[] {
		return [...this.data.counters];
	}

	getById(id: string): Counter | undefined {
		const target = id.trim().toLowerCase();
		return this.data.counters.find((c) => c.id.toLowerCase() === target);
	}

	getByTitle(title: string): Counter | undefined {
		const target = title.trim().toLowerCase();
		return this.data.counters.find((c) => c.title.trim().toLowerCase() === target);
	}

	findByIdOrTitle(id?: string, title?: string): Counter | undefined {
		if (id) {
			const byId = this.getById(id);
			if (byId) return byId;
		}
		if (title) {
			const byTitle = this.getByTitle(title);
			if (byTitle) return byTitle;
		}
		return undefined;
	}

	getCategories(): string[] {
		const set = new Set<string>();
		for (const c of this.data.counters) {
			if (c.category && c.category.trim()) {
				set.add(c.category.trim());
			}
		}
		return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
	}

	getTags(): string[] {
		const set = new Set<string>();
		for (const c of this.data.counters) {
			for (const t of c.tags) {
				if (t.trim()) set.add(t.trim());
			}
		}
		return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
	}

	query(filter: CounterQuery = {}): Counter[] {
		let results = [...this.data.counters];

		if (filter.ids && filter.ids.length > 0) {
			const idOrder = filter.ids.map((id) => id.trim().toLowerCase());
			results = idOrder
				.map((id) => results.find((c) => c.id.toLowerCase() === id))
				.filter((c): c is Counter => c !== undefined);
		}

		if (filter.category && filter.category.trim()) {
			const targetCat = filter.category.trim().toLowerCase();
			results = results.filter(
				(c) => (c.category ?? "").trim().toLowerCase() === targetCat
			);
		}

		if (filter.tag && filter.tag.trim()) {
			const targetTag = filter.tag.trim().replace(/^#/, "").toLowerCase();
			results = results.filter((c) =>
				c.tags.some((t) => t.toLowerCase() === targetTag)
			);
		}

		if (filter.search && filter.search.trim()) {
			const q = filter.search.trim().toLowerCase();
			results = results.filter(
				(c) =>
					c.title.toLowerCase().includes(q) ||
					c.id.toLowerCase().includes(q) ||
					(c.category ?? "").toLowerCase().includes(q) ||
					(c.suffix ?? "").toLowerCase().includes(q) ||
					c.tags.some((t) => t.toLowerCase().includes(q))
			);
		}

		if (filter.sort) {
			results.sort((a, b) => {
				switch (filter.sort) {
					case "title-asc":
						return a.title.localeCompare(b.title, "fr");
					case "value-desc": {
						const va = isDateCounter(a)
							? diffInDays(getTodayIso(), a.dateValue ?? getTodayIso())
							: a.value;
						const vb = isDateCounter(b)
							? diffInDays(getTodayIso(), b.dateValue ?? getTodayIso())
							: b.value;
						return vb - va;
					}
					case "value-asc": {
						const va = isDateCounter(a)
							? diffInDays(getTodayIso(), a.dateValue ?? getTodayIso())
							: a.value;
						const vb = isDateCounter(b)
							? diffInDays(getTodayIso(), b.dateValue ?? getTodayIso())
							: b.value;
						return va - vb;
					}
					case "created-desc":
						return b.createdAt.localeCompare(a.createdAt);
					case "progress-desc": {
						const pa = isDateCounter(a)
							? calculateDateProgress(a.startDate, a.dateValue)?.percent ?? -1
							: calculateGoalProgress(a.value, a.goal, a.min)?.percent ?? -1;
						const pb = isDateCounter(b)
							? calculateDateProgress(b.startDate, b.dateValue)?.percent ?? -1
							: calculateGoalProgress(b.value, b.goal, b.min)?.percent ?? -1;
						return pb - pa;
					}
					case "updated-desc":
					default:
						return b.updatedAt.localeCompare(a.updatedAt);
				}
			});
		}

		return results;
	}

	generateUniqueId(base: string, excludeId?: string): string {
		const slug = slugifyId(base);
		const isTaken = (candidate: string) =>
			this.data.counters.some(
				(c) =>
					c.id.toLowerCase() === candidate.toLowerCase() &&
					(!excludeId || c.id.toLowerCase() !== excludeId.toLowerCase())
			);

		if (!isTaken(slug)) return slug;

		let i = 2;
		while (isTaken(`${slug}-${i}`)) {
			i++;
		}
		return `${slug}-${i}`;
	}

	async create(input: CounterInput): Promise<Counter> {
		const now = new Date().toISOString();
		const title = input.title.trim() || "Nouveau compteur";
		const id = this.generateUniqueId(input.id?.trim() || title);
		const kind: CounterKind = input.kind === "date" ? "date" : "number";

		if (kind === "date") {
			const today = getTodayIso();
			const minDate = normalizeOptionalDate(input.minDate);
			const maxDate = normalizeOptionalDate(input.maxDate);
			const startDate = normalizeOptionalDate(input.startDate);
			const rawDate = normalizeOptionalDate(input.dateValue) ?? today;
			const rawInitialDate = normalizeOptionalDate(input.initialDate) ?? rawDate;
			const dateValue = clampIsoDate(rawDate, minDate, maxDate);
			const initialDate = clampIsoDate(rawInitialDate, minDate, maxDate);
			const actions =
				input.actions && input.actions.length > 0
					? cloneActions(input.actions)
					: cloneActions(DEFAULT_DATE_ACTIONS);

			const counter: Counter = {
				id,
				kind: "date",
				displayStyle: input.displayStyle ?? "card",
				title,
				value: 0,
				initialValue: 0,
				dateValue,
				initialDate,
				startDate,
				minDate,
				maxDate,
				dateDisplayMode: input.dateDisplayMode ?? "countdown",
				category: input.category?.trim() || undefined,
				tags: sanitizeTags(input.tags),
				actions,
				color: input.color?.trim() || undefined,
				storageMode: sanitizeStorageMode(input.storageMode),
				linkedNotePath: input.linkedNotePath?.trim() || undefined,
				linkedNoteProperty: input.linkedNoteProperty?.trim() || undefined,
				createdAt: now,
				updatedAt: now,
			};

			this.data.counters.unshift(counter);
			await this.save();
			return counter;
		}

		const min = normalizeOptionalNumber(input.min);
		const max = normalizeOptionalNumber(input.max);
		const goal = normalizeOptionalNumber(input.goal);
		const initialRaw =
			input.initialValue !== undefined
				? input.initialValue
				: input.value !== undefined
				? input.value
				: 0;
		const initialValue = clampValue(initialRaw, min, max);
		const value = clampValue(
			input.value !== undefined ? input.value : initialValue,
			min,
			max
		);

		const actions =
			input.actions && input.actions.length > 0
				? cloneActions(input.actions)
				: cloneActions(this.data.settings.defaultActions);

		const counter: Counter = {
			id,
			kind: "number",
			displayStyle: input.displayStyle ?? "card",
			title,
			value,
			initialValue,
			prefix: input.prefix?.trim() || undefined,
			suffix: input.suffix?.trim() || undefined,
			decimals:
				input.decimals !== null && input.decimals !== undefined
					? Math.max(0, Math.floor(input.decimals))
					: null,
			min,
			max,
			goal,
			category: input.category?.trim() || undefined,
			tags: sanitizeTags(input.tags),
			actions,
			color: input.color?.trim() || undefined,
			storageMode: sanitizeStorageMode(input.storageMode),
			linkedNotePath: input.linkedNotePath?.trim() || undefined,
			linkedNoteProperty: input.linkedNoteProperty?.trim() || undefined,
			createdAt: now,
			updatedAt: now,
		};

		this.data.counters.unshift(counter);
		await this.save();
		return counter;
	}

	async update(
		id: string,
		patch: Partial<CounterInput>
	): Promise<Counter | null> {
		const index = this.data.counters.findIndex(
			(c) => c.id.toLowerCase() === id.toLowerCase()
		);
		if (index === -1) return null;

		const existing = this.data.counters[index];
		const nextKind: CounterKind =
			patch.kind !== undefined
				? patch.kind
				: existing.kind === "date"
				? "date"
				: "number";

		const nextId =
			patch.id !== undefined && patch.id.trim()
				? this.generateUniqueId(patch.id.trim(), existing.id)
				: existing.id;

		if (nextKind === "date") {
			const today = getTodayIso();
			const minDate =
				patch.minDate !== undefined
					? normalizeOptionalDate(patch.minDate)
					: existing.minDate ?? null;
			const maxDate =
				patch.maxDate !== undefined
					? normalizeOptionalDate(patch.maxDate)
					: existing.maxDate ?? null;
			const startDate =
				patch.startDate !== undefined
					? normalizeOptionalDate(patch.startDate)
					: existing.startDate ?? null;

			const dateValue = clampIsoDate(
				(patch.dateValue !== undefined
					? normalizeOptionalDate(patch.dateValue)
					: existing.dateValue) ?? today,
				minDate,
				maxDate
			);
			const initialDate = clampIsoDate(
				(patch.initialDate !== undefined
					? normalizeOptionalDate(patch.initialDate)
					: existing.initialDate) ?? dateValue,
				minDate,
				maxDate
			);

			const updated: Counter = {
				...existing,
				id: nextId,
				kind: "date",
				displayStyle: patch.displayStyle ?? existing.displayStyle ?? "card",
				title:
					patch.title !== undefined
						? patch.title.trim() || existing.title
						: existing.title,
				dateValue,
				initialDate,
				startDate,
				minDate,
				maxDate,
				dateDisplayMode:
					patch.dateDisplayMode ?? existing.dateDisplayMode ?? "countdown",
				category:
					patch.category !== undefined
						? patch.category.trim() || undefined
						: existing.category,
				tags: patch.tags !== undefined ? sanitizeTags(patch.tags) : existing.tags,
				actions:
					patch.actions !== undefined
						? cloneActions(patch.actions)
						: existing.actions,
				color:
					patch.color !== undefined
						? patch.color.trim() || undefined
						: existing.color,
				storageMode:
					patch.storageMode !== undefined
						? sanitizeStorageMode(patch.storageMode)
						: existing.storageMode ?? "inherit",
				linkedNotePath:
					patch.linkedNotePath !== undefined
						? patch.linkedNotePath.trim() || undefined
						: existing.linkedNotePath,
				linkedNoteProperty:
					patch.linkedNoteProperty !== undefined
						? patch.linkedNoteProperty.trim() || undefined
						: existing.linkedNoteProperty,
				updatedAt: new Date().toISOString(),
			};

			this.data.counters[index] = updated;
			await this.save();
			return updated;
		}

		const min =
			patch.min !== undefined ? normalizeOptionalNumber(patch.min) : existing.min;
		const max =
			patch.max !== undefined ? normalizeOptionalNumber(patch.max) : existing.max;
		const goal =
			patch.goal !== undefined
				? normalizeOptionalNumber(patch.goal)
				: existing.goal;

		const nextInitial = clampValue(
			patch.initialValue !== undefined ? patch.initialValue : existing.initialValue,
			min,
			max
		);
		const nextValue = clampValue(
			patch.value !== undefined ? patch.value : existing.value,
			min,
			max
		);

		const updated: Counter = {
			...existing,
			id: nextId,
			kind: "number",
			displayStyle: patch.displayStyle ?? existing.displayStyle ?? "card",
			title:
				patch.title !== undefined
					? patch.title.trim() || existing.title
					: existing.title,
			value: nextValue,
			initialValue: nextInitial,
			prefix:
				patch.prefix !== undefined
					? patch.prefix.trim() || undefined
					: existing.prefix,
			suffix:
				patch.suffix !== undefined
					? patch.suffix.trim() || undefined
					: existing.suffix,
			decimals:
				patch.decimals !== undefined
					? patch.decimals !== null
						? Math.max(0, Math.floor(patch.decimals))
						: null
					: existing.decimals,
			min,
			max,
			goal,
			category:
				patch.category !== undefined
					? patch.category.trim() || undefined
					: existing.category,
			tags: patch.tags !== undefined ? sanitizeTags(patch.tags) : existing.tags,
			actions:
				patch.actions !== undefined
					? cloneActions(patch.actions)
					: existing.actions,
			color:
				patch.color !== undefined
					? patch.color.trim() || undefined
					: existing.color,
			storageMode:
				patch.storageMode !== undefined
					? sanitizeStorageMode(patch.storageMode)
					: existing.storageMode ?? "inherit",
			linkedNotePath:
				patch.linkedNotePath !== undefined
					? patch.linkedNotePath.trim() || undefined
					: existing.linkedNotePath,
			linkedNoteProperty:
				patch.linkedNoteProperty !== undefined
					? patch.linkedNoteProperty.trim() || undefined
					: existing.linkedNoteProperty,
			updatedAt: new Date().toISOString(),
		};

		this.data.counters[index] = updated;
		await this.save();
		return updated;
	}

	async delete(id: string): Promise<boolean> {
		const target = this.getById(id);
		if (!target) return false;
		this.data.counters = this.data.counters.filter(
			(c) => c.id.toLowerCase() !== id.toLowerCase()
		);
		await this.save();
		if (this.externalHooks.onAfterDelete) {
			await this.externalHooks.onAfterDelete(target);
		}
		return true;
	}

	async duplicate(id: string): Promise<Counter | null> {
		const source = this.getById(id);
		if (!source) return null;
		return this.create({
			kind: source.kind,
			displayStyle: source.displayStyle,
			title: `${source.title} ${t("common.copySuffix")}`,
			value: source.value,
			initialValue: source.initialValue,
			dateValue: source.dateValue,
			initialDate: source.initialDate,
			startDate: source.startDate,
			minDate: source.minDate,
			maxDate: source.maxDate,
			dateDisplayMode: source.dateDisplayMode,
			prefix: source.prefix,
			suffix: source.suffix,
			decimals: source.decimals,
			min: source.min,
			max: source.max,
			goal: source.goal,
			category: source.category,
			tags: [...source.tags],
			actions: cloneActions(source.actions),
			color: source.color,
			storageMode: source.storageMode,
			linkedNotePath: source.linkedNotePath,
			linkedNoteProperty: source.linkedNoteProperty,
		});
	}

	async applyAction(
		id: string,
		expression: string
	): Promise<{ counter: Counter | null; error?: string }> {
		const counter = this.getById(id);
		if (!counter) {
			return { counter: null, error: t("err.counterNotFound", { id }) };
		}

		if (isDateCounter(counter)) {
			const currentIso = counter.dateValue ?? getTodayIso();
			const result = applyDateExpression(currentIso, expression, {
				minDate: counter.minDate,
				maxDate: counter.maxDate,
			});
			if (result.error) {
				return { counter, error: result.error };
			}
			counter.dateValue = result.date;
			counter.updatedAt = new Date().toISOString();
			await this.save();
			return { counter };
		}

		const result = applyExpression(counter.value, expression, {
			min: counter.min,
			max: counter.max,
		});

		if (result.error) {
			return { counter, error: result.error };
		}

		counter.value = result.value;
		counter.updatedAt = new Date().toISOString();
		await this.save();
		return { counter };
	}

	async setValue(
		id: string,
		input: string | number
	): Promise<{ counter: Counter | null; error?: string }> {
		const counter = this.getById(id);
		if (!counter) {
			return { counter: null, error: t("err.counterNotFound", { id }) };
		}

		if (isDateCounter(counter)) {
			const currentIso = counter.dateValue ?? getTodayIso();
			const result = applyDirectDateInput(currentIso, String(input), {
				minDate: counter.minDate,
				maxDate: counter.maxDate,
			});
			if (result.error) {
				return { counter, error: result.error };
			}
			counter.dateValue = result.date;
			counter.updatedAt = new Date().toISOString();
			await this.save();
			return { counter };
		}

		if (typeof input === "number") {
			if (!Number.isFinite(input)) {
				return { counter, error: t("err.invalidNumber") };
			}
			counter.value = clampValue(input, counter.min, counter.max);
			counter.updatedAt = new Date().toISOString();
			await this.save();
			return { counter };
		}

		const result = applyDirectInput(counter.value, input, {
			min: counter.min,
			max: counter.max,
		});
		if (result.error) {
			return { counter, error: result.error };
		}

		counter.value = result.value;
		counter.updatedAt = new Date().toISOString();
		await this.save();
		return { counter };
	}

	async reset(id: string): Promise<Counter | null> {
		const counter = this.getById(id);
		if (!counter) return null;
		if (isDateCounter(counter)) {
			const target = counter.initialDate ?? getTodayIso();
			counter.dateValue = clampIsoDate(target, counter.minDate, counter.maxDate);
		} else {
			counter.value = clampValue(counter.initialValue, counter.min, counter.max);
		}
		counter.updatedAt = new Date().toISOString();
		await this.save();
		return counter;
	}

	exportJSON(counterIds?: string[]): string {
		const counters =
			counterIds && counterIds.length > 0
				? this.data.counters.filter((c) => counterIds.includes(c.id))
				: this.data.counters;

		return JSON.stringify(
			{
				version: CURRENT_DATA_VERSION,
				exportedAt: new Date().toISOString(),
				counters,
			},
			null,
			2
		);
	}

	/**
	 * Imports counters from JSON.
	 * Supports:
	 * - Kompteur Obsidian v2 export ({ version: 2, counters: [...] })
	 * - Array of v2 counters ([...])
	 * - Single v2 counter object
	 * - Legacy Kompteur v1 format ({ compteurs: [...] }) or single v1 counter
	 */
	async importJSON(
		rawJson: string,
		mode: "merge" | "replace" = "merge"
	): Promise<ImportReport> {
		const report: ImportReport = { imported: 0, skipped: 0, errors: [] };

		let parsed: unknown;
		try {
			parsed = JSON.parse(rawJson);
		} catch {
			report.errors.push(t("err.invalidJson"));
			return report;
		}

		const candidates = this.extractImportCandidates(parsed);
		if (candidates.length === 0) {
			report.errors.push(t("err.noCountersInJson"));
			return report;
		}

		if (mode === "replace") {
			this.data.counters = [];
		}

		const toAdd: Counter[] = [];
		for (const item of candidates) {
			const normalized = this.convertAnyCounter(item);
			if (!normalized) {
				report.skipped++;
				continue;
			}
			// Guarantee unique ID across existing + newly imported counters
			const baseId = normalized.id || normalized.title;
			let uniqueId = this.generateUniqueId(baseId);
			let suffix = 2;
			while (
				toAdd.some((c) => c.id.toLowerCase() === uniqueId.toLowerCase())
			) {
				uniqueId = `${slugifyId(baseId)}-${suffix++}`;
			}
			normalized.id = uniqueId;
			toAdd.push(normalized);
			report.imported++;
		}

		if (toAdd.length > 0) {
			this.data.counters = [...toAdd, ...this.data.counters];
			await this.save();
		}

		return report;
	}

	async seedExamples(): Promise<Counter[]> {
		const examples: CounterInput[] = [
			{
				id: "budget-mensuel",
				title: "Budget Loisirs",
				value: 120,
				initialValue: 0,
				suffix: "€",
				decimals: 2,
				min: 0,
				goal: 300,
				category: "Finances",
				tags: ["mensuel", "budget"],
				color: "#10b981",
				actions: [
					{ id: "ex-1", label: "-10", expression: "-10", variant: "default" },
					{ id: "ex-2", label: "-1", expression: "-1", variant: "default" },
					{ id: "ex-3", label: "+1", expression: "+1", variant: "accent" },
					{ id: "ex-4", label: "+25", expression: "+25", variant: "accent" },
				],
			},
			{
				id: "lecture-annuelle",
				title: "Livres lus",
				value: 7,
				initialValue: 0,
				suffix: "livres",
				min: 0,
				goal: 20,
				category: "Culture",
				tags: ["lecture", "objectif"],
				color: "#8b5cf6",
				actions: [
					{ id: "ex-5", label: "-1", expression: "-1", variant: "default" },
					{ id: "ex-6", label: "+1", expression: "+1", variant: "accent" },
				],
			},
			{
				id: "hydratation",
				title: "Verres d'eau",
				value: 4,
				initialValue: 0,
				suffix: "verres",
				min: 0,
				max: 12,
				goal: 8,
				category: "Santé",
				tags: ["quotidien", "habitude"],
				color: "#06b6d4",
				actions: [
					{ id: "ex-7", label: "-1", expression: "-1", variant: "default" },
					{ id: "ex-8", label: "+1", expression: "+1", variant: "accent" },
					{ id: "ex-9", label: "+2", expression: "+2", variant: "accent" },
				],
			},
		];

		const created: Counter[] = [];
		for (const ex of examples) {
			created.push(await this.create(ex));
		}
		return created;
	}

	private extractImportCandidates(parsed: unknown): unknown[] {
		if (Array.isArray(parsed)) {
			return parsed;
		}
		if (parsed && typeof parsed === "object") {
			const obj = parsed as Record<string, unknown>;
			if (Array.isArray(obj.counters)) {
				return obj.counters;
			}
			// Legacy Kompteur v1 container: { compteurs: [...] }
			if (Array.isArray(obj.compteurs)) {
				return obj.compteurs;
			}
			// Single counter object (v2 or v1)
			if (typeof obj.title === "string") {
				return [obj];
			}
		}
		return [];
	}

	private convertAnyCounter(raw: unknown): Counter | null {
		if (!raw || typeof raw !== "object") return null;
		const obj = raw as Record<string, unknown>;

		// Detect legacy v1 shape: has "element" or "controllers"
		if ("element" in obj || "controllers" in obj) {
			return this.convertLegacyV1Counter(obj as LegacyV1Counter);
		}

		return this.normalizeCounter(obj);
	}

	private convertLegacyV1Counter(v1: LegacyV1Counter): Counter | null {
		const title = typeof v1.title === "string" ? v1.title.trim() : "";
		if (!title) return null;

		const rawValue =
			typeof v1.element === "number"
				? v1.element
				: Number(String(v1.element ?? "0").replace(",", "."));
		const value = Number.isFinite(rawValue) ? normalizeNumber(rawValue) : 0;

		const actions: CounterAction[] = [];
		if (Array.isArray(v1.controllers)) {
			v1.controllers.forEach((ctrl, idx) => {
				const expr = ctrl.action?.calcul?.trim() ?? "";
				if (expr && isValidExpression(expr)) {
					const label = (ctrl.label || ctrl.name || expr).trim();
					actions.push({
						id: createActionId(label, idx),
						label,
						expression: expr,
						variant: expr.startsWith("+") ? "accent" : "default",
					});
				}
			});
		}

		const now = new Date().toISOString();
		return {
			id: slugifyId(title),
			title,
			value,
			initialValue: 0,
			suffix: typeof v1.suffix === "string" && v1.suffix.trim() ? v1.suffix.trim() : undefined,
			decimals: v1.type === "NUMBER_DOUBLE" ? 2 : null,
			min: null,
			max: null,
			goal: null,
			category: undefined,
			tags: ["import-v1"],
			actions: actions.length > 0 ? actions : cloneActions(DEFAULT_ACTIONS),
			createdAt: now,
			updatedAt: now,
		};
	}

	private normalizeCounter(raw: unknown): Counter | null {
		if (!raw || typeof raw !== "object") return null;
		const obj = raw as Partial<Counter>;
		const title = typeof obj.title === "string" ? obj.title.trim() : "";
		if (!title) return null;

		const kind: CounterKind = obj.kind === "date" ? "date" : "number";
		const now = new Date().toISOString();

		if (kind === "date") {
			const today = getTodayIso();
			const minDate = normalizeOptionalDate(obj.minDate);
			const maxDate = normalizeOptionalDate(obj.maxDate);
			const startDate = normalizeOptionalDate(obj.startDate);
			const dateValue = clampIsoDate(
				normalizeOptionalDate(obj.dateValue) ?? today,
				minDate,
				maxDate
			);
			const initialDate = clampIsoDate(
				normalizeOptionalDate(obj.initialDate) ?? dateValue,
				minDate,
				maxDate
			);

			const actions: CounterAction[] = Array.isArray(obj.actions)
				? obj.actions
						.filter(
							(a): a is CounterAction =>
								Boolean(a) &&
								typeof a.expression === "string" &&
								isValidDateExpression(a.expression)
						)
						.map((a, idx) => ({
							id: a.id || createActionId(a.label || a.expression, idx),
							label: (a.label || a.expression).trim(),
							expression: a.expression.trim(),
							variant: a.variant ?? "default",
							color:
								typeof a.color === "string" && a.color.trim()
									? a.color.trim()
									: undefined,
						}))
				: cloneActions(DEFAULT_DATE_ACTIONS);

			return {
				id:
					typeof obj.id === "string" && obj.id.trim()
						? slugifyId(obj.id)
						: slugifyId(title),
				kind: "date",
				displayStyle:
					obj.displayStyle === "compact" || obj.displayStyle === "progress"
						? obj.displayStyle
						: "card",
				title,
				value: 0,
				initialValue: 0,
				dateValue,
				initialDate,
				startDate,
				minDate,
				maxDate,
				dateDisplayMode: obj.dateDisplayMode ?? "countdown",
				category:
					typeof obj.category === "string" && obj.category.trim()
						? obj.category.trim()
						: undefined,
				tags: sanitizeTags(obj.tags),
				actions: actions.length > 0 ? actions : cloneActions(DEFAULT_DATE_ACTIONS),
				color:
					typeof obj.color === "string" && obj.color.trim()
						? obj.color.trim()
						: undefined,
				storageMode: sanitizeStorageMode(obj.storageMode),
				linkedNotePath:
					typeof obj.linkedNotePath === "string" && obj.linkedNotePath.trim()
						? obj.linkedNotePath.trim()
						: undefined,
				linkedNoteProperty:
					typeof obj.linkedNoteProperty === "string" &&
					obj.linkedNoteProperty.trim()
						? obj.linkedNoteProperty.trim()
						: undefined,
				createdAt: typeof obj.createdAt === "string" ? obj.createdAt : now,
				updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : now,
			};
		}

		const min = normalizeOptionalNumber(obj.min);
		const max = normalizeOptionalNumber(obj.max);
		const goal = normalizeOptionalNumber(obj.goal);
		const value = clampValue(
			typeof obj.value === "number" && Number.isFinite(obj.value) ? obj.value : 0,
			min,
			max
		);
		const initialValue = clampValue(
			typeof obj.initialValue === "number" && Number.isFinite(obj.initialValue)
				? obj.initialValue
				: 0,
			min,
			max
		);

		const actions: CounterAction[] = Array.isArray(obj.actions)
			? obj.actions
					.filter(
						(a): a is CounterAction =>
							Boolean(a) &&
							typeof a.expression === "string" &&
							isValidExpression(a.expression)
					)
					.map((a, idx) => ({
						id: a.id || createActionId(a.label || a.expression, idx),
						label: (a.label || a.expression).trim(),
						expression: a.expression.trim(),
						variant: a.variant ?? "default",
						color:
							typeof a.color === "string" && a.color.trim()
								? a.color.trim()
								: undefined,
					}))
			: cloneActions(DEFAULT_ACTIONS);

		return {
			id:
				typeof obj.id === "string" && obj.id.trim()
					? slugifyId(obj.id)
					: slugifyId(title),
			kind: "number",
			displayStyle:
				obj.displayStyle === "compact" || obj.displayStyle === "progress"
					? obj.displayStyle
					: "card",
			title,
			value,
			initialValue,
			prefix: typeof obj.prefix === "string" && obj.prefix.trim() ? obj.prefix.trim() : undefined,
			suffix: typeof obj.suffix === "string" && obj.suffix.trim() ? obj.suffix.trim() : undefined,
			decimals:
				typeof obj.decimals === "number" && Number.isFinite(obj.decimals) && obj.decimals >= 0
					? Math.floor(obj.decimals)
					: null,
			min,
			max,
			goal,
			category:
				typeof obj.category === "string" && obj.category.trim()
					? obj.category.trim()
					: undefined,
			tags: sanitizeTags(obj.tags),
			actions: actions.length > 0 ? actions : cloneActions(DEFAULT_ACTIONS),
			color:
				typeof obj.color === "string" && obj.color.trim()
					? obj.color.trim()
					: undefined,
			storageMode: sanitizeStorageMode(obj.storageMode),
			linkedNotePath:
				typeof obj.linkedNotePath === "string" && obj.linkedNotePath.trim()
					? obj.linkedNotePath.trim()
					: undefined,
			linkedNoteProperty:
				typeof obj.linkedNoteProperty === "string" &&
				obj.linkedNoteProperty.trim()
					? obj.linkedNoteProperty.trim()
					: undefined,
			createdAt: typeof obj.createdAt === "string" ? obj.createdAt : now,
			updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : now,
		};
	}
}
