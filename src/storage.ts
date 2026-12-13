import {
	App,
	normalizePath,
	parseYaml,
	stringifyYaml,
	TAbstractFile,
	TFile,
	TFolder,
} from "obsidian";
import { Counter } from "./types";
import { CounterStore, isDateCounter } from "./store";
import { clampValue, parseLocaleNumber } from "./math";
import { clampIsoDate, normalizeIsoDate } from "./dateMath";
import {
	buildCounterNoteFrontmatter,
	counterFromNoteFrontmatter,
	EffectiveStorageMode,
	getGlobalStorageLabel,
	parseRegistryMarkdown,
	resolveEffectiveStorage,
	serializeRegistryMarkdown,
} from "./storageFormat";

export {
	buildCounterNoteFrontmatter,
	counterFromNoteFrontmatter,
	getGlobalStorageLabel,
	parseRegistryMarkdown,
	resolveEffectiveStorage,
	serializeRegistryMarkdown,
};
export type { EffectiveStorageMode };

function normalizeMdFilePath(path: string, fallback: string): string {
	const cleaned = normalizePath((path || fallback).trim() || fallback);
	return cleaned.endsWith(".md") ? cleaned : `${cleaned}.md`;
}

function normalizeFolder(path: string, fallback: string): string {
	return normalizePath((path || fallback).trim().replace(/\/+$/, "") || fallback);
}

/**
 * Coordinates Markdown / YAML persistence and two-way live synchronization
 * between CounterStore and Obsidian Vault files.
 */
export class KompteurStorageManager {
	private recentWrites = new Map<string, number>();
	private readonly WRITE_GUARD_MS = 1500;

	constructor(
		private readonly app: App,
		private readonly store: CounterStore
	) {}

	private markInternalWrite(path: string): void {
		this.recentWrites.set(normalizePath(path), Date.now());
	}

	private isRecentInternalWrite(path: string): boolean {
		const ts = this.recentWrites.get(normalizePath(path));
		if (!ts) return false;
		if (Date.now() - ts < this.WRITE_GUARD_MS) return true;
		this.recentWrites.delete(normalizePath(path));
		return false;
	}

	private async ensureParentFolder(filePath: string): Promise<void> {
		const idx = filePath.lastIndexOf("/");
		if (idx <= 0) return;
		const folderPath = filePath.slice(0, idx);
		if (!this.app.vault.getAbstractFileByPath(folderPath)) {
			try {
				await this.app.vault.createFolder(folderPath);
			} catch {
				// Folder may already exist concurrently
			}
		}
	}

	private getRegistryFilePath(): string {
		const s = this.store.getSettings();
		return normalizeMdFilePath(s.markdownFilePath, "Kompteurs.md");
	}

	private getCounterFolderPath(): string {
		const s = this.store.getSettings();
		return normalizeFolder(s.markdownFolderPath, "Kompteurs");
	}

	private getCounterNotePath(counterId: string): string {
		return normalizePath(`${this.getCounterFolderPath()}/${counterId}.md`);
	}

	/**
	 * Loads external Markdown counters (single registry file, folder notes,
	 * and linked note YAML properties) and merges them into the store.
	 */
	async hydrateFromVault(): Promise<void> {
		const externalRaw: unknown[] = [];

		// 1. Single Markdown registry file
		const regPath = this.getRegistryFilePath();
		const regFile = this.app.vault.getAbstractFileByPath(regPath);
		if (regFile instanceof TFile) {
			try {
				const content = await this.app.vault.read(regFile);
				externalRaw.push(...parseRegistryMarkdown(content, parseYaml));
			} catch (err) {
				console.error("[Kompteur] Failed reading registry file:", err);
			}
		}

		// 2. Folder of dedicated counter notes (scoped strictly to markdownFolderPath — no full vault enumeration)
		const collectFolderNotes = (folder: TFolder): TFile[] => {
			const result: TFile[] = [];
			for (const child of folder.children) {
				if (child instanceof TFile && child.extension === "md") {
					result.push(child);
				} else if (child instanceof TFolder) {
					result.push(...collectFolderNotes(child));
				}
			}
			return result;
		};

		const counterFolder = this.app.vault.getAbstractFileByPath(
			this.getCounterFolderPath()
		);
		if (counterFolder instanceof TFolder) {
			for (const file of collectFolderNotes(counterFolder)) {
				const cache = this.app.metadataCache.getFileCache(file);
				const candidate = counterFromNoteFrontmatter(
					cache?.frontmatter as Record<string, unknown> | undefined,
					file.basename
				);
				if (candidate) {
					externalRaw.push(candidate);
				}
			}
		}

		if (externalRaw.length > 0) {
			this.store.mergeExternalCounters(externalRaw);
		}

		// 3. Pull live values from note-property linked counters
		for (const counter of this.store.getAll()) {
			if (
				counter.storageMode === "note-property" &&
				counter.linkedNotePath &&
				counter.linkedNoteProperty
			) {
				this.pullLinkedNoteProperty(counter);
			}
		}
	}

