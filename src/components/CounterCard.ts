import { App, Notice, setIcon } from "obsidian";
import { Counter, CounterDisplayStyle } from "../types";
import { CounterStore, isDateCounter } from "../store";
import { resolveEffectiveStorage } from "../storage";
import {
	calculateGoalProgress,
	formatCounterValue,
	getContrastTextColor,
	isValidHexColor,
} from "../math";
import {
	calculateDateProgress,
	formatDateDeltaLabel,
	formatHumanDate,
	getTodayIso,
} from "../dateMath";
import { buildKompteurCodeBlock } from "../parser";
import { ConfirmModal } from "../modals/ConfirmModal";
import { CounterEditorModal } from "../modals/CounterEditorModal";
import { SetValueModal } from "../modals/SetValueModal";
import { insertOrShowSnippet } from "../modals/SnippetModal";
import { t } from "../i18n";

export interface CounterCardRenderOptions {
	compact?: boolean;
	displayStyle?: CounterDisplayStyle;
	showLabel?: boolean;
	readonly?: boolean;
	showGoal?: boolean;
	showTags?: boolean;
	showDelete?: boolean;
	onTagClick?: (tag: string) => void;
	onCategoryClick?: (category: string) => void;
}

function stopLivePreviewIntercept(el: HTMLElement): void {
	el.addEventListener("mousedown", (e) => {
		e.stopPropagation();
	});
}

function getLinkedNotePath(counter: Counter, store: CounterStore): string | null {
	const settings = store.getSettings();
	const effective = resolveEffectiveStorage(counter, settings);
	if (effective === "note-property" && counter.linkedNotePath) {
		return counter.linkedNotePath;
	}
	if (effective === "markdown-folder") {
		const folder = (settings.markdownFolderPath || "Kompteurs").replace(/\/+$/, "");
		return `${folder}/${counter.id}.md`;
	}
	return null;
}

