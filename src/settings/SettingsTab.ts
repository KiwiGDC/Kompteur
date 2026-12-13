import {
	App,
	Notice,
	PluginSettingTab,
	Setting,
	SettingDefinitionItem,
} from "obsidian";
import KompteurPlugin from "../main";
import { DashboardLayout, GlobalStorageMode } from "../types";
import { parseActionsSpec } from "../parser";
import { downloadCountersJSON, promptImportCountersJSON } from "../io";
import { LanguageSetting, t } from "../i18n";

export class KompteurSettingTab extends PluginSettingTab {
	private isLegacyRender = false;

	constructor(app: App, private readonly plugin: KompteurPlugin) {
		super(app, plugin);
	}

	/**
	 * Declarative settings API for Obsidian 1.13+ (enables settings search).
	 */
	getSettingDefinitions(): SettingDefinitionItem[] {
		const store = this.plugin.store;
		const settings = store.getSettings();
		const total = store.getAll().length;
		const categoriesCount = store.getCategories().length;
		const tagsCount = store.getTags().length;

		return [
			{
				name: t("settings.language"),
				desc: t("settings.languageDesc"),
				render: (setting) => this.bindLanguageSetting(setting),
			},
			{
				name: t("settings.defaultLayout"),
				desc: t("settings.defaultLayoutDesc"),
				render: (setting) => this.bindLayoutSetting(setting),
			},
			{
				name: t("settings.defaultActions"),
				desc: t("settings.defaultActionsDesc"),
				render: (setting) => this.bindDefaultActionsSetting(setting),
			},
			{
				name: t("settings.numberLocale"),
				desc: t("settings.numberLocaleDesc"),
				render: (setting) => this.bindLocaleSetting(setting),
			},
			{
				name: t("settings.confirmDelete"),
				desc: t("settings.confirmDeleteDesc"),
				render: (setting) =>
					setting.addToggle((toggle) =>
						toggle
							.setValue(settings.confirmBeforeDelete)
							.onChange((val) => {
								void store.updateSettings({ confirmBeforeDelete: val });
							})
					),
			},
			{
				name: t("settings.confirmReset"),
				desc: t("settings.confirmResetDesc"),
				render: (setting) =>
					setting.addToggle((toggle) =>
						toggle
							.setValue(settings.confirmBeforeReset)
							.onChange((val) => {
								void store.updateSettings({ confirmBeforeReset: val });
							})
					),
			},
			{
				name: t("settings.showDate"),
				desc: t("settings.showDateDesc"),
				render: (setting) =>
					setting.addToggle((toggle) =>
						toggle
							.setValue(settings.showCreationDate)
							.onChange((val) => {
								void store.updateSettings({ showCreationDate: val });
							})
					),
			},
			{
				type: "group",
				heading: t("settings.storageHeading"),
				items: [
					{
						name: t("settings.storageMode"),
						desc: t("settings.storageModeDesc"),
						render: (setting) => this.bindStorageModeSetting(setting),
					},
					{
						name: t("settings.mdFilePath"),
						desc: t("settings.mdFilePathDesc"),
						render: (setting) => this.bindMdFilePathSetting(setting),
					},
					{
						name: t("settings.mdFolderPath"),
						desc: t("settings.mdFolderPathDesc"),
						render: (setting) => this.bindMdFolderPathSetting(setting),
					},
					{
						name: t("settings.syncNow"),
						desc: t("settings.syncNowDesc"),
						render: (setting) => this.bindSyncNowSetting(setting),
					},
				],
			},
			{
				type: "group",
				heading: t("settings.dataHeading"),
				items: [
					{
						name: t("settings.stats"),
						desc: t("settings.statsDesc", {
							counters: total,
							categories: categoriesCount,
							tags: tagsCount,
						}),
					},
					{
						name: t("settings.export"),
						desc: t("settings.exportDesc"),
						render: (setting) =>
							setting.addButton((btn) =>
								btn.setButtonText(t("settings.exportBtn")).onClick(() => {
									downloadCountersJSON(store);
								})
							),
					},
					{
						name: t("settings.import"),
						desc: t("settings.importDesc"),
						render: (setting) =>
							setting.addButton((btn) =>
								btn
									.setButtonText(t("settings.importBtn"))
									.setCta()
									.onClick(() => {
										promptImportCountersJSON(store, "merge");
									})
							),
					},
					{
						name: t("settings.examples"),
						desc: t("settings.examplesDesc"),
						render: (setting) => this.bindExamplesSetting(setting),
					},
				],
			},
		];
	}