	/**
	 * Writes counters to their configured external Markdown backends after a store save.
	 */
	async syncAllToVault(): Promise<void> {
		const settings = this.store.getSettings();
		const all = this.store.getAll();

		const fileCounters: Counter[] = [];
		const folderCounters: Counter[] = [];
		const linkedCounters: Counter[] = [];

		for (const c of all) {
			const effective = resolveEffectiveStorage(c, settings);
			if (effective === "markdown-file") fileCounters.push(c);
			else if (effective === "markdown-folder") folderCounters.push(c);
			else if (effective === "note-property") linkedCounters.push(c);
		}

		if (fileCounters.length > 0 || settings.storageMode === "markdown-file") {
			await this.writeRegistryFile(fileCounters);
		}

		for (const c of folderCounters) {
			await this.writeCounterNote(c);
		}

		for (const c of linkedCounters) {
			await this.writeLinkedNoteProperty(c);
		}
	}

	private async writeRegistryFile(counters: Counter[]): Promise<void> {
		const path = this.getRegistryFilePath();
		const existing = this.app.vault.getAbstractFileByPath(path);

		try {
			if (existing instanceof TFile) {
				const currentContent = await this.app.vault.read(existing);
				const nextContent = serializeRegistryMarkdown(
					counters,
					stringifyYaml,
					currentContent
				);
				if (nextContent !== currentContent) {
					this.markInternalWrite(path);
					await this.app.vault.modify(existing, nextContent);
				}
			} else {
				await this.ensureParentFolder(path);
				const nextContent = serializeRegistryMarkdown(counters, stringifyYaml);
				this.markInternalWrite(path);
				await this.app.vault.create(path, nextContent);
			}
		} catch (err) {
			console.error("[Kompteur] Failed writing Markdown registry file:", err);
		}
	}

	private async writeCounterNote(counter: Counter): Promise<void> {
		const path = this.getCounterNotePath(counter.id);
		const existing = this.app.vault.getAbstractFileByPath(path);
		const nextFm = buildCounterNoteFrontmatter(counter);

		try {
			if (existing instanceof TFile) {
				this.markInternalWrite(path);
				await this.app.fileManager.processFrontMatter(existing, (fm) => {
					const keysToReset = [
						"value",
						"initialValue",
						"prefix",
						"suffix",
						"decimals",
						"min",
						"max",
						"goal",
						"dateValue",
						"initialDate",
						"startDate",
						"minDate",
						"maxDate",
						"dateDisplayMode",
						"category",
						"tags",
						"color",
					];
					for (const k of keysToReset) {
						if (!(k in nextFm)) {
							delete fm[k];
						}
					}
					Object.assign(fm, nextFm);
				});
			} else {
				await this.ensureParentFolder(path);
				const yaml = stringifyYaml(nextFm).trimEnd();
				const content = [
					"---",
					yaml,
					"---",
					"",
					"```kompteur",
					`id: ${counter.id}`,
					"```",
					"",
				].join("\n");
				this.markInternalWrite(path);
				await this.app.vault.create(path, content);
			}
		} catch (err) {
			console.error(`[Kompteur] Failed writing counter note ${path}:`, err);
		}
	}

