import {
	Counter,
	CounterStorageMode,
	CURRENT_DATA_VERSION,
	GlobalStorageMode,
	KompteurSettings,
} from "./types";
import { isDateCounter } from "./store";
import { parseLocaleNumber } from "./math";

export type EffectiveStorageMode =
	| "data-json"
	| "markdown-file"
	| "markdown-folder"
	| "note-property";

const REGISTRY_BLOCK_REGEX = /```kompteur-data\r?\n([\s\S]*?)```/;

export function resolveEffectiveStorage(
	counter: Pick<Counter, "storageMode" | "linkedNotePath" | "linkedNoteProperty">,
	settings: Pick<KompteurSettings, "storageMode">
): EffectiveStorageMode {
	const mode: CounterStorageMode = counter.storageMode ?? "inherit";
	if (mode === "inherit") {
		return settings.storageMode ?? "data-json";
	}
	if (
		mode === "note-property" &&
		(!counter.linkedNotePath?.trim() || !counter.linkedNoteProperty?.trim())
	) {
		return settings.storageMode ?? "data-json";
	}
	return mode;
}

function cleanForYaml<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Serializes a list of counters into a clean Markdown registry document.
 * If existingContent already contains a ```kompteur-data``` block, only that block
 * is replaced so user notes in the file are preserved.
 */
export function serializeRegistryMarkdown(
	counters: Counter[],
	stringifyYamlFn: (obj: unknown) => string,
	existingContent?: string
): string {
	const payload = {
		version: CURRENT_DATA_VERSION,
		counters: counters.map((c) => cleanForYaml(c)),
	};
	const yamlBody = stringifyYamlFn(payload).trimEnd();
	const dataBlock = `\`\`\`kompteur-data\n${yamlBody}\n\`\`\``;

	if (existingContent && REGISTRY_BLOCK_REGEX.test(existingContent)) {
		return existingContent.replace(REGISTRY_BLOCK_REGEX, () => dataBlock);
	}

	return [
		"---",
		"kompteur-registry: true",
		`updatedAt: "${new Date().toISOString()}"`,
		"---",
		"",
		"# Kompteurs",
		"",
		"```kompteur",
		"all: true",
		"```",
		"",
		dataBlock,
		"",
	].join("\n");
}

/**
 * Extracts counters from a Markdown registry file containing ```kompteur-data```.
 */
export function parseRegistryMarkdown(
	content: string,
	parseYamlFn: (yaml: string) => unknown
): unknown[] {
	const match = REGISTRY_BLOCK_REGEX.exec(content);
	if (!match) return [];

	try {
		const parsed = parseYamlFn(match[1]);
		if (parsed && typeof parsed === "object") {
			const obj = parsed as Record<string, unknown>;
			if (Array.isArray(obj.counters)) {
				return obj.counters;
			}
		}
		if (Array.isArray(parsed)) {
			return parsed;
		}
	} catch (err) {
		console.error("[Kompteur] Failed to parse kompteur-data YAML:", err);
	}
	return [];
}

/**
 * Builds YAML frontmatter object for a dedicated counter note.
 */
export function buildCounterNoteFrontmatter(
	counter: Counter
): Record<string, unknown> {
	const fm: Record<string, unknown> = {
		kompteur: true,
		kompteur_id: counter.id,
		title: counter.title,
		kind: counter.kind ?? "number",
		displayStyle: counter.displayStyle ?? "card",
	};

	if (isDateCounter(counter)) {
		fm.dateValue = counter.dateValue ?? "";
		fm.initialDate = counter.initialDate ?? "";
		if (counter.startDate) fm.startDate = counter.startDate;
		if (counter.minDate) fm.minDate = counter.minDate;
		if (counter.maxDate) fm.maxDate = counter.maxDate;
		fm.dateDisplayMode = counter.dateDisplayMode ?? "countdown";
	} else {
		fm.value = counter.value;
		fm.initialValue = counter.initialValue;
		if (counter.prefix) fm.prefix = counter.prefix;
		if (counter.suffix) fm.suffix = counter.suffix;
		if (counter.decimals != null) fm.decimals = counter.decimals;
		if (counter.min != null) fm.min = counter.min;
		if (counter.max != null) fm.max = counter.max;
		if (counter.goal != null) fm.goal = counter.goal;
	}

	if (counter.category) fm.category = counter.category;
	if (counter.tags.length > 0) fm.tags = [...counter.tags];
	if (counter.color) fm.color = counter.color;
	fm.actions = counter.actions.map((a) => cleanForYaml(a));
	fm.storageMode = counter.storageMode ?? "inherit";
	fm.createdAt = counter.createdAt;
	fm.updatedAt = counter.updatedAt;

	return fm;
}

/**
 * Converts a dedicated counter note's frontmatter back into a raw counter candidate.
 */
export function counterFromNoteFrontmatter(
	fm: Record<string, unknown> | undefined,
	fallbackId: string
): Record<string, unknown> | null {
	if (!fm || fm.kompteur !== true) return null;

	return {
		id:
			typeof fm.kompteur_id === "string" && fm.kompteur_id.trim()
				? fm.kompteur_id.trim()
				: fallbackId,
		kind: fm.kind === "date" ? "date" : "number",
		displayStyle: fm.displayStyle,
		title: typeof fm.title === "string" ? fm.title : fallbackId,
		value:
			typeof fm.value === "number"
				? fm.value
				: typeof fm.value === "string"
				? parseLocaleNumber(fm.value) ?? 0
				: 0,
		initialValue:
			typeof fm.initialValue === "number"
				? fm.initialValue
				: typeof fm.initialValue === "string"
				? parseLocaleNumber(fm.initialValue) ?? 0
				: 0,
		dateValue: typeof fm.dateValue === "string" ? fm.dateValue : undefined,
		initialDate: typeof fm.initialDate === "string" ? fm.initialDate : undefined,
		startDate: typeof fm.startDate === "string" ? fm.startDate : null,
		minDate: typeof fm.minDate === "string" ? fm.minDate : null,
		maxDate: typeof fm.maxDate === "string" ? fm.maxDate : null,
		dateDisplayMode: fm.dateDisplayMode,
		prefix: typeof fm.prefix === "string" ? fm.prefix : undefined,
		suffix: typeof fm.suffix === "string" ? fm.suffix : undefined,
		decimals: typeof fm.decimals === "number" ? fm.decimals : null,
		min: typeof fm.min === "number" ? fm.min : null,
		max: typeof fm.max === "number" ? fm.max : null,
		goal: typeof fm.goal === "number" ? fm.goal : null,
		category: typeof fm.category === "string" ? fm.category : undefined,
		tags: Array.isArray(fm.tags) ? fm.tags.map(String) : [],
		color: typeof fm.color === "string" ? fm.color : undefined,
		actions: Array.isArray(fm.actions) ? fm.actions : undefined,
		storageMode:
			typeof fm.storageMode === "string" ? fm.storageMode : "markdown-folder",
		createdAt: typeof fm.createdAt === "string" ? fm.createdAt : undefined,
		updatedAt: typeof fm.updatedAt === "string" ? fm.updatedAt : undefined,
	};
}

export function getGlobalStorageLabel(
	mode: GlobalStorageMode,
	filePath: string,
	folderPath: string
): string {
	if (mode === "markdown-file") return filePath || "Kompteurs.md";
	if (mode === "markdown-folder") return `${folderPath || "Kompteurs"}/`;
	return "data.json";
}
