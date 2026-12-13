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
	vault: unknown = {};
	parent: unknown = null;
}

export class TFile extends TAbstractFile {
	basename = "";
	extension = "md";
	stat = { ctime: 0, mtime: 0, size: 0 };

	constructor(path = "") {
		super();
		if (path) {
			this.path = normalizePath(path);
			const parts = this.path.split("/");
			this.name = parts[parts.length - 1] ?? "";
			this.basename = this.name.replace(/\.md$/i, "");
		}
	}
}

export class TFolder extends TAbstractFile {
	children: TAbstractFile[] = [];

	constructor(path = "", children: TAbstractFile[] = []) {
		super();
		this.path = normalizePath(path);
		const parts = this.path.split("/");
		this.name = parts[parts.length - 1] ?? "";
		this.children = children;
	}
}

export interface WorkspaceLeaf {
	app?: App;
}

export interface App {
	vault: {
		getMarkdownFiles: () => TFile[];
		getAbstractFileByPath: (path: string) => TAbstractFile | null;
		read: (file: TFile) => Promise<string>;
		create: (path: string, data: string) => Promise<TFile>;
		modify: (file: TFile, data: string) => Promise<void>;
		createFolder: (path: string) => Promise<void>;
		trash: (file: TAbstractFile, system: boolean) => Promise<void>;
	};
	workspace: {
		openLinkText: (link: string, source: string, newLeaf: boolean) => Promise<void>;
		getActiveFile: () => TFile | null;
		activeEditor?: {
			editor?: {
				replaceSelection: (text: string) => void;
			};
		} | null;
	};
	fileManager: {
		processFrontMatter: (
			file: TFile,
			fn: (frontmatter: Record<string, unknown>) => void
		) => Promise<void>;
		trashFile: (file: TAbstractFile) => Promise<boolean>;
	};
	metadataCache: {
		getFileCache: (file: TFile) => { frontmatter?: Record<string, unknown> } | null;
	};
}

export interface InMemoryVaultState {
	files: Map<string, { file: TFile; content: string; frontmatter: Record<string, unknown> }>;
	folders: Set<string>;
	openedLinks: string[];
	trashedPaths: string[];
	activeFile: TFile | null;
	insertedTexts: string[];
	hasActiveEditor: boolean;
}

export function createMockApp(): App & { __state: InMemoryVaultState } {
	const state: InMemoryVaultState = {
		files: new Map(),
		folders: new Set(),
		openedLinks: [],
		trashedPaths: [],
		activeFile: null,
		insertedTexts: [],
		hasActiveEditor: false,
	};

	const workspaceObj: App["workspace"] = {
		openLinkText: async (link: string) => {
			state.openedLinks.push(link);
		},
		getActiveFile: () => state.activeFile,
		get activeEditor() {
			if (!state.hasActiveEditor) return null;
			return {
				editor: {
					replaceSelection: (text: string) => {
						state.insertedTexts.push(text);
					},
				},
			};
		},
	};

	return {
		__state: state,
		vault: {
			getMarkdownFiles: () =>
				Array.from(state.files.values()).map((entry) => entry.file),
			getAbstractFileByPath: (rawPath: string) => {
				const p = normalizePath(rawPath);
				const fileEntry = state.files.get(p);
				if (fileEntry) return fileEntry.file;

				// Return TFolder populated with its direct children when folder exists
				const prefix = `${p}/`;
				const children: TAbstractFile[] = [];
				for (const [filePath, entry] of state.files.entries()) {
					if (filePath.startsWith(prefix)) {
						children.push(entry.file);
					}
				}
				if (state.folders.has(p) || children.length > 0) {
					return new TFolder(p, children);
				}
				return null;
			},
			read: async (file: TFile) => {
				return state.files.get(normalizePath(file.path))?.content ?? "";
			},
			create: async (rawPath: string, data: string) => {
				const p = normalizePath(rawPath);
				const file = new TFile(p);
				state.files.set(p, { file, content: data, frontmatter: {} });
				return file;
			},
			modify: async (file: TFile, data: string) => {
				const p = normalizePath(file.path);
				const entry = state.files.get(p);
				if (entry) {
					entry.content = data;
				}
			},
			createFolder: async (rawPath: string) => {
				state.folders.add(normalizePath(rawPath));
			},
			trash: async (file: TAbstractFile) => {
				const p = normalizePath(file.path);
				state.files.delete(p);
				state.trashedPaths.push(p);
			},
		},
		workspace: workspaceObj,
		fileManager: {
			processFrontMatter: async (
				file: TFile,
				fn: (frontmatter: Record<string, unknown>) => void
			) => {
				const p = normalizePath(file.path);
				const entry = state.files.get(p);
				if (entry) {
					fn(entry.frontmatter);
				}
			},
			trashFile: async (file: TAbstractFile) => {
				const p = normalizePath(file.path);
				state.files.delete(p);
				state.trashedPaths.push(p);
				return true;
			},
		},
		metadataCache: {
			getFileCache: (file: TFile) => {
				const entry = state.files.get(normalizePath(file.path));
				if (!entry) return null;
				return { frontmatter: entry.frontmatter };
			},
		},
	};
}
