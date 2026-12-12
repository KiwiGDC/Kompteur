import { App, FuzzyMatch, FuzzySuggestModal } from "obsidian";
import { Counter } from "../types";
import { CounterStore, isDateCounter } from "../store";
import { formatCounterValue } from "../math";
import { formatDateDeltaLabel, getTodayIso } from "../dateMath";
import { t } from "../i18n";

export interface CounterPickerItem {
	kind: "counter" | "category" | "tag" | "all";
	label: string;
	sublabel: string;
	counter?: Counter;
	category?: string;
	tag?: string;
}

export class CounterPickerModal extends FuzzySuggestModal<CounterPickerItem> {
	constructor(
		app: App,
		private readonly store: CounterStore,
		private readonly options: {
			placeholder?: string;
			includeGroupOptions?: boolean;
			onChoose: (item: CounterPickerItem) => void;
		}
	) {
		super(app);
		this.setPlaceholder(
			options.placeholder ?? t("picker.defaultPlaceholder")
		);
	}

	getItems(): CounterPickerItem[] {
		const locale = this.store.getEffectiveNumberLocale();
		const items: CounterPickerItem[] = this.store.getAll().map((counter) => {
			const formatted = isDateCounter(counter)
				? `${
						formatDateDeltaLabel(
							counter.dateValue ?? getTodayIso(),
							counter.dateDisplayMode ?? "countdown",
							locale
						).primary
				  } (${counter.dateValue ?? getTodayIso()})`
				: formatCounterValue(counter.value, {
						prefix: counter.prefix,
						suffix: counter.suffix,
						decimals: counter.decimals,
						locale,
				  });
			const metaParts = [formatted, `id: ${counter.id}`];
			if (counter.category) metaParts.push(counter.category);
			if (counter.tags.length > 0) {
				metaParts.push(counter.tags.map((tag) => `#${tag}`).join(" "));
			}

			return {
				kind: "counter",
				label: counter.title,
				sublabel: metaParts.join(" · "),
				counter,
			};
		});

		if (this.options.includeGroupOptions) {
			for (const cat of this.store.getCategories()) {
				items.push({
					kind: "category",
					label: t("picker.categoryLabel", { category: cat }),
					sublabel: t("picker.categorySub", { category: cat }),
					category: cat,
				});
			}

			for (const tag of this.store.getTags()) {
				items.push({
					kind: "tag",
					label: t("picker.tagLabel", { tag }),
					sublabel: t("picker.tagSub", { tag }),
					tag,
				});
			}

			items.push({
				kind: "all",
				label: t("picker.allLabel"),
				sublabel: t("picker.allSub"),
			});
		}

		return items;
	}

	getItemText(item: CounterPickerItem): string {
		return `${item.label} ${item.sublabel}`;
	}

	renderSuggestion(match: FuzzyMatch<CounterPickerItem>, el: HTMLElement): void {
		const item = match.item;
		el.addClass("kompteur-picker-item");
		el.createDiv({ text: item.label, cls: "kompteur-picker-title" });
		el.createDiv({ text: item.sublabel, cls: "kompteur-picker-sub" });
	}

	onChooseItem(item: CounterPickerItem): void {
		this.options.onChoose(item);
	}
}
