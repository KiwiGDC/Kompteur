import {
	Editor,
	getLanguage,
	moment,
	Notice,
	Plugin,
	TAbstractFile,
	TFile,
	WorkspaceLeaf,
} from "obsidian";
import { CounterStore } from "./store";
import { KompteurStorageManager } from "./storage";
import { KompteurDashboardView, VIEW_TYPE_KOMPTEUR } from "./views/DashboardView";
import {
	createKompteurBlockProcessor,
	renderKompteurDataBlock,
} from "./processors/KompteurBlockProcessor";
import { KompteurSettingTab } from "./settings/SettingsTab";
import { CounterEditorModal } from "./modals/CounterEditorModal";
import { CounterPickerModal } from "./modals/CounterPickerModal";
import { DateCalculatorModal } from "./modals/DateCalculatorModal";
import { SetValueModal } from "./modals/SetValueModal";
import { buildKompteurCodeBlock } from "./parser";
import { downloadCountersJSON, promptImportCountersJSON } from "./io";
import { setLanguageDetector, t } from "./i18n";

export default class KompteurPlugin extends Plugin {
	store!: CounterStore;
	storage!: KompteurStorageManager;

	async onload(): Promise<void> {
		setLanguageDetector(() => {
			if (typeof getLanguage === "function") {
				return getLanguage();
			}
			return typeof moment?.locale === "function" ? moment.locale() : "en";
		});

		this.store = new CounterStore(
			() => this.loadData(),
			(data) => this.saveData(data)
		);
		await this.store.load();

		this.storage = new KompteurStorageManager(this.app, this.store);
		this.store.setExternalHooks({
			onAfterSave: () => this.storage.syncAllToVault(),
			onAfterDelete: (deleted) => this.storage.handleCounterDeleted(deleted),
		});

		// Hydrate external Markdown storage once vault & metadataCache are ready
		this.app.workspace.onLayoutReady(() => {
			void this.storage.hydrateFromVault();
		});

		// Live two-way sync when Markdown files / YAML properties are modified externally
		this.registerEvent(
			this.app.vault.on("modify", (file: TAbstractFile) => {
				void this.storage.onVaultModify(file);
			})
		);
		this.registerEvent(
			this.app.metadataCache.on("changed", (file: TFile) => {
				this.storage.onMetadataChanged(file);
			})
		);

		// Register Dashboard View
		this.registerView(
			VIEW_TYPE_KOMPTEUR,
			(leaf: WorkspaceLeaf) => new KompteurDashboardView(leaf, this.store)
		);

		// Ribbon icon
		this.addRibbonIcon("tally-5", t("plugin.openRibbon"), () => {
			void this.activateView("tab");
		});

		// Markdown code block processors: ```kompteur``` and ```kompteur-data```
		this.registerMarkdownCodeBlockProcessor(
			"kompteur",
			createKompteurBlockProcessor(this.app, this.store, () => {
				void this.activateView("tab");
			})
		);

		this.registerMarkdownCodeBlockProcessor(
			"kompteur-data",
			(source, el) => {
				renderKompteurDataBlock(source, el);
			}
		);

		// Commands
		this.addCommand({
			id: "open-dashboard",
			name: t("cmd.openDashboard"),
			callback: () => {
				void this.activateView("tab");
			},
		});

		this.addCommand({
			id: "open-sidebar",
			name: t("cmd.openSidebar"),
			callback: () => {
				void this.activateView("sidebar");
			},
		});

		this.addCommand({
			id: "create-counter",
			name: t("cmd.createCounter"),
			callback: () => {
				new CounterEditorModal(this.app, this.store).open();
			},
		});

		this.addCommand({
			id: "open-date-calculator",
			name: t("cmd.openDateCalc"),
			callback: () => {
				new DateCalculatorModal(this.app, this.store).open();
			},
		});

		this.addCommand({
			id: "insert-block",
			name: t("cmd.insertBlock"),
			editorCallback: (editor: Editor) => {
				if (this.store.getAll().length === 0) {
					new Notice(t("picker.noCountersInsert"));
					new CounterEditorModal(this.app, this.store, {
						onSaved: (created) => {
							editor.replaceSelection(
								`\n${buildKompteurCodeBlock({
									id: created.id,
									displayStyle: created.displayStyle,
								})}\n`
							);
						},
					}).open();
					return;
				}

				new CounterPickerModal(this.app, this.store, {
					placeholder: t("picker.insertPlaceholder"),
					includeGroupOptions: true,
					onChoose: (item) => {
						let block = "";
						if (item.kind === "counter" && item.counter) {
							block = buildKompteurCodeBlock({
								id: item.counter.id,
								displayStyle: item.counter.displayStyle,
							});
						} else if (item.kind === "category" && item.category) {
							block = buildKompteurCodeBlock({ category: item.category });
						} else if (item.kind === "tag" && item.tag) {
							block = buildKompteurCodeBlock({ tag: item.tag });
						} else if (item.kind === "all") {
							block = buildKompteurCodeBlock({ all: true });
						}
						if (block) {
							editor.replaceSelection(`${block}\n`);
						}
					},
				}).open();
			},
		});

		this.addCommand({
			id: "quick-set-value",
			name: t("cmd.quickSetValue"),
			callback: () => {
				if (this.store.getAll().length === 0) {
					new Notice(t("picker.noCountersEdit"));
					return;
				}

				new CounterPickerModal(this.app, this.store, {
					placeholder: t("picker.quickEditPlaceholder"),
					onChoose: (item) => {
						if (item.counter) {
							new SetValueModal(this.app, this.store, item.counter).open();
						}
					},
				}).open();
			},
		});

		this.addCommand({
			id: "sync-storage",
			name: t("cmd.syncStorage"),
			callback: async () => {
				await this.storage.syncAllToVault();
				new Notice(
					t("settings.syncDone", { count: this.store.getAll().length })
				);
			},
		});

		this.addCommand({
			id: "export-json",
			name: t("cmd.exportJson"),
			callback: () => {
				downloadCountersJSON(this.store);
			},
		});

		this.addCommand({
			id: "import-json",
			name: t("cmd.importJson"),
			callback: () => {
				promptImportCountersJSON(this.store, "merge");
			},
		});

		// Settings tab
		this.addSettingTab(new KompteurSettingTab(this.app, this));
	}

	onunload(): void {
		// Obsidian cleans up registered events, views, and processors automatically.
	}

	async activateView(target: "tab" | "sidebar" = "tab"): Promise<void> {
		const { workspace } = this.app;

		let leaf: WorkspaceLeaf | null = null;
		const leaves = workspace.getLeavesOfType(VIEW_TYPE_KOMPTEUR);

		if (leaves.length > 0) {
			leaf = leaves[0];
		} else {
			leaf =
				target === "sidebar"
					? workspace.getRightLeaf(false)
					: workspace.getLeaf("tab");

			if (leaf) {
				await leaf.setViewState({
					type: VIEW_TYPE_KOMPTEUR,
					active: true,
				});
			}
		}

		if (leaf) {
			workspace.revealLeaf(leaf);
		}
	}
}
