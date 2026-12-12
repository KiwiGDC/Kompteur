import { describe, expect, it } from "vitest";
import {
	applyDirectInput,
	applyExpression,
	calculateGoalProgress,
	clampValue,
	formatCounterValue,
	getContrastTextColor,
	isValidExpression,
	isValidHexColor,
	normalizeNumber,
	parseExpression,
	slugifyId,
} from "../src/math";

describe("math engine", () => {
	it("normalizes floating-point noise and -0", () => {
		expect(normalizeNumber(0.1 + 0.2)).toBe(0.3);
		expect(normalizeNumber(-0)).toBe(0);
	});

	it("parses arithmetic, assignment, and percentage expressions", () => {
		expect(parseExpression("+1")).toEqual({ operator: "+", operand: 1 });
		expect(parseExpression("-2,5")).toEqual({ operator: "-", operand: 2.5 });
		expect(parseExpression("*2")).toEqual({ operator: "*", operand: 2 });
		expect(parseExpression("x3")).toEqual({ operator: "*", operand: 3 });
		expect(parseExpression("/4")).toEqual({ operator: "/", operand: 4 });
		expect(parseExpression("=100")).toEqual({ operator: "=", operand: 100 });
		expect(parseExpression("+15%")).toEqual({ operator: "+%", operand: 15 });
		expect(parseExpression("-20%")).toEqual({ operator: "-%", operand: 20 });
		expect(parseExpression("alert(1)")).toBeNull();
	});

	it("validates expressions and rejects division by zero", () => {
		expect(isValidExpression("+10")).toBe(true);
		expect(isValidExpression("/0")).toBe(false);
		expect(isValidExpression("invalid")).toBe(false);
	});

	it("applies expressions safely with bounds clamping", () => {
		expect(applyExpression(10, "+5").value).toBe(15);
		expect(applyExpression(0.1, "+0.2").value).toBe(0.3);
		expect(applyExpression(50, "*2", { max: 80 }).value).toBe(80);
		expect(applyExpression(5, "-20", { min: 0 }).value).toBe(0);
		expect(applyExpression(100, "+10%").value).toBe(110);
		expect(applyExpression(100, "-25%").value).toBe(75);
		expect(applyExpression(42, "=0").value).toBe(0);

		const divZero = applyExpression(10, "/0");
		expect(divZero.error).toBeDefined();
		expect(divZero.value).toBe(10);
	});

	it("handles direct user input (numbers and relative ops)", () => {
		expect(applyDirectInput(10, "42").value).toBe(42);
		expect(applyDirectInput(10, "12,50").value).toBe(12.5);
		expect(applyDirectInput(10, "-5").value).toBe(-5);
		expect(applyDirectInput(10, "+5").value).toBe(15);
		expect(applyDirectInput(10, "*3").value).toBe(30);
		expect(applyDirectInput(100, "-10%").value).toBe(90);
		expect(applyDirectInput(10, "500", { max: 100 }).value).toBe(100);
	});

	it("clamps values properly", () => {
		expect(clampValue(-5, 0, 10)).toBe(0);
		expect(clampValue(25, 0, 10)).toBe(10);
		expect(clampValue(5, 0, 10)).toBe(5);
	});

	it("calculates goal progress accurately", () => {
		expect(calculateGoalProgress(50, 100)).toMatchObject({
			percent: 50,
			reached: false,
			remaining: 50,
		});
		expect(calculateGoalProgress(120, 100)).toMatchObject({
			percent: 100,
			reached: true,
			remaining: 0,
		});
		expect(calculateGoalProgress(15, 20, 10)).toMatchObject({
			percent: 50,
			reached: false,
			remaining: 5,
		});
		expect(calculateGoalProgress(10, null)).toBeNull();
	});

	it("formats values with prefix, suffix, and decimals", () => {
		const formatted = formatCounterValue(56, {
			suffix: "€",
			decimals: 2,
			locale: "en-US",
		});
		expect(formatted).toBe("56.00 €");

		const prefixed = formatCounterValue(1200, {
			prefix: "$",
			decimals: 0,
			locale: "en-US",
		});
		expect(prefixed).toBe("$1,200");
	});

	it("slugifies French titles into clean IDs", () => {
		expect(slugifyId("Budget Vacances Été 2026!")).toBe("budget-vacances-ete-2026");
		expect(slugifyId("   ")).toBe("compteur");
	});

	it("validates hex colors and picks readable contrast text colors", () => {
		expect(isValidHexColor("#8b5cf6")).toBe(true);
		expect(isValidHexColor("#FFF")).toBe(false);
		expect(isValidHexColor("red")).toBe(false);
		expect(getContrastTextColor("#fde047")).toBe("#111111"); // light yellow -> dark text
		expect(getContrastTextColor("#1e3a8a")).toBe("#ffffff"); // dark blue -> white text
	});
});
