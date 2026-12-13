import { App, Modal, Notice } from "obsidian";
import { Counter } from "../types";
import { CounterStore, isDateCounter } from "../store";
import { applyDirectInput, formatCounterValue } from "../math";
import {
	applyDirectDateInput,
	formatDateDeltaLabel,
	formatHumanDate,
	getTodayIso,
} from "../dateMath";
import { t } from "../i18n";

export class SetValueModal extends Modal {
	private inputEl!: HTMLInputElement;
	private previewEl!: HTMLElement;

	constructor(
		app: App,
		private readonly store: CounterStore,
		private readonly counter: Counter
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("kompteur-modal", "kompteur-set-value-modal");

		if (isDateCounter(this.counter)) {
			this.renderDateMode(contentEl);
		} else {
			this.renderNumberMode(contentEl);
		}
	}

	private renderDateMode(contentEl: HTMLElement): void {
		const locale = this.store.getEffectiveNumberLocale();
		const currentIso = this.counter.dateValue ?? getTodayIso();

		contentEl.createEl("h3", {
			text: t("setValue.title", { title: this.counter.title }),
		});

		contentEl.createDiv({
			cls: "kompteur-set-current",
			text: t("setValue.currentDate", {
				human: formatHumanDate(currentIso, locale, true),
				iso: currentIso,
			}),
		});

		if (this.counter.minDate || this.counter.maxDate) {
			const parts: string[] = [];
			if (this.counter.minDate) parts.push(`Min: ${this.counter.minDate}`);
			if (this.counter.maxDate) parts.push(`Max: ${this.counter.maxDate}`);
			contentEl.createDiv({
				cls: "kompteur-set-bounds",
				text: parts.join(" · "),
			});
		}

		const form = contentEl.createEl("form", { cls: "kompteur-set-form" });

		const datePicker = form.createEl("input", {
			type: "date",
			cls: "kompteur-set-date-picker",
		});
		datePicker.value = currentIso;

		this.inputEl = form.createEl("input", {
			type: "text",
			cls: "kompteur-set-input",
			placeholder: t("setValue.placeholderDate"),
		});
		this.inputEl.value = currentIso;

		const syncPicker = () => {
			if (datePicker.value) {
				this.inputEl.value = datePicker.value;
				this.updateDatePreview();
			}
		};
		datePicker.addEventListener("input", syncPicker);
		datePicker.addEventListener("change", syncPicker);

		form.createDiv({
			cls: "kompteur-set-hint",
			text: t("setValue.hintDate"),
		});

		this.previewEl = form.createDiv({ cls: "kompteur-set-preview" });
		this.updateDatePreview();

		this.inputEl.addEventListener("input", () => this.updateDatePreview());

		const footer = form.createDiv({ cls: "kompteur-modal-footer" });

		const cancelBtn = footer.createEl("button", {
			type: "button",
			text: t("common.cancel"),
		});
		cancelBtn.addEventListener("click", () => this.close());

		footer.createEl("button", {
			type: "submit",
			text: t("common.apply"),
			cls: "mod-cta",
		});

		form.addEventListener("submit", (evt) => {
			evt.preventDefault();
			void (async () => {
				const result = await this.store.setValue(
					this.counter.id,
					this.inputEl.value
				);
				if (result.error) {
					new Notice(result.error);
					return;
				}
				this.close();
			})();
		});

		window.setTimeout(() => {
			this.inputEl.focus();
			this.inputEl.select();
		}, 10);
	}

	private updateDatePreview(): void {
		const currentIso = this.counter.dateValue ?? getTodayIso();
		const res = applyDirectDateInput(currentIso, this.inputEl.value, {
			minDate: this.counter.minDate,
			maxDate: this.counter.maxDate,
		});

		this.previewEl.empty();
		this.previewEl.removeClass("is-error");

		if (res.error) {
			this.previewEl.addClass("is-error");
			this.previewEl.setText(res.error);
			return;
		}

		const locale = this.store.getEffectiveNumberLocale();
		const human = formatHumanDate(res.date, locale, true);
		const delta = formatDateDeltaLabel(res.date, "countdown", locale);
		this.previewEl.setText(
			t("setValue.previewDate", { human, delta: delta.primary })
		);
	}

	private renderNumberMode(contentEl: HTMLElement): void {
		const locale = this.store.getEffectiveNumberLocale();
		const formatOpts = {
			prefix: this.counter.prefix,
			suffix: this.counter.suffix,
			decimals: this.counter.decimals,
			locale,
		};

		contentEl.createEl("h3", {
			text: t("setValue.title", { title: this.counter.title }),
		});

		const currentFormatted = formatCounterValue(this.counter.value, formatOpts);
		contentEl.createDiv({
			cls: "kompteur-set-current",
			text: t("setValue.currentNumber", { value: currentFormatted }),
		});

		if (this.counter.min != null || this.counter.max != null) {
			const boundsParts: string[] = [];
			if (this.counter.min != null) boundsParts.push(`Min: ${this.counter.min}`);
			if (this.counter.max != null) boundsParts.push(`Max: ${this.counter.max}`);
			contentEl.createDiv({
				cls: "kompteur-set-bounds",
				text: boundsParts.join(" · "),
			});
		}

		const form = contentEl.createEl("form", { cls: "kompteur-set-form" });

		this.inputEl = form.createEl("input", {
			type: "text",
			cls: "kompteur-set-input",
			placeholder: t("setValue.placeholderNumber"),
		});
		this.inputEl.value = String(this.counter.value);

		form.createDiv({
			cls: "kompteur-set-hint",
			text: t("setValue.hintNumber"),
		});

		this.previewEl = form.createDiv({ cls: "kompteur-set-preview" });
		this.updateNumberPreview();

		this.inputEl.addEventListener("input", () => this.updateNumberPreview());

		const footer = form.createDiv({ cls: "kompteur-modal-footer" });

		const cancelBtn = footer.createEl("button", {
			type: "button",
			text: t("common.cancel"),
		});
		cancelBtn.addEventListener("click", () => this.close());

		footer.createEl("button", {
			type: "submit",
			text: t("common.apply"),
			cls: "mod-cta",
		});

		form.addEventListener("submit", (evt) => {
			evt.preventDefault();
			void (async () => {
				const result = await this.store.setValue(
					this.counter.id,
					this.inputEl.value
				);
				if (result.error) {
					new Notice(result.error);
					return;
				}
				this.close();
			})();
		});

		window.setTimeout(() => {
			this.inputEl.focus();
			this.inputEl.select();
		}, 10);
	}

	private updateNumberPreview(): void {
		const raw = this.inputEl.value;
		const res = applyDirectInput(this.counter.value, raw, {
			min: this.counter.min,
			max: this.counter.max,
		});

		this.previewEl.empty();
		this.previewEl.removeClass("is-error");

		if (res.error) {
			this.previewEl.addClass("is-error");
			this.previewEl.setText(res.error);
			return;
		}

		const locale = this.store.getEffectiveNumberLocale();
		const formatted = formatCounterValue(res.value, {
			prefix: this.counter.prefix,
			suffix: this.counter.suffix,
			decimals: this.counter.decimals,
			locale,
		});
		this.previewEl.setText(t("setValue.previewNumber", { value: formatted }));
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
