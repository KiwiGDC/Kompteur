import { describe, expect, it } from "vitest";
import {
	buildCounterNoteFrontmatter,
	counterFromNoteFrontmatter,
	parseRegistryMarkdown,
	resolveEffectiveStorage,
	serializeRegistryMarkdown,
} from "../src/storageFormat";
import { Counter } from "../src/types";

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

describe("storage helpers", () => {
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

		// Falls back to global when note-property is missing path or property
		expect(
			resolveEffectiveStorage(
				{ storageMode: "note-property", linkedNotePath: "" },
				{ storageMode: "markdown-file" }
			)
		).toBe("markdown-file");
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

		// Preserves user-authored Markdown outside ```kompteur-data```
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

	it("round-trips dedicated counter note frontmatter cleanly", () => {
		const fm = buildCounterNoteFrontmatter(sampleCounter);
		expect(fm.kompteur).toBe(true);
		expect(fm.kompteur_id).toBe("badminton-vs-maxence");
		expect(fm.value).toBe(255);

		const restored = counterFromNoteFrontmatter(fm, "fallback");
		expect(restored).not.toBeNull();
		expect(restored?.id).toBe("badminton-vs-maxence");
		expect(restored?.value).toBe(255);
		expect(restored?.goal).toBe(300);
		expect(restored?.suffix).toBe("Déf.");
	});
});
