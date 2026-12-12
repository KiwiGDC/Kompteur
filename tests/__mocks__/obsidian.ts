/**
 * Lightweight mock of the Obsidian API for fast Vitest + happy-dom UI tests.
 */

export const notices: string[] = [];

export class Notice {
	constructor(public message: string) {
		notices.push(message);
	}
}

export function setIcon(parent: HTMLElement, iconId: string): void {
	parent.setAttribute("data-icon", iconId);
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	parent.appendChild(svg);
}

export function normalizePath(path: string): string {
	return path.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
}

export function parseYaml(raw: string): unknown {
	return JSON.parse(raw);
}

export function stringifyYaml(obj: unknown): string {
	return JSON.stringify(obj, null, 2);
}

export class Modal {
	app: App;
	containerEl: HTMLElement;
	modalEl: HTMLElement;
	contentEl: HTMLElement;

	constructor(app: App) {
		this.app = app;
		this.containerEl = document.createElement("div");
		this.modalEl = document.createElement("div");
		this.contentEl = document.createElement("div");
		this.modalEl.appendChild(this.contentEl);
		this.containerEl.appendChild(this.modalEl);
	}

	open(): void {
		document.body.appendChild(this.containerEl);
		this.onOpen();
	}

	close(): void {
		this.onClose();
		this.containerEl.remove();
	}

	onOpen(): void {}
	onClose(): void {}
}

export class TextComponent {
	inputEl: HTMLInputElement;
	private changeCb?: (val: string) => void;

	constructor(containerEl: HTMLElement) {
		this.inputEl = document.createElement("input");
		this.inputEl.type = "text";
		containerEl.appendChild(this.inputEl);
		this.inputEl.addEventListener("input", () => {
			this.changeCb?.(this.inputEl.value);
		});
	}

	setPlaceholder(p: string): this {
		this.inputEl.placeholder = p;
		return this;
	}

	setValue(v: string): this {
		this.inputEl.value = v;
		return this;
	}

	getValue(): string {
		return this.inputEl.value;
	}

	onChange(cb: (val: string) => void): this {
		this.changeCb = cb;
		return this;
	}
}

export class DropdownComponent {
	selectEl: HTMLSelectElement;
	private changeCb?: (val: string) => void;

	constructor(containerEl: HTMLElement) {
		this.selectEl = document.createElement("select");
		containerEl.appendChild(this.selectEl);
		this.selectEl.addEventListener("change", () => {
			this.changeCb?.(this.selectEl.value);
		});
	}

	addOption(value: string, display: string): this {
		const opt = document.createElement("option");
		opt.value = value;
		opt.textContent = display;
		this.selectEl.appendChild(opt);
		return this;
	}

	setValue(val: string): this {
		this.selectEl.value = val;
		return this;
	}

	onChange(cb: (val: string) => void): this {
		this.changeCb = cb;
		return this;
	}
}

export class ToggleComponent {
	checkboxEl: HTMLInputElement;
	private changeCb?: (val: boolean) => void;

	constructor(containerEl: HTMLElement) {
		this.checkboxEl = document.createElement("input");
		this.checkboxEl.type = "checkbox";
		containerEl.appendChild(this.checkboxEl);
		this.checkboxEl.addEventListener("change", () => {
			this.changeCb?.(this.checkboxEl.checked);
		});
	}

	setValue(val: boolean): this {
		this.checkboxEl.checked = val;
		return this;
	}

	onChange(cb: (val: boolean) => void): this {
		this.changeCb = cb;
		return this;
	}
}

export class ButtonComponent {
	buttonEl: HTMLButtonElement;

	constructor(containerEl: HTMLElement) {
		this.buttonEl = document.createElement("button");
		this.buttonEl.type = "button";
		containerEl.appendChild(this.buttonEl);
	}

	setButtonText(text: string): this {
		this.buttonEl.textContent = text;
		return this;
	}

	setCta(): this {
		this.buttonEl.classList.add("mod-cta");
		return this;
	}

	onClick(cb: () => void): this {
		this.buttonEl.addEventListener("click", cb);
		return this;
	}
}

export class Setting {
	settingEl: HTMLElement;
	nameEl: HTMLElement;
	descEl: HTMLElement;
	controlEl: HTMLElement;

	constructor(containerEl: HTMLElement) {
		this.settingEl = document.createElement("div");
		this.settingEl.className = "setting-item";
		this.nameEl = document.createElement("div");
		this.nameEl.className = "setting-item-name";
		this.descEl = document.createElement("div");
		this.descEl.className = "setting-item-description";
		this.controlEl = document.createElement("div");
		this.controlEl.className = "setting-item-control";
		this.settingEl.append(this.nameEl, this.descEl, this.controlEl);
		containerEl.appendChild(this.settingEl);
	}

	setName(name: string): this {
		this.nameEl.textContent = name;
		return this;
	}

	setDesc(desc: string): this {
		this.descEl.textContent = desc;
		return this;
	}

	setHeading(): this {
		this.settingEl.classList.add("setting-item-heading");
		return this;
	}

	addText(cb: (text: TextComponent) => void): this {
		cb(new TextComponent(this.controlEl));
		return this;
	}

	addDropdown(cb: (dd: DropdownComponent) => void): this {
		cb(new DropdownComponent(this.controlEl));
		return this;
	}

	addToggle(cb: (toggle: ToggleComponent) => void): this {
		cb(new ToggleComponent(this.controlEl));
		return this;
	}

	addButton(cb: (btn: ButtonComponent) => void): this {
		cb(new ButtonComponent(this.controlEl));
		return this;
	}
}

export class MarkdownRenderChild {
	constructor(public containerEl: HTMLElement) {}
	onload(): void {}
	onunload(): void {}
}

export class ItemView {
	app: App;
	leaf: WorkspaceLeaf;
	contentEl: HTMLElement;

	constructor(leaf: WorkspaceLeaf) {
		this.leaf = leaf;
		this.app = (leaf as unknown as { app?: App }).app ?? createMockApp();
		this.contentEl = document.createElement("div");
	}
}

export class PluginSettingTab {
	containerEl: HTMLElement = document.createElement("div");
	constructor(public app: App, public plugin: unknown) {}
}

export class FuzzySuggestModal<T> extends Modal {
	setPlaceholder(_p: string): void {}
	getItems(): T[] {
		return [];
	}
	getItemText(_item: T): string {
		return "";
	}
	onChooseItem(_item: T): void {}
}

export class TAbstractFile {
	path = "";
	name = "";
}

export class TFile extends TAbstractFile {
	basename = "";
	extension = "md";
}

export interface WorkspaceLeaf {
	app?: App;
}

export interface App {
	vault: {
		getMarkdownFiles: () => TFile[];
		getAbstractFileByPath: (path: string) => TAbstractFile | null;
	};
	workspace: {
		openLinkText: (link: string, source: string, newLeaf: boolean) => Promise<void>;
	};
	metadataCache: {
		getFileCache: (file: TFile) => { frontmatter?: Record<string, unknown> } | null;
	};
}

export function createMockApp(): App {
	return {
		vault: {
			getMarkdownFiles: () => [],
			getAbstractFileByPath: () => null,
		},
		workspace: {
			openLinkText: async () => {},
		},
		metadataCache: {
			getFileCache: () => null,
		},
	};
}
