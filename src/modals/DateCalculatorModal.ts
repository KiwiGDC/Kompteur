import { App, Modal, setIcon } from "obsidian";
import { CounterStore } from "../store";
import {
	addDuration,
	calculateDateDifference,
	formatDateDeltaLabel,
	formatHumanDate,
	getIsoWeekNumber,
	getTodayIso,
} from "../dateMath";
import { CounterEditorModal } from "./CounterEditorModal";
import { insertOrShowSnippet } from "./SnippetModal";
import { t, TranslationKey } from "../i18n";

type CalcTab = "diff" | "offset";

export class DateCalculatorModal extends Modal {
	private activeTab: CalcTab = "diff";

	private startDateIso: string;
	private endDateIso: string;

	private baseDateIso: string;
	private direction: 1 | -1 = 1;
	private years = 0;
	private months = 0;
	private weeks = 0;
	private days = 7;
	private businessDays = 0;

	private tabBodyEl!: HTMLElement;
	private diffTabBtn!: HTMLButtonElement;
	private offsetTabBtn!: HTMLButtonElement;

	constructor(app: App, private readonly store: CounterStore) {
		super(app);
		const today = getTodayIso();
		this.startDateIso = today;
		this.endDateIso = addDuration(today, { days: 30 });
		this.baseDateIso = today;
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("kompteur-modal", "kompteur-date-calc-modal");

		const header = contentEl.createDiv({ cls: "kompteur-date-calc-header" });
		const iconEl = header.createSpan({ cls: "kompteur-dash-logo" });
		setIcon(iconEl, "calendar-clock");
		header.createEl("h2", { text: t("dateCalc.title") });

		const tabs = contentEl.createDiv({ cls: "kompteur-tabs" });

		this.diffTabBtn = tabs.createEl("button", {
			type: "button",
			text: t("dateCalc.tabDiff"),
			cls: "kompteur-tab-btn",
		});
		this.diffTabBtn.addEventListener("click", () => {
			this.activeTab = "diff";
			this.renderTab();
		});

		this.offsetTabBtn = tabs.createEl("button", {
			type: "button",
			text: t("dateCalc.tabOffset"),
			cls: "kompteur-tab-btn",
		});
		this.offsetTabBtn.addEventListener("click", () => {
			this.activeTab = "offset";
			this.renderTab();
		});

		this.tabBodyEl = contentEl.createDiv({ cls: "kompteur-date-calc-body" });
		this.renderTab();
	}

	private renderTab(): void {
		this.diffTabBtn.toggleClass("is-active", this.activeTab === "diff");
		this.offsetTabBtn.toggleClass("is-active", this.activeTab === "offset");

		this.tabBodyEl.empty();
		if (this.activeTab === "diff") {
			this.renderDiffTab();
		} else {
			this.renderOffsetTab();
		}
	}

