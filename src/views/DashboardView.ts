import { ItemView, Notice, WorkspaceLeaf, setIcon } from "obsidian";
import { CounterSortBy, DashboardLayout } from "../types";
import { CounterStore } from "../store";
import { renderCounterCard } from "../components/CounterCard";
import { CounterEditorModal } from "../modals/CounterEditorModal";
import { DateCalculatorModal } from "../modals/DateCalculatorModal";
import { downloadCountersJSON, promptImportCountersJSON } from "../io";
import { getResolvedLanguage, ResolvedLanguage, t } from "../i18n";

export const VIEW_TYPE_KOMPTEUR = "kompteur-dashboard";

export class KompteurDashboardView extends ItemView {
	private unsubscribe?: () => void;

	private searchQuery = "";
	private selectedCategory = "";
	private selectedTag = "";
	private sortBy: CounterSortBy = "updated-desc";
	private layout: DashboardLayout;
	private renderedLang: ResolvedLanguage;

	private countBadgeEl!: HTMLElement;
	private categorySelectEl!: HTMLSelectElement;
	private tagsBarEl!: HTMLElement;
	private cardsContainerEl!: HTMLElement;
	private layoutToggleBtn!: HTMLButtonElement;

	constructor(leaf: WorkspaceLeaf, private readonly store: CounterStore) {
		super(leaf);
		this.layout = store.getSettings().defaultLayout;
		this.renderedLang = getResolvedLanguage();
	}

	getViewType(): string {
		return VIEW_TYPE_KOMPTEUR;
	}

	getDisplayText(): string {
		return t("dashboard.title");
	}

	getIcon(): string {
		return "tally-5";
	}

	async onOpen(): Promise<void> {
		this.renderedLang = getResolvedLanguage();
		this.buildShell();
		this.renderDynamicContent();

		this.unsubscribe = this.store.subscribe(() => {
			const nextLang = getResolvedLanguage();
			if (nextLang !== this.renderedLang) {
				this.renderedLang = nextLang;
				this.buildShell();
			}
			this.renderDynamicContent();
		});
	}

	async onClose(): Promise<void> {
		if (this.unsubscribe) {
			this.unsubscribe();
			this.unsubscribe = undefined;
		}
		this.contentEl.empty();
	}

