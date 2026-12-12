import { t } from "./i18n";

export interface CalendarDate {
	year: number;
	month: number; // 1..12
	day: number; // 1..31
}

export type DateUnit = "d" | "bd" | "w" | "m" | "y";

export type ParsedDateExpression =
	| { operator: "+" | "-"; amount: number; unit: DateUnit }
	| { operator: "=today" }
	| { operator: "=date"; date: string };

export interface DateDifference {
	totalDays: number; // signed: end - start
	absDays: number;
	sign: -1 | 0 | 1;
	weeks: number;
	remainingDaysAfterWeeks: number;
	businessDays: number; // weekdays Mon-Fri between start and end (excluding start, including end, abs)
	weekendDays: number;
	years: number;
	months: number;
	days: number;
}

export interface DateCalculationResult {
	date: string;
	error?: string;
}

const MS_PER_DAY = 86_400_000;

export function isLeapYear(year: number): boolean {
	return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
	switch (month) {
		case 2:
			return isLeapYear(year) ? 29 : 28;
		case 4:
		case 6:
		case 9:
		case 11:
			return 30;
		default:
			return 31;
	}
}

export function pad2(n: number): string {
	return String(n).padStart(2, "0");
}

export function toIsoDate(d: CalendarDate): string {
	const y = String(d.year).padStart(4, "0");
	return `${y}-${pad2(d.month)}-${pad2(d.day)}`;
}

export function getTodayIso(now: Date = new Date()): string {
	return toIsoDate({
		year: now.getFullYear(),
		month: now.getMonth() + 1,
		day: now.getDate(),
	});
}

/**
 * Parses "YYYY-MM-DD" or French "DD/MM/YYYY" into a validated CalendarDate.
 */
export function parseIsoDate(raw: string): CalendarDate | null {
	const trimmed = raw.trim();
	let year: number;
	let month: number;
	let day: number;

	const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
	if (isoMatch) {
		year = Number(isoMatch[1]);
		month = Number(isoMatch[2]);
		day = Number(isoMatch[3]);
	} else {
		const frMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
		if (!frMatch) return null;
		day = Number(frMatch[1]);
		month = Number(frMatch[2]);
		year = Number(frMatch[3]);
	}

	if (month < 1 || month > 12) return null;
	const maxDay = daysInMonth(year, month);
	if (day < 1 || day > maxDay) return null;

	return { year, month, day };
}

export function normalizeIsoDate(raw: string): string | null {
	const parsed = parseIsoDate(raw);
	return parsed ? toIsoDate(parsed) : null;
}

function toUtcMs(d: CalendarDate): number {
	return Date.UTC(d.year, d.month - 1, d.day);
}

function fromUtcMs(ms: number): CalendarDate {
	const dt = new Date(ms);
	return {
		year: dt.getUTCFullYear(),
		month: dt.getUTCMonth() + 1,
		day: dt.getUTCDate(),
	};
}

/**
 * Returns day of week: 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
 */
export function getDayOfWeek(d: CalendarDate): number {
	return new Date(toUtcMs(d)).getUTCDay();
}

export function isWeekend(d: CalendarDate): boolean {
	const dow = getDayOfWeek(d);
	return dow === 0 || dow === 6;
}

/**
 * Adds a signed number of calendar days without DST drift.
 */
export function addDays(iso: string, days: number): string {
	const d = parseIsoDate(iso);
	if (!d) return iso;
	const next = fromUtcMs(toUtcMs(d) + Math.trunc(days) * MS_PER_DAY);
	return toIsoDate(next);
}

/**
 * Adds a signed number of business days (Mon-Fri).
 */
export function addBusinessDays(iso: string, businessDays: number): string {
	const d = parseIsoDate(iso);
	if (!d) return iso;

	const count = Math.trunc(businessDays);
	if (count === 0) return toIsoDate(d);

	const step = count > 0 ? 1 : -1;
	let remaining = Math.abs(count);
	let currentMs = toUtcMs(d);

	while (remaining > 0) {
		currentMs += step * MS_PER_DAY;
		const dow = new Date(currentMs).getUTCDay();
		if (dow !== 0 && dow !== 6) {
			remaining--;
		}
	}

	return toIsoDate(fromUtcMs(currentMs));
}

/**
 * Adds signed calendar months, clamping end-of-month dates cleanly
 * (e.g. 2026-01-31 + 1 month -> 2026-02-28).
 */
