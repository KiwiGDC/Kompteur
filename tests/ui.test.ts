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
		expect(actionBtn?.style.color).toMatch(/#111111|rgb\(17,\s*17,\s*17\)/);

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
});
