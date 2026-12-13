# Kompteur for Obsidian

<p align="left">
  <a href="./README.md"><img src="https://img.shields.io/badge/Lang-🇬🇧%20English-2563eb?style=for-the-badge" alt="English" /></a>
  <a href="./README.fr.md"><img src="https://img.shields.io/badge/Lang-🇫🇷%20Français-64748b?style=for-the-badge" alt="Français" /></a>
</p>

<p align="left">
  <a href="https://github.com/Yghore/Kompteur/actions/workflows/ci.yml"><img src="https://github.com/Yghore/Kompteur/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/Yghore/Kompteur/actions/workflows/ci.yml"><img src="https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/Yghore/Kompteur/badges/coverage.json&style=flat-square" alt="Coverage" /></a>
  <img src="https://img.shields.io/badge/Obsidian-%3E%3D%201.8.7-7C3AED?style=flat-square&logo=obsidian&logoColor=white" alt="Obsidian >= 1.8.7" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tests-Vitest%205%20%2B%20happy--dom-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest + happy-dom" />
  <img src="https://img.shields.io/badge/Security-Zero%20eval()-10B981?style=flat-square" alt="Zero eval" />
  <img src="https://img.shields.io/badge/i18n-FR%20%7C%20EN-F59E0B?style=flat-square" alt="i18n FR | EN" />
  <img src="https://img.shields.io/badge/License-MIT-0EA5E9?style=flat-square" alt="MIT License" />
</p>

**Kompteur** is a customizable counter & date tracker plugin for **Obsidian**, combining a dedicated **dashboard view** with live-synced **Markdown code blocks** (` ```kompteur `), a built-in **date calculator**, a pure **progress bar** display mode, and flexible **JSON / Markdown / YAML** storage.

---

## Features

- **Dedicated Dashboard** (main tab or right sidebar): switch between **Card grid**, **Compact list**, and **Progress bars only**, with instant search, category/tag filtering, and sorting.
- **Live Markdown Blocks (` ```kompteur `)**: embed a single counter, a list of IDs, an entire category/tag, or all counters in any note. Updates sync in real time across the dashboard and every open note.
- **Numeric & Date Counters**:
  - **Numeric**: prefix/suffix (`$`, `€`, `km`, `pts`…), configurable decimals, direct value modal with live preview, `min`/`max` bounds, goal progress bar, and reset to initial value.
  - **Date / Countdown**: displays countdown (`D-14` / `D+3`), detailed breakdown (`2 mo 4 d + business days`), or calendar date, plus temporal progress bar from a start date.
- **Custom Action Buttons (Zero `eval()`)**: safe deterministic parser supporting `+N`, `-N`, `*N`, `/N`, `+N%`, `-N%`, `=N` for numbers and `+1d`, `-7d`, `+5bd` (business days), `+1w`, `+1m`, `+1y`, `=today` for dates — with per-button **color picker** and automatic contrast text color.
- **Built-in Date Calculator**: calculate exact differences between two dates (calendar days, Mon–Fri business days, weekends, weeks, years/months/days) or add/subtract durations with ISO week numbers and 1-click counter creation.
- **Flexible Storage (Global + Per-Counter Override)**:
  - `data.json` (internal plugin storage)
  - **Single Markdown registry file** (e.g. `Kompteurs.md` with YAML block + live view)
  - **Dedicated Markdown notes folder** (e.g. `Kompteurs/*.md` with YAML frontmatter — Dataview & Bases ready)
  - **Two-way YAML property sync** on any existing note (`Sport/Running.md` ↔ `total_km`)
- **Multilingual (`FR` / `EN`)**: auto-detects Obsidian's UI language with strict English fallback for unsupported languages.
- **JSON Import / Export**: full backup & restore, including **backward-compatible import** for legacy Kompteur v1 exports (`{ "compteurs": [...] }`).

---

## Installation

### From GitHub Releases

Download `main.js`, `manifest.json`, and `styles.css` from the [latest release on GitHub](https://github.com/Yghore/Kompteur/releases/latest) and copy them into `<your-vault>/.obsidian/plugins/kompteur/`, then enable **Kompteur** under **Settings → Community plugins**.

### From source (local build)

```bash
npm install
npm run build
```

Copy (or symlink) the 3 plugin files into your vault:

```text
<your-vault>/.obsidian/plugins/kompteur/
├── main.js
├── manifest.json
└── styles.css
```

Then enable **Kompteur** under **Settings → Community plugins**.

---

## Markdown Block Syntax (` ```kompteur `)

### Single counter

````markdown
```kompteur
id: vacation-budget
```
````

### Pure Progress Bar mode

````markdown
```kompteur
id: reading-goal
display: progress
```
````

Bare progress bar (no header, percentage inside bar, full details on hover):

````markdown
```kompteur
id: reading-goal
display: progress
showLabel: false
```
````

### Filter by category, tag, IDs, or show all

````markdown
```kompteur
category: Finance
```
````

````markdown
```kompteur
tag: daily
layout: list
```
````

````markdown
```kompteur
ids: hydration, reading-goal, vacation-budget
compact: true
```
````

````markdown
```kompteur
all: true
```
````

### Quick-create directly from a note

If a block references a counter that does not exist yet, Kompteur shows a 1-click **Create now** button prefilled with your block parameters:

````markdown
```kompteur
id: summer-trip
type: date
title: Summer Vacation
date: 2026-08-01
startDate: 2026-01-01
display: countdown
category: Personal
actions: -1d, +1d, +1w, =today
```
````

---

## Command Palette (`Ctrl/Cmd + P`)

- **Kompteur: Open dashboard**
- **Kompteur: Open in right sidebar**
- **Kompteur: Create a new counter**
- **Kompteur: Open date calculator**
- **Kompteur: Insert a Kompteur block in active note**
- **Kompteur: Quickly set a counter value**
- **Kompteur: Sync Kompteur Markdown storage**
- **Kompteur: Export all counters (JSON)**
- **Kompteur: Import counters from a JSON file**

---

## Development & Testing

```bash
npm run dev            # Watch build (esbuild)
npm run build          # TypeScript check + production bundle (main.js)
npm test               # Unit & DOM/UI tests (Vitest + happy-dom)
npm run test:coverage  # Code coverage report (V8)
```

## License

This project is licensed under the [MIT License](./LICENSE).

