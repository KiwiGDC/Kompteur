import { App, Modal, Notice, Setting, setIcon } from "obsidian";
import {
	ActionVariant,
	Counter,
	CounterAction,
	COUNTER_COLOR_PRESETS,
	CounterDisplayStyle,
	CounterInput,
	CounterKind,
	CounterStorageMode,
	DateDisplayMode,
	DEFAULT_DATE_ACTIONS,
} from "../types";
import { CounterStore } from "../store";
import { getGlobalStorageLabel } from "../storage";
import {
	createActionId,
	isValidExpression,
	isValidHexColor,
	parseLocaleNumber,
	slugifyId,
} from "../math";
import {
	getTodayIso,
	isValidDateExpression,
	normalizeIsoDate,
} from "../dateMath";
import { t } from "../i18n";

export interface CounterEditorOptions {
	counter?: Counter;
	defaults?: Partial<CounterInput>;
	onSaved?: (counter: Counter) => void;
}

export class CounterEditorModal extends Modal {
	private kind: CounterKind;
	private displayStyle: CounterDisplayStyle;
	private titleVal: string;
	private idVal: string;
	private idManuallyEdited: boolean;

	// Numeric state
	private valueStr: string;
	private initialValueStr: string;
	private prefixVal: string;
	private suffixVal: string;
	private decimalsStr: string;
	private minStr: string;
	private maxStr: string;
	private goalStr: string;

	// Date state
	private dateValueStr: string;
	private initialDateStr: string;
	private startDateStr: string;
	private minDateStr: string;
	private maxDateStr: string;
	private dateDisplayMode: DateDisplayMode;

	// Shared state
	private categoryVal: string;
	private tagsStr: string;
	private colorVal: string;
	private actions: CounterAction[];

	// Storage override state
	private storageMode: CounterStorageMode;
	private linkedNotePath: string;
	private linkedNoteProperty: string;

	private modeContainer!: HTMLElement;
	private actionsContainer!: HTMLElement;
	private linkedFieldsContainer!: HTMLElement;
	private idInputEl?: HTMLInputElement;

