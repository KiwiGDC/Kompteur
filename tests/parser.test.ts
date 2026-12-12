import { describe, expect, it } from "vitest";
import { buildKompteurCodeBlock, parseKompteurBlock } from "../src/parser";

describe("kompteur block parser", () => {
	it("parses single counter configuration", () => {
		const cfg = parseKompteurBlock(`
# Commentaire ignoré
id: budget-mensuel
compact: true
readonly: false
showGoal: true
`);
		expect(cfg).toEqual({
			id: "budget-mensuel",
			compact: true,
			readonly: false,
			showGoal: true,
		});
	});

	it("supports shorthand single-line counter ID", () => {
		expect(parseKompteurBlock("hydratation")).toEqual({ id: "hydratation" });
	});

	it("parses French aliases and quick-create fields", () => {
		const cfg = parseKompteurBlock(`
titre: "Livres lus"
valeur: 3
suffixe: livres
objectif: 20
min: 0
categorie: Culture
tags: lecture, #2026
actions: -1, +1, Double:*2
`);
		expect(cfg.title).toBe("Livres lus");
		expect(cfg.value).toBe(3);
		expect(cfg.suffix).toBe("livres");
		expect(cfg.goal).toBe(20);
		expect(cfg.min).toBe(0);
		expect(cfg.category).toBe("Culture");
		expect(cfg.tags).toEqual(["lecture", "2026"]);
		expect(cfg.actions).toHaveLength(3);
		expect(cfg.actions?.[2]).toMatchObject({ label: "Double", expression: "*2" });
	});

	it("parses YAML-style bullet lists for ids and tags", () => {
		const cfg = parseKompteurBlock(`
ids:
  - eau
  - sport
layout: list
`);
		expect(cfg.ids).toEqual(["eau", "sport"]);
		expect(cfg.layout).toBe("list");
	});

	it("builds clean Markdown code blocks", () => {
		expect(buildKompteurCodeBlock({ id: "eau", compact: true })).toBe(
			"```kompteur\nid: eau\ncompact: true\n```"
		);
		expect(buildKompteurCodeBlock({ id: "eau", displayStyle: "progress" })).toBe(
			"```kompteur\nid: eau\ndisplay: progress\n```"
		);
		expect(buildKompteurCodeBlock({ category: "Finances" })).toBe(
			"```kompteur\ncategory: Finances\n```"
		);
	});

	it("parses pure progress bar block options", () => {
		const cfg = parseKompteurBlock(`
id: lecture-annuelle
display: progress
showLabel: false
`);
		expect(cfg.id).toBe("lecture-annuelle");
		expect(cfg.displayStyle).toBe("progress");
		expect(cfg.showLabel).toBe(false);

		expect(parseKompteurBlock("id: eau\nprogress: true").displayStyle).toBe(
			"progress"
		);
	});
});
