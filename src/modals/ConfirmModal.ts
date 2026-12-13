import { App, Modal } from "obsidian";
import { t } from "../i18n";

export interface ConfirmModalOptions {
	title: string;
	message: string;
	confirmText?: string;
	cancelText?: string;
	isDanger?: boolean;
	onConfirm: () => void | Promise<void>;
}

export class ConfirmModal extends Modal {
	constructor(app: App, private readonly options: ConfirmModalOptions) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("kompteur-modal", "kompteur-confirm-modal");

		contentEl.createEl("h3", { text: this.options.title });
		contentEl.createEl("p", {
			text: this.options.message,
			cls: "kompteur-confirm-message",
		});

		const footer = contentEl.createDiv({ cls: "kompteur-modal-footer" });

		const cancelBtn = footer.createEl("button", {
			text: this.options.cancelText ?? t("common.cancel"),
		});
		cancelBtn.addEventListener("click", () => this.close());

		const confirmBtn = footer.createEl("button", {
			text: this.options.confirmText ?? t("common.confirm"),
			cls: this.options.isDanger ? "mod-warning" : "mod-cta",
		});
		confirmBtn.addEventListener("click", () => {
			void (async () => {
				await this.options.onConfirm();
				this.close();
			})();
		});
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