	constructor(
		app: App,
		private readonly store: CounterStore,
		private readonly options: CounterEditorOptions = {}
	) {
		super(app);

		const c = options.counter;
		const d = options.defaults;
		const today = getTodayIso();

		this.kind = c?.kind ?? d?.kind ?? "number";
		this.displayStyle = c?.displayStyle ?? d?.displayStyle ?? "card";
		this.titleVal = c?.title ?? d?.title ?? "";
		this.idVal = c?.id ?? d?.id ?? (this.titleVal ? slugifyId(this.titleVal) : "");
		this.idManuallyEdited = Boolean(c || d?.id);

		// Numeric
		this.valueStr =
			c !== undefined
				? String(c.value)
				: d?.value !== undefined
				? String(d.value)
				: "0";
		this.initialValueStr =
			c !== undefined
				? String(c.initialValue)
				: d?.initialValue !== undefined
				? String(d.initialValue)
				: this.valueStr;
		this.prefixVal = c?.prefix ?? d?.prefix ?? "";
		this.suffixVal = c?.suffix ?? d?.suffix ?? "";
		this.decimalsStr =
			c?.decimals !== null && c?.decimals !== undefined
				? String(c.decimals)
				: d?.decimals !== null && d?.decimals !== undefined
				? String(d.decimals)
				: "";
		this.minStr =
			c?.min !== null && c?.min !== undefined
				? String(c.min)
				: d?.min !== null && d?.min !== undefined
				? String(d.min)
				: "";
		this.maxStr =
			c?.max !== null && c?.max !== undefined
				? String(c.max)
				: d?.max !== null && d?.max !== undefined
				? String(d.max)
				: "";
		this.goalStr =
			c?.goal !== null && c?.goal !== undefined
				? String(c.goal)
				: d?.goal !== null && d?.goal !== undefined
				? String(d.goal)
				: "";

		// Date
		this.dateValueStr = c?.dateValue ?? d?.dateValue ?? today;
		this.initialDateStr = c?.initialDate ?? d?.initialDate ?? this.dateValueStr;
		this.startDateStr = c?.startDate ?? d?.startDate ?? "";
		this.minDateStr = c?.minDate ?? d?.minDate ?? "";
		this.maxDateStr = c?.maxDate ?? d?.maxDate ?? "";
		this.dateDisplayMode = c?.dateDisplayMode ?? d?.dateDisplayMode ?? "countdown";

		// Shared
		this.categoryVal = c?.category ?? d?.category ?? "";
		this.tagsStr = (c?.tags ?? d?.tags ?? []).join(", ");
		this.colorVal = c?.color ?? d?.color ?? "";

		// Storage override
		this.storageMode = c?.storageMode ?? d?.storageMode ?? "inherit";
		this.linkedNotePath = c?.linkedNotePath ?? d?.linkedNotePath ?? "";
		this.linkedNoteProperty =
			c?.linkedNoteProperty ?? d?.linkedNoteProperty ?? "";

		const defaultActionsForKind =
			this.kind === "date"
				? DEFAULT_DATE_ACTIONS
				: this.store.getSettings().defaultActions;

		const sourceActions =
			c?.actions ??
			(d?.actions && d.actions.length > 0 ? d.actions : defaultActionsForKind);
		this.actions = sourceActions.map((a) => ({ ...a }));
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("kompteur-modal", "kompteur-editor-modal");

		const isEdit = Boolean(this.options.counter);
		contentEl.createEl("h2", {
			text: isEdit ? t("editor.titleEdit") : t("editor.titleNew"),
		});

		// --- Type Selector (Numeric vs Date) ---
		const kindRow = contentEl.createDiv({ cls: "kompteur-kind-row" });
		kindRow.createSpan({ text: t("editor.typeLabel"), cls: "kompteur-field-label" });
		const seg = kindRow.createDiv({ cls: "kompteur-segmented" });
		const numKindBtn = seg.createEl("button", {
			type: "button",
			text: t("editor.typeNumber"),
			cls: `kompteur-seg-btn${this.kind === "number" ? " is-active" : ""}`,
		});
		const dateKindBtn = seg.createEl("button", {
			type: "button",
			text: t("editor.typeDate"),
			cls: `kompteur-seg-btn${this.kind === "date" ? " is-active" : ""}`,
		});

		const switchKind = (next: CounterKind) => {
			if (this.kind === next) return;
			this.kind = next;
			numKindBtn.toggleClass("is-active", next === "number");
			dateKindBtn.toggleClass("is-active", next === "date");

			const validator =
				next === "date" ? isValidDateExpression : isValidExpression;
			if (!this.actions.every((a) => validator(a.expression))) {
				this.actions = (
					next === "date"
						? DEFAULT_DATE_ACTIONS
						: this.store.getSettings().defaultActions
				).map((a) => ({ ...a }));
			}
			this.renderModeSection();
		};

		numKindBtn.addEventListener("click", () => switchKind("number"));
		dateKindBtn.addEventListener("click", () => switchKind("date"));

		// --- Display Style ---
		const styleRow = contentEl.createDiv({ cls: "kompteur-kind-row" });
		styleRow.createSpan({
			text: t("editor.displayLabel"),
			cls: "kompteur-field-label",
		});
		const styleSeg = styleRow.createDiv({ cls: "kompteur-segmented" });
		const styleChoices: Array<[CounterDisplayStyle, string]> = [
			["card", t("editor.displayCard")],
			["compact", t("editor.displayCompact")],
			["progress", t("editor.displayProgress")],
		];
		const styleBtns = new Map<CounterDisplayStyle, HTMLButtonElement>();
		for (const [val, label] of styleChoices) {
			const b = styleSeg.createEl("button", {
				type: "button",
				text: label,
				cls: `kompteur-seg-btn${this.displayStyle === val ? " is-active" : ""}`,
			});
			b.addEventListener("click", () => {
				this.displayStyle = val;
				styleBtns.forEach((btn, key) =>
					btn.toggleClass("is-active", key === val)
				);
			});
			styleBtns.set(val, b);
		}

		// --- Identity ---
		new Setting(contentEl)
			.setName(t("editor.name"))
			.setDesc(t("editor.nameDesc"))
			.addText((text) => {
				text
					.setPlaceholder(
						this.kind === "date"
							? t("editor.namePlaceholderDate")
							: t("editor.namePlaceholderNumber")
					)
					.setValue(this.titleVal)
					.onChange((val) => {
						this.titleVal = val;
						if (!this.idManuallyEdited) {
							this.idVal = val.trim() ? slugifyId(val) : "";
							if (this.idInputEl) {
								this.idInputEl.value = this.idVal;
							}
						}
					});
				window.setTimeout(() => text.inputEl.focus(), 10);
			});

		new Setting(contentEl)
			.setName(t("editor.id"))
			.setDesc(t("editor.idDesc"))
			.addText((text) => {
				this.idInputEl = text.inputEl;
				text
					.setPlaceholder("budget-vacances")
					.setValue(this.idVal)
					.onChange((val) => {
						this.idVal = val;
						this.idManuallyEdited = val.trim().length > 0;
					});
			});

		// --- Mode-specific section ---
		this.modeContainer = contentEl.createDiv({ cls: "kompteur-mode-container" });
		this.renderModeSection();

		// --- Organization & Color ---
		contentEl.createEl("h4", {
			text: t("editor.orgSection"),
			cls: "kompteur-section-title",
		});
		const orgGrid = contentEl.createDiv({ cls: "kompteur-editor-grid-2" });

		const existingCategories = this.store.getCategories();
		const datalistId = `kompteur-categories-${Date.now()}`;
		const datalist = contentEl.createEl("datalist");
		datalist.id = datalistId;
		existingCategories.forEach((cat) => {
			datalist.createEl("option", { attr: { value: cat } });
		});

		const catInput = this.createCompactField(
			orgGrid,
			t("editor.category"),
			this.categoryVal,
			t("editor.categoryPlaceholder"),
			(v) => {
				this.categoryVal = v;
			}
		);
		catInput.setAttr("list", datalistId);

		this.createCompactField(
			orgGrid,
			t("editor.tags"),
			this.tagsStr,
			t("editor.tagsPlaceholder"),
			(v) => {
				this.tagsStr = v;
			}
		);

		// Color swatches + custom color picker
		const colorRow = contentEl.createDiv({ cls: "kompteur-color-row" });
		colorRow.createSpan({ text: t("editor.cardColor"), cls: "kompteur-field-label" });
		const swatches = colorRow.createDiv({ cls: "kompteur-color-swatches" });

		const renderSwatches = () => {
			swatches.empty();
			const isPreset = COUNTER_COLOR_PRESETS.some(
				(p) => p.value.toLowerCase() === this.colorVal.toLowerCase()
			);

			for (const preset of COUNTER_COLOR_PRESETS) {
				const presetLabel = t(preset.nameKey);
				const btn = swatches.createEl("button", {
					type: "button",
					cls: "kompteur-color-swatch",
					attr: {
						"aria-label": presetLabel,
						title: presetLabel,
					},
				});
				if (preset.value) {
					btn.setCssProps({ "--kompteur-swatch-bg": preset.value });
				} else {
					btn.addClass("is-default");
				}
				if (this.colorVal.toLowerCase() === preset.value.toLowerCase()) {
					btn.addClass("is-selected");
				}
				btn.addEventListener("click", () => {
					this.colorVal = preset.value;
					renderSwatches();
				});
			}

			const pickerWrap = swatches.createEl("label", {
				cls: `kompteur-color-picker-swatch${
					this.colorVal && !isPreset ? " is-selected" : ""
				}`,
				attr: {
					title: t("editor.customColorTooltip"),
					"aria-label": t("editor.customColorTooltip"),
				},
			});
			if (this.colorVal && !isPreset) {
				pickerWrap.setCssProps({ "--kompteur-swatch-bg": this.colorVal });
				pickerWrap.addClass("has-custom");
			}
			const pickerIcon = pickerWrap.createSpan({ cls: "kompteur-picker-icon" });
			setIcon(pickerIcon, "pipette");

			const pickerInput = pickerWrap.createEl("input", {
				type: "color",
				cls: "kompteur-hidden-color-input",
				value: isValidHexColor(this.colorVal) ? this.colorVal : "#8b5cf6",
			});
			pickerInput.addEventListener("input", () => {
				this.colorVal = pickerInput.value;
				pickerWrap.setCssProps({ "--kompteur-swatch-bg": this.colorVal });
				pickerWrap.addClass("is-selected", "has-custom");
				swatches
					.querySelectorAll(".kompteur-color-swatch.is-selected")
					.forEach((el) => el.removeClass("is-selected"));
			});
		};
		renderSwatches();

		// --- Per-counter Storage Override ---
		contentEl.createEl("h4", {
			text: t("editor.storageSection"),
			cls: "kompteur-section-title",
		});
		const settings = this.store.getSettings();
		const globalLabel = getGlobalStorageLabel(
			settings.storageMode,
			settings.markdownFilePath,
			settings.markdownFolderPath
		);

		const storageField = contentEl.createDiv({ cls: "kompteur-field" });
		storageField.createEl("label", {
			text: t("editor.storageMode"),
			cls: "kompteur-field-label",
		});
		const storageSelect = storageField.createEl("select");
		const storageOptions: Array<[CounterStorageMode, string]> = [
			["inherit", t("editor.storageInherit", { global: globalLabel })],
			["data-json", t("editor.storageDataJson")],
			[
				"markdown-file",
				t("editor.storageMarkdownFile", {
					path: settings.markdownFilePath || "Kompteurs.md",
				}),
			],
			[
				"markdown-folder",
				t("editor.storageMarkdownFolder", {
					folder: settings.markdownFolderPath || "Kompteurs",
				}),
			],
			["note-property", t("editor.storageNoteProperty")],
		];
		for (const [val, label] of storageOptions) {
			const opt = storageSelect.createEl("option", { value: val, text: label });
			if (val === this.storageMode) opt.selected = true;
		}

		this.linkedFieldsContainer = contentEl.createDiv({
			cls: "kompteur-linked-note-fields",
		});

		const renderLinkedFields = () => {
			this.linkedFieldsContainer.empty();
			if (this.storageMode !== "note-property") {
				return;
			}

			const linkGrid = this.linkedFieldsContainer.createDiv({
				cls: "kompteur-editor-grid-2",
			});

			const noteField = linkGrid.createDiv({ cls: "kompteur-field" });
			const noteHead = noteField.createDiv({ cls: "kompteur-field-head" });
			noteHead.createEl("label", {
				text: t("editor.linkedNotePath"),
				cls: "kompteur-field-label",
			});
			const activeFile = this.app.workspace.getActiveFile();
			if (activeFile) {
				const useActiveBtn = noteHead.createEl("button", {
					type: "button",
					text: t("editor.useActiveNote"),
					cls: "kompteur-mini-link",
				});
				useActiveBtn.addEventListener("click", () => {
					this.linkedNotePath = activeFile.path;
					noteInput.value = activeFile.path;
				});
			}
			const noteInput = noteField.createEl("input", {
				type: "text",
				placeholder: t("editor.linkedNotePathPlaceholder"),
			});
			noteInput.value = this.linkedNotePath;
			const syncNotePath = () => {
				this.linkedNotePath = noteInput.value;
			};
			noteInput.addEventListener("input", syncNotePath);
			noteInput.addEventListener("change", syncNotePath);

			this.createCompactField(
				linkGrid,
				t("editor.linkedNoteProperty"),
				this.linkedNoteProperty,
				t("editor.linkedNotePropertyPlaceholder"),
				(v) => {
					this.linkedNoteProperty = v;
				}
			);

			this.linkedFieldsContainer.createDiv({
				cls: "kompteur-actions-hint",
				text: t("editor.linkedNoteHint"),
			});
		};

		storageSelect.addEventListener("change", () => {
			this.storageMode = storageSelect.value as CounterStorageMode;
			renderLinkedFields();
		});
		renderLinkedFields();

		// --- Footer ---
		const footer = contentEl.createDiv({ cls: "kompteur-modal-footer" });

		const cancelBtn = footer.createEl("button", {
			type: "button",
			text: t("common.cancel"),
		});
		cancelBtn.addEventListener("click", () => this.close());

		const saveBtn = footer.createEl("button", {
			type: "button",
			text: isEdit ? t("editor.saveBtn") : t("editor.createBtn"),
			cls: "mod-cta",
		});
		saveBtn.addEventListener("click", () => {
			void this.handleSubmit();
		});
	}