	private async writeLinkedNoteProperty(counter: Counter): Promise<void> {
		if (!counter.linkedNotePath || !counter.linkedNoteProperty) return;
		const path = normalizeMdFilePath(counter.linkedNotePath, counter.linkedNotePath);
		const prop = counter.linkedNoteProperty.trim();
		if (!prop) return;

		try {
			let file = this.app.vault.getAbstractFileByPath(path);
			if (!(file instanceof TFile)) {
				await this.ensureParentFolder(path);
				this.markInternalWrite(path);
				file = await this.app.vault.create(path, "");
			}

			if (file instanceof TFile) {
				const targetValue = isDateCounter(counter)
					? counter.dateValue ?? ""
					: counter.value;

				const currentFm = this.app.metadataCache.getFileCache(file)?.frontmatter;
				if (currentFm && currentFm[prop] === targetValue) {
					return;
				}

				this.markInternalWrite(path);
				await this.app.fileManager.processFrontMatter(file, (fm) => {
					fm[prop] = targetValue;
				});
			}
		} catch (err) {
			console.error(
				`[Kompteur] Failed updating linked note property ${path}#${prop}:`,
				err
			);
		}
	}

	private pullLinkedNoteProperty(counter: Counter): boolean {
		if (!counter.linkedNotePath || !counter.linkedNoteProperty) return false;
		const path = normalizeMdFilePath(counter.linkedNotePath, counter.linkedNotePath);
		const file = this.app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile)) return false;

		const fm = this.app.metadataCache.getFileCache(file)?.frontmatter as
			| Record<string, unknown>
			| undefined;
		if (!fm || !(counter.linkedNoteProperty in fm)) return false;

		const rawVal = fm[counter.linkedNoteProperty];
		if (isDateCounter(counter)) {
			const iso = typeof rawVal === "string" ? normalizeIsoDate(rawVal) : null;
			if (iso) {
				const clamped = clampIsoDate(iso, counter.minDate, counter.maxDate);
				if (clamped !== counter.dateValue) {
					this.store.applyExternalValue(counter.id, { dateValue: clamped });
					return true;
				}
			}
		} else {
			const num =
				typeof rawVal === "number"
					? rawVal
					: typeof rawVal === "string"
					? parseLocaleNumber(rawVal)
					: null;
			if (num !== null && Number.isFinite(num)) {
				const clamped = clampValue(num, counter.min, counter.max);
				if (clamped !== counter.value) {
					this.store.applyExternalValue(counter.id, { value: clamped });
					return true;
				}
			}
		}
		return false;
	}

	async handleCounterDeleted(counter: Counter): Promise<void> {
		const effective = resolveEffectiveStorage(counter, this.store.getSettings());
		if (effective === "markdown-folder") {
			const path = this.getCounterNotePath(counter.id);
			const file = this.app.vault.getAbstractFileByPath(path);
			if (file instanceof TFile) {
				try {
					this.markInternalWrite(path);
					await this.app.vault.trash(file, true);
				} catch (err) {
					console.error(`[Kompteur] Failed trashing counter note ${path}:`, err);
				}
			}
		}
	}

	async onVaultModify(file: TAbstractFile): Promise<void> {
		if (!(file instanceof TFile)) return;
		if (this.isRecentInternalWrite(file.path)) return;

		if (normalizePath(file.path) === this.getRegistryFilePath()) {
			try {
				const content = await this.app.vault.read(file);
				const rawCounters = parseRegistryMarkdown(content, parseYaml);
				if (rawCounters.length > 0) {
					this.store.mergeExternalCounters(rawCounters, true);
				}
			} catch (err) {
				console.error("[Kompteur] Failed reloading registry file:", err);
			}
		}
	}

	onMetadataChanged(file: TFile): void {
		if (this.isRecentInternalWrite(file.path)) return;

		const normPath = normalizePath(file.path);

		const folderPrefix = `${this.getCounterFolderPath()}/`;
		if (normPath.startsWith(folderPrefix)) {
			const fm = this.app.metadataCache.getFileCache(file)?.frontmatter as
				| Record<string, unknown>
				| undefined;
			const candidate = counterFromNoteFrontmatter(fm, file.basename);
			if (candidate) {
				this.store.mergeExternalCounters([candidate], true);
			}
		}

		for (const counter of this.store.getAll()) {
			if (
				counter.storageMode === "note-property" &&
				counter.linkedNotePath &&
				normalizeMdFilePath(counter.linkedNotePath, counter.linkedNotePath) ===
					normPath
			) {
				this.pullLinkedNoteProperty(counter);
			}
		}
	}
}
