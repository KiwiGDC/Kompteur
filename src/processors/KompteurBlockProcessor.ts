import {
	App,
	MarkdownPostProcessorContext,
	MarkdownRenderChild,
	Notice,
	parseYaml,
	setIcon,
} from "obsidian";
import { CounterStore } from "../store";
import { KompteurBlockConfig } from "../types";
import { parseKompteurBlock } from "../parser";
import { renderCounterCard } from "../components/CounterCard";
import { CounterEditorModal } from "../modals/CounterEditorModal";
import { t } from "../i18n";

export class KompteurBlockRenderChild extends MarkdownRenderChild {
	private unsubscribe?: () => void;
	private readonly config: KompteurBlockConfig;

	constructor(
		containerEl: HTMLElement,
		private readonly app: App,
		private readonly store: CounterStore,
		source: string,
		private readonly openDashboard: () => void
	) {
		super(containerEl);
		this.config = parseKompteurBlock(source);
	}

	onload(): void {
		this.render();
		this.unsubscribe = this.store.subscribe(() => {
			this.render();
		});
	}

	onunload(): void {
		if (this.unsubscribe) {
			this.unsubscribe();
			this.unsubscribe = undefined;
		}
	}

	private isCollectionMode(): boolean {
		return Boolean(
			this.config.all ||
				(this.config.ids && this.config.ids.length > 0) ||
				(this.config.category && !this.config.id && !this.config.title) ||
				(this.config.tag && !this.config.id && !this.config.title)
		);
	}

	private render(): void {
		const el = this.containerEl;
		el.empty();
		el.addClass("kompteur-embed");

		if (
			!this.isCollectionMode() &&
			!this.config.id &&
			!this.config.title
		) {
			this.renderHelpBox(el);
			return;
		}

		if (this.isCollectionMode()) {
			const counters = this.store.query({
				ids: this.config.ids,
				category: this.config.category,
				tag: this.config.tag,
			});

			if (counters.length === 0) {
				this.renderEmptyCollection(el);
				return;
			}

			const isProgressLayout =
				this.config.displayStyle === "progress" ||
				this.config.layout === "progress";
			const useCompact =
				!isProgressLayout &&
				(this.config.compact ?? this.config.layout === "list");
			const wrapper = el.createDiv({
				cls:
					isProgressLayout || this.config.layout === "list" || useCompact
						? "kompteur-embed-list"
						: "kompteur-embed-grid",
			});

			for (const counter of counters) {
				renderCounterCard(wrapper, this.app, this.store, counter, {
					compact: useCompact,
					displayStyle: this.config.displayStyle,
					showLabel: this.config.showLabel,
					readonly: this.config.readonly,
					showGoal: this.config.showGoal,
					showTags: this.config.showTags,
					showDelete: false,
				});
			}
			return;
		}

		const counter = this.store.findByIdOrTitle(
			this.config.id,
			this.config.title
		);

		if (!counter) {
			this.renderMissingCounter(el);
			return;
		}

		const singleStyle = this.config.displayStyle ?? counter.displayStyle;
		const singleWrap = el.createDiv({
			cls:
				singleStyle === "progress"
					? "kompteur-embed-progress-single"
					: "kompteur-embed-single",
		});
		renderCounterCard(singleWrap, this.app, this.store, counter, {
			compact: this.config.compact,
			displayStyle: this.config.displayStyle,
			showLabel: this.config.showLabel,
			readonly: this.config.readonly,
			showGoal: this.config.showGoal,
			showTags: this.config.showTags,
			showDelete: false,
		});
	}