	private renderModeSection(): void {
		this.modeContainer.empty();

		if (this.kind === "date") {
			this.renderDateFields(this.modeContainer);
		} else {
			this.renderNumberFields(this.modeContainer);
		}

		// --- Action Buttons ---
		const actionsHeader = this.modeContainer.createDiv({
			cls: "kompteur-actions-header",
		});
		actionsHeader.createEl("h4", {
			text:
				this.kind === "date"
					? t("editor.actionsDateSection")
					: t("editor.actionsNumberSection"),
			cls: "kompteur-section-title",
		});

		const presetsBar = actionsHeader.createDiv({ cls: "kompteur-action-presets" });
		const addPresetBtn = (
			label: string,
			items: Array<[string, string, ActionVariant]>
		) => {
			const b = presetsBar.createEl("button", {
				type: "button",
				text: label,
				cls: "kompteur-preset-chip",
			});
			b.addEventListener("click", () => {
				this.actions = items.map(([l, expr, variant], idx) => ({
					id: createActionId(l, idx),
					label: l,
					expression: expr,
					variant,
				}));
				this.renderActionsEditor();
			});
		};

		if (this.kind === "date") {
			addPresetBtn(t("preset.date.basic"), [
				["-1j", "-1j", "default"],
				["+1j", "+1j", "accent"],
				["+1sem", "+1sem", "accent"],
				[t("common.todayShort"), "=today", "default"],
			]);
			addPresetBtn(t("preset.date.business"), [
				["-1jo", "-1jo", "default"],
				["+1jo", "+1jo", "accent"],
				["+5jo", "+5jo", "accent"],
			]);
			addPresetBtn(t("preset.date.milestones"), [
				["-1m", "-1m", "default"],
				["+1m", "+1m", "accent"],
				["+3m", "+3m", "accent"],
				["+1a", "+1a", "accent"],
			]);
		} else {
			addPresetBtn("-1 / +1", [
				["-1", "-1", "default"],
				["+1", "+1", "accent"],
			]);
			addPresetBtn("-10 / -1 / +1 / +10", [
				["-10", "-10", "default"],
				["-1", "-1", "default"],
				["+1", "+1", "accent"],
				["+10", "+10", "accent"],
			]);
			addPresetBtn(t("preset.num.budget"), [
				["-50", "-50", "danger"],
				["-10", "-10", "default"],
				["+10", "+10", "accent"],
				["+50", "+50", "accent"],
				["×2", "*2", "default"],
			]);
		}

		this.modeContainer.createDiv({
			cls: "kompteur-actions-hint",
			text:
				this.kind === "date"
					? t("editor.actionsHintDate")
					: t("editor.actionsHintNumber"),
		});

		this.actionsContainer = this.modeContainer.createDiv({
			cls: "kompteur-actions-list",
		});
		this.renderActionsEditor();

		const addActionBtn = this.modeContainer.createEl("button", {
			type: "button",
			text: t("editor.addAction"),
			cls: "kompteur-add-action-btn",
		});
		addActionBtn.addEventListener("click", () => {
			this.actions.push(
				this.kind === "date"
					? {
							id: createActionId("btn", this.actions.length),
							label: "+7d",
							expression: "+7d",
							variant: "default",
					  }
					: {
							id: createActionId("btn", this.actions.length),
							label: "+5",
							expression: "+5",
							variant: "default",
					  }
			);
			this.renderActionsEditor();
		});
	}