	/**
	 * Imperative fallback for Obsidian versions prior to 1.13.0.
	 */
	display(): void {
		this.isLegacyRender = true;
		this.renderLegacy();
	}

	private renderLegacy(): void {
		const { containerEl } = this;
		containerEl.empty();

		const store = this.plugin.store;
		const settings = store.getSettings();

		this.bindLanguageSetting(
			new Setting(containerEl)
				.setName(t("settings.language"))
				.setDesc(t("settings.languageDesc"))
		);

		this.bindLayoutSetting(
			new Setting(containerEl)
				.setName(t("settings.defaultLayout"))
				.setDesc(t("settings.defaultLayoutDesc"))
		);

		this.bindDefaultActionsSetting(
			new Setting(containerEl)
				.setName(t("settings.defaultActions"))
				.setDesc(t("settings.defaultActionsDesc"))
		);

		this.bindLocaleSetting(
			new Setting(containerEl)
				.setName(t("settings.numberLocale"))
				.setDesc(t("settings.numberLocaleDesc"))
		);

		new Setting(containerEl)
			.setName(t("settings.confirmDelete"))
			.setDesc(t("settings.confirmDeleteDesc"))
			.addToggle((toggle) =>
				toggle
					.setValue(settings.confirmBeforeDelete)
					.onChange((val) => {
						void store.updateSettings({ confirmBeforeDelete: val });
					})
			);

		new Setting(containerEl)
			.setName(t("settings.confirmReset"))
			.setDesc(t("settings.confirmResetDesc"))
			.addToggle((toggle) =>
				toggle
					.setValue(settings.confirmBeforeReset)
					.onChange((val) => {
						void store.updateSettings({ confirmBeforeReset: val });
					})
			);

		new Setting(containerEl)
			.setName(t("settings.showDate"))
			.setDesc(t("settings.showDateDesc"))
			.addToggle((toggle) =>
				toggle
					.setValue(settings.showCreationDate)
					.onChange((val) => {
						void store.updateSettings({ showCreationDate: val });
					})
			);

		new Setting(containerEl).setName(t("settings.storageHeading")).setHeading();

		this.bindStorageModeSetting(
			new Setting(containerEl)
				.setName(t("settings.storageMode"))
				.setDesc(t("settings.storageModeDesc"))
		);

		this.bindMdFilePathSetting(
			new Setting(containerEl)
				.setName(t("settings.mdFilePath"))
				.setDesc(t("settings.mdFilePathDesc"))
		);

		this.bindMdFolderPathSetting(
			new Setting(containerEl)
				.setName(t("settings.mdFolderPath"))
				.setDesc(t("settings.mdFolderPathDesc"))
		);

		this.bindSyncNowSetting(
			new Setting(containerEl)
				.setName(t("settings.syncNow"))
				.setDesc(t("settings.syncNowDesc"))
		);

		new Setting(containerEl).setName(t("settings.dataHeading")).setHeading();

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

		this.bindExamplesSetting(
			new Setting(containerEl)
				.setName(t("settings.examples"))
				.setDesc(t("settings.examplesDesc"))
		);
	}

	private refreshIfLegacy(): void {
		if (this.isLegacyRender) {
			this.renderLegacy();
		}
	}

	private bindLanguageSetting(setting: Setting): void {
		const store = this.plugin.store;
		const settings = store.getSettings();
		setting.addDropdown((dropdown) =>
			dropdown
				.addOption("auto", t("settings.languageAuto"))
				.addOption("fr", "Français")
				.addOption("en", "English")
				.setValue(settings.language ?? "auto")
				.onChange((val) => {
					void (async () => {
						await store.updateSettings({
							language: val as LanguageSetting,
						});
						this.refreshIfLegacy();
					})();
				})
		);
	}