	private renderMissingCounter(el: HTMLElement): void {
		const label = this.config.title || this.config.id || t("editor.titleNew");
		const box = el.createDiv({ cls: "kompteur-embed-missing" });

		const top = box.createDiv({ cls: "kompteur-embed-missing-header" });
		const iconEl = top.createSpan({ cls: "kompteur-embed-missing-icon" });
		setIcon(iconEl, "plus-circle");
		top.createSpan({
			text: t("block.missingTitle", { label }),
			cls: "kompteur-embed-missing-title",
		});

		const defaults = {
			id: this.config.id,
			kind: this.config.kind,
			displayStyle: this.config.displayStyle,
			title: this.config.title || this.config.id || t("editor.titleNew"),
			value: this.config.value,
			initialValue: this.config.initialValue,
			dateValue: this.config.dateValue,
			startDate: this.config.startDate,
			minDate: this.config.minDate,
			maxDate: this.config.maxDate,
			dateDisplayMode: this.config.dateDisplayMode,
			prefix: this.config.prefix,
			suffix: this.config.suffix,
			decimals: this.config.decimals,
			min: this.config.min,
			max: this.config.max,
			goal: this.config.goal,
			category: this.config.category,
			tags: this.config.tags,
			actions: this.config.actions,
		};

		const btns = box.createDiv({ cls: "kompteur-embed-missing-actions" });

		const quickBtn = btns.createEl("button", {
			type: "button",
			text: t("block.createNow"),
			cls: "mod-cta",
		});
		quickBtn.addEventListener("click", () => {
			void (async () => {
				const created = await this.store.create(defaults);
				new Notice(t("block.createdNotice", { title: created.title }));
			})();
		});

		const configBtn = btns.createEl("button", {
			type: "button",
			text: t("block.configure"),
		});
		configBtn.addEventListener("click", () => {
			new CounterEditorModal(this.app, this.store, { defaults }).open();
		});
	}

	private renderEmptyCollection(el: HTMLElement): void {
		const box = el.createDiv({ cls: "kompteur-embed-missing" });
		const filterDesc = this.config.category
			? t("block.filterCategory", { category: this.config.category })
			: this.config.tag
			? t("block.filterTag", { tag: this.config.tag })
			: t("block.filterGeneric");

		box.createDiv({
			text: t("block.emptyFilter", { filter: filterDesc }),
			cls: "kompteur-embed-missing-title",
		});

		const btns = box.createDiv({ cls: "kompteur-embed-missing-actions" });
		const createBtn = btns.createEl("button", {
			type: "button",
			text: t("dashboard.createFirst"),
			cls: "mod-cta",
		});
		createBtn.addEventListener("click", () => {
			new CounterEditorModal(this.app, this.store, {
				defaults: {
					category: this.config.category,
					tags: this.config.tag ? [this.config.tag] : undefined,
				},
			}).open();
		});
	}

	private renderHelpBox(el: HTMLElement): void {
		const box = el.createDiv({ cls: "kompteur-embed-help" });
		box.createDiv({
			text: t("block.helpTitle"),
			cls: "kompteur-embed-help-title",
		});
		const pre = box.createEl("pre");
		pre.createEl("code", {
			text: [
				"id: budget-mensuel",
				"display: progress",
				"# category: Finances",
				"# tag: sport",
				"# all: true",
			].join("\n"),
		});
		const btn = box.createEl("button", {
			type: "button",
			text: t("block.openDashboard"),
		});
		btn.addEventListener("click", () => this.openDashboard());
	}
}

export function createKompteurBlockProcessor(
	app: App,
	store: CounterStore,
	openDashboard: () => void
) {
	return (
		source: string,
		el: HTMLElement,
		ctx: MarkdownPostProcessorContext
	): void => {
		const child = new KompteurBlockRenderChild(
			el,
			app,
			store,
			source,
			openDashboard
		);
		ctx.addChild(child);
	};
}

/**
 * Renders ```kompteur-data``` blocks (used inside single-file Markdown registry)
 * as a clean collapsible <details> block in Reading View while staying plain YAML in Source Mode.
 */
export function renderKompteurDataBlock(source: string, el: HTMLElement): void {
	el.empty();
	let count = 0;
	try {
		const parsed = parseYaml(source) as { counters?: unknown[] } | null;
		if (parsed && Array.isArray(parsed.counters)) {
			count = parsed.counters.length;
		}
	} catch {
		// ignore parse error in preview
	}

	const details = el.createEl("details", { cls: "kompteur-registry-details" });
	details.createEl("summary", {
		text: t("block.registryDataSummary", { count }),
	});
	const pre = details.createEl("pre");
	pre.createEl("code", { text: source.trim() });
}
