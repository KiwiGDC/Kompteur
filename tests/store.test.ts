import { describe, expect, it } from "vitest";
import { CounterStore } from "../src/store";
import { KompteurData } from "../src/types";

function createMemoryStore(initial?: unknown) {
	let persisted: KompteurData | unknown = initial;
	const store = new CounterStore(
		async () => persisted,
		async (data) => {
			persisted = JSON.parse(JSON.stringify(data));
		}
	);
	return { store, getPersisted: () => persisted };
}

describe("CounterStore", () => {
	it("creates, updates, applies actions, resets, and deletes counters", async () => {
		const { store } = createMemoryStore();
		await store.load();

		let notifications = 0;
		const unsub = store.subscribe(() => {
			notifications++;
		});

		const created = await store.create({
			title: "Budget Vacances",
			value: 100,
			initialValue: 50,
			suffix: "€",
			min: 0,
			max: 500,
			goal: 300,
			category: "Finances",
			tags: ["été", "#voyage"],
		});

		expect(created.id).toBe("budget-vacances");
		expect(created.tags).toEqual(["été", "voyage"]);

		// Duplicate title produces unique slug
		const second = await store.create({ title: "Budget Vacances", value: 10 });
		expect(second.id).toBe("budget-vacances-2");

		// Apply action with clamping
		await store.applyAction(created.id, "+600");
		expect(store.getById(created.id)?.value).toBe(500);

		// Set value directly with expression
		await store.setValue(created.id, "-20%");
		expect(store.getById(created.id)?.value).toBe(400);

		// Reset returns to initialValue
		await store.reset(created.id);
		expect(store.getById(created.id)?.value).toBe(50);

		// Delete
		expect(await store.delete(second.id)).toBe(true);
		expect(store.getAll()).toHaveLength(1);
		expect(notifications).toBeGreaterThanOrEqual(5);

		unsub();
	});

	it("filters and sorts counters accurately", async () => {
		const { store } = createMemoryStore();
		await store.load();

		await store.create({
			title: "Course",
			value: 15,
			goal: 20,
			category: "Sport",
			tags: ["cardio"],
		});
		await store.create({
			title: "Budget",
			value: 50,
			goal: 200,
			category: "Finances",
			tags: ["mensuel"],
		});

		expect(store.getCategories()).toEqual(["Finances", "Sport"]);
		expect(store.getTags()).toEqual(["cardio", "mensuel"]);
		expect(store.query({ category: "Sport" })).toHaveLength(1);
		expect(store.query({ tag: "mensuel" })).toHaveLength(1);
		expect(store.query({ search: "cour" })).toHaveLength(1);

		const byProgress = store.query({ sort: "progress-desc" });
		expect(byProgress[0].title).toBe("Course"); // 75% > 25%
	});

	it("exports v2 JSON and imports both v2 and legacy Kompteur v1 JSON", async () => {
		const { store } = createMemoryStore();
		await store.load();

		// Legacy Kompteur v1 format (from original test.json)
		const legacyV1Json = JSON.stringify({
			compteurs: [
				{
					title: "Compteur EMMA",
					type: "NUMBER_DOUBLE",
					suffix: "€",
					date_created: "12/06/2023 12:56:33",
					element: 50.56,
					controllers: [
						{
							label: "+",
							name: "plus",
							action: { command: "calcul", calcul: "+1" },
						},
						{
							label: ">",
							name: "plus50",
							action: { command: "calcul", calcul: "+50" },
						},
						{
							label: "<<",
							name: "sub100",
							action: { command: "calcul", calcul: "-100" },
						},
					],
				},
			],
		});

		const v1Report = await store.importJSON(legacyV1Json, "merge");
		expect(v1Report.imported).toBe(1);
		expect(v1Report.errors).toEqual([]);

		const imported = store.getById("compteur-emma");
		expect(imported).toBeDefined();
		expect(imported?.value).toBe(50.56);
		expect(imported?.suffix).toBe("€");
		expect(imported?.decimals).toBe(2);
		expect(imported?.actions).toHaveLength(3);
		expect(imported?.actions[1]).toMatchObject({ label: ">", expression: "+50" });

		// Round-trip export/import v2
		const exported = store.exportJSON();
		const { store: store2 } = createMemoryStore();
		await store2.load();
		const v2Report = await store2.importJSON(exported, "replace");
		expect(v2Report.imported).toBe(1);
		expect(store2.getById("compteur-emma")?.value).toBe(50.56);
	});

	it("creates and manipulates date counters with actions, setValue, and reset", async () => {
		const { store } = createMemoryStore();
		await store.load();

		const dc = await store.create({
			kind: "date",
			title: "Vacances d'été",
			dateValue: "2026-07-01",
			initialDate: "2026-07-01",
			startDate: "2026-01-01",
			maxDate: "2026-08-15",
			category: "Perso",
		});

		expect(dc.kind).toBe("date");
		expect(dc.dateValue).toBe("2026-07-01");

		await store.applyAction(dc.id, "+1sem");
		expect(store.getById(dc.id)?.dateValue).toBe("2026-07-08");

		// Clamped to maxDate
		await store.applyAction(dc.id, "+3m");
		expect(store.getById(dc.id)?.dateValue).toBe("2026-08-15");

		// Direct French date input
		await store.setValue(dc.id, "15/07/2026");
		expect(store.getById(dc.id)?.dateValue).toBe("2026-07-15");

		// Reset returns to initialDate
		await store.reset(dc.id);
		expect(store.getById(dc.id)?.dateValue).toBe("2026-07-01");
	});

	it("clears optional string fields (prefix, suffix, category, color) when updated with empty strings", async () => {
		const { store } = createMemoryStore();
		await store.load();

		const c = await store.create({
			title: "Badminton VS Maxence",
			value: 10,
			prefix: "Déf.",
			suffix: "pts",
			category: "Badminton",
			color: "#ef4444",
		});

		await store.update(c.id, {
			prefix: "",
			suffix: "Déf.",
			category: "",
			color: "",
			displayStyle: "progress",
		});

		const updated = store.getById(c.id);
		expect(updated?.prefix).toBeUndefined();
		expect(updated?.suffix).toBe("Déf.");
		expect(updated?.category).toBeUndefined();
		expect(updated?.color).toBeUndefined();
		expect(updated?.displayStyle).toBe("progress");
	});
});
