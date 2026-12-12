import { Notice } from "obsidian";
import { CounterStore } from "./store";
import { t } from "./i18n";

export function downloadCountersJSON(store: CounterStore): void {
	const json = store.exportJSON();
	const dateStamp = new Date().toISOString().slice(0, 10);
	const filename = `kompteur-export-${dateStamp}.json`;

	const blob = new Blob([json], { type: "application/json;charset=utf-8" });
	const url = URL.createObjectURL(blob);
	const link = document.createElement("a");
	link.href = url;
	link.download = filename;
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
	URL.revokeObjectURL(url);

	new Notice(t("io.exported", { filename }));
}

export function promptImportCountersJSON(
	store: CounterStore,
	mode: "merge" | "replace" = "merge"
): void {
	const input = document.createElement("input");
	input.type = "file";
	input.accept = ".json,application/json";

	input.addEventListener("change", () => {
		const file = input.files?.[0];
		if (!file) return;

		const reader = new FileReader();
		reader.onload = async () => {
			const content = typeof reader.result === "string" ? reader.result : "";
			const report = await store.importJSON(content, mode);

			if (report.errors.length > 0) {
				new Notice(t("io.importError", { error: report.errors[0] }));
				return;
			}

			const skippedPart =
				report.skipped > 0
					? t("io.skippedPart", { count: report.skipped })
					: "";
			new Notice(
				t("io.imported", { count: report.imported, skipped: skippedPart })
			);
		};
		reader.onerror = () => {
			new Notice(t("io.readError"));
		};
		reader.readAsText(file, "UTF-8");
	});

	input.click();
}