	private renderDiffTab(): void {
		const locale = this.store.getEffectiveNumberLocale();
		const row = this.tabBodyEl.createDiv({ cls: "kompteur-date-pair-row" });

		const startField = row.createDiv({ cls: "kompteur-field" });
		const startHead = startField.createDiv({ cls: "kompteur-field-head" });
		startHead.createEl("label", {
			text: t("dateCalc.startDate"),
			cls: "kompteur-field-label",
		});
		const startTodayBtn = startHead.createEl("button", {
			type: "button",
			text: t("common.todayShort"),
			cls: "kompteur-mini-link",
		});
		const startInput = startField.createEl("input", { type: "date" });
		startInput.value = this.startDateIso;

		const swapBtn = row.createEl("button", {
			type: "button",
			cls: "clickable-icon kompteur-swap-btn",
			attr: {
				"aria-label": t("dateCalc.swapTooltip"),
				title: t("dateCalc.swapTooltip"),
			},
		});
		setIcon(swapBtn, "arrow-left-right");

		const endField = row.createDiv({ cls: "kompteur-field" });
		const endHead = endField.createDiv({ cls: "kompteur-field-head" });
		endHead.createEl("label", {
			text: t("dateCalc.endDate"),
			cls: "kompteur-field-label",
		});
		const endTodayBtn = endHead.createEl("button", {
			type: "button",
			text: t("common.todayShort"),
			cls: "kompteur-mini-link",
		});
		const endInput = endField.createEl("input", { type: "date" });
		endInput.value = this.endDateIso;

		const resultBox = this.tabBodyEl.createDiv({ cls: "kompteur-date-result" });

		const renderResult = () => {
			resultBox.empty();
			const diff = calculateDateDifference(this.startDateIso, this.endDateIso);
			if (!diff) {
				resultBox.createDiv({
					cls: "kompteur-set-preview is-error",
					text: t("dateCalc.invalidPair"),
				});
				return;
			}

			const hero = resultBox.createDiv({ cls: "kompteur-date-hero" });
			const dayUnit =
				diff.absDays > 1 ? t("dateCalc.daysUnit") : t("dateCalc.dayUnit");
			const signLabel =
				diff.sign === 0
					? t("dateCalc.sameDate")
					: diff.sign > 0
					? `${diff.absDays} ${dayUnit}`
					: `-${diff.absDays} ${dayUnit}`;
			hero.createDiv({ text: signLabel, cls: "kompteur-date-hero-main" });

			const breakdownParts: string[] = [];
			if (diff.years > 0) {
				breakdownParts.push(
					`${diff.years} ${
						diff.years > 1 ? t("dateCalc.yearsUnit") : t("dateCalc.yearUnit")
					}`
				);
			}
			if (diff.months > 0) {
				breakdownParts.push(`${diff.months} ${t("dateCalc.monthUnit")}`);
			}
			if (diff.days > 0 || breakdownParts.length === 0) {
				breakdownParts.push(
					`${diff.days} ${
						diff.days > 1 ? t("dateCalc.daysUnit") : t("dateCalc.dayUnit")
					}`
				);
			}
			hero.createDiv({
				text: breakdownParts.join(", "),
				cls: "kompteur-date-hero-sub",
			});

			const statsGrid = resultBox.createDiv({ cls: "kompteur-date-stats-grid" });
			const addStat = (label: string, value: string) => {
				const cell = statsGrid.createDiv({ cls: "kompteur-date-stat" });
				cell.createDiv({ text: label, cls: "kompteur-date-stat-label" });
				cell.createDiv({ text: value, cls: "kompteur-date-stat-val" });
			};

			const dShort = t("dateCalc.dayShort");
			const wShort = t("dateCalc.weekShort");
			addStat(t("dateCalc.businessDays"), `${diff.businessDays} ${dShort}`);
			addStat(t("dateCalc.weekendDays"), `${diff.weekendDays} ${dShort}`);
			addStat(
				t("dateCalc.inWeeks"),
				`${diff.weeks} ${wShort}${
					diff.remainingDaysAfterWeeks > 0
						? ` + ${diff.remainingDaysAfterWeeks} ${dShort}`
						: ""
				}`
			);
			addStat(
				t("dateCalc.inHours"),
				`${(diff.absDays * 24).toLocaleString(locale)} h`
			);

			const footer = resultBox.createDiv({ cls: "kompteur-date-calc-actions" });

			const insertBtn = footer.createEl("button", {
				type: "button",
				text: t("dateCalc.insertSummary"),
			});
			insertBtn.addEventListener("click", () => {
				const summary = `${formatHumanDate(
					this.startDateIso,
					locale
				)} → ${formatHumanDate(this.endDateIso, locale)} : ${
					diff.absDays
				} ${dShort} (${breakdownParts.join(", ")} · ${t(
					"dateDelta.businessShort",
					{ count: diff.businessDays }
				)})`;
				insertOrShowSnippet(
					this.app,
					summary,
					t("dateCalc.insertSummary"),
					t("dateCalc.summaryInserted")
				);
			});

			const createBtn = footer.createEl("button", {
				type: "button",
				text: t("dateCalc.createDateCounter"),
				cls: "mod-cta",
			});
			createBtn.addEventListener("click", () => {
				this.close();
				new CounterEditorModal(this.app, this.store, {
					defaults: {
						kind: "date",
						title: t("dateCalc.deadlineTitle", {
							date: formatHumanDate(this.endDateIso, locale),
						}),
						dateValue: this.endDateIso,
						initialDate: this.endDateIso,
						startDate: this.startDateIso,
						dateDisplayMode: "countdown",
					},
				}).open();
			});
		};

		const syncStart = () => {
			this.startDateIso = startInput.value;
			renderResult();
		};
		const syncEnd = () => {
			this.endDateIso = endInput.value;
			renderResult();
		};
		startInput.addEventListener("input", syncStart);
		startInput.addEventListener("change", syncStart);
		endInput.addEventListener("input", syncEnd);
		endInput.addEventListener("change", syncEnd);

		startTodayBtn.addEventListener("click", () => {
			this.startDateIso = getTodayIso();
			startInput.value = this.startDateIso;
			renderResult();
		});
		endTodayBtn.addEventListener("click", () => {
			this.endDateIso = getTodayIso();
			endInput.value = this.endDateIso;
			renderResult();
		});
		swapBtn.addEventListener("click", () => {
			const tmp = this.startDateIso;
			this.startDateIso = this.endDateIso;
			this.endDateIso = tmp;
			startInput.value = this.startDateIso;
			endInput.value = this.endDateIso;
			renderResult();
		});

		renderResult();
	}

