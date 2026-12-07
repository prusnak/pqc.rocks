# AGENTS.md — Guide for AI Agents Editing `pqc.rocks`

This repository hosts **`pqc.rocks`**, a single-page technical reference mapping the current state of post-quantum cryptography (PQC) for Bitcoin — with emphasis on key sizes, key generation speed, signing speed, and verification cost on **both computers and hardware wallets**.

---

## 1. Repository Architecture (Single Source of Truth)

Do **not** hand-edit `index.html` or `styles.css`. Both are build artifacts generated from structured JSON data and Tailwind CSS v4.

```text
pqc.rocks/
├── data/
│   ├── site.json               # Metadata, lastUpdated, Bitcoin weight model, highlights, glossary
│   ├── schemes.json            # Master list of PQ & baseline signature schemes (bytes, CPU & HWW speeds)
│   ├── hardware_wallets.json   # Blockstream HWW benchmark timings, engineering factors, vendor readiness
│   ├── research_frontiers.json # SHRINCS variants, stateless progression ladder, Bitcoin BIPs / integration
│   └── sources.json            # Numbered primary references (X posts, blogs, papers, repos, FIPS/BIPs)
├── src/
│   ├── build.mjs               # Zero-dependency Node ESM generator (validates JSON -> renders index.html)
│   ├── generate-social.mjs     # Renders 1200x630 Open Graph / X preview screenshot (og-image.png) via Chrome
│   └── input.css               # Tailwind CSS v4 entry (@import "tailwindcss", dark variant, print & no-JS rules)
├── enhance.js                  # Optional progressive-enhancement JS (theme toggle, table sort/filter, tx calculator)
├── index.html                  # GENERATED static single-page site (committed for direct static hosting)
├── styles.css                  # GENERATED minified Tailwind CSS (committed for direct static hosting)
├── og-image.png                # GENERATED 1200x630 social preview image for X / Open Graph
├── favicon.svg                 # Site icon
├── CNAME                       # Custom domain ("pqc.rocks")
├── package.json                # Build & check scripts
└── AGENTS.md                   # This file
```

---

## 2. Hard Invariants (Never Break These)

1. **Zero-JS Compatibility Is Mandatory**:
   - The entire site — layout, Tailwind styling, light/dark mode (`prefers-color-scheme`), charts/bars, SVG diagrams, expandable `<details>` sections, and all benchmark tables — **MUST work with JavaScript completely disabled**.
   - **Never** replace compiled `styles.css` with the Tailwind Play CDN script (`cdn.tailwindcss.com`), because the CDN requires JS.
   - Any new interactive control that requires JS **must** use `.js-only`, `.js-only-block`, or `.js-only-grid` so it stays cleanly hidden when JS is off.
2. **Single-Page Structure**:
   - Keep `pqc.rocks` as a single, fast, well-structured page (`index.html`) with sticky anchor navigation.
3. **Strict Data Integrity & Citations**:
   - Never fabricate or extrapolate benchmark timings without marking them clearly.
   - Every scheme in `data/schemes.json` must reference at least one valid `id` from `data/sources.json` via `sourceIds`.
   - Use `*` on approximate/order-of-magnitude or compression-derived figures when direct wall-clock benchmarks are not yet published (and explain the basis in `notes` / `verifyNotes`).
   - Always update `lastUpdated` (`YYYY-MM-DD`) in `data/site.json` whenever you make substantive data edits.
4. **Always Rebuild and Verify Before Finishing**:
   - After editing `data/*.json`, `src/build.mjs`, or `src/input.css`, always run `npm run build` and `npm run check`.
   - Commit both source changes (`data/`, `src/`) and generated root assets (`index.html`, `styles.css`) so static hosts (GitHub Pages / Cloudflare Pages / Nginx) serve updated files directly.

---

## 3. Common Update Workflows

### A. Adding or Updating a Signature Scheme
1. Add any new primary citation to `data/sources.json` with a unique `id` (e.g., `"shrincspl-winner-2027"`).
2. Add or update the scheme object in `data/schemes.json`:
   - `family` must be one of: `"baseline"`, `"shrincs"`, `"stateless-hash"`, `"stateful-hash"`, `"symmetric-zk"`, `"lattice"`.
   - Set numeric `pkBytes`, `skBytes`, and `sigBytes` (or `null` if not yet frozen, such as an active challenge).
   - **Automatic Bitcoin math**: `src/build.mjs` automatically computes `PK + Sig`, 1-in-2-out P2MR transaction `vBytes`, `Max tx / Block`, `Max TPS`, `vs. Taproot` multiplier, the hero log-scale witness strip, and the interactive JS calculator payload directly from `pkBytes` and `sigBytes`. You do **not** need to compute vBytes manually!
   - Populate both `desktop` (`keygen`, `sign`, `verify`, `verifyNotes`) and `hardwareWallet` (`keygen`, `sign`, `coldStartRangeSec`, `notes`).
3. Update `data/site.json` (`lastUpdated` and `highlights` if a headline record changed).
4. Run `npm run build && npm run check`.

### B. Updating Hardware Wallet Benchmarks
1. Edit `data/hardware_wallets.json`:
   - Add/update entries in `benchmarks` (`scheme`, `sigSize`, `minSec`, `maxSec`, `category`: `"stateful"` | `"stateless"` | `"stateful-heavy"`, `note`).
   - Update `devices` for new firmware/hardware capabilities (Jade, Trezor, Ledger, BitBox02, Coldcard, Passport, etc.).
2. Update the matching `hardwareWallet` field in `data/schemes.json` so the master table and hardware wallet section stay consistent.
3. Run `npm run build && npm run check`.

### C. Updating `shrincspl.us` (SHRINCS+) Leaderboard or Bram Cohen's Layered-Ring Progress
1. Update the `"shrincs-plus"` or `"cohen-ring-fts-*"` entries in `data/schemes.json`.
2. Update `shrincsVariants` and `statelessProgression` in `data/research_frontiers.json` (the stateless waterfall chart renders directly from `statelessProgression`).
3. Add new papers/PRs/leaderboard links to `data/sources.json`.
4. Run `npm run build && npm run check`.

### D. Updating Styling or Layout
- Edit HTML template structure in `src/build.mjs` using standard Tailwind utility classes.
- Edit custom CSS variables, dark-mode variants, or print styles in `src/input.css`.
- Tailwind CSS v4 automatically scans `index.html` and `enhance.js` when `npm run build:css` runs — so always run `build:html` **before** `build:css` (which `npm run build` does automatically).

---

## 4. Build, Check & Local Preview Commands

```bash
# Install dependencies (Tailwind CSS v4 CLI)
npm install

# Full build: validate JSON -> generate index.html -> compile minified styles.css
npm run build

# Regenerate 1200x630 X / Open Graph social preview screenshot (og-image.png)
npm run build:social

# Verify JSON referential integrity and confirm index.html is in sync with data/*.json
npm run check

# Serve locally on http://localhost:8080
npm run serve
```

---

## 5. Verification Checklist for AI Agents

Before completing any edit:
- [ ] `npm run build` exits with code `0` and updates `index.html` and `styles.css`.
- [ ] `npm run check` exits with code `0`.
- [ ] All new URLs and numbers match primary sources listed in `data/sources.json`.
- [ ] `data/site.json` `lastUpdated` reflects the latest update date.
- [ ] Inspect rendered site both with **JS enabled** (sorting, filtering, theme toggle, tx estimator) and **JS disabled** (full tables, bars, SVG diagram, `<details>` accordions, `prefers-color-scheme` styling).
