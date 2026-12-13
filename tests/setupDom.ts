/**
 * Patches happy-dom HTMLElement.prototype with Obsidian's DOM helper methods
 * (createEl, createDiv, createSpan, empty, addClass, removeClass, toggleClass, setText, setAttr)
 * so real plugin views, cards, and modals render faithfully in unit/DOM tests.
 */

interface DomElementInfo {
	cls?: string | string[];
	text?: string;
	attr?: Record<string, string | number | boolean | null>;
	type?: string;
	value?: string;
	placeholder?: string;
	href?: string;
}

function applyClasses(el: HTMLElement, cls?: string | string[]): void {
	if (!cls) return;
	const list = Array.isArray(cls) ? cls : cls.split(/\s+/);
	for (const c of list) {
		if (c) el.classList.add(c);
	}
}

function applyDomInfo(el: HTMLElement, info?: DomElementInfo | string): void {
	if (!info) return;
	if (typeof info === "string") {
		applyClasses(el, info);
		return;
	}
	applyClasses(el, info.cls);
	if (info.text !== undefined) el.textContent = info.text;
	if (info.type !== undefined) (el as HTMLInputElement).type = info.type;
	if (info.placeholder !== undefined) {
		(el as HTMLInputElement).placeholder = info.placeholder;
	}
	if (info.value !== undefined) (el as HTMLInputElement).value = info.value;
	if (info.href !== undefined) (el as HTMLAnchorElement).href = info.href;
	if (info.attr) {
		for (const [k, v] of Object.entries(info.attr)) {
			if (v === null || v === false) {
				el.removeAttribute(k);
			} else {
				el.setAttribute(k, v === true ? "" : String(v));
			}
		}
	}
}

if (typeof HTMLElement !== "undefined") {
	const proto = HTMLElement.prototype as unknown as Record<string, unknown>;

	if (!proto.empty) {
		proto.empty = function (this: HTMLElement) {
			while (this.firstChild) {
				this.removeChild(this.firstChild);
			}
		};
	}

	if (!proto.createEl) {
		proto.createEl = function (
			this: HTMLElement,
			tag: string,
			o?: DomElementInfo | string,
			callback?: (el: HTMLElement) => void
		) {
			const el = document.createElement(tag);
			applyDomInfo(el, o);
			this.appendChild(el);
			if (callback) callback(el);
			return el;
		};
	}

	if (!proto.createDiv) {
		proto.createDiv = function (
			this: HTMLElement,
			o?: DomElementInfo | string,
			callback?: (el: HTMLDivElement) => void
		) {
			return (this as unknown as { createEl: Function }).createEl("div", o, callback);
		};
	}

	if (!proto.createSpan) {
		proto.createSpan = function (
			this: HTMLElement,
			o?: DomElementInfo | string,
			callback?: (el: HTMLSpanElement) => void
		) {
			return (this as unknown as { createEl: Function }).createEl("span", o, callback);
		};
	}

	if (!proto.addClass) {
		proto.addClass = function (this: HTMLElement, ...classes: string[]) {
			for (const cls of classes) {
				applyClasses(this, cls);
			}
		};
	}

	if (!proto.removeClass) {
		proto.removeClass = function (this: HTMLElement, ...classes: string[]) {
			for (const cls of classes) {
				for (const part of cls.split(/\s+/)) {
					if (part) this.classList.remove(part);
				}
			}
		};
	}

	if (!proto.toggleClass) {
		proto.toggleClass = function (
			this: HTMLElement,
			cls: string,
			force?: boolean
		) {
			for (const part of cls.split(/\s+/)) {
				if (part) this.classList.toggle(part, force);
			}
		};
	}

	if (!proto.setText) {
		proto.setText = function (this: HTMLElement, text: string) {
			this.textContent = text;
		};
	}

	if (!proto.setAttr) {
		proto.setAttr = function (
			this: HTMLElement,
			key: string,
			value: string | number | boolean | null
		) {
			if (value === null || value === false) {
				this.removeAttribute(key);
			} else {
				this.setAttribute(key, value === true ? "" : String(value));
			}
		};
	}

	if (!proto.setCssProps) {
		proto.setCssProps = function (
			this: HTMLElement,
			props: Record<string, string>
		) {
			for (const [key, val] of Object.entries(props)) {
				this.style.setProperty(key, val);
			}
		};
	}

	if (!proto.setCssStyles) {
		proto.setCssStyles = function (
			this: HTMLElement,
			styles: Partial<CSSStyleDeclaration>
		) {
			Object.assign(this.style, styles);
		};
	}
}

if (typeof globalThis !== "undefined" && typeof document !== "undefined") {
	const g = globalThis as unknown as Record<string, unknown>;
	if (!g.createEl) {
		g.createEl = function (
			tag: string,
			o?: DomElementInfo | string,
			callback?: (el: HTMLElement) => void
		) {
			const el = document.createElement(tag);
			applyDomInfo(el, o);
			if (callback) callback(el);
			return el;
		};
	}
}
