import { beforeEach, describe, expect, it, vi } from "vitest";
import type { App, FuzzyMatch } from "obsidian";
import { createMockApp, notices } from "./__mocks__/obsidian";
import { CounterStore } from "../src/store";
import { ConfirmModal } from "../src/modals/ConfirmModal";
import { SetValueModal } from "../src/modals/SetValueModal";
import {
	CounterPickerItem,
	CounterPickerModal,
} from "../src/modals/CounterPickerModal";
import { KompteurSettingTab } from "../src/settings/SettingsTab";
import { renderCounterCard } from "../src/components/CounterCard";
import {
	KompteurBlockRenderChild,
	renderKompteurDataBlock,
} from "../src/processors/KompteurBlockProcessor";
import { insertOrShowSnippet } from "../src/modals/SnippetModal";
import { setLanguage } from "../src/i18n";
import type KompteurPlugin from "../src/main";

async function createTestStore() {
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

describe("Modals, SettingsTab, Card & Block extra coverage", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
		notices.length = 0;
		setLanguage("fr");
	});

	it("ConfirmModal triggers onConfirm only when confirmed", async () => {
		const app = createMockApp() as unknown as App;
		const onConfirm = vi.fn();

		const modal = new ConfirmModal(app, {
			title: "Supprimer",
			message: "Êtes-vous sûr ?",
			confirmText: "Oui",
			isDanger: true,
			onConfirm,
		});
		modal.open();
		expect(modal.contentEl.textContent).toContain("Êtes-vous sûr ?");

		// Click cancel first
		const buttons = modal.contentEl.querySelectorAll<HTMLButtonElement>("button");
		buttons[0].click();
		expect(onConfirm).not.toHaveBeenCalled();

		// Re-open and click confirm
		modal.open();
		const confirmBtn = modal.contentEl.querySelector<HTMLButtonElement>(".mod-warning");
		confirmBtn?.click();
		await Promise.resolve();
		expect(onConfirm).toHaveBeenCalledTimes(1);
	});

	it("SetValueModal updates both numeric and date counters with live preview", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();

		const num = await store.create({
			title: "Score",
			value: 10,
			min: 0,
			max: 50,
			suffix: "pts",
		});

		const numModal = new SetValueModal(app, store, num);
		numModal.open();
		const input = numModal.contentEl.querySelector<HTMLInputElement>(
			".kompteur-set-input"
		)!;
		const preview = numModal.contentEl.querySelector(".kompteur-set-preview")!;

		// Live error preview
		input.value = "abc";
		input.dispatchEvent(new Event("input"));
		expect(preview.classList.contains("is-error")).toBe(true);

		// Valid relative expression
		input.value = "+15";
		input.dispatchEvent(new Event("input"));
		expect(preview.classList.contains("is-error")).toBe(false);
		expect(preview.textContent).toContain("25");

		const form = numModal.contentEl.querySelector("form")!;
		form.dispatchEvent(new Event("submit", { cancelable: true }));
		await Promise.resolve();
		expect(store.getById(num.id)?.value).toBe(25);

		// Date counter mode
		const dc = await store.create({
			kind: "date",
			title: "Échéance",
			dateValue: "2026-12-12",
			minDate: "2026-01-01",
			maxDate: "2027-12-31",
		});

		const dateModal = new SetValueModal(app, store, dc);
		dateModal.open();
		const picker = dateModal.contentEl.querySelector<HTMLInputElement>(
			".kompteur-set-date-picker"
		)!;
		picker.value = "2026-12-20";
		picker.dispatchEvent(new Event("input"));

		const dateInput = dateModal.contentEl.querySelector<HTMLInputElement>(
			".kompteur-set-input"
		)!;
		expect(dateInput.value).toBe("2026-12-20");

		dateInput.value = "+5j";
		dateInput.dispatchEvent(new Event("input"));
		const dateForm = dateModal.contentEl.querySelector("form")!;
		dateForm.dispatchEvent(new Event("submit", { cancelable: true }));
		await Promise.resolve();
		expect(store.getById(dc.id)?.dateValue).toBe("2026-12-17");
	});

	it("CounterPickerModal lists counters, categories, tags, and handles selection", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();
		await store.create({
			title: "Budget",
			value: 50,
			suffix: "€",
			category: "Finances",
			tags: ["mensuel"],
		});
		await store.create({
			kind: "date",
			title: "Vacances",
			dateValue: "2026-08-01",
		});

		const chosen: CounterPickerItem[] = [];
		const picker = new CounterPickerModal(app, store, {
			includeGroupOptions: true,
			onChoose: (item) => chosen.push(item),
		});

		const items = picker.getItems();
		expect(items.some((i) => i.kind === "counter" && i.label === "Budget")).toBe(true);
		expect(items.some((i) => i.kind === "counter" && i.label === "Vacances")).toBe(true);
		expect(items.some((i) => i.kind === "category")).toBe(true);
		expect(items.some((i) => i.kind === "tag")).toBe(true);
		expect(items.some((i) => i.kind === "all")).toBe(true);

		expect(picker.getItemText(items[0])).toContain(items[0].label);

		const el = document.createElement("div");
		picker.renderSuggestion(
			{ item: items[0], match: { score: 0, matches: [] } } as FuzzyMatch<CounterPickerItem>,
			el
		);
		expect(el.querySelector(".kompteur-picker-title")?.textContent).toBe(
			items[0].label
		);

		picker.onChooseItem(items[0]);
		expect(chosen).toHaveLength(1);
	});

	it("KompteurSettingTab renders and updates settings, storage, and examples", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();
		const syncSpy = vi.fn(async () => {});
		const fakePlugin = {
			store,
			storage: { syncAllToVault: syncSpy },
		} as unknown as KompteurPlugin;

		const tab = new KompteurSettingTab(app, fakePlugin);
		const defs = tab.getSettingDefinitions();
		expect(defs.length).toBeGreaterThan(5);
		tab.display();

		// Switch language dropdown to English
		const selects = tab.containerEl.querySelectorAll<HTMLSelectElement>("select");
		selects[0].value = "en";
		selects[0].dispatchEvent(new Event("change"));
		await Promise.resolve();
		expect(store.getSettings().language).toBe("en");

		// Update default layout dropdown
		const refreshedSelects =
			tab.containerEl.querySelectorAll<HTMLSelectElement>("select");
		refreshedSelects[1].value = "progress";
		refreshedSelects[1].dispatchEvent(new Event("change"));
		await Promise.resolve();
		expect(store.getSettings().defaultLayout).toBe("progress");

		// Update storage mode dropdown
		refreshedSelects[2].value = "markdown-file";
		refreshedSelects[2].dispatchEvent(new Event("change"));
		await Promise.resolve();
		expect(store.getSettings().storageMode).toBe("markdown-file");

		// Trigger toggles
		const toggles = tab.containerEl.querySelectorAll<HTMLInputElement>(
			'input[type="checkbox"]'
		);
		toggles.forEach((toggle) => {
			toggle.checked = !toggle.checked;
			toggle.dispatchEvent(new Event("change"));
		});
		await Promise.resolve();

		// Click "Sync now" and "Load examples" buttons
		const buttons = Array.from(
			tab.containerEl.querySelectorAll<HTMLButtonElement>("button")
		);
		const syncBtn = buttons.find((b) => b.textContent?.includes("Sync"));
		syncBtn?.click();
		await Promise.resolve();
		expect(syncSpy).toHaveBeenCalledTimes(1);

		const examplesBtn = buttons.find((b) =>
			b.textContent?.includes("Load examples")
		);
		examplesBtn?.click();
		await new Promise((r) => setTimeout(r, 15));
		expect(store.getAll().length).toBe(3);
	});

	it("renders Date CounterCard with progress bar, linked note opener, reset/delete, and unconfigured progress", async () => {
		const mockApp = createMockApp();
		const app = mockApp as unknown as App;
		const store = await createTestStore();
		await store.updateSettings({
			showCreationDate: true,
			confirmBeforeReset: false,
			confirmBeforeDelete: false,
		});

		const dc = await store.create({
			kind: "date",
			title: "Lancement",
			dateValue: "2026-12-25",
			initialDate: "2026-12-20",
			startDate: "2026-12-01",
			minDate: "2026-01-01",
			maxDate: "2027-01-01",
			category: "Projets",
			tags: ["v1"],
			storageMode: "note-property",
			linkedNotePath: "Projets/Lancement.md",
			linkedNoteProperty: "launch_date",
		});

		const clickedCats: string[] = [];
		const clickedTags: string[] = [];
		const host = document.createElement("div");
		renderCounterCard(host, app, store, dc, {
			onCategoryClick: (c) => clickedCats.push(c),
			onTagClick: (tg) => clickedTags.push(tg),
		});

		expect(host.querySelector(".kompteur-card-date-value")).not.toBeNull();
		expect(host.querySelector(".kompteur-goal-wrap")).not.toBeNull();
		expect(host.querySelector(".kompteur-card-date")).not.toBeNull();

		host.querySelector<HTMLElement>(".kompteur-category-badge")?.click();
		host.querySelector<HTMLElement>(".kompteur-tag-chip")?.click();
		expect(clickedCats).toEqual(["Projets"]);
		expect(clickedTags).toEqual(["v1"]);

		// Open linked note icon
		const fileBtn = host.querySelector<HTMLButtonElement>('[data-icon="file-text"]');
		fileBtn?.click();
		expect(mockApp.__state.openedLinks).toContain("Projets/Lancement.md");

		// Reset button
		const resetBtn = host.querySelector<HTMLButtonElement>('[data-icon="rotate-ccw"]');
		resetBtn?.click();
		await Promise.resolve();
		expect(store.getById(dc.id)?.dateValue).toBe("2026-12-20");

		// Unconfigured progress-only bar
		const noGoal = await store.create({ title: "Libre", value: 5 });
		const progHost = document.createElement("div");
		renderCounterCard(progHost, app, store, noGoal, { displayStyle: "progress" });
		expect(
			progHost.querySelector(".kompteur-progress-only-bar.is-unconfigured")
		).not.toBeNull();

		// Delete button
		const delBtn = host.querySelector<HTMLButtonElement>('[data-icon="trash-2"]');
		delBtn?.click();
		await Promise.resolve();
		expect(store.getById(dc.id)).toBeUndefined();
	});

	it("renders KompteurBlockRenderChild collection, empty filter, help box, and kompteur-data block", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();
		await store.create({
			title: "Course",
			value: 5,
			goal: 10,
			category: "Sport",
			tags: ["cardio"],
		});

		// Collection mode (category + progress layout)
		const colEl = document.createElement("div");
		const colChild = new KompteurBlockRenderChild(
			colEl,
			app,
			store,
			"category: Sport\nlayout: progress",
			() => {}
		);
		colChild.onload();
		expect(colEl.querySelectorAll(".kompteur-progress-only")).toHaveLength(1);
		colChild.onunload();

		// Empty collection
		const emptyEl = document.createElement("div");
		const emptyChild = new KompteurBlockRenderChild(
			emptyEl,
			app,
			store,
			"tag: inexistant",
			() => {}
		);
		emptyChild.onload();
		expect(emptyEl.querySelector(".kompteur-embed-missing")).not.toBeNull();
		emptyChild.onunload();

		// Empty block -> Help box with dashboard button
		let openedDash = false;
		const helpEl = document.createElement("div");
		const helpChild = new KompteurBlockRenderChild(
			helpEl,
			app,
			store,
			"   ",
			() => {
				openedDash = true;
			}
		);
		helpChild.onload();
		helpEl.querySelector<HTMLButtonElement>("button")?.click();
		expect(openedDash).toBe(true);
		helpChild.onunload();

		// kompteur-data collapsible preview
		const dataEl = document.createElement("div");
		renderKompteurDataBlock(
			JSON.stringify({ version: 2, counters: [{ id: "a" }, { id: "b" }] }),
			dataEl
		);
		expect(dataEl.querySelector("details summary")?.textContent).toContain("2");
	});

	it("insertOrShowSnippet inserts into active editor or opens SnippetModal without clipboard API", () => {
		const mockApp = createMockApp();
		const app = mockApp as unknown as App;

		// 1. With active editor -> inserts directly
		mockApp.__state.hasActiveEditor = true;
		insertOrShowSnippet(app, "```kompteur\nid: test\n```", "Snippet", "Inserted!");
		expect(mockApp.__state.insertedTexts).toHaveLength(1);
		expect(notices[notices.length - 1]).toBe("Inserted!");

		// 2. Without active editor -> opens selectable SnippetModal
		mockApp.__state.hasActiveEditor = false;
		insertOrShowSnippet(app, "```kompteur\nid: test\n```", "Snippet", "Inserted!");
		const textarea = document.body.querySelector<HTMLTextAreaElement>(
			".kompteur-snippet-textarea"
		);
		expect(textarea?.value).toContain("id: test");
		document.body
			.querySelector<HTMLButtonElement>(".kompteur-snippet-modal .mod-cta")
			?.click();
	});
});
