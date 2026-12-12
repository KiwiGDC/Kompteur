import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import KompteurPlugin from "../main";
import { DashboardLayout, GlobalStorageMode } from "../types";
import { parseActionsSpec } from "../parser";
import { downloadCountersJSON, promptImportCountersJSON } from "../io";
import { LanguageSetting, t } from "../i18n";

export class KompteurSettingTab extends PluginSettingTab {
	constructor(app: App, private readonly plugin: KompteurPlugin) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		const store = this.plugin.store;
		const settings = store.getSettings();

		containerEl.createEl("h2", { text: t("settings.title") });

		// --- Language ---
		new Setting(containerEl)
			.setName(t("settings.language"))
			.setDesc(t("settings.languageDesc"))
			.addDropdown((dropdown) =>
				dropdown
					.addOption("auto", t("settings.languageAuto"))
					.addOption("fr", "Français")
					.addOption("en", "English")
					.setValue(settings.language ?? "auto")
					.onChange(async (val) => {
						await store.updateSettings({
							language: val as LanguageSetting,
						});
						this.display();
					})
			);

		// --- Display & Defaults ---
		new Setting(containerEl)
			.setName(t("settings.defaultLayout"))
			.setDesc(t("settings.defaultLayoutDesc"))
			.addDropdown((dropdown) =>
				dropdown
					.addOption("grid", t("settings.layoutGrid"))
					.addOption("compact", t("settings.layoutCompact"))
					.addOption("progress", t("settings.layoutProgress"))
					.setValue(settings.defaultLayout)
					.onChange(async (val) => {
						await store.updateSettings({
							defaultLayout: val as DashboardLayout,
						});
					})
			);

		new Setting(containerEl)
			.setName(t("settings.defaultActions"))
			.setDesc(t("settings.defaultActionsDesc"))
			.addText((text) => {
				const currentStr = settings.defaultActions
					.map((a) =>
						a.label === a.expression
							? a.expression
							: `${a.label}:${a.expression}`
					)
					.join(", ");
				text.setPlaceholder("-1, +1").setValue(currentStr);
				text.inputEl.addEventListener("blur", async () => {
					const parts = text.getValue().split(",");
					const parsed = parseActionsSpec(parts);
					if (parsed.length === 0) {
						new Notice(t("settings.defaultActionsInvalid"));
						return;
					}
					await store.updateSettings({ defaultActions: parsed });
					new Notice(t("settings.defaultActionsSaved"));
				});
			});

		new Setting(containerEl)
			.setName(t("settings.numberLocale"))
			.setDesc(t("settings.numberLocaleDesc"))
			.addText((text) =>
				text
					.setPlaceholder("fr-FR / en-US")
					.setValue(settings.numberLocale)
					.onChange(async (val) => {
						await store.updateSettings({ numberLocale: val.trim() });
					})
			);

		new Setting(containerEl)
			.setName(t("settings.confirmDelete"))
			.setDesc(t("settings.confirmDeleteDesc"))
			.addToggle((toggle) =>
				toggle
					.setValue(settings.confirmBeforeDelete)
					.onChange(async (val) => {
						await store.updateSettings({ confirmBeforeDelete: val });
					})
			);

		new Setting(containerEl)
			.setName(t("settings.confirmReset"))
			.setDesc(t("settings.confirmResetDesc"))
			.addToggle((toggle) =>
				toggle
					.setValue(settings.confirmBeforeReset)
					.onChange(async (val) => {
						await store.updateSettings({ confirmBeforeReset: val });
					})
			);

		new Setting(containerEl)
			.setName(t("settings.showDate"))
			.setDesc(t("settings.showDateDesc"))
			.addToggle((toggle) =>
				toggle
					.setValue(settings.showCreationDate)
					.onChange(async (val) => {
						await store.updateSettings({ showCreationDate: val });
					})
			);

		// --- Storage & Markdown Sync ---
		containerEl.createEl("h3", { text: t("settings.storageHeading") });

		new Setting(containerEl)
			.setName(t("settings.storageMode"))
			.setDesc(t("settings.storageModeDesc"))
			.addDropdown((dropdown) =>
				dropdown
					.addOption("data-json", t("settings.storageModeJson"))
					.addOption("markdown-file", t("settings.storageModeFile"))
					.addOption("markdown-folder", t("settings.storageModeFolder"))
					.setValue(settings.storageMode ?? "data-json")
					.onChange(async (val) => {
						await store.updateSettings({
							storageMode: val as GlobalStorageMode,
						});
						this.display();
					})
			);

		new Setting(containerEl)
			.setName(t("settings.mdFilePath"))
			.setDesc(t("settings.mdFilePathDesc"))
			.addText((text) =>
				text
					.setPlaceholder("Kompteurs.md")
					.setValue(settings.markdownFilePath || "Kompteurs.md")
					.onChange(async (val) => {
						await store.updateSettings({
							markdownFilePath: val.trim() || "Kompteurs.md",
						});
					})
			);

		new Setting(containerEl)
			.setName(t("settings.mdFolderPath"))
			.setDesc(t("settings.mdFolderPathDesc"))
			.addText((text) =>
				text
					.setPlaceholder("Kompteurs")
					.setValue(settings.markdownFolderPath || "Kompteurs")
					.onChange(async (val) => {
						await store.updateSettings({
							markdownFolderPath: val.trim() || "Kompteurs",
						});
					})
			);

		new Setting(containerEl)
			.setName(t("settings.syncNow"))
			.setDesc(t("settings.syncNowDesc"))
			.addButton((btn) =>
				btn
					.setButtonText(t("settings.syncNowBtn"))
					.setCta()
					.onClick(async () => {
						await this.plugin.storage.syncAllToVault();
						new Notice(
							t("settings.syncDone", { count: store.getAll().length })
						);
					})
			);

		// --- Data & Import / Export ---
		containerEl.createEl("h3", { text: t("settings.dataHeading") });

		const total = store.getAll().length;
		const categoriesCount = store.getCategories().length;
		const tagsCount = store.getTags().length;

		new Setting(containerEl).setName(t("settings.stats")).setDesc(
			t("settings.statsDesc", {
				counters: total,
				categories: categoriesCount,
				tags: tagsCount,
			})
		);

		new Setting(containerEl)
			.setName(t("settings.export"))
			.setDesc(t("settings.exportDesc"))
			.addButton((btn) =>
				btn.setButtonText(t("settings.exportBtn")).onClick(() => {
					downloadCountersJSON(store);
				})
			);

		new Setting(containerEl)
			.setName(t("settings.import"))
			.setDesc(t("settings.importDesc"))
			.addButton((btn) =>
				btn
					.setButtonText(t("settings.importBtn"))
					.setCta()
					.onClick(() => {
						promptImportCountersJSON(store, "merge");
					})
			);

		new Setting(containerEl)
			.setName(t("settings.examples"))
			.setDesc(t("settings.examplesDesc"))
			.addButton((btn) =>
				btn.setButtonText(t("settings.examplesBtn")).onClick(async () => {
					await store.seedExamples();
					new Notice(t("dashboard.examplesAdded"));
					this.display();
				})
			);
	}
}
