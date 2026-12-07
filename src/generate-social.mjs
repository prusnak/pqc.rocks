import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const OUT_PATH = path.join(ROOT, 'og-image.png');

const WIDTH = 1200;
const HEIGHT = 630;

const FEATURED_SCHEME_IDS = [
  'bip340-schnorr',
  'shrincs-b',
  'shrincs-bip',
  'cohen-ring-fts-8x',
  'ml-dsa-44',
  'slh-dsa-128s',
];

const HIGHLIGHT_SUBTITLES = {
  'SHRINCS Stateful Floor': '~93% smaller than SLH-DSA-128s',
  'Stateless Hash Frontier': 'Bram Cohen Layered-Ring (8×)',
  'Hardware Wallet Reality': 'Jade Plus, Trezor, Ledger, BitBox02',
  'Open Optimization Loop': 'Blockstream × sig.golf · Lean proofs',
};

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatInt(n) {
  return new Intl.NumberFormat('en-US').format(Math.round(n));
}

function computeBitcoinMetrics(scheme, model) {
  const pkPlusSig = scheme.pkBytes + scheme.sigBytes;
  const vBytes = scheme.useP2trBaseline
    ? model.nonWitnessBaseBytes + model.p2trKeyPathWitnessBytes / model.witnessDiscountFactor
    : model.nonWitnessBaseBytes +
      (model.p2mrSingleLeafOverheadBytes + pkPlusSig) / model.witnessDiscountFactor;
  const taprootVBytes =
    model.nonWitnessBaseBytes + model.p2trKeyPathWitnessBytes / model.witnessDiscountFactor;
  return {
    pkPlusSig,
    vBytes,
    vsTaproot: vBytes / taprootVBytes,
  };
}

function accentStyles(accent) {
  switch (accent) {
    case 'amber':
      return {
        border: 'rgba(245, 158, 11, 0.38)',
        bg: 'rgba(245, 158, 11, 0.08)',
        metric: '#fcd34d',
        dot: '#f59e0b',
      };
    case 'emerald':
      return {
        border: 'rgba(16, 185, 129, 0.38)',
        bg: 'rgba(16, 185, 129, 0.08)',
        metric: '#6ee7b7',
        dot: '#34d399',
      };
    case 'sky':
      return {
        border: 'rgba(14, 165, 233, 0.38)',
        bg: 'rgba(14, 165, 233, 0.08)',
        metric: '#7dd3fc',
        dot: '#38bdf8',
      };
    case 'violet':
      return {
        border: 'rgba(139, 92, 246, 0.38)',
        bg: 'rgba(139, 92, 246, 0.09)',
        metric: '#c4b5fd',
        dot: '#a78bfa',
      };
    default:
      return {
        border: 'rgba(148, 163, 184, 0.25)',
        bg: 'rgba(30, 41, 59, 0.5)',
        metric: '#f8fafc',
        dot: '#94a3b8',
      };
  }
}

function familyBarColor(family) {
  switch (family) {
    case 'baseline':
      return '#94a3b8';
    case 'shrincs':
      return '#fbbf24';
    case 'stateless-hash':
      return '#34d399';
    case 'stateful-hash':
      return '#fb7185';
    case 'symmetric-zk':
      return '#a78bfa';
    case 'lattice':
      return '#38bdf8';
    default:
      return '#94a3b8';
  }
}

function findChromeBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];

  for (const bin of candidates) {
    if (fs.existsSync(bin)) {
      return bin;
    }
  }

  throw new Error(
    'No Chrome/Chromium binary found. Install Chrome or set CHROME_PATH=/path/to/chrome.'
  );
}

