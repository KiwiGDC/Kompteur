import { beforeEach, describe, expect, it } from "vitest";
import type { App, WorkspaceLeaf } from "obsidian";
import { createMockApp } from "./__mocks__/obsidian";
import { CounterStore } from "../src/store";
import { renderCounterCard } from "../src/components/CounterCard";
import { CounterEditorModal } from "../src/modals/CounterEditorModal";
import { DateCalculatorModal } from "../src/modals/DateCalculatorModal";
import { KompteurDashboardView } from "../src/views/DashboardView";
import { KompteurBlockRenderChild } from "../src/processors/KompteurBlockProcessor";
import { setLanguage } from "../src/i18n";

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

describe("DOM / UI integration tests", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
		setLanguage("fr");
	});

	it("renders CounterCard, applies custom button contrast colors, and updates value on click", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();
		const counter = await store.create({
			title: "Budget",
			value: 50,
			suffix: "€",
			goal: 100,
			actions: [
				{
					id: "a1",
					label: "+10",
					expression: "+10",
					color: "#fde047", // light yellow -> dark text
				},
			],
		});

		const host = document.createElement("div");
		document.body.appendChild(host);
		renderCounterCard(host, app, store, counter);

		const titleEl = host.querySelector(".kompteur-card-title");
		expect(titleEl?.textContent).toBe("Budget");

		const progressFill = host.querySelector<HTMLElement>(".kompteur-progress-fill");
		expect(progressFill?.style.width).toBe("50%");

		const actionBtn = host.querySelector<HTMLButtonElement>(".kompteur-action-btn");
		expect(actionBtn?.textContent).toBe("+10");
		expect(actionBtn?.style.getPropertyValue("--kompteur-btn-fg")).toBe("#111111");
		expect(actionBtn?.style.getPropertyValue("--kompteur-btn-bg")).toBe("#fde047");

		actionBtn?.click();
		await Promise.resolve();
		expect(store.getById(counter.id)?.value).toBe(60);
	});

	it("renders pure Progress Bar mode (with label and bare showLabel: false)", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();
		const counter = await store.create({
			title: "Lecture",
			value: 15,
			goal: 20,
			displayStyle: "progress",
		});

		const host = document.createElement("div");
		renderCounterCard(host, app, store, counter);

		expect(host.querySelector(".kompteur-progress-only")).not.toBeNull();
		expect(host.querySelector(".kompteur-progress-only-title")?.textContent).toBe(
			"Lecture"
		);
		expect(
			host.querySelector<HTMLElement>(".kompteur-progress-only-fill")?.style.width
		).toBe("75%");
		expect(host.querySelector(".kompteur-card-actions")).toBeNull();

		// Bare mode (showLabel: false)
		const bareHost = document.createElement("div");
		renderCounterCard(bareHost, app, store, counter, {
			displayStyle: "progress",
			showLabel: false,
		});
		expect(bareHost.querySelector(".kompteur-progress-only-header")).toBeNull();
		expect(
			bareHost.querySelector(".kompteur-progress-only-inside")?.textContent
		).toBe("75%");
	});

	it("allows editing and clearing optional fields in CounterEditorModal", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();
		const counter = await store.create({
			title: "Badminton VS Maxence",
			value: 255,
			prefix: "Déf.",
			category: "Badminton",
		});

		const modal = new CounterEditorModal(app, store, { counter });
		modal.open();

		const fields = Array.from(modal.contentEl.querySelectorAll(".kompteur-field"));
		const prefixField = fields.find((f) =>
			f.querySelector("label")?.textContent?.includes("Préfixe")
		);
		const suffixField = fields.find((f) =>
			f.querySelector("label")?.textContent?.includes("Suffixe")
		);

		const prefixInput = prefixField?.querySelector<HTMLInputElement>("input");
		const suffixInput = suffixField?.querySelector<HTMLInputElement>("input");
		expect(prefixInput?.value).toBe("Déf.");

		// Clear prefix and set suffix
		if (prefixInput) {
			prefixInput.value = "";
			prefixInput.dispatchEvent(new Event("input"));
		}
		if (suffixInput) {
			suffixInput.value = "Déf.";
			suffixInput.dispatchEvent(new Event("input"));
		}

		const saveBtn = modal.contentEl.querySelector<HTMLButtonElement>(
			".kompteur-modal-footer .mod-cta"
		);
		saveBtn?.click();
		await Promise.resolve();

		const updated = store.getById(counter.id);
		expect(updated?.prefix).toBeUndefined();
		expect(updated?.suffix).toBe("Déf.");
	});

	it("renders DateCalculatorModal and switches tabs cleanly", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();

		const modal = new DateCalculatorModal(app, store);
		modal.open();

		const heroMain = modal.contentEl.querySelector(".kompteur-date-hero-main");
		expect(heroMain?.textContent).toContain("30");

		// Switch to offset tab
		const tabs = modal.contentEl.querySelectorAll<HTMLButtonElement>(".kompteur-tab-btn");
		tabs[1]?.click();

		const offsetHero = modal.contentEl.querySelector(".kompteur-date-hero-sub");
		expect(offsetHero?.textContent).toContain("Semaine ISO");
		modal.close();
	});

	it("renders KompteurDashboardView, filters by search, and cycles layouts", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();
		await store.create({ title: "Course", value: 5, goal: 10, category: "Sport" });
		await store.create({ title: "Budget", value: 100, goal: 200, category: "Finances" });

		const leaf = { app } as unknown as WorkspaceLeaf;
		const view = new KompteurDashboardView(leaf, store);
		await view.onOpen();

		expect(view.contentEl.querySelectorAll(".kompteur-card")).toHaveLength(2);

		// Search filter
		const search = view.contentEl.querySelector<HTMLInputElement>(".kompteur-search-input");
		if (search) {
			search.value = "Cour";
			search.dispatchEvent(new Event("input"));
		}
		expect(view.contentEl.querySelectorAll(".kompteur-card")).toHaveLength(1);

		// Clear search & cycle layout: grid -> compact -> progress
		if (search) {
			search.value = "";
			search.dispatchEvent(new Event("input"));
		}
		const iconBtns = view.contentEl.querySelectorAll<HTMLButtonElement>(
			".kompteur-dash-icon-btn"
		);
		const layoutBtn = iconBtns[iconBtns.length - 1];
		layoutBtn.click(); // compact
		expect(view.contentEl.querySelectorAll(".kompteur-card.is-compact")).toHaveLength(2);

		layoutBtn.click(); // progress
		expect(view.contentEl.querySelectorAll(".kompteur-progress-only")).toHaveLength(2);

		await view.onClose();
	});

	it("renders Markdown block reactively and supports quick-create for missing counters", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();

		const container = document.createElement("div");
		const child = new KompteurBlockRenderChild(
			container,
			app,
			store,
			"id: eau\ntitle: Eau\nvalue: 2\ngoal: 8\n",
			() => {}
		);
		child.onload();

		// Missing counter prompt appears
		const createBtn = container.querySelector<HTMLButtonElement>(
			".kompteur-embed-missing .mod-cta"
		);
		expect(createBtn).not.toBeNull();

		// Clicking "Créer maintenant" creates it and reactively re-renders the card!
		createBtn?.click();
		await new Promise((r) => setTimeout(r, 10));

		expect(store.getById("eau")?.value).toBe(2);
		expect(container.querySelector(".kompteur-card-title")?.textContent).toBe("Eau");

		// External store update re-renders embedded block live
		await store.applyAction("eau", "+3");
		expect(container.querySelector(".kompteur-card-value")?.textContent).toBe("5");

		child.onunload();
	});

	it("creates a date counter linked to a YAML note property via CounterEditorModal", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();

		const modal = new CounterEditorModal(app, store);
		modal.open();

		// Switch to Date kind
		const segBtns = modal.contentEl.querySelectorAll<HTMLButtonElement>(".kompteur-seg-btn");
		segBtns[1].click(); // Date / Décompte
		segBtns[4].click(); // Progress bar style

		// Fill title
		const titleInput = modal.contentEl.querySelector<HTMLInputElement>(
			".setting-item input"
		)!;
		titleInput.value = "Départ Vacances";
		titleInput.dispatchEvent(new Event("input"));

		// Click a date action preset + add button + color swatch
		modal.contentEl.querySelector<HTMLButtonElement>(".kompteur-preset-chip")?.click();
		modal.contentEl.querySelector<HTMLButtonElement>(".kompteur-add-action-btn")?.click();
		const swatches = modal.contentEl.querySelectorAll<HTMLButtonElement>(".kompteur-color-swatch");
		swatches[2]?.click();

		// Switch storage mode to note-property and fill linked fields
		const allSelects = Array.from(modal.contentEl.querySelectorAll<HTMLSelectElement>("select"));
		const storageSelect = allSelects.find((s) =>
			Array.from(s.options).some((o) => o.value === "note-property")
		)!;
		storageSelect.value = "note-property";
		storageSelect.dispatchEvent(new Event("change"));

		const linkedInputs = modal.contentEl.querySelectorAll<HTMLInputElement>(
			".kompteur-linked-note-fields input"
		);
		linkedInputs[0].value = "Perso/Vacances.md";
		linkedInputs[0].dispatchEvent(new Event("input"));
		linkedInputs[1].value = "date_depart";
		linkedInputs[1].dispatchEvent(new Event("input"));

		// Submit
		modal.contentEl
			.querySelector<HTMLButtonElement>(".kompteur-modal-footer .mod-cta")
			?.click();
		await Promise.resolve();

		const created = store.getById("depart-vacances");
		expect(created?.kind).toBe("date");
		expect(created?.displayStyle).toBe("progress");
		expect(created?.storageMode).toBe("note-property");
		expect(created?.linkedNotePath).toBe("Perso/Vacances.md");
		expect(created?.linkedNoteProperty).toBe("date_depart");
	});

	it("handles DashboardView empty state, examples loading, category/tag filters, and sorting", async () => {
		const app = createMockApp() as unknown as App;
		const store = await createTestStore();

		const leaf = { app } as unknown as WorkspaceLeaf;
		const view = new KompteurDashboardView(leaf, store);
		await view.onOpen();

		// Empty state -> click "Charger 3 exemples"
		expect(view.contentEl.querySelector(".kompteur-empty-state")).not.toBeNull();
		const emptyBtns = view.contentEl.querySelectorAll<HTMLButtonElement>(
			".kompteur-empty-actions button"
		);
		emptyBtns[1]?.click();
		await new Promise((r) => setTimeout(r, 20));
		expect(view.contentEl.querySelectorAll(".kompteur-card")).toHaveLength(3);

		// Click a tag filter chip
		const tagChips = view.contentEl.querySelectorAll<HTMLButtonElement>(
			".kompteur-filter-chip"
		);
		tagChips[1]?.click();
		expect(view.contentEl.querySelectorAll(".kompteur-card").length).toBeLessThan(3);
		tagChips[0]?.click(); // reset to all tags

		// Change sort dropdown
		const selects = view.contentEl.querySelectorAll<HTMLSelectElement>(
			".kompteur-filter-select"
		);
		selects[1].value = "title-asc";
		selects[1].dispatchEvent(new Event("change"));
		selects[1].value = "value-desc";
		selects[1].dispatchEvent(new Event("change"));
		selects[1].value = "progress-desc";
		selects[1].dispatchEvent(new Event("change"));

		// Non-matching search -> click reset filters
		const search = view.contentEl.querySelector<HTMLInputElement>(".kompteur-search-input")!;
		search.value = "zzzz-no-match";
		search.dispatchEvent(new Event("input"));
		expect(view.contentEl.querySelector(".kompteur-empty-state")).not.toBeNull();
		view.contentEl.querySelector<HTMLButtonElement>(".kompteur-empty-state button")?.click();
		expect(view.contentEl.querySelectorAll(".kompteur-card")).toHaveLength(3);

		await view.onClose();
	});
});