	private bindLayoutSetting(setting: Setting): void {
		const store = this.plugin.store;
		const settings = store.getSettings();
		setting.addDropdown((dropdown) =>
			dropdown
				.addOption("grid", t("settings.layoutGrid"))
				.addOption("compact", t("settings.layoutCompact"))
				.addOption("progress", t("settings.layoutProgress"))
				.setValue(settings.defaultLayout)
				.onChange((val) => {
					void store.updateSettings({
						defaultLayout: val as DashboardLayout,
					});
				})
		);
	}

	private bindDefaultActionsSetting(setting: Setting): void {
		const store = this.plugin.store;
		const settings = store.getSettings();
		setting.addText((text) => {
			const currentStr = settings.defaultActions
				.map((a) =>
					a.label === a.expression
						? a.expression
						: `${a.label}:${a.expression}`
				)
				.join(", ");
			text.setPlaceholder("-1, +1").setValue(currentStr);
			text.inputEl.addEventListener("blur", () => {
				void (async () => {
					const parts = text.getValue().split(",");
					const parsed = parseActionsSpec(parts);
					if (parsed.length === 0) {
						new Notice(t("settings.defaultActionsInvalid"));
						return;
					}
					await store.updateSettings({ defaultActions: parsed });
					new Notice(t("settings.defaultActionsSaved"));
				})();
			});
		});
	}

	private bindLocaleSetting(setting: Setting): void {
		const store = this.plugin.store;
		const settings = store.getSettings();
		setting.addText((text) =>
			text
				.setPlaceholder("fr-FR / en-US")
				.setValue(settings.numberLocale)
				.onChange((val) => {
					void store.updateSettings({ numberLocale: val.trim() });
				})
		);
	}

	private bindStorageModeSetting(setting: Setting): void {
		const store = this.plugin.store;
		const settings = store.getSettings();
		setting.addDropdown((dropdown) =>
			dropdown
				.addOption("data-json", t("settings.storageModeJson"))
				.addOption("markdown-file", t("settings.storageModeFile"))
				.addOption("markdown-folder", t("settings.storageModeFolder"))
				.setValue(settings.storageMode ?? "data-json")
				.onChange((val) => {
					void (async () => {
						await store.updateSettings({
							storageMode: val as GlobalStorageMode,
						});
						this.refreshIfLegacy();
					})();
				})
		);
	}

	private bindMdFilePathSetting(setting: Setting): void {
		const store = this.plugin.store;
		const settings = store.getSettings();
		setting.addText((text) =>
			text
				.setPlaceholder("Kompteurs.md")
				.setValue(settings.markdownFilePath || "Kompteurs.md")
				.onChange((val) => {
					void store.updateSettings({
						markdownFilePath: val.trim() || "Kompteurs.md",
					});
				})
		);
	}

	private bindMdFolderPathSetting(setting: Setting): void {
		const store = this.plugin.store;
		const settings = store.getSettings();
		setting.addText((text) =>
			text
				.setPlaceholder("Kompteurs")
				.setValue(settings.markdownFolderPath || "Kompteurs")
				.onChange((val) => {
					void store.updateSettings({
						markdownFolderPath: val.trim() || "Kompteurs",
					});
				})
		);
	}

	private bindSyncNowSetting(setting: Setting): void {
		const store = this.plugin.store;
		setting.addButton((btn) =>
			btn
				.setButtonText(t("settings.syncNowBtn"))
				.setCta()
				.onClick(() => {
					void (async () => {
						await this.plugin.storage.syncAllToVault();
						new Notice(
							t("settings.syncDone", { count: store.getAll().length })
						);
					})();
				})
		);
	}

	private bindExamplesSetting(setting: Setting): void {
		const store = this.plugin.store;
		setting.addButton((btn) =>
			btn.setButtonText(t("settings.examplesBtn")).onClick(() => {
				void (async () => {
					await store.seedExamples();
					new Notice(t("dashboard.examplesAdded"));
					this.refreshIfLegacy();
				})();
			})
		);
	}
}
