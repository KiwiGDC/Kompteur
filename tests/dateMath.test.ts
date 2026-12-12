import { describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import {
	addBusinessDays,
	addDays,
	addDuration,
	addMonths,
	addYears,
	applyDateExpression,
	applyDirectDateInput,
	calculateDateDifference,
	calculateDateProgress,
	diffInDays,
	formatDateDeltaLabel,
	getIsoWeekNumber,
	isValidDateExpression,
	normalizeIsoDate,
	parseDateExpression,
} from "../src/dateMath";

describe("dateMath engine (no eval)", () => {
	it("parses and normalizes ISO and French DD/MM/YYYY dates", () => {
		expect(normalizeIsoDate("2026-12-12")).toBe("2026-12-12");
		expect(normalizeIsoDate("25/12/2026")).toBe("2026-12-25");
		expect(normalizeIsoDate("2024-02-29")).toBe("2024-02-29"); // leap year
		expect(normalizeIsoDate("2026-02-29")).toBeNull(); // non-leap year
		expect(normalizeIsoDate("2026-13-01")).toBeNull();
	});

	it("adds days, months (with end-of-month clamping), years, and business days", () => {
		expect(addDays("2026-03-28", 3)).toBe("2026-03-31"); // crosses EU DST cleanly
		expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
		expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
		expect(addYears("2024-02-29", 1)).toBe("2025-02-28");

		// 2026-12-11 is Friday -> +1 business day = Monday 2026-12-14
		expect(addBusinessDays("2026-12-11", 1)).toBe("2026-12-14");
		expect(addBusinessDays("2026-12-14", -1)).toBe("2026-12-11");

		expect(
			addDuration("2026-01-01", { years: 1, months: 2, weeks: 1, days: 3 })
		).toBe("2027-03-11");
	});

	it("calculates exact date differences including business days and calendar breakdown", () => {
		expect(diffInDays("2026-01-01", "2026-01-15")).toBe(14);
		expect(diffInDays("2026-01-15", "2026-01-01")).toBe(-14);

		// Mon 2026-12-07 to Mon 2026-12-14 = 7 days, 5 business days, 2 weekend days
		const weekDiff = calculateDateDifference("2026-12-07", "2026-12-14");
		expect(weekDiff).toMatchObject({
			totalDays: 7,
			absDays: 7,
			sign: 1,
			weeks: 1,
			remainingDaysAfterWeeks: 0,
			businessDays: 5,
			weekendDays: 2,
			years: 0,
			months: 0,
			days: 7,
		});

		const multiDiff = calculateDateDifference("2025-03-15", "2026-05-20");
		expect(multiDiff).toMatchObject({
			years: 1,
			months: 2,
			days: 5,
		});
	});

	it("computes ISO week numbers accurately", () => {
		expect(getIsoWeekNumber("2026-01-01")).toBe(1);
		expect(getIsoWeekNumber("2026-12-31")).toBe(53);
	});

	it("parses and applies safe date expressions with bounds clamping", () => {
		expect(parseDateExpression("+7j")).toEqual({
			operator: "+",
			amount: 7,
			unit: "d",
		});
		expect(parseDateExpression("+5jo")).toEqual({
			operator: "+",
			amount: 5,
			unit: "bd",
		});
		expect(parseDateExpression("-2sem")).toEqual({
			operator: "-",
			amount: 2,
			unit: "w",
		});
		expect(parseDateExpression("+1mois")).toEqual({
			operator: "+",
			amount: 1,
			unit: "m",
		});
		expect(parseDateExpression("=aujourd'hui")).toEqual({ operator: "=today" });
		expect(isValidDateExpression("eval('bad')")).toBe(false);

		expect(
			applyDateExpression("2026-12-12", "+10j", { maxDate: "2026-12-20" }).date
		).toBe("2026-12-20");
		expect(
			applyDateExpression("2026-12-12", "=today", undefined, "2026-12-15").date
		).toBe("2026-12-15");

		expect(applyDirectDateInput("2026-12-12", "25/12/2026").date).toBe("2026-12-25");
		expect(applyDirectDateInput("2026-12-12", "+2j").date).toBe("2026-12-14");
	});

	it("formats delta labels and temporal progress", () => {
		setLanguage("fr");
		expect(
			formatDateDeltaLabel("2026-12-22", "countdown", "fr-FR", "2026-12-12").primary
		).toBe("J-10");
		expect(
			formatDateDeltaLabel("2026-12-07", "countdown", "fr-FR", "2026-12-12").primary
		).toBe("J+5");
		expect(
			formatDateDeltaLabel("2026-12-12", "countdown", "fr-FR", "2026-12-12").primary
		).toBe("Aujourd'hui");
		setLanguage("auto");

		expect(
			calculateDateProgress("2026-12-01", "2026-12-21", "2026-12-11")
		).toMatchObject({
			percent: 50,
			reached: false,
			elapsedDays: 10,
			totalDays: 20,
		});
	});
});