function renderProgressOnlyCard(
	container: HTMLElement,
	app: App,
	store: CounterStore,
	counter: Counter,
	options: CounterCardRenderOptions
): HTMLElement {
	const settings = store.getSettings();
	const locale = store.getEffectiveNumberLocale();
	const readonly = options.readonly ?? false;
	const showLabel = options.showLabel ?? true;
	const showDelete = options.showDelete ?? true;

	const formatOpts = {
		prefix: counter.prefix,
		suffix: counter.suffix,
		decimals: counter.decimals,
		locale,
	};

	const wrap = container.createDiv({
		cls: `kompteur-progress-only${showLabel ? "" : " is-bare"}`,
		attr: { "data-counter-id": counter.id },
	});
	stopLivePreviewIntercept(wrap);

	if (counter.color) {
		wrap.setCssProps({ "--kompteur-accent": counter.color });
	}

	let percent = 0;
	let reached = false;
	let hasTarget = false;
	let rightSummary = "";

	if (isDateCounter(counter)) {
		const targetIso = counter.dateValue ?? getTodayIso();
		const prog = calculateDateProgress(counter.startDate, targetIso);
		const delta = formatDateDeltaLabel(targetIso, "countdown", locale);
		if (prog) {
			percent = prog.percent;
			reached = prog.reached;
			hasTarget = true;
			rightSummary = `${delta.primary} · ${Math.round(percent)}%`;
		} else {
			rightSummary = `${delta.primary} (${t("card.noStartDate")})`;
		}
	} else {
		const effectiveGoal = counter.goal ?? counter.max;
		const prog = calculateGoalProgress(counter.value, effectiveGoal, counter.min);
		if (prog && effectiveGoal != null) {
			percent = prog.percent;
			reached = prog.reached;
			hasTarget = true;
			rightSummary = `${formatCounterValue(
				counter.value,
				formatOpts
			)} / ${formatCounterValue(effectiveGoal, formatOpts)} (${Math.round(percent)}%)`;
		} else {
			rightSummary = `${formatCounterValue(counter.value, formatOpts)} (${t(
				"card.noGoal"
			)})`;
		}
	}

	if (reached) {
		wrap.addClass("is-reached");
	}

	if (showLabel) {
		const top = wrap.createDiv({ cls: "kompteur-progress-only-header" });
		top.createSpan({
			text: counter.title,
			cls: "kompteur-progress-only-title",
		});

		const right = top.createDiv({ cls: "kompteur-progress-only-right" });
		right.createSpan({
			text: rightSummary,
			cls: "kompteur-progress-only-meta",
		});

		if (!readonly) {
			const tools = right.createDiv({ cls: "kompteur-progress-only-tools" });

			const editBtn = tools.createEl("button", {
				type: "button",
				cls: "clickable-icon kompteur-tool-btn",
				attr: {
					"aria-label": t("card.editTooltip"),
					title: t("card.editTooltip"),
				},
			});
			setIcon(editBtn, "pencil");
			editBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				const fresh = store.getById(counter.id) ?? counter;
				new CounterEditorModal(app, store, { counter: fresh }).open();
			});

			const insertBtn = tools.createEl("button", {
				type: "button",
				cls: "clickable-icon kompteur-tool-btn",
				attr: {
					"aria-label": t("card.insertProgressBlockTooltip"),
					title: t("card.insertProgressBlockTooltip"),
				},
			});
			setIcon(insertBtn, "code");
			insertBtn.addEventListener("click", (e) => {
				e.stopPropagation();
				const snippet = buildKompteurCodeBlock({
					id: counter.id,
					displayStyle: "progress",
				});
				insertOrShowSnippet(
					app,
					`${snippet}\n`,
					t("card.insertProgressBlockTooltip"),
					t("card.insertProgressNotice", { title: counter.title })
				);
			});

			if (showDelete) {
				const delBtn = tools.createEl("button", {
					type: "button",
					cls: "clickable-icon kompteur-tool-btn kompteur-danger-icon",
					attr: {
						"aria-label": t("card.deleteTooltip"),
						title: t("card.deleteTooltip"),
					},
				});
				setIcon(delBtn, "trash-2");
				delBtn.addEventListener("click", (e) => {
					e.stopPropagation();
					const doDelete = async () => {
						await store.delete(counter.id);
						new Notice(t("card.deleteNotice", { title: counter.title }));
					};
					if (settings.confirmBeforeDelete) {
						new ConfirmModal(app, {
							title: t("card.deleteConfirmTitle"),
							message: t("card.deleteConfirmMsg", { title: counter.title }),
							confirmText: t("common.delete"),
							isDanger: true,
							onConfirm: doDelete,
						}).open();
					} else {
						void doDelete();
					}
				});
			}
		}
	}

	const barBtn = wrap.createEl("button", {
		type: "button",
		cls: `kompteur-progress-only-bar${hasTarget ? "" : " is-unconfigured"}${
			readonly ? " is-readonly" : ""
		}`,
		attr: {
			title: hasTarget
				? `${counter.title}: ${rightSummary}${
						readonly ? "" : ` — ${t("card.progressClickHint")}`
				  }`
				: `${counter.title}: ${t("card.progressUnconfiguredHint")}`,
			"aria-label": `${counter.title} ${Math.round(percent)}%`,
		},
	});

	const fill = barBtn.createDiv({ cls: "kompteur-progress-only-fill" });
	fill.setCssProps({ width: `${hasTarget ? percent : 0}%` });

	if (!showLabel) {
		barBtn.createSpan({
			cls: "kompteur-progress-only-inside",
			text: hasTarget ? `${Math.round(percent)}%` : "—",
		});
	} else if (!hasTarget) {
		barBtn.createSpan({
			cls: "kompteur-progress-only-inside is-muted",
			text: isDateCounter(counter)
				? t("card.configureDateProgress")
				: t("card.configureNumberProgress"),
		});
	}

	if (!readonly) {
		barBtn.addEventListener("click", (e) => {
			e.stopPropagation();
			const fresh = store.getById(counter.id) ?? counter;
			if (!hasTarget) {
				new CounterEditorModal(app, store, { counter: fresh }).open();
			} else {
				new SetValueModal(app, store, fresh).open();
			}
		});
	}

	return wrap;
}

