# pqc.rocks — Post-Quantum Cryptography for Bitcoin

Single-page technical reference mapping the state of post-quantum signature schemes for Bitcoin integration — comparing key sizes, signature sizes, Bitcoin block-weight impact, and keygen/signing/verification speeds on both **desktop computers** and **hardware wallets**.

## Key Topics Covered

- **SHRINCS, UXMSS, SHRINCS-B & SHRINCS-L**: Blockstream Research's hybrid stateful/stateless SHA-256 signature family (324 B / 548 B stateful paths with 4,396–5,777 B stateless fallbacks).
- **SHRINCS+ (`shrincspl.us`)**: Blockstream × `sig.golf` optimization challenge using machine-checked Lean proofs and AI-assisted research loops.
- **Bram Cohen's Layered-Ring FTS (`ring-fts`)**: Stateless few-time hash-based signatures down to 3,429 B (1× budget) and 2,561 B (8× budget), beating BGS-CC (3,605 B).
- **SLH-DSA (FIPS 205 / SPHINCS+) & XMSS**: NIST hash-based standards and Bitcoin $2^{40}$ parameterizations.
- **Hardware Wallet Reality**: Blockstream's Aug 2026 benchmarks across Jade Plus, Trezor, Ledger, and BitBox02, including cold-start vs. caching and overgrinding trade-offs.
- **Bitcoin Integration Context**: BIP-360 (P2MR), `OP_CHECKSHRINCS`, Simplicity on Liquid mainnet, and lattice comparison (ML-DSA-44, FN-DSA-512).

## Local Development

```bash
npm install
npm run build        # Generates index.html from data/*.json and compiles minified Tailwind CSS to styles.css
npm run build:social # Renders 1200x630 Open Graph / X preview screenshot (og-image.png) via headless Chrome
npm run check        # Validates JSON schemas/source links and verifies index.html is up to date
npm run serve        # Local static preview at http://localhost:8080
```

## Hosting (`pqc.rocks`)

The root directory contains prebuilt static assets (`index.html`, `styles.css`, `enhance.js`, `favicon.svg`, `og-image.png`, `CNAME`) and works completely without JavaScript. Deploy directly to GitHub Pages, Cloudflare Pages, Netlify, or any static web server pointing to `pqc.rocks`.

## Editing with AI

See [`AGENTS.md`](./AGENTS.md) for the full data schema, no-JS invariants, and step-by-step update workflows.