	private renderOffsetTab(): void {
		const locale = this.store.getEffectiveNumberLocale();

		const topRow = this.tabBodyEl.createDiv({ cls: "kompteur-date-offset-top" });
		const baseField = topRow.createDiv({ cls: "kompteur-field" });
		const baseHead = baseField.createDiv({ cls: "kompteur-field-head" });
		baseHead.createEl("label", {
			text: t("dateCalc.refDate"),
			cls: "kompteur-field-label",
		});
		const todayBtn = baseHead.createEl("button", {
			type: "button",
			text: t("common.today"),
			cls: "kompteur-mini-link",
		});
		const baseInput = baseField.createEl("input", { type: "date" });
		baseInput.value = this.baseDateIso;

		const dirWrap = topRow.createDiv({ cls: "kompteur-field" });
		dirWrap.createEl("label", {
			text: t("dateCalc.operation"),
			cls: "kompteur-field-label",
		});
		const dirButtons = dirWrap.createDiv({ cls: "kompteur-segmented" });
		const addBtn = dirButtons.createEl("button", {
			type: "button",
			text: t("dateCalc.opAdd"),
			cls: `kompteur-seg-btn${this.direction === 1 ? " is-active" : ""}`,
		});
		const subBtn = dirButtons.createEl("button", {
			type: "button",
			text: t("dateCalc.opSub"),
			cls: `kompteur-seg-btn${this.direction === -1 ? " is-active" : ""}`,
		});

		const quickBar = this.tabBodyEl.createDiv({ cls: "kompteur-action-presets" });
		const presets: Array<
			[
				TranslationKey,
				Partial<{
					years: number;
					months: number;
					weeks: number;
					days: number;
					businessDays: number;
				}>
			]
		> = [
			["dateCalc.preset.7d", { days: 7 }],
			["dateCalc.preset.14d", { days: 14 }],
			["dateCalc.preset.30d", { days: 30 }],
			["dateCalc.preset.90d", { days: 90 }],
			["dateCalc.preset.10bd", { businessDays: 10 }],
			["dateCalc.preset.1m", { months: 1 }],
			["dateCalc.preset.6m", { months: 6 }],
			["dateCalc.preset.1y", { years: 1 }],
		];

		const durGrid = this.tabBodyEl.createDiv({ cls: "kompteur-date-dur-grid" });

		const makeNumField = (
			label: string,
			getVal: () => number,
			setVal: (n: number) => void
		): HTMLInputElement => {
			const field = durGrid.createDiv({ cls: "kompteur-field" });
			field.createEl("label", { text: label, cls: "kompteur-field-label" });
			const input = field.createEl("input", {
				type: "number",
				attr: { min: "0", step: "1" },
			});
			input.value = String(getVal());
			input.addEventListener("input", () => {
				const parsed = Math.max(0, Math.floor(Number(input.value) || 0));
				setVal(parsed);
				renderResult();
			});
			return input;
		};

		const yearsInput = makeNumField(
			t("dateCalc.unitYears"),
			() => this.years,
			(n) => (this.years = n)
		);
		const monthsInput = makeNumField(
			t("dateCalc.unitMonths"),
			() => this.months,
			(n) => (this.months = n)
		);
		const weeksInput = makeNumField(
			t("dateCalc.unitWeeks"),
			() => this.weeks,
			(n) => (this.weeks = n)
		);
		const daysInput = makeNumField(
			t("dateCalc.unitDays"),
			() => this.days,
			(n) => (this.days = n)
		);
		const bdInput = makeNumField(
			t("dateCalc.unitBusinessDays"),
			() => this.businessDays,
			(n) => (this.businessDays = n)
		);

		for (const [labelKey, spec] of presets) {
			const chip = quickBar.createEl("button", {
				type: "button",
				text: t(labelKey),
				cls: "kompteur-preset-chip",
			});
			chip.addEventListener("click", () => {
				this.years = spec.years ?? 0;
				this.months = spec.months ?? 0;
				this.weeks = spec.weeks ?? 0;
				this.days = spec.days ?? 0;
				this.businessDays = spec.businessDays ?? 0;
				yearsInput.value = String(this.years);
				monthsInput.value = String(this.months);
				weeksInput.value = String(this.weeks);
				daysInput.value = String(this.days);
				bdInput.value = String(this.businessDays);
				renderResult();
			});
		}

		const resultBox = this.tabBodyEl.createDiv({ cls: "kompteur-date-result" });

		const renderResult = () => {
			resultBox.empty();
			if (!this.baseDateIso) {
				resultBox.createDiv({
					cls: "kompteur-set-preview is-error",
					text: t("dateCalc.selectRefDate"),
				});
				return;
			}

			const sign = this.direction;
			const targetIso = addDuration(this.baseDateIso, {
				years: sign * this.years,
				months: sign * this.months,
				weeks: sign * this.weeks,
				days: sign * this.days,
				businessDays: sign * this.businessDays,
			});

			const humanFull = formatHumanDate(targetIso, locale, true);
			const isoWeek = getIsoWeekNumber(targetIso);
			const deltaToday = formatDateDeltaLabel(targetIso, "detailed", locale);

			const hero = resultBox.createDiv({ cls: "kompteur-date-hero" });
			hero.createDiv({
				text: humanFull.charAt(0).toUpperCase() + humanFull.slice(1),
				cls: "kompteur-date-hero-main",
			});
			hero.createDiv({
				text: `${targetIso}${
					isoWeek ? ` · ${t("dateCalc.isoWeek", { week: isoWeek })}` : ""
				} · ${deltaToday.primary}`,
				cls: "kompteur-date-hero-sub",
			});

			const footer = resultBox.createDiv({ cls: "kompteur-date-calc-actions" });

			const insertIsoBtn = footer.createEl("button", {
				type: "button",
				text: t("dateCalc.insertDate", { date: targetIso }),
			});
			insertIsoBtn.addEventListener("click", () => {
				insertOrShowSnippet(
					this.app,
					targetIso,
					t("dateCalc.insertDate", { date: targetIso }),
					t("dateCalc.dateInserted", { date: targetIso })
				);
			});

			const createBtn = footer.createEl("button", {
				type: "button",
				text: t("dateCalc.createFromDate"),
				cls: "mod-cta",
			});
			createBtn.addEventListener("click", () => {
				this.close();
				new CounterEditorModal(this.app, this.store, {
					defaults: {
						kind: "date",
						title: t("dateCalc.goalDateTitle", {
							date: formatHumanDate(targetIso, locale),
						}),
						dateValue: targetIso,
						initialDate: targetIso,
						startDate: this.direction === 1 ? this.baseDateIso : undefined,
						dateDisplayMode: "countdown",
					},
				}).open();
			});
		};

		const syncBase = () => {
			this.baseDateIso = baseInput.value;
			renderResult();
		};
		baseInput.addEventListener("input", syncBase);
		baseInput.addEventListener("change", syncBase);
		todayBtn.addEventListener("click", () => {
			this.baseDateIso = getTodayIso();
			baseInput.value = this.baseDateIso;
			renderResult();
		});
		addBtn.addEventListener("click", () => {
			this.direction = 1;
			addBtn.addClass("is-active");
			subBtn.removeClass("is-active");
			renderResult();
		});
		subBtn.addEventListener("click", () => {
			this.direction = -1;
			subBtn.addClass("is-active");
			addBtn.removeClass("is-active");
			renderResult();
		});

		renderResult();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
