import { describe, expect, it } from "vitest";
import { fr } from "../src/i18n/fr";
import { en } from "../src/i18n/en";
import {
	detectObsidianLanguage,
	getResolvedLanguage,
	setLanguage,
	t,
} from "../src/i18n";
import { formatDateDeltaLabel } from "../src/dateMath";

describe("i18n (fr / en)", () => {
	it("has exact key parity between fr and en dictionaries", () => {
		const frKeys = Object.keys(fr).sort();
		const enKeys = Object.keys(en).sort();
		expect(enKeys).toEqual(frKeys);
	});

	it("strictly falls back to English for unsupported Obsidian languages", () => {
		window.localStorage.setItem("language", "de");
		expect(detectObsidianLanguage()).toBe("en");

		window.localStorage.setItem("language", "es");
		expect(detectObsidianLanguage()).toBe("en");

		window.localStorage.setItem("language", "fr");
		expect(detectObsidianLanguage()).toBe("fr");

		window.localStorage.removeItem("language");
	});

	it("translates and interpolates placeholders in both French and English", () => {
		setLanguage("fr");
		expect(getResolvedLanguage()).toBe("fr");
		expect(t("card.goalLabel", { goal: "100 €" })).toBe("Objectif : 100 €");
		expect(
			formatDateDeltaLabel("2026-12-22", "countdown", "fr-FR", "2026-12-12")
				.primary
		).toBe("J-10");

		setLanguage("en");
		expect(getResolvedLanguage()).toBe("en");
		expect(t("card.goalLabel", { goal: "$100" })).toBe("Goal: $100");
		expect(
			formatDateDeltaLabel("2026-12-22", "countdown", "en-US", "2026-12-12")
				.primary
		).toBe("D-10");
		expect(
			formatDateDeltaLabel("2026-12-12", "countdown", "en-US", "2026-12-12")
				.primary
		).toBe("Today");

		setLanguage("auto");
	});
});