	private renderNumberFields(parent: HTMLElement): void {
		const gridRow = parent.createDiv({ cls: "kompteur-editor-grid" });

		this.createCompactField(
			gridRow,
			t("editor.currentValue"),
			this.valueStr,
			"0",
			(v) => {
				this.valueStr = v;
			}
		);
		this.createCompactField(
			gridRow,
			t("editor.initialValue"),
			this.initialValueStr,
			"0",
			(v) => {
				this.initialValueStr = v;
			}
		);
		this.createCompactField(
			gridRow,
			t("editor.prefix"),
			this.prefixVal,
			t("editor.prefixPlaceholder"),
			(v) => {
				this.prefixVal = v;
			}
		);
		this.createCompactField(
			gridRow,
			t("editor.suffix"),
			this.suffixVal,
			t("editor.suffixPlaceholder"),
			(v) => {
				this.suffixVal = v;
			}
		);
		this.createCompactField(
			gridRow,
			t("editor.decimals"),
			this.decimalsStr,
			t("editor.decimalsPlaceholder"),
			(v) => {
				this.decimalsStr = v;
			}
		);

		parent.createEl("h4", {
			text: t("editor.goalBoundsSection"),
			cls: "kompteur-section-title",
		});
		const boundsGrid = parent.createDiv({ cls: "kompteur-editor-grid-3" });
		this.createCompactField(
			boundsGrid,
			t("editor.min"),
			this.minStr,
			t("common.none"),
			(v) => {
				this.minStr = v;
			}
		);
		this.createCompactField(
			boundsGrid,
			t("editor.goal"),
			this.goalStr,
			"100",
			(v) => {
				this.goalStr = v;
			}
		);
		this.createCompactField(
			boundsGrid,
			t("editor.max"),
			this.maxStr,
			t("common.none"),
			(v) => {
				this.maxStr = v;
			}
		);
	}

