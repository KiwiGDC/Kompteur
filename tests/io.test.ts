import { beforeEach, describe, expect, it, vi } from "vitest";
import { downloadCountersJSON, promptImportCountersJSON } from "../src/io";
import { CounterStore } from "../src/store";
import { notices } from "./__mocks__/obsidian";
import { setLanguage } from "../src/i18n";

async function createMemoryStore() {
	let persisted: unknown;
	const store = new CounterStore(
		async () => persisted,
		async (data) => {
			persisted = JSON.parse(JSON.stringify(data));
		}
	);
	await store.load();
	return store;
}

describe("io helpers (export / import JSON)", () => {
	beforeEach(() => {
		notices.length = 0;
		setLanguage("en");
	});

	it("exports counters as a downloadable JSON file", async () => {
		const store = await createMemoryStore();
		await store.create({ title: "Points", value: 42 });

		const createUrlSpy = vi
			.spyOn(URL, "createObjectURL")
			.mockReturnValue("blob:mock-url");
		const revokeUrlSpy = vi
			.spyOn(URL, "revokeObjectURL")
			.mockImplementation(() => {});

		downloadCountersJSON(store);

		expect(createUrlSpy).toHaveBeenCalledTimes(1);
		expect(revokeUrlSpy).toHaveBeenCalledWith("blob:mock-url");
		expect(notices[notices.length - 1]).toContain("Export downloaded");

		createUrlSpy.mockRestore();
		revokeUrlSpy.mockRestore();
	});

	it("imports valid JSON and reports invalid JSON cleanly", async () => {
		const store = await createMemoryStore();

		let capturedInput: HTMLInputElement | null = null;
		const origCreateEl = document.createElement.bind(document);
		const spy = vi.spyOn(document, "createElement").mockImplementation(((
			tag: string
		) => {
			const el = origCreateEl(tag);
			if (tag === "input") {
				capturedInput = el as HTMLInputElement;
				vi.spyOn(capturedInput, "click").mockImplementation(() => {});
			}
			return el;
		}) as typeof document.createElement);

		// 1. Valid import
		promptImportCountersJSON(store, "merge");
		expect(capturedInput).not.toBeNull();
		const validFile = new File(
			[JSON.stringify({ counters: [{ title: "Imported", value: 7 }] })],
			"backup.json",
			{ type: "application/json" }
		);
		Object.defineProperty(capturedInput!, "files", {
			value: [validFile],
			configurable: true,
		});
		capturedInput!.dispatchEvent(new Event("change"));
		await new Promise((r) => setTimeout(r, 30));
		expect(store.getByTitle("Imported")?.value).toBe(7);
		expect(notices.some((n) => n.includes("1 counter(s) imported"))).toBe(true);

		// 2. Invalid JSON import
		promptImportCountersJSON(store, "merge");
		const badFile = new File(["{not-json"], "bad.json", {
			type: "application/json",
		});
		Object.defineProperty(capturedInput!, "files", {
			value: [badFile],
			configurable: true,
		});
		capturedInput!.dispatchEvent(new Event("change"));
		await new Promise((r) => setTimeout(r, 30));
		expect(notices.some((n) => n.includes("Import error"))).toBe(true);

		spy.mockRestore();
	});
});