export function renderCounterCard(
	container: HTMLElement,
	app: App,
	store: CounterStore,
	counter: Counter,
	options: CounterCardRenderOptions = {}
): HTMLElement {
	const effectiveStyle: CounterDisplayStyle =
		options.displayStyle ??
		(options.compact ? "compact" : counter.displayStyle ?? "card");

	if (effectiveStyle === "progress") {
		return renderProgressOnlyCard(container, app, store, counter, options);
	}

	const settings = store.getSettings();
	const locale = store.getEffectiveNumberLocale();
	const compact = effectiveStyle === "compact";
	const readonly = options.readonly ?? false;
	const showGoal = options.showGoal ?? true;
	const showTags = options.showTags ?? true;
	const showDelete = options.showDelete ?? true;

	const card = container.createDiv({
		cls: `kompteur-card${compact ? " is-compact" : ""}`,
		attr: { "data-counter-id": counter.id },
	});
	stopLivePreviewIntercept(card);

	if (counter.color) {
		card.setCssProps({ "--kompteur-accent": counter.color });
		card.addClass("has-custom-color");
	}

	const formatOpts = {
		prefix: counter.prefix,
		suffix: counter.suffix,
		decimals: counter.decimals,
		locale,
	};

	// --- Top Header ---
	const header = card.createDiv({ cls: "kompteur-card-header" });
	const titleGroup = header.createDiv({ cls: "kompteur-card-title-group" });

	if (counter.category) {
		const catEl = titleGroup.createSpan({
			text: counter.category,
			cls: `kompteur-category-badge${options.onCategoryClick ? " is-clickable" : ""}`,
		});
		if (options.onCategoryClick) {
			catEl.addEventListener("click", (e) => {
				e.stopPropagation();
				options.onCategoryClick?.(counter.category!);
			});
		}
	}

	titleGroup.createDiv({
		text: counter.title,
		cls: "kompteur-card-title",
		attr: { title: `${counter.title} (id: ${counter.id})` },
	});

	if (!readonly) {
		const toolbar = header.createDiv({ cls: "kompteur-card-toolbar" });

		const addToolIcon = (
			icon: string,
			label: string,
			onClick: () => void,
			extraCls?: string
		) => {
			const btn = toolbar.createEl("button", {
				type: "button",
				cls: `clickable-icon kompteur-tool-btn${extraCls ? " " + extraCls : ""}`,
				attr: { "aria-label": label, title: label },
			});
			setIcon(btn, icon);
			btn.addEventListener("click", (e) => {
				e.stopPropagation();
				onClick();
			});
		};

		const linkedPath = getLinkedNotePath(counter, store);
		if (linkedPath) {
			addToolIcon(
				"file-text",
				t("card.openLinkedNote", { path: linkedPath }),
				() => {
					void app.workspace.openLinkText(linkedPath, "", false);
				}
			);
		}

		const resetTargetLabel = isDateCounter(counter)
			? counter.initialDate ?? getTodayIso()
			: String(counter.initialValue);

		addToolIcon(
			"rotate-ccw",
			t("card.resetTooltip", { value: resetTargetLabel }),
			() => {
				const doReset = async () => {
					await store.reset(counter.id);
					new Notice(t("card.resetNotice", { title: counter.title }));
				};
				if (settings.confirmBeforeReset) {
					new ConfirmModal(app, {
						title: t("card.resetConfirmTitle"),
						message: t("card.resetConfirmMsg", {
							title: counter.title,
							value: resetTargetLabel,
						}),
						confirmText: t("common.reset"),
						onConfirm: doReset,
					}).open();
				} else {
					void doReset();
				}
			}
		);

		addToolIcon("code", t("card.insertBlockTooltip"), () => {
			const snippet = buildKompteurCodeBlock({
				id: counter.id,
				displayStyle: counter.displayStyle,
			});
			insertOrShowSnippet(
				app,
				`${snippet}\n`,
				t("card.insertBlockTooltip"),
				t("card.insertBlockNotice", { title: counter.title })
			);
		});

		addToolIcon("pencil", t("card.editTooltip"), () => {
			const fresh = store.getById(counter.id) ?? counter;
			new CounterEditorModal(app, store, { counter: fresh }).open();
		});

		if (showDelete) {
			addToolIcon(
				"trash-2",
				t("card.deleteTooltip"),
				() => {
					const doDelete = async () => {
						await store.delete(counter.id);
						new Notice(t("card.deleteNotice", { title: counter.title }));
					};
					if (settings.confirmBeforeDelete) {
						new ConfirmModal(app, {
							title: t("card.deleteConfirmTitle"),
							message: t("card.deleteConfirmMsg", { title: counter.title }),
							confirmText: t("common.delete"),
							isDanger: true,
							onConfirm: doDelete,
						}).open();
					} else {
						void doDelete();
					}
				},
				"kompteur-danger-icon"
			);
		}
	}

	// --- Value Display ---
	const body = card.createDiv({ cls: "kompteur-card-body" });

	if (isDateCounter(counter)) {
		const targetIso = counter.dateValue ?? getTodayIso();
		const { primary, secondary } = formatDateDeltaLabel(
			targetIso,
			counter.dateDisplayMode ?? "countdown",
			locale
		);

		const valueEl = readonly
			? body.createDiv({
					cls: "kompteur-card-value kompteur-card-date-value",
					text: primary,
			  })
			: body.createEl("button", {
					type: "button",
					cls: "kompteur-card-value kompteur-card-date-value is-editable",
					text: primary,
					attr: { title: t("card.clickToSetDate") },
			  });

		if (!readonly) {
			valueEl.addEventListener("click", (e) => {
				e.stopPropagation();
				const fresh = store.getById(counter.id) ?? counter;
				new SetValueModal(app, store, fresh).open();
			});
		}

		if (secondary) {
			body.createDiv({
				cls: "kompteur-card-subvalue",
				text: secondary,
			});
		}

		if (!compact && (counter.minDate || counter.maxDate)) {
			const boundsEl = body.createDiv({ cls: "kompteur-card-bounds" });
			const parts: string[] = [];
			if (counter.minDate) {
				parts.push(`min ${formatHumanDate(counter.minDate, locale)}`);
			}
			if (counter.maxDate) {
				parts.push(`max ${formatHumanDate(counter.maxDate, locale)}`);
			}
			boundsEl.setText(parts.join(" · "));
		}

		if (showGoal && counter.startDate) {
			const progress = calculateDateProgress(counter.startDate, targetIso);
			if (progress) {
				const goalWrap = body.createDiv({
					cls: `kompteur-goal-wrap${progress.reached ? " is-reached" : ""}`,
				});
				const goalMeta = goalWrap.createDiv({ cls: "kompteur-goal-meta" });
				const goalLeft = goalMeta.createSpan({ cls: "kompteur-goal-label" });
				if (progress.reached) {
					const iconSpan = goalLeft.createSpan({ cls: "kompteur-goal-icon" });
					setIcon(iconSpan, "check-circle-2");
					goalLeft.createSpan({ text: t("card.dateReached") });
				} else {
					goalLeft.setText(
						t("card.sinceDate", {
							date: formatHumanDate(counter.startDate, locale),
						})
					);
				}
				goalMeta.createSpan({
					text: `${Math.round(progress.percent)}%`,
					cls: "kompteur-goal-percent",
				});
				const track = goalWrap.createDiv({ cls: "kompteur-progress-track" });
				const fill = track.createDiv({ cls: "kompteur-progress-fill" });
				fill.setCssProps({ width: `${progress.percent}%` });
			}
		}
	} else {
		const formattedVal = formatCounterValue(counter.value, formatOpts);
		const valueEl = readonly
			? body.createDiv({
					cls: "kompteur-card-value",
					text: formattedVal,
			  })
			: body.createEl("button", {
					type: "button",
					cls: "kompteur-card-value is-editable",
					text: formattedVal,
					attr: { title: t("card.clickToSetNumber") },
			  });

		if (!readonly) {
			valueEl.addEventListener("click", (e) => {
				e.stopPropagation();
				const fresh = store.getById(counter.id) ?? counter;
				new SetValueModal(app, store, fresh).open();
			});
		}

		if (!compact && (counter.min != null || counter.max != null)) {
			const boundsEl = body.createDiv({ cls: "kompteur-card-bounds" });
			const parts: string[] = [];
			if (counter.min != null) {
				parts.push(`min ${formatCounterValue(counter.min, formatOpts)}`);
			}
			if (counter.max != null) {
				parts.push(`max ${formatCounterValue(counter.max, formatOpts)}`);
			}
			boundsEl.setText(parts.join(" · "));
		}

		if (showGoal && counter.goal != null) {
			const progress = calculateGoalProgress(
				counter.value,
				counter.goal,
				counter.min
			);
			if (progress) {
				const goalWrap = body.createDiv({
					cls: `kompteur-goal-wrap${progress.reached ? " is-reached" : ""}`,
				});

				const goalMeta = goalWrap.createDiv({ cls: "kompteur-goal-meta" });
				const goalLeft = goalMeta.createSpan({ cls: "kompteur-goal-label" });
				const formattedGoal = formatCounterValue(counter.goal, formatOpts);
				if (progress.reached) {
					const iconSpan = goalLeft.createSpan({ cls: "kompteur-goal-icon" });
					setIcon(iconSpan, "check-circle-2");
					goalLeft.createSpan({
						text: t("card.goalReached", { goal: formattedGoal }),
					});
				} else {
					goalLeft.setText(t("card.goalLabel", { goal: formattedGoal }));
				}

				goalMeta.createSpan({
					text: `${Math.round(progress.percent)}%`,
					cls: "kompteur-goal-percent",
				});

				const track = goalWrap.createDiv({ cls: "kompteur-progress-track" });
				const fill = track.createDiv({ cls: "kompteur-progress-fill" });
				fill.setCssProps({ width: `${progress.percent}%` });
			}
		}
	}

	// --- Tags ---
	if (showTags && !compact && counter.tags.length > 0) {
		const tagsRow = card.createDiv({ cls: "kompteur-card-tags" });
		for (const tag of counter.tags) {
			const chip = tagsRow.createSpan({
				text: `#${tag}`,
				cls: `kompteur-tag-chip${options.onTagClick ? " is-clickable" : ""}`,
			});
			if (options.onTagClick) {
				chip.addEventListener("click", (e) => {
					e.stopPropagation();
					options.onTagClick?.(tag);
				});
			}
		}
	}

	// --- Action Buttons ---
	if (!readonly && counter.actions.length > 0) {
		const actionsEl = card.createDiv({ cls: "kompteur-card-actions" });

		for (const action of counter.actions) {
			const hasCustomColor = isValidHexColor(action.color);
			const variantCls = hasCustomColor
				? "has-custom-color"
				: action.variant === "accent"
				? "is-accent"
				: action.variant === "danger"
				? "is-danger"
				: "is-default";

			const btn = actionsEl.createEl("button", {
				type: "button",
				text: action.label,
				cls: `kompteur-action-btn ${variantCls}`,
				attr: {
					title: `${action.label} (${action.expression})`,
				},
			});

			if (hasCustomColor && action.color) {
				btn.setCssProps({
					"background-color": action.color,
					color: getContrastTextColor(action.color),
					"border-color": "transparent",
				});
			}

			btn.addEventListener("click", (e) => {
				e.stopPropagation();
				void (async () => {
					const res = await store.applyAction(counter.id, action.expression);
					if (res.error) {
						new Notice(res.error);
					}
				})();
			});
		}
	}

	// --- Optional creation date ---
	if (settings.showCreationDate && !compact) {
		const dateStr = new Date(counter.createdAt).toLocaleDateString(locale);
		card.createDiv({
			cls: "kompteur-card-date",
			text: t("card.createdMeta", { date: dateStr, id: counter.id }),
		});
	}

	return card;
}
