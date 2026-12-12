import { CounterAction, CounterKind, DateDisplayMode, KompteurBlockConfig } from "./types";
import { createActionId, isValidExpression, parseLocaleNumber } from "./math";
import { isValidDateExpression, normalizeIsoDate } from "./dateMath";

function stripQuotes(val: string): string {
	const trimmed = val.trim();
	if (
		(trimmed.startsWith('"') && trimmed.endsWith('"')) ||
		(trimmed.startsWith("'") && trimmed.endsWith("'"))
	) {
		return trimmed.slice(1, -1);
	}
	return trimmed;
}

function parseBoolean(val: string): boolean | undefined {
	const lower = stripQuotes(val).toLowerCase();
	if (["true", "yes", "oui", "1"].includes(lower)) return true;
	if (["false", "no", "non", "0"].includes(lower)) return false;
	return undefined;
}

function parseList(val: string): string[] {
	const stripped = val.trim().replace(/^\[/, "").replace(/\]$/, "");
	return stripped
		.split(",")
		.map((item) => stripQuotes(item).replace(/^#/, ""))
		.filter((item) => item.length > 0);
}

/**
 * Parses inline action definitions such as:
 *   "-1, +1, +10"
 *   "Retirer:-1, Ajouter:+1, Double:*2"
 */
export function parseActionsSpec(
	rawItems: string[],
	kind: CounterKind = "number"
): CounterAction[] {
	const actions: CounterAction[] = [];
	rawItems.forEach((raw, idx) => {
		const cleaned = stripQuotes(raw).trim();
		if (!cleaned) return;

		let label: string;
		let expression: string;

		const colonIndex = cleaned.lastIndexOf(":");
		if (colonIndex > 0) {
			label = cleaned.slice(0, colonIndex).trim();
			expression = cleaned.slice(colonIndex + 1).trim();
		} else {
			label = cleaned;
			expression = cleaned;
		}

		const valid =
			kind === "date"
				? isValidDateExpression(expression)
				: isValidExpression(expression);

		if (valid) {
			const variant =
				expression.startsWith("+") || expression.startsWith("*")
					? "accent"
					: "default";
			actions.push({
				id: createActionId(label, idx),
				label,
				expression,
				variant,
			});
		}
	});
	return actions;
}

/**
 * Parses the body of a ```kompteur``` Markdown code block.
 * Supports simple key: value syntax as well as YAML-style bullet lists.
 */
export function parseKompteurBlock(source: string): KompteurBlockConfig {
	const config: KompteurBlockConfig = {};
	const lines = source.split(/\r?\n/);

	let currentListKey: "ids" | "tags" | "actions" | null = null;
	const collectedLists: Record<"ids" | "tags" | "actions", string[]> = {
		ids: [],
		tags: [],
		actions: [],
	};

	for (const rawLine of lines) {
		const line = rawLine.trim();
		if (!line || line.startsWith("#")) {
			continue;
		}

		// YAML list item under a previous key (e.g. "- item")
		if (line.startsWith("- ") && currentListKey) {
			const item = stripQuotes(line.slice(2));
			if (item) {
				collectedLists[currentListKey].push(item);
			}
			continue;
		}

		const sepIndex = line.indexOf(":");
		if (sepIndex === -1) {
			// Shorthand: a single bare token treated as counter id
			if (!config.id && !config.title && lines.filter((l) => l.trim() && !l.trim().startsWith("#")).length === 1) {
				config.id = stripQuotes(line);
			}
			currentListKey = null;
			continue;
		}

		const key = line.slice(0, sepIndex).trim().toLowerCase();
		const valueRaw = line.slice(sepIndex + 1).trim();
		currentListKey = null;

		if (key === "ids" || key === "tags" || key === "actions") {
			if (!valueRaw) {
				currentListKey = key;
			} else {
				collectedLists[key].push(...parseList(valueRaw));
			}
			continue;
		}

		const value = stripQuotes(valueRaw);

		switch (key) {
			case "id":
				if (value) config.id = value;
				break;
			case "title":
			case "titre":
			case "name":
			case "nom":
				if (value) config.title = value;
				break;
			case "category":
			case "categorie":
			case "catégorie":
			case "group":
			case "groupe":
				if (value) config.category = value;
				break;
			case "tag":
				if (value) config.tag = value.replace(/^#/, "");
				break;
			case "all":
			case "tous": {
				const b = parseBoolean(valueRaw);
				if (b !== undefined) config.all = b;
				break;
			}
			case "compact": {
				const b = parseBoolean(valueRaw);
				if (b !== undefined) config.compact = b;
				break;
			}
			case "readonly":
			case "lecture": {
				const b = parseBoolean(valueRaw);
				if (b !== undefined) config.readonly = b;
				break;
			}
			case "layout":
			case "affichage": {
				const lower = value.toLowerCase();
				if (lower === "grid" || lower === "grille") config.layout = "grid";
				else if (lower === "list" || lower === "liste") config.layout = "list";
				else if (
					lower === "progress" ||
					lower === "progressbar" ||
					lower === "progress-bar" ||
					lower === "barre"
				) {
					config.layout = "progress";
					config.displayStyle = "progress";
				}
				break;
			}
			case "progress":
			case "progressbar":
			case "progress-bar":
			case "progress_bar": {
				const b = parseBoolean(valueRaw);
				if (b === true) {
					config.displayStyle = "progress";
				}
				break;
			}
			case "showlabel":
			case "show-label":
			case "show_label":
			case "label": {
				const b = parseBoolean(valueRaw);
				if (b !== undefined) config.showLabel = b;
				break;
			}
			case "showgoal":
			case "show-goal":
			case "show_goal": {
				const b = parseBoolean(valueRaw);
				if (b !== undefined) config.showGoal = b;
				break;
			}
			case "showtags":
			case "show-tags":
			case "show_tags": {
				const b = parseBoolean(valueRaw);
				if (b !== undefined) config.showTags = b;
				break;
			}
			case "value":
			case "valeur": {
				const n = parseLocaleNumber(value);
				if (n !== null) config.value = n;
				break;
			}
			case "initial":
			case "initialvalue":
			case "initial_value": {
				const n = parseLocaleNumber(value);
				if (n !== null) config.initialValue = n;
				break;
			}
			case "prefix":
			case "prefixe":
			case "préfixe":
				config.prefix = value;
				break;
			case "suffix":
			case "suffixe":
			case "unit":
			case "unite":
			case "unité":
				config.suffix = value;
				break;
			case "decimals":
			case "decimales":
			case "décimales": {
				const n = parseLocaleNumber(value);
				if (n !== null && n >= 0) config.decimals = Math.floor(n);
				break;
			}
			case "min": {
				const n = parseLocaleNumber(value);
				if (n !== null) config.min = n;
				break;
			}
			case "max": {
				const n = parseLocaleNumber(value);
				if (n !== null) config.max = n;
				break;
			}
			case "goal":
			case "objectif":
			case "target": {
				const n = parseLocaleNumber(value);
				if (n !== null) config.goal = n;
				break;
			}
			case "kind":
			case "type": {
				const lower = value.toLowerCase();
				if (lower === "date") config.kind = "date";
				else if (lower === "number" || lower === "nombre") config.kind = "number";
				break;
			}
			case "date":
			case "datevalue":
			case "date_value": {
				const iso = normalizeIsoDate(value);
				if (iso) {
					config.dateValue = iso;
					config.kind = "date";
				}
				break;
			}
			case "startdate":
			case "start_date":
			case "debut":
			case "début": {
				const iso = normalizeIsoDate(value);
				if (iso) config.startDate = iso;
				break;
			}
			case "mindate":
			case "min_date": {
				const iso = normalizeIsoDate(value);
				if (iso) config.minDate = iso;
				break;
			}
			case "maxdate":
			case "max_date": {
				const iso = normalizeIsoDate(value);
				if (iso) config.maxDate = iso;
				break;
			}
			case "display":
			case "format":
			case "style":
			case "datedisplaymode": {
				const lower = value.toLowerCase();
				if (
					lower === "progress" ||
					lower === "progressbar" ||
					lower === "progress-bar" ||
					lower === "barre"
				) {
					config.displayStyle = "progress";
				} else if (lower === "card" || lower === "carte") {
					config.displayStyle = "card";
				} else if (lower === "compact") {
					config.displayStyle = "compact";
					config.compact = true;
				} else if (lower === "countdown" || lower === "decompte" || lower === "décompte") {
					config.dateDisplayMode = "countdown";
				} else if (lower === "detailed" || lower === "detail" || lower === "détail") {
					config.dateDisplayMode = "detailed";
				} else if (lower === "date") {
					config.dateDisplayMode = "date";
				}
				break;
			}
		}
	}

	if (collectedLists.ids.length > 0) {
		config.ids = collectedLists.ids;
	}
	if (collectedLists.tags.length > 0) {
		config.tags = collectedLists.tags;
	}
	if (collectedLists.actions.length > 0) {
		const parsedActions = parseActionsSpec(
			collectedLists.actions,
			config.kind ?? "number"
		);
		if (parsedActions.length > 0) {
			config.actions = parsedActions;
		}
	}

	return config;
}

/**
 * Generates a ready-to-paste ```kompteur``` Markdown code block.
 */
export function buildKompteurCodeBlock(options: {
	id?: string;
	category?: string;
	tag?: string;
	all?: boolean;
	compact?: boolean;
	displayStyle?: "card" | "compact" | "progress";
}): string {
	const lines: string[] = ["```kompteur"];
	if (options.id) lines.push(`id: ${options.id}`);
	if (options.category) lines.push(`category: ${options.category}`);
	if (options.tag) lines.push(`tag: ${options.tag}`);
	if (options.all) lines.push("all: true");
	if (options.displayStyle === "progress") {
		lines.push("display: progress");
	} else if (options.compact || options.displayStyle === "compact") {
		lines.push("compact: true");
	}
	lines.push("```");
	return lines.join("\n");
}