	private renderDateFields(parent: HTMLElement): void {
		const dateGrid = parent.createDiv({ cls: "kompteur-editor-grid-2" });

		this.createCompactField(
			dateGrid,
			t("editor.dateValue"),
			this.dateValueStr,
			"",
			(v) => {
				this.dateValueStr = v;
			},
			"date"
		);

		this.createCompactField(
			dateGrid,
			t("editor.initialDate"),
			this.initialDateStr,
			"",
			(v) => {
				this.initialDateStr = v;
			},
			"date"
		);

		const displayField = dateGrid.createDiv({ cls: "kompteur-field" });
		displayField.createEl("label", {
			text: t("editor.dateDisplayMode"),
			cls: "kompteur-field-label",
		});
		const modeSelect = displayField.createEl("select");
		const modes: Array<[DateDisplayMode, string]> = [
			["countdown", t("editor.dateModeCountdown")],
			["detailed", t("editor.dateModeDetailed")],
			["date", t("editor.dateModeCalendar")],
		];
		for (const [val, text] of modes) {
			const opt = modeSelect.createEl("option", { value: val, text });
			if (val === this.dateDisplayMode) opt.selected = true;
		}
		modeSelect.addEventListener("change", () => {
			this.dateDisplayMode = modeSelect.value as DateDisplayMode;
		});

		this.createCompactField(
			dateGrid,
			t("editor.startDate"),
			this.startDateStr,
			"",
			(v) => {
				this.startDateStr = v;
			},
			"date"
		);

		parent.createEl("h4", {
			text: t("editor.dateBoundsSection"),
			cls: "kompteur-section-title",
		});
		const boundsGrid = parent.createDiv({ cls: "kompteur-editor-grid-2" });
		this.createCompactField(
			boundsGrid,
			t("editor.minDate"),
			this.minDateStr,
			"",
			(v) => {
				this.minDateStr = v;
			},
			"date"
		);
		this.createCompactField(
			boundsGrid,
			t("editor.maxDate"),
			this.maxDateStr,
			"",
			(v) => {
				this.maxDateStr = v;
			},
			"date"
		);
	}