function renderCardHtml(site, schemes) {
  const byId = new Map(schemes.map((s) => [s.id, s]));
  const featured = FEATURED_SCHEME_IDS.map((id) => {
    const s = byId.get(id);
    if (!s) throw new Error(`Featured scheme not found in data/schemes.json: ${id}`);
    return { ...s, btc: computeBitcoinMetrics(s, site.bitcoinModel) };
  });

  const logMin = Math.log10(64);
  const logMax = Math.log10(9500);
  const logPct = (bytes) => {
    const val = ((Math.log10(Math.max(bytes, 64)) - logMin) / (logMax - logMin)) * 100;
    return Math.max(5, Math.min(100, val)).toFixed(1);
  };

  const highlightCardsHtml = site.highlights
    .map((h) => {
      const st = accentStyles(h.accent);
      const sub = HIGHLIGHT_SUBTITLES[h.label] ?? h.detail.slice(0, 48);
      return `
        <div class="card" style="border-color: ${st.border}; background: ${st.bg};">
          <div class="card-label">${escapeHtml(h.label)}</div>
          <div class="card-metric" style="color: ${st.metric};">${escapeHtml(h.metric)}</div>
          <div class="card-sub">${escapeHtml(sub)}</div>
        </div>`;
    })
    .join('\n');

  const barsHtml = featured
    .map((s) => {
      const pct = logPct(s.btc.pkPlusSig);
      const color = familyBarColor(s.family);
      const mult = s.btc.vsTaproot.toFixed(1) + '×';
      const multColor = s.useP2trBaseline
        ? '#94a3b8'
        : s.btc.vsTaproot <= 2.2
          ? '#34d399'
          : s.btc.vsTaproot <= 8
            ? '#fbbf24'
            : '#fb7185';
      return `
        <div class="bar-row">
          <div class="bar-name">${escapeHtml(s.shortName)}</div>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${pct}%; background: ${color};"></div>
          </div>
          <div class="bar-bytes">${formatInt(s.btc.pkPlusSig)} B</div>
          <div class="bar-mult" style="color: ${multColor};">${mult} vB</div>
        </div>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: ${WIDTH}px;
      height: ${HEIGHT}px;
      overflow: hidden;
      background: #020617;
      color: #f8fafc;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      font-variant-numeric: tabular-nums;
    }
    .canvas {
      position: relative;
      width: ${WIDTH}px;
      height: ${HEIGHT}px;
      padding: 40px 48px 44px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background-color: #020617;
      background-image:
        radial-gradient(ellipse 680px 380px at 88% -8%, rgba(245, 158, 11, 0.14), transparent 70%),
        radial-gradient(ellipse 560px 340px at 8% 105%, rgba(16, 185, 129, 0.11), transparent 70%),
        radial-gradient(rgba(148, 163, 184, 0.16) 1px, transparent 1px);
      background-size: 100% 100%, 100% 100%, 20px 20px;
    }
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: #f59e0b;
      color: #020617;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: -0.02em;
      box-shadow: 0 0 0 1px rgba(251, 191, 36, 0.45);
    }
    .brand-name {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #ffffff;
    }
    .brand-tld {
      color: #fbbf24;
    }
    .pills {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .pill {
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid rgba(148, 163, 184, 0.24);
      background: rgba(15, 23, 42, 0.85);
      color: #cbd5e1;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
    }
    .pill-accent {
      border-color: rgba(245, 158, 11, 0.4);
      background: rgba(245, 158, 11, 0.12);
      color: #fcd34d;
    }
    .hero {
      margin-top: 26px;
    }
    h1 {
      font-size: 44px;
      line-height: 1.08;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: #ffffff;
    }
    .subtitle {
      margin-top: 10px;
      font-size: 16.5px;
      line-height: 1.4;
      color: #94a3b8;
    }
    .subtitle strong {
      color: #e2e8f0;
      font-weight: 600;
    }
    .cards {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
      margin-top: 26px;
    }
    .card {
      border-width: 1px;
      border-style: solid;
      border-radius: 14px;
      padding: 18px 18px;
    }
    .card-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: #94a3b8;
    }
    .card-metric {
      margin-top: 7px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 27px;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.15;
    }
    .card-sub {
      margin-top: 7px;
      font-size: 12px;
      line-height: 1.3;
      color: #cbd5e1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .strip-box {
      margin-top: 24px;
      border-radius: 16px;
      border: 1px solid rgba(51, 65, 85, 0.9);
      background: rgba(15, 23, 42, 0.88);
      padding: 18px 22px 20px;
    }
    .strip-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 12px;
      margin-bottom: 13px;
      border-bottom: 1px solid rgba(51, 65, 85, 0.65);
    }
    .strip-title {
      font-size: 13.5px;
      font-weight: 700;
      color: #f1f5f9;
      letter-spacing: -0.01em;
    }
    .legend {
      display: flex;
      align-items: center;
      gap: 14px;
      font-size: 11.5px;
      color: #94a3b8;
    }
    .legend-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      display: inline-block;
    }
    .bars {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .bar-row {
      display: grid;
      grid-template-columns: 205px 1fr 82px 74px;
      align-items: center;
      gap: 14px;
    }
    .bar-name {
      font-size: 13.5px;
      font-weight: 600;
      color: #e2e8f0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .bar-track {
      height: 14px;
      width: 100%;
      border-radius: 999px;
      background: rgba(30, 41, 59, 0.95);
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 999px;
    }
    .bar-bytes {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13.5px;
      font-weight: 700;
      color: #f8fafc;
    }
    .bar-mult {
      text-align: right;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 12.5px;
      font-weight: 700;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="canvas">
    <div>
      <div class="top-bar">
        <div class="brand">
          <div class="brand-icon mono">PQ</div>
          <div class="brand-name mono">pqc<span class="brand-tld">.rocks</span></div>
        </div>
        <div class="pills mono">
          <span class="pill">Desktop &amp; Hardware Wallets</span>
          <span class="pill pill-accent">Updated ${escapeHtml(site.lastUpdated)}</span>
        </div>
      </div>

      <div class="hero">
        <h1>State of Post-Quantum Cryptography for Bitcoin</h1>
        <p class="subtitle">
          Comparing <strong>SHA-256 hash-based signatures</strong> — SHRINCS, SHRINCS+, Layered-Ring FTS &amp; SLH-DSA — on size, weight &amp; speed.
        </p>
      </div>

      <div class="cards">
        ${highlightCardsHtml}
      </div>
    </div>

    <div class="strip-box">
      <div class="strip-head">
        <div class="strip-title">Witness Footprint Comparison (PubKey + Signature, Log Scale · 1-in-2-out P2MR vs. Taproot)</div>
        <div class="legend">
          <span class="legend-item"><span class="dot" style="background:#94a3b8"></span>Baseline</span>
          <span class="legend-item"><span class="dot" style="background:#fbbf24"></span>SHRINCS</span>
          <span class="legend-item"><span class="dot" style="background:#34d399"></span>Stateless Hash</span>
          <span class="legend-item"><span class="dot" style="background:#38bdf8"></span>Lattice</span>
        </div>
      </div>
      <div class="bars">
        ${barsHtml}
      </div>
    </div>
  </div>
</body>
</html>`;
}

function main() {
  const site = readJson('site.json');
  const schemes = readJson('schemes.json');
  const chromeBin = findChromeBinary();

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pqc-social-'));
  const htmlPath = path.join(tmpDir, 'social-card.html');
  const profileDir = path.join(tmpDir, 'chrome-profile');

  try {
    fs.writeFileSync(htmlPath, renderCardHtml(site, schemes), 'utf8');
    execFileSync(
      chromeBin,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--hide-scrollbars',
        `--user-data-dir=${profileDir}`,
        `--window-size=${WIDTH},${HEIGHT}`,
        `--screenshot=${OUT_PATH}`,
        `file://${htmlPath}`,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const stat = fs.statSync(OUT_PATH);
  console.log(
    `Generated og-image.png (${WIDTH}x${HEIGHT}, ${(stat.size / 1024).toFixed(1)} KB) from data/site.json & data/schemes.json.`
  );
}

main();
