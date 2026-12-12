import { describe, expect, it, vi } from "vitest";
import type { App, TFile as ObsidianTFile } from "obsidian";
import { createMockApp, TFile } from "./__mocks__/obsidian";
import {
	buildCounterNoteFrontmatter,
	counterFromNoteFrontmatter,
	getGlobalStorageLabel,
	parseRegistryMarkdown,
	resolveEffectiveStorage,
	serializeRegistryMarkdown,
} from "../src/storageFormat";
import { KompteurStorageManager } from "../src/storage";
import { CounterStore } from "../src/store";
import { Counter } from "../src/types";

async function createMemoryStore() {
	let persisted: unknown;
	const store = new CounterStore(
		async () => persisted,
		async (data) => {
			persisted = JSON.parse(JSON.stringify(data));
		}
	);
	await store.load();
	return store;
}

const sampleCounter: Counter = {
	id: "badminton-vs-maxence",
	kind: "number",
	displayStyle: "card",
	title: "Badminton VS Maxence",
	value: 255,
	initialValue: 0,
	suffix: "Déf.",
	decimals: null,
	min: 0,
	max: null,
	goal: 300,
	category: "Badminton",
	tags: ["badminton"],
	actions: [{ id: "a1", label: "+1", expression: "+1", variant: "accent" }],
	color: "#ef4444",
	storageMode: "inherit",
	createdAt: "2026-12-12T21:00:00.000Z",
	updatedAt: "2026-12-12T21:05:00.000Z",
};

describe("storageFormat helpers", () => {
	it("resolves effective storage from global setting and per-counter override", () => {
		expect(
			resolveEffectiveStorage(
				{ storageMode: "inherit" },
				{ storageMode: "markdown-file" }
			)
		).toBe("markdown-file");

		expect(
			resolveEffectiveStorage(
				{ storageMode: "markdown-folder" },
				{ storageMode: "data-json" }
			)
		).toBe("markdown-folder");

		expect(
			resolveEffectiveStorage(
				{
					storageMode: "note-property",
					linkedNotePath: "Sport/Badminton.md",
					linkedNoteProperty: "defaites",
				},
				{ storageMode: "data-json" }
			)
		).toBe("note-property");

		expect(
			resolveEffectiveStorage(
				{ storageMode: "note-property", linkedNotePath: "" },
				{ storageMode: "markdown-file" }
			)
		).toBe("markdown-file");

		expect(getGlobalStorageLabel("data-json", "K.md", "K")).toBe("data.json");
		expect(getGlobalStorageLabel("markdown-file", "K.md", "K")).toBe("K.md");
		expect(getGlobalStorageLabel("markdown-folder", "K.md", "K")).toBe("K/");
	});

	it("serializes and parses single-file Markdown registry while preserving user notes", () => {
		const fakeStringify = (obj: unknown) => JSON.stringify(obj, null, 2);
		const fakeParse = (raw: string) => JSON.parse(raw);

		const initial = serializeRegistryMarkdown([sampleCounter], fakeStringify);
		expect(initial).toContain("```kompteur-data");
		expect(initial).toContain("all: true");

		const parsed = parseRegistryMarkdown(initial, fakeParse);
		expect(parsed).toHaveLength(1);
		expect((parsed[0] as Counter).id).toBe("badminton-vs-maxence");

		const customized = `# Mes notes perso\n\nTexte libre.\n\n\`\`\`kompteur-data\n{}\n\`\`\`\n\nFin de note.\n`;
		const updated = serializeRegistryMarkdown(
			[{ ...sampleCounter, value: 260 }],
			fakeStringify,
			customized
		);
		expect(updated).toContain("# Mes notes perso");
		expect(updated).toContain("Fin de note.");
		const reparsed = parseRegistryMarkdown(updated, fakeParse);
		expect((reparsed[0] as Counter).value).toBe(260);
	});

	it("round-trips dedicated counter note frontmatter cleanly (number and date)", () => {
		const fm = buildCounterNoteFrontmatter(sampleCounter);
		expect(fm.kompteur).toBe(true);
		expect(fm.kompteur_id).toBe("badminton-vs-maxence");
		expect(fm.value).toBe(255);

		const restored = counterFromNoteFrontmatter(fm, "fallback");
		expect(restored?.id).toBe("badminton-vs-maxence");
		expect(restored?.value).toBe(255);
		expect(restored?.goal).toBe(300);

		const dateCounter: Counter = {
			...sampleCounter,
			id: "vacances",
			kind: "date",
			dateValue: "2026-08-01",
			initialDate: "2026-08-01",
			startDate: "2026-01-01",
			minDate: "2026-01-01",
			maxDate: "2026-12-31",
			dateDisplayMode: "detailed",
		};
		const dateFm = buildCounterNoteFrontmatter(dateCounter);
		expect(dateFm.dateValue).toBe("2026-08-01");
		const restoredDate = counterFromNoteFrontmatter(dateFm, "vacances");
		expect(restoredDate?.kind).toBe("date");
		expect(restoredDate?.dateValue).toBe("2026-08-01");
	});
});