export function addMonths(iso: string, deltaMonths: number): string {
	const d = parseIsoDate(iso);
	if (!d) return iso;

	const totalMonths = d.year * 12 + (d.month - 1) + Math.trunc(deltaMonths);
	const targetYear = Math.floor(totalMonths / 12);
	const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
	const clampedDay = Math.min(d.day, daysInMonth(targetYear, targetMonth));

	return toIsoDate({ year: targetYear, month: targetMonth, day: clampedDay });
}

export function addYears(iso: string, deltaYears: number): string {
	return addMonths(iso, Math.trunc(deltaYears) * 12);
}

/**
 * Adds a composite duration (years, months, weeks, days, businessDays) to a date.
 */
export function addDuration(
	iso: string,
	duration: {
		years?: number;
		months?: number;
		weeks?: number;
		days?: number;
		businessDays?: number;
	}
): string {
	let current = normalizeIsoDate(iso);
	if (!current) return iso;

	if (duration.years) current = addYears(current, duration.years);
	if (duration.months) current = addMonths(current, duration.months);
	if (duration.weeks) current = addDays(current, duration.weeks * 7);
	if (duration.days) current = addDays(current, duration.days);
	if (duration.businessDays) {
		current = addBusinessDays(current, duration.businessDays);
	}
	return current;
}

/**
 * Exact signed difference in calendar days: (endIso - startIso).
 */
export function diffInDays(startIso: string, endIso: string): number {
	const a = parseIsoDate(startIso);
	const b = parseIsoDate(endIso);
	if (!a || !b) return 0;
	return Math.round((toUtcMs(b) - toUtcMs(a)) / MS_PER_DAY);
}

/**
 * Computes the number of weekdays (Mon-Fri) in the half-open interval (earlier, later]
 * in O(1) time.
 */
function countBusinessDaysAbs(earlier: CalendarDate, later: CalendarDate): number {
	const totalDays = Math.round((toUtcMs(later) - toUtcMs(earlier)) / MS_PER_DAY);
	if (totalDays <= 0) return 0;

	const fullWeeks = Math.floor(totalDays / 7);
	const remainder = totalDays % 7;
	let business = fullWeeks * 5;

	const startDow = getDayOfWeek(earlier);
	for (let i = 1; i <= remainder; i++) {
		const dow = (startDow + i) % 7;
		if (dow !== 0 && dow !== 6) {
			business++;
		}
	}
	return business;
}

/**
 * Computes full difference details between two ISO dates (end - start).
 */
export function calculateDateDifference(
	startIso: string,
	endIso: string
): DateDifference | null {
	const a = parseIsoDate(startIso);
	const b = parseIsoDate(endIso);
	if (!a || !b) return null;

	const totalDays = Math.round((toUtcMs(b) - toUtcMs(a)) / MS_PER_DAY);
	const absDays = Math.abs(totalDays);
	const sign: -1 | 0 | 1 = totalDays > 0 ? 1 : totalDays < 0 ? -1 : 0;

	const earlier = totalDays >= 0 ? a : b;
	const later = totalDays >= 0 ? b : a;

	const businessDays = countBusinessDaysAbs(earlier, later);
	const weekendDays = absDays - businessDays;

	// Calendar breakdown (years, months, days) from earlier -> later
	let years = later.year - earlier.year;
	let months = later.month - earlier.month;
	let days = later.day - earlier.day;

	if (days < 0) {
		months -= 1;
		const prevMonth = later.month === 1 ? 12 : later.month - 1;
		const prevMonthYear = later.month === 1 ? later.year - 1 : later.year;
		const daysInPrev = daysInMonth(prevMonthYear, prevMonth);
		days += Math.max(daysInPrev, earlier.day > daysInPrev ? earlier.day : daysInPrev);
		// Recompute exact remainder from clamped month anchor
		const anchor = parseIsoDate(
			addMonths(toIsoDate(earlier), years * 12 + months)
		)!;
		days = Math.round((toUtcMs(later) - toUtcMs(anchor)) / MS_PER_DAY);
	}

	if (months < 0) {
		years -= 1;
		months += 12;
	}

	return {
		totalDays,
		absDays,
		sign,
		weeks: Math.floor(absDays / 7),
		remainingDaysAfterWeeks: absDays % 7,
		businessDays,
		weekendDays,
		years,
		months,
		days,
	};
}

/**
 * Returns ISO-8601 week number (1..53).
 */