	private buildShell(): void {
		const container = this.contentEl;
		container.empty();
		container.addClass("kompteur-dashboard");

		// --- Top Header ---
		const header = container.createDiv({ cls: "kompteur-dash-header" });
		const titleWrap = header.createDiv({ cls: "kompteur-dash-title-wrap" });

		const titleIcon = titleWrap.createSpan({ cls: "kompteur-dash-logo" });
		setIcon(titleIcon, "tally-5");
		titleWrap.createEl("h2", {
			text: t("dashboard.title"),
			cls: "kompteur-dash-title",
		});
		this.countBadgeEl = titleWrap.createSpan({ cls: "kompteur-dash-count" });

		const actionsBar = header.createDiv({ cls: "kompteur-dash-actions" });

		const newBtn = actionsBar.createEl("button", {
			type: "button",
			cls: "mod-cta kompteur-dash-new-btn",
		});
		const plusSpan = newBtn.createSpan({ cls: "kompteur-btn-icon" });
		setIcon(plusSpan, "plus");
		newBtn.createSpan({ text: t("dashboard.new") });
		newBtn.addEventListener("click", () => {
			new CounterEditorModal(this.app, this.store, {
				defaults: {
					category: this.selectedCategory || undefined,
					tags: this.selectedTag ? [this.selectedTag] : undefined,
				},
			}).open();
		});

		const dateCalcBtn = actionsBar.createEl("button", {
			type: "button",
			cls: "clickable-icon kompteur-dash-icon-btn",
			attr: {
				"aria-label": t("dashboard.dateCalc"),
				title: t("dashboard.dateCalc"),
			},
		});
		setIcon(dateCalcBtn, "calendar-clock");
		dateCalcBtn.addEventListener("click", () => {
			new DateCalculatorModal(this.app, this.store).open();
		});

		const importBtn = actionsBar.createEl("button", {
			type: "button",
			cls: "clickable-icon kompteur-dash-icon-btn",
			attr: {
				"aria-label": t("dashboard.importTooltip"),
				title: t("dashboard.importTooltip"),
			},
		});
		setIcon(importBtn, "upload");
		importBtn.addEventListener("click", () => {
			promptImportCountersJSON(this.store, "merge");
		});

		const exportBtn = actionsBar.createEl("button", {
			type: "button",
			cls: "clickable-icon kompteur-dash-icon-btn",
			attr: {
				"aria-label": t("dashboard.exportTooltip"),
				title: t("dashboard.exportTooltip"),
			},
		});
		setIcon(exportBtn, "download");
		exportBtn.addEventListener("click", () => {
			downloadCountersJSON(this.store);
		});

		this.layoutToggleBtn = actionsBar.createEl("button", {
			type: "button",
			cls: "clickable-icon kompteur-dash-icon-btn",
			attr: {
				"aria-label": t("dashboard.switchToCompact"),
			},
		});
		this.updateLayoutToggleIcon();
		this.layoutToggleBtn.addEventListener("click", () => {
			this.layout =
				this.layout === "grid"
					? "compact"
					: this.layout === "compact"
					? "progress"
					: "grid";
			this.updateLayoutToggleIcon();
			this.renderDynamicContent();
		});

		// --- Filters Toolbar ---
		const filtersBar = container.createDiv({ cls: "kompteur-dash-filters" });

		const searchWrap = filtersBar.createDiv({ cls: "kompteur-search-wrap" });
		const searchIcon = searchWrap.createSpan({ cls: "kompteur-search-icon" });
		setIcon(searchIcon, "search");
		const searchInput = searchWrap.createEl("input", {
			type: "search",
			placeholder: t("dashboard.searchPlaceholder"),
			cls: "kompteur-search-input",
		});
		searchInput.value = this.searchQuery;
		searchInput.addEventListener("input", () => {
			this.searchQuery = searchInput.value;
			this.renderCardsOnly();
		});

		this.categorySelectEl = filtersBar.createEl("select", {
			cls: "kompteur-filter-select",
			attr: { "aria-label": t("dashboard.filterCategoryAria") },
		});
		this.categorySelectEl.addEventListener("change", () => {
			this.selectedCategory = this.categorySelectEl.value;
			this.renderCardsOnly();
		});

		const sortSelect = filtersBar.createEl("select", {
			cls: "kompteur-filter-select",
			attr: { "aria-label": t("dashboard.sortAria") },
		});
		const sortOptions: Array<[CounterSortBy, string]> = [
			["updated-desc", t("dashboard.sort.updatedDesc")],
			["title-asc", t("dashboard.sort.titleAsc")],
			["value-desc", t("dashboard.sort.valueDesc")],
			["value-asc", t("dashboard.sort.valueAsc")],
			["progress-desc", t("dashboard.sort.progressDesc")],
			["created-desc", t("dashboard.sort.createdDesc")],
		];
		for (const [val, label] of sortOptions) {
			const opt = sortSelect.createEl("option", { value: val, text: label });
			if (val === this.sortBy) opt.selected = true;
		}
		sortSelect.addEventListener("change", () => {
			this.sortBy = sortSelect.value as CounterSortBy;
			this.renderCardsOnly();
		});

		// --- Tags Bar ---
		this.tagsBarEl = container.createDiv({ cls: "kompteur-dash-tags-bar" });

		// --- Cards Area ---
		this.cardsContainerEl = container.createDiv({ cls: "kompteur-dash-content" });
	}

	private updateLayoutToggleIcon(): void {
		this.layoutToggleBtn.empty();
		if (this.layout === "grid") {
			setIcon(this.layoutToggleBtn, "list");
			this.layoutToggleBtn.setAttr("title", t("dashboard.switchToCompact"));
		} else if (this.layout === "compact") {
			setIcon(this.layoutToggleBtn, "sliders-horizontal");
			this.layoutToggleBtn.setAttr("title", t("dashboard.switchToProgress"));
		} else {
			setIcon(this.layoutToggleBtn, "layout-grid");
			this.layoutToggleBtn.setAttr("title", t("dashboard.switchToGrid"));
		}
	}

	private renderDynamicContent(): void {
		this.renderCategorySelect();
		this.renderTagsBar();
		this.renderCardsOnly();
	}

	private renderCategorySelect(): void {
		const categories = this.store.getCategories();
		if (
			this.selectedCategory &&
			!categories.some(
				(c) => c.toLowerCase() === this.selectedCategory.toLowerCase()
			)
		) {
			this.selectedCategory = "";
		}

		this.categorySelectEl.empty();
		const allOpt = this.categorySelectEl.createEl("option", {
			value: "",
			text: t("dashboard.allCategories"),
		});
		if (!this.selectedCategory) allOpt.selected = true;

		for (const cat of categories) {
			const opt = this.categorySelectEl.createEl("option", {
				value: cat,
				text: cat,
			});
			if (cat.toLowerCase() === this.selectedCategory.toLowerCase()) {
				opt.selected = true;
			}
		}
	}

