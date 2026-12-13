import { fr, TranslationDict, TranslationKey } from "./fr";
import { en } from "./en";

export type LanguageSetting = "auto" | "fr" | "en";
export type ResolvedLanguage = "fr" | "en";

const DICTS: Record<ResolvedLanguage, TranslationDict> = {
	fr,
	en,
};

let currentSetting: LanguageSetting = "auto";
let appLanguageDetector: (() => string | null | undefined) | null = null;

/**
 * Registers an environment-specific language detector (e.g. Obsidian's native
 * getLanguage() / moment.locale()) without touching browser localStorage.
 */
export function setLanguageDetector(
	detector: (() => string | null | undefined) | null
): void {
	appLanguageDetector = detector;
}

export function detectObsidianLanguage(): ResolvedLanguage {
	try {
		if (appLanguageDetector) {
			const detected = appLanguageDetector();
			if (detected && detected.trim()) {
				return detected.trim().toLowerCase().startsWith("fr") ? "fr" : "en";
			}
		}
		if (typeof navigator !== "undefined" && navigator.language) {
			return navigator.language.toLowerCase().startsWith("fr") ? "fr" : "en";
		}
	} catch {
		// Fallback cleanly to English
	}
	return "en";
}

export function setLanguage(lang: LanguageSetting): void {
	currentSetting = lang;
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
