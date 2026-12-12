import { fr, TranslationDict, TranslationKey } from "./fr";
import { en } from "./en";

export type LanguageSetting = "auto" | "fr" | "en";
export type ResolvedLanguage = "fr" | "en";

const DICTS: Record<ResolvedLanguage, TranslationDict> = {
	fr,
	en,
};

let currentSetting: LanguageSetting = "auto";

export function detectObsidianLanguage(): ResolvedLanguage {
	try {
		// Obsidian stores the user's chosen UI language in localStorage under "language".
		// If set to any unsupported language (e.g. "de", "es"), strictly fall back to English.
		if (typeof window !== "undefined" && window.localStorage) {
			const stored = window.localStorage.getItem("language");
			if (stored && stored.trim()) {
				return stored.trim().toLowerCase().startsWith("fr") ? "fr" : "en";
			}
		}
		if (typeof navigator !== "undefined" && navigator.language) {
			return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
		}
	} catch {
		// Fallback cleanly in Node / Vitest environments
	}
	return "en";
}

export function setLanguage(lang: LanguageSetting): void {
	currentSetting = lang;
}

export function getLanguageSetting(): LanguageSetting {
	return currentSetting;
}

export function getResolvedLanguage(): ResolvedLanguage {
	if (currentSetting === "fr" || currentSetting === "en") {
		return currentSetting;
	}
	return detectObsidianLanguage();
}

export function getDefaultNumberLocale(): string {
	return getResolvedLanguage() === "fr" ? "fr-FR" : "en-US";
}

export function t(
	key: TranslationKey,
	params?: Record<string, string | number>
): string {
	const lang = getResolvedLanguage();
	let text = DICTS[lang][key] ?? DICTS.en[key] ?? key;

	if (params) {
		for (const [k, v] of Object.entries(params)) {
			text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
		}
	}
	return text;
}

export type { TranslationKey };