	private renderTagsBar(): void {
		const tags = this.store.getTags();
		this.tagsBarEl.empty();

		if (
			this.selectedTag &&
			!tags.some((tg) => tg.toLowerCase() === this.selectedTag.toLowerCase())
		) {
			this.selectedTag = "";
		}

		if (tags.length === 0) {
			this.tagsBarEl.addClass("is-hidden");
			return;
		}

		this.tagsBarEl.removeClass("is-hidden");

		const allChip = this.tagsBarEl.createEl("button", {
			type: "button",
			text: t("dashboard.allTags"),
			cls: `kompteur-filter-chip${!this.selectedTag ? " is-active" : ""}`,
		});
		allChip.addEventListener("click", () => {
			this.selectedTag = "";
			this.renderTagsBar();
			this.renderCardsOnly();
		});

		for (const tag of tags) {
			const isActive =
				this.selectedTag.toLowerCase() === tag.toLowerCase();
			const chip = this.tagsBarEl.createEl("button", {
				type: "button",
				text: `#${tag}`,
				cls: `kompteur-filter-chip${isActive ? " is-active" : ""}`,
			});
			chip.addEventListener("click", () => {
				this.selectedTag = isActive ? "" : tag;
				this.renderTagsBar();
				this.renderCardsOnly();
			});
		}
	}

	private renderCardsOnly(): void {
		const total = this.store.getAll().length;
		const filtered = this.store.query({
			search: this.searchQuery,
			category: this.selectedCategory,
			tag: this.selectedTag,
			sort: this.sortBy,
		});

		this.countBadgeEl.setText(
			filtered.length === total
				? `${total}`
				: `${filtered.length} / ${total}`
		);

		this.cardsContainerEl.empty();

		if (total === 0) {
			this.renderEmptyState();
			return;
		}

		if (filtered.length === 0) {
			const noMatch = this.cardsContainerEl.createDiv({
				cls: "kompteur-empty-state",
			});
			noMatch.createEl("p", { text: t("dashboard.noMatches") });
			const resetFilterBtn = noMatch.createEl("button", {
				type: "button",
				text: t("dashboard.resetFilters"),
			});
			resetFilterBtn.addEventListener("click", () => {
				this.searchQuery = "";
				this.selectedCategory = "";
				this.selectedTag = "";
				const input = this.contentEl.querySelector<HTMLInputElement>(
					".kompteur-search-input"
				);
				if (input) input.value = "";
				this.renderDynamicContent();
			});
			return;
		}

		const grid = this.cardsContainerEl.createDiv({
			cls: this.layout === "grid" ? "kompteur-grid" : "kompteur-list",
		});

		for (const counter of filtered) {
			renderCounterCard(grid, this.app, this.store, counter, {
				displayStyle:
					this.layout === "progress"
						? "progress"
						: this.layout === "compact"
						? "compact"
						: undefined,
				onCategoryClick: (cat) => {
					this.selectedCategory =
						this.selectedCategory.toLowerCase() === cat.toLowerCase()
							? ""
							: cat;
					this.renderDynamicContent();
				},
				onTagClick: (tag) => {
					this.selectedTag =
						this.selectedTag.toLowerCase() === tag.toLowerCase()
							? ""
							: tag;
					this.renderDynamicContent();
				},
			});
		}
	}

	private renderEmptyState(): void {
		const empty = this.cardsContainerEl.createDiv({
			cls: "kompteur-empty-state",
		});

		const iconEl = empty.createDiv({ cls: "kompteur-empty-icon" });
		setIcon(iconEl, "tally-5");

		empty.createEl("h3", { text: t("dashboard.emptyTitle") });
		empty.createEl("p", { text: t("dashboard.emptyDesc") });

		const btnRow = empty.createDiv({ cls: "kompteur-empty-actions" });

		const createBtn = btnRow.createEl("button", {
			type: "button",
			text: t("dashboard.createFirst"),
			cls: "mod-cta",
		});
		createBtn.addEventListener("click", () => {
			new CounterEditorModal(this.app, this.store).open();
		});

		const sampleBtn = btnRow.createEl("button", {
			type: "button",
			text: t("dashboard.loadExamples"),
		});
		sampleBtn.addEventListener("click", () => {
			void (async () => {
				await this.store.seedExamples();
				new Notice(t("dashboard.examplesAdded"));
			})();
		});
	}
}
