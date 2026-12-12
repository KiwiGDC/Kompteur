import { LanguageSetting } from "./i18n";

export type ActionVariant = "default" | "accent" | "danger";

export type CounterKind = "number" | "date";

export type DateDisplayMode = "countdown" | "detailed" | "date";

export type CounterDisplayStyle = "card" | "compact" | "progress";

export type GlobalStorageMode = "data-json" | "markdown-file" | "markdown-folder";

export type CounterStorageMode =
	| "inherit"
	| "data-json"
	| "markdown-file"
	| "markdown-folder"
	| "note-property";

export interface CounterAction {
	id: string;
	label: string;
	expression: string;
	variant?: ActionVariant;
	color?: string;
}

export interface Counter {
	id: string;
	kind?: CounterKind;
	displayStyle?: CounterDisplayStyle;
	title: string;
	value: number;
	initialValue: number;
	// Date counter fields (when kind === "date")
	dateValue?: string;
	initialDate?: string;
	startDate?: string | null;
	minDate?: string | null;
	maxDate?: string | null;
	dateDisplayMode?: DateDisplayMode;
	// Numeric formatting & bounds
	prefix?: string;
	suffix?: string;
	decimals?: number | null;
	min?: number | null;
	max?: number | null;
	goal?: number | null;
	category?: string;
	tags: string[];
	actions: CounterAction[];
	color?: string;
	// Per-counter storage override
	storageMode?: CounterStorageMode;
	linkedNotePath?: string;
	linkedNoteProperty?: string;
	createdAt: string;
	updatedAt: string;
}

export interface CounterInput {
	id?: string;
	kind?: CounterKind;
	displayStyle?: CounterDisplayStyle;
	title: string;
	value?: number;
	initialValue?: number;
	dateValue?: string;
	initialDate?: string;
	startDate?: string | null;
	minDate?: string | null;
	maxDate?: string | null;
	dateDisplayMode?: DateDisplayMode;
	prefix?: string;
	suffix?: string;
	decimals?: number | null;
	min?: number | null;
	max?: number | null;
	goal?: number | null;
	category?: string;
	tags?: string[];
	actions?: CounterAction[];
	color?: string;
	storageMode?: CounterStorageMode;
	linkedNotePath?: string;
	linkedNoteProperty?: string;
}

export type DashboardLayout = "grid" | "compact" | "progress";

export type CounterSortBy =
	| "updated-desc"
	| "created-desc"
	| "title-asc"
	| "value-desc"
	| "value-asc"
	| "progress-desc";

export interface KompteurSettings {
	language: LanguageSetting;
	defaultActions: CounterAction[];
	defaultLayout: DashboardLayout;
	confirmBeforeDelete: boolean;
	confirmBeforeReset: boolean;
	numberLocale: string;
	showCreationDate: boolean;
	storageMode: GlobalStorageMode;
	markdownFilePath: string;
	markdownFolderPath: string;
}

export interface KompteurData {
	version: number;
	settings: KompteurSettings;
	counters: Counter[];
}

export interface KompteurBlockConfig {
	id?: string;
	ids?: string[];
	title?: string;
	category?: string;
	tag?: string;
	all?: boolean;
	compact?: boolean;
	layout?: "grid" | "list" | "progress";
	displayStyle?: CounterDisplayStyle;
	showLabel?: boolean;
	readonly?: boolean;
	showGoal?: boolean;
	showTags?: boolean;
	// Optional template defaults when creating a missing counter from a block
	kind?: CounterKind;
	value?: number;
	initialValue?: number;
	dateValue?: string;
	startDate?: string;
	minDate?: string;
	maxDate?: string;
	dateDisplayMode?: DateDisplayMode;
	prefix?: string;
	suffix?: string;
	decimals?: number;
	min?: number;
	max?: number;
	goal?: number;
	tags?: string[];
	actions?: CounterAction[];
}

export interface GoalProgress {
	percent: number;
	rawPercent: number;
	reached: boolean;
	remaining: number;
	base: number;
	goal: number;
}

export const CURRENT_DATA_VERSION = 2;

export const DEFAULT_ACTIONS: CounterAction[] = [
	{ id: "sub-1", label: "-1", expression: "-1", variant: "default" },
	{ id: "add-1", label: "+1", expression: "+1", variant: "accent" },
];

export const DEFAULT_DATE_ACTIONS: CounterAction[] = [
	{ id: "sub-1d", label: "-1j", expression: "-1j", variant: "default" },
	{ id: "add-1d", label: "+1j", expression: "+1j", variant: "accent" },
	{ id: "add-1w", label: "+1sem", expression: "+1sem", variant: "accent" },
	{ id: "set-today", label: "Auj.", expression: "=aujourd'hui", variant: "default" },
];

export const DEFAULT_SETTINGS: KompteurSettings = {
	language: "auto",
	defaultActions: DEFAULT_ACTIONS.map((a) => ({ ...a })),
	defaultLayout: "grid",
	confirmBeforeDelete: true,
	confirmBeforeReset: false,
	numberLocale: "",
	showCreationDate: false,
	storageMode: "data-json",
	markdownFilePath: "Kompteurs.md",
	markdownFolderPath: "Kompteurs",
};

export interface ColorPreset {
	nameKey:
		| "color.default"
		| "color.purple"
		| "color.blue"
		| "color.emerald"
		| "color.amber"
		| "color.coral"
		| "color.pink"
		| "color.cyan";
	value: string;
}

export const COUNTER_COLOR_PRESETS: ColorPreset[] = [
	{ nameKey: "color.default", value: "" },
	{ nameKey: "color.purple", value: "#8b5cf6" },
	{ nameKey: "color.blue", value: "#3b82f6" },
	{ nameKey: "color.emerald", value: "#10b981" },
	{ nameKey: "color.amber", value: "#f59e0b" },
	{ nameKey: "color.coral", value: "#ef4444" },
	{ nameKey: "color.pink", value: "#ec4899" },
	{ nameKey: "color.cyan", value: "#06b6d4" },
];