describe("KompteurStorageManager (in-memory Vault)", () => {
	it("syncs to single Markdown registry file and reloads external edits", async () => {
		const mockApp = createMockApp();
		const store = await createMemoryStore();
		const storage = new KompteurStorageManager(
			mockApp as unknown as App,
			store
		);

		await store.updateSettings({
			storageMode: "markdown-file",
			markdownFilePath: "Data/Kompteurs.md",
		});
		await store.create({ title: "Eau", value: 3, suffix: "verres" });
		await storage.syncAllToVault();

		expect(mockApp.__state.folders.has("Data")).toBe(true);
		const entry = mockApp.__state.files.get("Data/Kompteurs.md");
		expect(entry).toBeDefined();
		expect(entry?.content).toContain("```kompteur-data");
		expect(entry?.content).toContain('"value": 3');

		// Update counter and re-sync modifies existing file
		await store.applyAction("eau", "+2");
		await storage.syncAllToVault();
		expect(mockApp.__state.files.get("Data/Kompteurs.md")?.content).toContain(
			'"value": 5'
		);

		// Simulate external edit after write guard expires
		vi.useFakeTimers();
		vi.advanceTimersByTime(2000);
		if (entry) {
			entry.content = entry.content.replace('"value": 5', '"value": 9');
			await storage.onVaultModify(entry.file as unknown as ObsidianTFile);
		}
		vi.useRealTimers();

		expect(store.getById("eau")?.value).toBe(9);

		// Fresh store hydrates from the Markdown registry file
		const store2 = await createMemoryStore();
		await store2.updateSettings({
			storageMode: "markdown-file",
			markdownFilePath: "Data/Kompteurs.md",
		});
		const storage2 = new KompteurStorageManager(
			mockApp as unknown as App,
			store2
		);
		await storage2.hydrateFromVault();
		expect(store2.getById("eau")?.value).toBe(9);
	});

	it("syncs dedicated folder notes, reacts to metadata changes, and trashes on delete", async () => {
		const mockApp = createMockApp();
		const store = await createMemoryStore();
		const storage = new KompteurStorageManager(
			mockApp as unknown as App,
			store
		);

		const created = await store.create({
			title: "Course",
			value: 10,
			suffix: "km",
			storageMode: "markdown-folder",
		});

		await storage.syncAllToVault();
		const notePath = `Kompteurs/${created.id}.md`;
		expect(mockApp.__state.files.has(notePath)).toBe(true);

		// Second sync updates frontmatter via processFrontMatter
		await store.update(created.id, { value: 15, suffix: "" });
		await storage.syncAllToVault();
		const entry = mockApp.__state.files.get(notePath)!;
		expect(entry.frontmatter.value).toBe(15);
		expect(entry.frontmatter.suffix).toBeUndefined();

		// External frontmatter edit in Obsidian Properties panel
		vi.useFakeTimers();
		vi.advanceTimersByTime(2000);
		entry.frontmatter.value = 42;
		storage.onMetadataChanged(entry.file as unknown as ObsidianTFile);
		vi.useRealTimers();
		expect(store.getById(created.id)?.value).toBe(42);

		// Hydrate into a new store from folder notes
		const store2 = await createMemoryStore();
		const storage2 = new KompteurStorageManager(
			mockApp as unknown as App,
			store2
		);
		await storage2.hydrateFromVault();
		expect(store2.getById(created.id)?.value).toBe(42);

		// Deleting counter trashes the dedicated note
		await storage.handleCounterDeleted(created);
		expect(mockApp.__state.trashedPaths).toContain(notePath);
	});

	it("two-way syncs numeric and date counters with linked note YAML properties", async () => {
		const mockApp = createMockApp();
		const store = await createMemoryStore();
		const storage = new KompteurStorageManager(
			mockApp as unknown as App,
			store
		);

		const numCounter = await store.create({
			title: "Badminton",
			value: 12,
			min: 0,
			max: 100,
			storageMode: "note-property",
			linkedNotePath: "Sport/Badminton.md",
			linkedNoteProperty: "defaites",
		});

		const dateCounter = await store.create({
			kind: "date",
			title: "Vacances",
			dateValue: "2026-08-01",
			storageMode: "note-property",
			linkedNotePath: "Perso/Vacances.md",
			linkedNoteProperty: "date_depart",
		});

		await storage.syncAllToVault();

		const badEntry = mockApp.__state.files.get("Sport/Badminton.md")!;
		const vacEntry = mockApp.__state.files.get("Perso/Vacances.md")!;
		expect(badEntry.frontmatter.defaites).toBe(12);
		expect(vacEntry.frontmatter.date_depart).toBe("2026-08-01");

		// External edits in YAML properties pull back into store (with clamping)
		vi.useFakeTimers();
		vi.advanceTimersByTime(2000);
		badEntry.frontmatter.defaites = 150; // clamped to max: 100
		vacEntry.frontmatter.date_depart = "2026-08-15";
		storage.onMetadataChanged(badEntry.file as unknown as ObsidianTFile);
		storage.onMetadataChanged(vacEntry.file as unknown as ObsidianTFile);
		vi.useRealTimers();

		expect(store.getById(numCounter.id)?.value).toBe(100);
		expect(store.getById(dateCounter.id)?.dateValue).toBe("2026-08-15");

		// Calling hydrateFromVault also pulls linked values cleanly
		badEntry.frontmatter.defaites = "25";
		await storage.hydrateFromVault();
		expect(store.getById(numCounter.id)?.value).toBe(25);

		// Guard ignores unrelated files safely
		storage.onMetadataChanged(new TFile("Other.md") as unknown as ObsidianTFile);
	});
});