export function getIsoWeekNumber(iso: string): number | null {
	const d = parseIsoDate(iso);
	if (!d) return null;

	const date = new Date(toUtcMs(d));
	const dayNum = date.getUTCDay() || 7;
	date.setUTCDate(date.getUTCDate() + 4 - dayNum);
	const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
	return Math.ceil(((date.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
}

/**
 * Parses safe date action expressions (NO eval / NO exec).
 * Supported formats:
 * - "+1j", "+7d", "-3j" (days)
 * - "+5jo", "-2bd" (business days)
 * - "+1s", "+2sem", "-1w" (weeks)
 * - "+1m", "-3mois" (months)
 * - "+1a", "+1an", "-2y" (years)
 * - "=today", "=aujourd'hui", "=aujourdhui", "=now"
 * - "=2026-12-25", "=25/12/2026"
 */
export function parseDateExpression(raw: string): ParsedDateExpression | null {
	const cleaned = raw.trim().toLowerCase().replace(/\s+/g, "");
	if (!cleaned) return null;

	if (
		cleaned === "=today" ||
		cleaned === "=now" ||
		cleaned === "=aujourd'hui" ||
		cleaned === "=aujourdhui" ||
		cleaned === "today" ||
		cleaned === "aujourd'hui"
	) {
		return { operator: "=today" };
	}

	if (cleaned.startsWith("=")) {
		const iso = normalizeIsoDate(cleaned.slice(1));
		if (!iso) return null;
		return { operator: "=date", date: iso };
	}

	const match = /^([+-])(\d+)(jo|bd|j|jours?|d|days?|sem|semaines?|s|w|weeks?|mois|m|months?|ans?|a|y|years?)$/.exec(
		cleaned
	);
	if (!match) return null;

	const operator = match[1] as "+" | "-";
	const amount = Number(match[2]);
	if (!Number.isFinite(amount)) return null;

	const rawUnit = match[3];
	let unit: DateUnit;
	if (rawUnit === "jo" || rawUnit === "bd") {
		unit = "bd";
	} else if (rawUnit.startsWith("j") || rawUnit.startsWith("d")) {
		unit = "d";
	} else if (rawUnit.startsWith("s") || rawUnit.startsWith("w")) {
		unit = "w";
	} else if (rawUnit.startsWith("m")) {
		unit = "m";
	} else {
		unit = "y";
	}

	return { operator, amount, unit };
}

export function isValidDateExpression(raw: string): boolean {
	return parseDateExpression(raw) !== null;
}

export function clampIsoDate(
	iso: string,
	minDate?: string | null,
	maxDate?: string | null
): string {
	let current = normalizeIsoDate(iso) ?? iso;
	if (minDate) {
		const minNorm = normalizeIsoDate(minDate);
		if (minNorm && diffInDays(minNorm, current) < 0) {
			current = minNorm;
		}
	}
	if (maxDate) {
		const maxNorm = normalizeIsoDate(maxDate);
		if (maxNorm && diffInDays(current, maxNorm) < 0) {
			current = maxNorm;
		}
	}
	return current;
}

/**
 * Applies a safe date expression to a date string (YYYY-MM-DD).
 */
export function applyDateExpression(
	currentIso: string,
	expression: string,
	bounds?: { minDate?: string | null; maxDate?: string | null },
	todayIso: string = getTodayIso()
): DateCalculationResult {
	const parsed = parseDateExpression(expression);
	if (!parsed) {
		return {
			date: currentIso,
			error: t("err.invalidDateExpr", { expr: expression }),
		};
	}

	let next: string;
	if (parsed.operator === "=today") {
		next = todayIso;
	} else if (parsed.operator === "=date") {
		next = parsed.date;
	} else {
		const signed = parsed.operator === "+" ? parsed.amount : -parsed.amount;
		switch (parsed.unit) {
			case "d":
				next = addDays(currentIso, signed);
				break;
			case "bd":
				next = addBusinessDays(currentIso, signed);
				break;
			case "w":
				next = addDays(currentIso, signed * 7);
				break;
			case "m":
				next = addMonths(currentIso, signed);
				break;
			case "y":
				next = addYears(currentIso, signed);
				break;
		}
	}

	return {
		date: clampIsoDate(next, bounds?.minDate, bounds?.maxDate),
	};
}

/**
 * Applies direct user input for a date counter (either YYYY-MM-DD, DD/MM/YYYY,
 * or a relative expression like "+14j", "+2m", "=aujourd'hui").
 */
export function applyDirectDateInput(
	currentIso: string,
	input: string,
	bounds?: { minDate?: string | null; maxDate?: string | null },
	todayIso: string = getTodayIso()
): DateCalculationResult {
	const trimmed = input.trim();
	if (!trimmed) {
		return { date: currentIso, error: t("err.emptyDateInput") };
	}

	const directIso = normalizeIsoDate(trimmed);
	if (directIso) {
		return {
			date: clampIsoDate(directIso, bounds?.minDate, bounds?.maxDate),
		};
	}

	return applyDateExpression(currentIso, trimmed, bounds, todayIso);
}

/**
 * Formats an ISO date in a human-readable localized form (e.g. "sam. 12 déc. 2026").
 */
export function formatHumanDate(
	iso: string,
	locale = "fr-FR",
	includeWeekday = false
): string {
	const d = parseIsoDate(iso);
	if (!d) return iso;

	const utcDate = new Date(toUtcMs(d));
	try {
		return new Intl.DateTimeFormat(locale || undefined, {
			weekday: includeWeekday ? "long" : undefined,
			day: "numeric",
			month: "short",
			year: "numeric",
			timeZone: "UTC",
		}).format(utcDate);
	} catch {
		return iso;
	}
}

/**
 * Formats the delta between today and targetIso for date counter display.
 */
export function formatDateDeltaLabel(
	targetIso: string,
	mode: "countdown" | "detailed" | "date" = "countdown",
	locale = "fr-FR",
	todayIso: string = getTodayIso()
): { primary: string; secondary: string } {
	const human = formatHumanDate(targetIso, locale, false);
	const diff = calculateDateDifference(todayIso, targetIso);
	if (!diff) {
		return { primary: targetIso, secondary: "" };
	}

	if (mode === "date") {
		const rel =
			diff.totalDays === 0
				? t("common.today")
				: diff.totalDays > 0
				? `${t("dateDelta.in", {
						value: `${diff.absDays} ${t("dateCalc.dayShort")}`,
				  })} (${t("dateDelta.countdownFuture", { count: diff.absDays })})`
				: `${t("dateDelta.ago", {
						value: `${diff.absDays} ${t("dateCalc.dayShort")}`,
				  })} (${t("dateDelta.countdownPast", { count: diff.absDays })})`;
		return { primary: human, secondary: rel };
	}

	if (diff.totalDays === 0) {
		return { primary: t("common.today"), secondary: human };
	}

	if (mode === "detailed") {
		const parts: string[] = [];
		if (diff.years > 0) {
			parts.push(
				`${diff.years} ${
					diff.years > 1 ? t("dateCalc.yearsUnit") : t("dateCalc.yearUnit")
				}`
			);
		}
		if (diff.months > 0) parts.push(`${diff.months} ${t("dateCalc.monthUnit")}`);
		if (diff.days > 0 || parts.length === 0) {
			parts.push(`${diff.days} ${t("dateCalc.dayShort")}`);
		}
		const joined = parts.join(" ");
		const primary =
			diff.totalDays > 0
				? t("dateDelta.in", { value: joined })
				: t("dateDelta.ago", { value: joined });
		return {
			primary,
			secondary: `${human} (${diff.absDays} ${t("dateCalc.dayShort")} · ${t(
				"dateDelta.businessShort",
				{ count: diff.businessDays }
			)})`,
		};
	}

	// Default "countdown" mode: J-14 / D-14
	const primary =
		diff.totalDays > 0
			? t("dateDelta.countdownFuture", { count: diff.absDays })
			: t("dateDelta.countdownPast", { count: diff.absDays });
	const secondary =
		diff.totalDays > 0
			? `${human} · ${t("dateDelta.inDaysShort", { count: diff.absDays })}`
			: `${human} · ${t("dateDelta.agoDaysShort", { count: diff.absDays })}`;

	return { primary, secondary };
}

/**
 * Calculates temporal progress between startIso and targetIso relative to todayIso.
 */
export function calculateDateProgress(
	startIso?: string | null,
	targetIso?: string | null,
	todayIso: string = getTodayIso()
): { percent: number; reached: boolean; elapsedDays: number; totalDays: number } | null {
	if (!startIso || !targetIso) return null;
	const totalDays = diffInDays(startIso, targetIso);
	if (totalDays <= 0) return null;

	const elapsedDays = diffInDays(startIso, todayIso);
	const rawPercent = (elapsedDays / totalDays) * 100;
	const percent = Math.max(0, Math.min(100, Math.round(rawPercent * 10) / 10));

	return {
		percent,
		reached: elapsedDays >= totalDays,
		elapsedDays: Math.max(0, elapsedDays),
		totalDays,
	};
}
