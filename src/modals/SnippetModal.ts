import { App, Modal, Notice } from "obsidian";
import { t } from "../i18n";

export class SnippetModal extends Modal {
	constructor(
		app: App,
		private readonly title: string,
		private readonly snippet: string
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("kompteur-modal", "kompteur-snippet-modal");

		contentEl.createEl("h3", { text: this.title });
		contentEl.createEl("p", {
			text: t("snippet.hint"),
			cls: "kompteur-actions-hint",
		});

		const textarea = contentEl.createEl("textarea", {
			cls: "kompteur-snippet-textarea",
			attr: { readonly: "true", rows: "5" },
		});
		textarea.value = this.snippet;

		const footer = contentEl.createDiv({ cls: "kompteur-modal-footer" });
		const closeBtn = footer.createEl("button", {
			type: "button",
			text: t("common.close"),
			cls: "mod-cta",
		});
		closeBtn.addEventListener("click", () => this.close());

		window.setTimeout(() => {
			textarea.focus();
			textarea.select();
		}, 10);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/**
 * Inserts text directly into the active Obsidian Markdown editor when available,
 * or falls back to a clean selectable modal (no system clipboard API access needed).
 */
export function insertOrShowSnippet(
	app: App,
	text: string,
	modalTitle: string,
	insertedNotice: string
): void {
	const editor = app.workspace.activeEditor?.editor;
	if (editor) {
		editor.replaceSelection(text);
		new Notice(insertedNotice);
		return;
	}
	new SnippetModal(app, modalTitle, text).open();
}
