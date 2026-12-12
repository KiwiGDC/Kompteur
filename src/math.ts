import { GoalProgress } from "./types";
import { t } from "./i18n";

export interface NumericBounds {
	min?: number | null;
	max?: number | null;
}

export interface CalculationResult {
	value: number;
	error?: string;
}

export type ExpressionOperator = "+" | "-" | "*" | "/" | "=" | "+%" | "-%";

export interface ParsedExpression {
	operator: ExpressionOperator;
	operand: number;
}

/**
 * Eliminates floating-point precision artifacts (e.g. 0.1 + 0.2 -> 0.3)
 * and normalizes -0 to 0.
 */
export function normalizeNumber(value: number): number {
	if (!Number.isFinite(value)) {
		return 0;
	}
	const rounded = Math.round(value * 1e10) / 1e10;
	return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Clamps a numeric value to optional min/max bounds.
 */
export function clampValue(
	value: number,
	min?: number | null,
	max?: number | null
): number {
	let result = normalizeNumber(value);
	if (min !== null && min !== undefined && Number.isFinite(min)) {
		result = Math.max(min, result);
	}
	if (max !== null && max !== undefined && Number.isFinite(max)) {
		result = Math.min(max, result);
	}
	return normalizeNumber(result);
}

/**
 * Parses a decimal string accepting both "." and "," decimal separators.
 */
export function parseLocaleNumber(raw: string): number | null {
	const cleaned = raw.trim().replace(/\s+/g, "").replace(",", ".");
	if (cleaned === "" || cleaned === "+" || cleaned === "-" || cleaned === ".") {
		return null;
	}
	const num = Number(cleaned);
	return Number.isFinite(num) ? num : null;
}

/**
 * Parses a safe counter action expression without eval().
 * Supported formats:
 * - "+1", "+0.5", "+10,5"
 * - "-1", "-50"
 * - "*2", "x2", "×2", "*1.5"
 * - "/2", "÷2"
 * - "=0", "=100", "=-5"
 * - "+10%", "-25%"
 */
export function parseExpression(raw: string): ParsedExpression | null {
	const trimmed = raw.trim().replace(/\s+/g, "");
	if (!trimmed) {
		return null;
	}

	// Percentage expressions: +10% or -25%
	const percentMatch = /^([+-])(\d+(?:[.,]\d+)?)%$/.exec(trimmed);
	if (percentMatch) {
		const sign = percentMatch[1];
		const operand = parseLocaleNumber(percentMatch[2]);
		if (operand === null) return null;
		return {
			operator: sign === "+" ? "+%" : "-%",
			operand,
		};
	}

	// Assignment expression: =100 or =-5
	if (trimmed.startsWith("=")) {
		const operand = parseLocaleNumber(trimmed.slice(1));
		if (operand === null) return null;
		return { operator: "=", operand };
	}

	// Standard arithmetic prefix operators
	const first = trimmed[0];
	const rest = trimmed.slice(1);
	if (!rest) {
		return null;
	}

	let operator: ExpressionOperator | null = null;
	if (first === "+") operator = "+";
	else if (first === "-") operator = "-";
	else if (first === "*" || first === "x" || first === "X" || first === "×") operator = "*";
	else if (first === "/" || first === "÷") operator = "/";

	if (!operator) {
		return null;
	}

	const operand = parseLocaleNumber(rest);
	if (operand === null) {
		return null;
	}

	return { operator, operand };
}

export function isValidExpression(raw: string): boolean {
	const parsed = parseExpression(raw);
	if (!parsed) return false;
	if (parsed.operator === "/" && parsed.operand === 0) return false;
	return true;
}

/**
 * Applies a counter action expression to the current value safely.
 */
export function applyExpression(
	currentValue: number,
	expression: string,
	bounds?: NumericBounds
): CalculationResult {
	const parsed = parseExpression(expression);
	if (!parsed) {
		return {
			value: currentValue,
			error: t("err.invalidExpr", { expr: expression }),
		};
	}

	let next: number;
	switch (parsed.operator) {
		case "+":
			next = currentValue + parsed.operand;
			break;
		case "-":
			next = currentValue - parsed.operand;
			break;
		case "*":
			next = currentValue * parsed.operand;
			break;
		case "/":
			if (parsed.operand === 0) {
				return { value: currentValue, error: t("err.divZero") };
			}
			next = currentValue / parsed.operand;
			break;
		case "=":
			next = parsed.operand;
			break;
		case "+%":
			next = currentValue * (1 + parsed.operand / 100);
			break;
		case "-%":
			next = currentValue * (1 - parsed.operand / 100);
			break;
	}

	if (!Number.isFinite(next)) {
		return { value: currentValue, error: t("err.overflow") };
	}

	return {
		value: clampValue(next, bounds?.min, bounds?.max),
	};
}

/**
 * Applies direct user input from the "Set value" modal.
 * Accepts either a plain number ("42", "-3.5", "12,50") to set directly,
 * or a relative expression ("+10", "*2", "+15%") to modify the current value.
 */
export function applyDirectInput(
	currentValue: number,
	input: string,
	bounds?: NumericBounds
): CalculationResult {
	const trimmed = input.trim();
	if (!trimmed) {
		return { value: currentValue, error: t("err.emptyValue") };
	}

	// Explicit operator expression (excluding negative plain numbers like "-5" -> wait:
	// in direct input, "-5" should set to -5, whereas "+5", "*2", "/2", "=5", "+10%" are operations!)
	const first = trimmed[0];
	const isRelativeOp =
		first === "+" ||
		first === "*" ||
		first === "x" ||
		first === "X" ||
		first === "×" ||
		first === "/" ||
		first === "÷" ||
		first === "=" ||
		trimmed.endsWith("%");

	if (isRelativeOp) {
		return applyExpression(currentValue, trimmed, bounds);
	}

	const direct = parseLocaleNumber(trimmed);
	if (direct === null) {
		return {
			value: currentValue,
			error: t("err.invalidDirectValue", { input: trimmed }),
		};
	}

	return {
		value: clampValue(direct, bounds?.min, bounds?.max),
	};
}

/**
 * Calculates progress towards a goal value.
 */
export function calculateGoalProgress(
	value: number,
	goal?: number | null,
	min?: number | null
): GoalProgress | null {
	if (goal === null || goal === undefined || !Number.isFinite(goal)) {
		return null;
	}

	const base =
		min !== null && min !== undefined && Number.isFinite(min) && min < goal
			? min
			: 0;
	const span = goal - base;

	if (span === 0) {
		const reached = value >= goal;
		return {
			percent: reached ? 100 : 0,
			rawPercent: reached ? 100 : 0,
			reached,
			remaining: reached ? 0 : normalizeNumber(goal - value),
			base,
			goal,
		};
	}

	const rawPercent = ((value - base) / span) * 100;
	const percent = Math.max(0, Math.min(100, Math.round(rawPercent * 10) / 10));
	const reached = span > 0 ? value >= goal : value <= goal;
	const remaining = reached ? 0 : normalizeNumber(Math.abs(goal - value));

	return {
		percent,
		rawPercent: Math.round(rawPercent * 10) / 10,
		reached,
		remaining,
		base,
		goal,
	};
}

/**
 * Formats a number with optional prefix, suffix, decimals, and locale.
 */
export function formatNumber(
	value: number,
	decimals?: number | null,
	locale = "fr-FR"
): string {
	const clean = normalizeNumber(value);
	const options: Intl.NumberFormatOptions =
		decimals !== null && decimals !== undefined && decimals >= 0
			? {
					minimumFractionDigits: Math.min(decimals, 10),
					maximumFractionDigits: Math.min(decimals, 10),
			  }
			: {
					maximumFractionDigits: 4,
			  };

	try {
		return new Intl.NumberFormat(locale || undefined, options).format(clean);
	} catch {
		return decimals !== null && decimals !== undefined
			? clean.toFixed(Math.min(Math.max(decimals, 0), 10))
			: String(clean);
	}
}

export function formatCounterValue(
	value: number,
	options?: {
		prefix?: string;
		suffix?: string;
		decimals?: number | null;
		locale?: string;
	}
): string {
	const numStr = formatNumber(value, options?.decimals, options?.locale);
	const prefix = options?.prefix ? options.prefix : "";
	const suffix = options?.suffix ? ` ${options.suffix}` : "";
	return `${prefix}${numStr}${suffix}`.trim();
}

/**
 * Generates a URL/Markdown-friendly slug ID from a counter title.
 */
export function slugifyId(text: string): string {
	const normalized = text
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");

	return normalized || "compteur";
}

/**
 * Generates a short unique ID for action buttons.
 */
export function createActionId(label: string, index: number): string {
	const slug = slugifyId(label);
	return `${slug}-${index}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Validates a 6-digit hex color string (#rrggbb).
 */
export function isValidHexColor(raw?: string): boolean {
	if (!raw) return false;
	return /^#[0-9a-fA-F]{6}$/.test(raw.trim());
}

/**
 * Picks a readable foreground text color (#ffffff or #111111) for a given hex background.
 */
export function getContrastTextColor(hex: string): "#ffffff" | "#111111" {
	const cleaned = hex.trim();
	if (!isValidHexColor(cleaned)) return "#ffffff";
	const r = parseInt(cleaned.slice(1, 3), 16);
	const g = parseInt(cleaned.slice(3, 5), 16);
	const b = parseInt(cleaned.slice(5, 7), 16);
	const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
	return luminance > 0.62 ? "#111111" : "#ffffff";
}