	private createCompactField(
		parent: HTMLElement,
		label: string,
		value: string,
		placeholder: string,
		onChange: (val: string) => void,
		type: "text" | "date" = "text"
	): HTMLInputElement {
		const field = parent.createDiv({ cls: "kompteur-field" });
		field.createEl("label", { text: label, cls: "kompteur-field-label" });
		const input = field.createEl("input", {
			type,
			placeholder,
		});
		input.value = value;
		const sync = () => onChange(input.value);
		input.addEventListener("input", sync);
		input.addEventListener("change", sync);
		return input;
	}

	private renderActionsEditor(): void {
		this.actionsContainer.empty();

		if (this.actions.length === 0) {
			this.actionsContainer.createDiv({
				cls: "kompteur-actions-empty",
				text: t("editor.actionsEmpty"),
			});
			return;
		}

		const validator =
			this.kind === "date" ? isValidDateExpression : isValidExpression;

		this.actions.forEach((action, index) => {
			const row = this.actionsContainer.createDiv({ cls: "kompteur-action-row" });

			const labelInput = row.createEl("input", {
				type: "text",
				placeholder:
					this.kind === "date"
						? t("editor.actionLabelPlaceholderDate")
						: t("editor.actionLabelPlaceholderNumber"),
				cls: "kompteur-action-label-input",
			});
			labelInput.value = action.label;
			labelInput.addEventListener("input", () => {
				action.label = labelInput.value;
			});

			const exprInput = row.createEl("input", {
				type: "text",
				placeholder:
					this.kind === "date"
						? t("editor.actionExprPlaceholderDate")
						: t("editor.actionExprPlaceholderNumber"),
				cls: "kompteur-action-expr-input",
			});
			exprInput.value = action.expression;
			const validateExprInput = () => {
				exprInput.toggleClass("is-invalid", !validator(exprInput.value));
			};
			validateExprInput();
			exprInput.addEventListener("input", () => {
				action.expression = exprInput.value;
				validateExprInput();
			});

			const variantSelect = row.createEl("select", {
				cls: "kompteur-action-variant-select",
				attr: { title: t("editor.variantTitle") },
			});
			const variants: Array<[ActionVariant, string]> = [
				["default", t("editor.variantDefault")],
				["accent", t("editor.variantAccent")],
				["danger", t("editor.variantDanger")],
			];
			variants.forEach(([val, text]) => {
				const opt = variantSelect.createEl("option", { value: val, text });
				if (!action.color && (action.variant ?? "default") === val) {
					opt.selected = true;
				}
			});
			if (action.color) {
				const customOpt = variantSelect.createEl("option", {
					value: "custom",
					text: t("editor.variantCustom"),
				});
				customOpt.selected = true;
			}
			variantSelect.addEventListener("change", () => {
				if (variantSelect.value !== "custom") {
					action.variant = variantSelect.value as ActionVariant;
					action.color = undefined;
					this.renderActionsEditor();
				}
			});

			const colorWrap = row.createDiv({ cls: "kompteur-action-color-wrap" });
			const colorInput = colorWrap.createEl("input", {
				type: "color",
				cls: `kompteur-action-color-input${action.color ? " is-active" : ""}`,
				value: isValidHexColor(action.color)
					? action.color!
					: isValidHexColor(this.colorVal)
					? this.colorVal
					: "#8b5cf6",
				attr: {
					title: action.color
						? t("editor.btnColorCustomTooltip", { color: action.color })
						: t("editor.btnColorTooltip"),
					"aria-label": t("editor.btnColorTooltip"),
				},
			});
			colorInput.addEventListener("input", () => {
				action.color = colorInput.value;
				colorInput.addClass("is-active");
				colorInput.setAttr(
					"title",
					t("editor.btnColorCustomTooltip", { color: action.color })
				);
			});
			colorInput.addEventListener("change", () => {
				this.renderActionsEditor();
			});

			if (action.color) {
				const clearColorBtn = colorWrap.createEl("button", {
					type: "button",
					cls: "clickable-icon kompteur-clear-color-btn",
					attr: {
						"aria-label": t("editor.btnColorResetTooltip"),
						title: t("editor.btnColorResetTooltip"),
					},
				});
				setIcon(clearColorBtn, "x");
				clearColorBtn.addEventListener("click", () => {
					action.color = undefined;
					this.renderActionsEditor();
				});
			}

			const controls = row.createDiv({ cls: "kompteur-action-row-controls" });

			if (index > 0) {
				const upBtn = controls.createEl("button", {
					type: "button",
					cls: "clickable-icon",
					attr: { "aria-label": t("editor.moveUp") },
				});
				setIcon(upBtn, "chevron-up");
				upBtn.addEventListener("click", () => {
					const prev = this.actions[index - 1];
					this.actions[index - 1] = action;
					this.actions[index] = prev;
					this.renderActionsEditor();
				});
			}

			if (index < this.actions.length - 1) {
				const downBtn = controls.createEl("button", {
					type: "button",
					cls: "clickable-icon",
					attr: { "aria-label": t("editor.moveDown") },
				});
				setIcon(downBtn, "chevron-down");
				downBtn.addEventListener("click", () => {
					const next = this.actions[index + 1];
					this.actions[index + 1] = action;
					this.actions[index] = next;
					this.renderActionsEditor();
				});
			}

			const delBtn = controls.createEl("button", {
				type: "button",
				cls: "clickable-icon kompteur-danger-icon",
				attr: { "aria-label": t("editor.deleteAction") },
			});
			setIcon(delBtn, "trash-2");
			delBtn.addEventListener("click", () => {
				this.actions.splice(index, 1);
				this.renderActionsEditor();
			});
		});
	}

