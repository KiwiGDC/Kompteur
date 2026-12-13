# Kompteur pour Obsidian

<p align="left">
  <a href="./README.md"><img src="https://img.shields.io/badge/Lang-🇬🇧%20English-64748b?style=for-the-badge" alt="English" /></a>
  <a href="./README.fr.md"><img src="https://img.shields.io/badge/Lang-🇫🇷%20Français-2563eb?style=for-the-badge" alt="Français" /></a>
</p>

<p align="left">
  <a href="https://github.com/Yghore/Kompteur/actions/workflows/ci.yml"><img src="https://github.com/Yghore/Kompteur/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/Yghore/Kompteur/actions/workflows/ci.yml"><img src="https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/Yghore/Kompteur/badges/coverage.json&style=flat-square" alt="Couverture" /></a>
  <img src="https://img.shields.io/badge/Obsidian-%3E%3D%201.8.7-7C3AED?style=flat-square&logo=obsidian&logoColor=white" alt="Obsidian >= 1.8.7" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tests-Vitest%205%20%2B%20happy--dom-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest + happy-dom" />
  <img src="https://img.shields.io/badge/Sécurité-Zéro%20eval()-10B981?style=flat-square" alt="Zéro eval" />
  <img src="https://img.shields.io/badge/i18n-FR%20%7C%20EN-F59E0B?style=flat-square" alt="i18n FR | EN" />
  <img src="https://img.shields.io/badge/Licence-MIT-0EA5E9?style=flat-square" alt="Licence MIT" />
</p>

**Kompteur** est un plugin **Obsidian** permettant de créer, organiser et manipuler des compteurs numériques et de date aussi bien dans un **tableau de bord dédié** que directement **au cœur de vos notes Markdown** (` ```kompteur `), avec un **calculateur de date** intégré, un format **Progress Bar uniquement** et un **stockage flexible JSON / Markdown / YAML**.

---

## Fonctionnalités

- **Tableau de bord dédié** (onglet principal ou panneau latéral) : bascule entre **Grille de cartes**, **Liste compacte** et **Barres de progression uniquement**, avec recherche instantanée, filtres catégories/tags et tri.
- **Blocs Markdown temps réel (` ```kompteur `)** : affichez un compteur précis, une liste d'IDs, une catégorie, un tag ou tous vos compteurs dans n'importe quelle note. Toute modification se synchronise instantanément partout.
- **Compteurs Numériques & Date** :
  - **Numériques** : préfixe/suffixe (`$`, `€`, `km`, `pts`…), décimales configurables, saisie directe avec aperçu en direct, bornes `min`/`max`, barre de progression d'objectif et Reset vers la valeur initiale.
  - **Date / Décompte** : affichage en compte à rebours (`J-14` / `J+3`), détaillé (`2 mois 4 j + jours ouvrés`) ou date calendaire, avec barre de progression temporelle depuis une date de début.
- **Boutons personnalisables (zéro `eval()`)** : parseur déterministe sécurisé gérant `+N`, `-N`, `*N`, `/N`, `+N%`, `-N%`, `=N` pour les nombres et `+1j`, `-7j`, `+5jo` (jours ouvrés), `+1sem`, `+1m`, `+1a`, `=aujourd'hui` pour les dates — avec **color picker** par bouton et contraste texte noir/blanc automatique.
- **Calculateur de date intégré** : écart exact entre 2 dates (jours calendaires, jours ouvrés lun–ven, week-ends, semaines, années/mois/jours) ou ajout/soustraction de durée avec numéro de semaine ISO et création directe d'un compteur date.
- **Stockage flexible (config globale + surcharge par compteur)** :
  - `data.json` (stockage interne au plugin)
  - **Fichier Markdown unique** (ex. `Kompteurs.md` avec bloc YAML + vue en direct)
  - **Dossier de notes Markdown** (ex. `Kompteurs/*.md` avec frontmatter YAML — compatible Dataview / Bases)
  - **Synchronisation bidirectionnelle avec une propriété YAML** de n'importe quelle note existante (`Sport/Badminton.md` ↔ `defaites_maxence`)
- **Multilingue (`FR` / `EN`)** : détection automatique de la langue d'Obsidian avec repli strict sur l'anglais pour les langues non supportées.
- **Import / Export JSON** : sauvegarde/restauration complète avec **rétrocompatibilité d'import** pour les anciens fichiers JSON de Kompteur v1 (`{ "compteurs": [...] }`).

---

## Installation

### Depuis les releases GitHub

Téléchargez `main.js`, `manifest.json` et `styles.css` depuis la [dernière release GitHub](https://github.com/Yghore/Kompteur/releases/latest), placez-les dans `<votre-coffre>/.obsidian/plugins/kompteur/`, puis activez **Kompteur** dans **Paramètres → Modules complémentaires**.

### Depuis les sources (build local)

```bash
npm install
npm run build
```

Copiez (ou créez des liens symboliques vers) les 3 fichiers générés dans votre coffre :

```text
<votre-coffre>/.obsidian/plugins/kompteur/
├── main.js
├── manifest.json
└── styles.css
```

Puis activez **Kompteur** dans **Paramètres → Modules complémentaires**.

---

## Syntaxe des blocs Markdown (` ```kompteur `)

### Afficher un compteur précis

````markdown
```kompteur
id: budget-mensuel
```
````

### Format Progress Bar uniquement

````markdown
```kompteur
id: lecture-annuelle
display: progress
```
````

Barre nue (sans titre, pourcentage intégré dans la barre, détails au survol) :

````markdown
```kompteur
id: lecture-annuelle
display: progress
showLabel: false
```
````

### Afficher par catégorie, tag, liste d'IDs ou tous les compteurs

````markdown
```kompteur
category: Finances
```
````

````markdown
```kompteur
tag: quotidien
layout: list
```
````

````markdown
```kompteur
ids: hydratation, lecture-annuelle, budget-mensuel
compact: true
```
````

````markdown
```kompteur
all: true
```
````

### Création rapide directement depuis une note

Si un bloc référence un compteur inexistant, Kompteur affiche un bouton **« Créer maintenant »** prérempli avec les paramètres du bloc :

````markdown
```kompteur
id: vacances-ete
type: date
title: Vacances d'été
date: 2026-08-01
debut: 2026-01-01
format: countdown
categorie: Perso
actions: -1j, +1j, +1sem, =aujourd'hui
```
````

---

## Commandes disponibles (Palette `Ctrl/Cmd + P`)

- **Kompteur : Ouvrir le tableau de bord**
- **Kompteur : Ouvrir dans le panneau latéral droit**
- **Kompteur : Créer un nouveau compteur**
- **Kompteur : Ouvrir le calculateur de date**
- **Kompteur : Insérer un bloc Kompteur dans la note active**
- **Kompteur : Modifier rapidement la valeur d'un compteur**
- **Kompteur : Synchroniser le stockage Markdown Kompteur**
- **Kompteur : Exporter tous les compteurs (JSON)**
- **Kompteur : Importer des compteurs depuis un fichier JSON**

---

## Développement & Tests

```bash
npm run dev            # Compilation continue (esbuild watch)
npm run build          # Vérification TypeScript + bundle production (main.js)
npm test               # Tests unitaires & DOM/UI (Vitest + happy-dom)
npm run test:coverage  # Rapport de couverture de code (V8)
```

## Licence

Ce projet est distribué sous licence [MIT](./LICENSE).