	private async handleSubmit(): Promise<void> {
		const title = this.titleVal.trim();
		if (!title) {
			new Notice(t("editor.errTitleRequired"));
			return;
		}

		if (
			this.storageMode === "note-property" &&
			(!this.linkedNotePath.trim() || !this.linkedNoteProperty.trim())
		) {
			new Notice(t("editor.errLinkedNoteRequired"));
			return;
		}

		const validator =
			this.kind === "date" ? isValidDateExpression : isValidExpression;
		const cleanedActions: CounterAction[] = [];
		for (const action of this.actions) {
			const expr = action.expression.trim();
			if (!validator(expr)) {
				new Notice(t("editor.errInvalidAction", { expr: expr || "()" }));
				return;
			}
			cleanedActions.push({
				id: action.id || createActionId(action.label || expr, cleanedActions.length),
				label: action.label.trim() || expr,
				expression: expr,
				variant: action.variant ?? "default",
				color: isValidHexColor(action.color) ? action.color : undefined,
			});
		}

		const tags = this.tagsStr
			.split(",")
			.map((tag) => tag.trim().replace(/^#/, ""))
			.filter((tag) => tag.length > 0);

		const storagePayload = {
			storageMode: this.storageMode,
			linkedNotePath:
				this.storageMode === "note-property" ? this.linkedNotePath.trim() : "",
			linkedNoteProperty:
				this.storageMode === "note-property"
					? this.linkedNoteProperty.trim()
					: "",
		};

		let payload: CounterInput;

		if (this.kind === "date") {
			const dateValue = normalizeIsoDate(this.dateValueStr);
			if (!dateValue) {
				new Notice(t("editor.errInvalidDate"));
				return;
			}

			const initialDate = this.initialDateStr.trim()
				? normalizeIsoDate(this.initialDateStr)
				: dateValue;
			if (!initialDate) {
				new Notice(t("editor.errInvalidInitialDate"));
				return;
			}

			const startDate = this.startDateStr.trim()
				? normalizeIsoDate(this.startDateStr)
				: null;
			const minDate = this.minDateStr.trim()
				? normalizeIsoDate(this.minDateStr)
				: null;
			const maxDate = this.maxDateStr.trim()
				? normalizeIsoDate(this.maxDateStr)
				: null;

			if (minDate && maxDate && minDate > maxDate) {
				new Notice(t("editor.errMinMaxDate"));
				return;
			}

			payload = {
				id: this.idVal.trim() || slugifyId(title),
				kind: "date",
				displayStyle: this.displayStyle,
				title,
				dateValue,
				initialDate,
				startDate,
				minDate,
				maxDate,
				dateDisplayMode: this.dateDisplayMode,
				category: this.categoryVal.trim(),
				tags,
				actions: cleanedActions,
				color: this.colorVal.trim(),
				...storagePayload,
			};
		} else {
			const value = parseLocaleNumber(this.valueStr);
			if (value === null) {
				new Notice(t("editor.errInvalidValue"));
				return;
			}

			const initialValue =
				this.initialValueStr.trim() === ""
					? 0
					: parseLocaleNumber(this.initialValueStr);
			if (initialValue === null) {
				new Notice(t("editor.errInvalidInitial"));
				return;
			}

			const min =
				this.minStr.trim() === "" ? null : parseLocaleNumber(this.minStr);
			if (this.minStr.trim() !== "" && min === null) {
				new Notice(t("editor.errInvalidMin"));
				return;
			}

			const max =
				this.maxStr.trim() === "" ? null : parseLocaleNumber(this.maxStr);
			if (this.maxStr.trim() !== "" && max === null) {
				new Notice(t("editor.errInvalidMax"));
				return;
			}

			if (min !== null && max !== null && min > max) {
				new Notice(t("editor.errMinMax"));
				return;
			}

			const goal =
				this.goalStr.trim() === "" ? null : parseLocaleNumber(this.goalStr);
			if (this.goalStr.trim() !== "" && goal === null) {
				new Notice(t("editor.errInvalidGoal"));
				return;
			}

			let decimals: number | null = null;
			if (this.decimalsStr.trim() !== "") {
				const parsedDec = parseLocaleNumber(this.decimalsStr);
				if (parsedDec === null || parsedDec < 0 || parsedDec > 10) {
					new Notice(t("editor.errInvalidDecimals"));
					return;
				}
				decimals = Math.floor(parsedDec);
			}

			payload = {
				id: this.idVal.trim() || slugifyId(title),
				kind: "number",
				displayStyle: this.displayStyle,
				title,
				value,
				initialValue,
				prefix: this.prefixVal.trim(),
				suffix: this.suffixVal.trim(),
				decimals,
				min,
				max,
				goal,
				category: this.categoryVal.trim(),
				tags,
				actions: cleanedActions,
				color: this.colorVal.trim(),
				...storagePayload,
			};
		}

		let saved: Counter | null;
		if (this.options.counter) {
			saved = await this.store.update(this.options.counter.id, payload);
			if (saved) {
				new Notice(t("editor.noticeUpdated", { title: saved.title }));
			}
		} else {
			saved = await this.store.create(payload);
			new Notice(t("editor.noticeCreated", { title: saved.title }));
		}

		if (saved && this.options.onSaved) {
			this.options.onSaved(saved);
		}
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
