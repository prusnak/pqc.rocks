import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');

const CHECK_ONLY = process.argv.includes('--check');

function readJson(name) {
  const fullPath = path.join(DATA_DIR, name);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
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

function formatDec(n, digits = 1) {
  return Number(n).toFixed(digits);
}

function computeBitcoinMetrics(scheme, model) {
  if (typeof scheme.sigBytes !== 'number' || typeof scheme.pkBytes !== 'number') {
    return null;
  }
  const pkPlusSig = scheme.pkBytes + scheme.sigBytes;
  const vBytes = scheme.useP2trBaseline
    ? model.nonWitnessBaseBytes + model.p2trKeyPathWitnessBytes / model.witnessDiscountFactor
    : model.nonWitnessBaseBytes +
      (model.p2mrSingleLeafOverheadBytes + pkPlusSig) / model.witnessDiscountFactor;

  const taprootVBytes =
    model.nonWitnessBaseBytes + model.p2trKeyPathWitnessBytes / model.witnessDiscountFactor;

  const txPerBlock = Math.floor(model.blockVBytes / vBytes);
  const tps = txPerBlock / model.blockIntervalSeconds;
  const vsTaproot = vBytes / taprootVBytes;

  let fallback = null;
  if (typeof scheme.fallbackSigBytes === 'number') {
    const fbPkPlusSig = scheme.pkBytes + scheme.fallbackSigBytes;
    const fbVBytes =
      model.nonWitnessBaseBytes +
      (model.p2mrSingleLeafOverheadBytes + fbPkPlusSig) / model.witnessDiscountFactor;
    fallback = {
      pkPlusSig: fbPkPlusSig,
      vBytes: fbVBytes,
      txPerBlock: Math.floor(model.blockVBytes / fbVBytes),
      vsTaproot: fbVBytes / taprootVBytes,
    };
  }

  return {
    pkPlusSig,
    vBytes,
    txPerBlock,
    tps,
    vsTaproot,
    fallback,
  };
}

function validateData({ site, schemes, hardwareWallets, frontiers, sources }) {
  const sourceIds = new Set(sources.map((s) => s.id));
  const errors = [];

  if (!site.domain || !site.lastUpdated || !site.repoUrl) {
    errors.push('data/site.json must define domain, lastUpdated, and repoUrl');
  }

  const validFamilies = new Set([
    'baseline',
    'shrincs',
    'stateless-hash',
    'stateful-hash',
    'symmetric-zk',
    'lattice',
  ]);
  const seenSchemeIds = new Set();
  for (const s of schemes) {
    if (!s.id || !s.name || !s.family) {
      errors.push(`Scheme missing id/name/family: ${JSON.stringify(s)}`);
    } else if (!validFamilies.has(s.family)) {
      errors.push(`Scheme "${s.id}" has unknown family "${s.family}"`);
    }
    if (seenSchemeIds.has(s.id)) {
      errors.push(`Duplicate scheme id: ${s.id}`);
    }
    seenSchemeIds.add(s.id);
    for (const sid of s.sourceIds ?? []) {
      if (!sourceIds.has(sid)) {
        errors.push(`Scheme "${s.id}" references unknown sourceId "${sid}"`);
      }
    }
  }

  if (!sourceIds.has(hardwareWallets.sourceId)) {
    errors.push(`hardware_wallets.json unknown sourceId "${hardwareWallets.sourceId}"`);
  }
  if (!sourceIds.has(hardwareWallets.tweetSourceId)) {
    errors.push(`hardware_wallets.json unknown tweetSourceId "${hardwareWallets.tweetSourceId}"`);
  }

  if (!Array.isArray(frontiers.shrincsVariants) || frontiers.shrincsVariants.length === 0) {
    errors.push('research_frontiers.json missing shrincsVariants');
  }

  if (frontiers.upgradeProposal) {
    for (const sid of frontiers.upgradeProposal.sourceIds ?? []) {
      if (!sourceIds.has(sid)) {
        errors.push(`upgradeProposal "${frontiers.upgradeProposal.id}" references unknown sourceId "${sid}"`);
      }
    }
  }

  for (const item of frontiers.bitcoinIntegration ?? []) {
    for (const sid of item.sourceIds ?? []) {
      if (!sourceIds.has(sid)) {
        errors.push(`bitcoinIntegration "${item.id}" references unknown sourceId "${sid}"`);
      }
    }
  }

  if (errors.length > 0) {
    console.error('Data validation failed:\n - ' + errors.join('\n - '));
    process.exit(1);
  }
}

function familyBadgeClasses(family) {
  switch (family) {
    case 'baseline':
      return 'bg-slate-100 text-slate-700 ring-slate-300/70 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
    case 'shrincs':
      return 'bg-amber-50 text-amber-800 ring-amber-300/80 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30';
    case 'stateless-hash':
      return 'bg-emerald-50 text-emerald-800 ring-emerald-300/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30';
    case 'stateful-hash':
      return 'bg-rose-50 text-rose-800 ring-rose-300/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30';
    case 'symmetric-zk':
      return 'bg-violet-50 text-violet-800 ring-violet-300/80 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30';
    case 'lattice':
      return 'bg-sky-50 text-sky-800 ring-sky-300/80 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30';
    default:
      return 'bg-slate-100 text-slate-700 ring-slate-300/70 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
  }
}

function familyBarClasses(family) {
  switch (family) {
    case 'baseline':
      return 'bg-slate-500 dark:bg-slate-400';
    case 'shrincs':
      return 'bg-amber-500 dark:bg-amber-400';
    case 'stateless-hash':
      return 'bg-emerald-600 dark:bg-emerald-400';
    case 'stateful-hash':
      return 'bg-rose-500 dark:bg-rose-400';
    case 'symmetric-zk':
      return 'bg-violet-600 dark:bg-violet-400';
    case 'lattice':
      return 'bg-sky-600 dark:bg-sky-400';
    default:
      return 'bg-slate-500';
  }
}

function accentCardClasses(accent) {
  switch (accent) {
    case 'amber':
      return 'border-amber-200/90 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/5';
    case 'emerald':
      return 'border-emerald-200/90 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/5';
    case 'sky':
      return 'border-sky-200/90 dark:border-sky-500/30 bg-sky-50/40 dark:bg-sky-500/5';
    case 'violet':
      return 'border-violet-200/90 dark:border-violet-500/30 bg-violet-50/40 dark:bg-violet-500/5';
    default:
      return 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900';
  }
}

function accentMetricClasses(accent) {
  switch (accent) {
    case 'amber':
      return 'text-amber-700 dark:text-amber-300';
    case 'emerald':
      return 'text-emerald-700 dark:text-emerald-300';
    case 'sky':
      return 'text-sky-700 dark:text-sky-300';
    case 'violet':
      return 'text-violet-700 dark:text-violet-300';
    default:
      return 'text-slate-900 dark:text-slate-100';
  }
}

function sourceCategoryLabel(cat) {
  const map = {
    'x-post': 'X / Social',
    blog: 'Research Blog',
    paper: 'Paper',
    repo: 'Code / Spec',
    standard: 'Standard / BIP',
    forum: 'Forum / Proposal',
    challenge: 'Leaderboard',
  };
  return map[cat] ?? cat;
}

function renderHtml({ site, schemes, hardwareWallets, frontiers, sources }) {
  const sourceIndex = new Map(sources.map((s, i) => [s.id, i + 1]));
  const enrichedSchemes = schemes.map((s) => ({
    ...s,
    btc: computeBitcoinMetrics(s, site.bitcoinModel),
  }));

  // Visual Witness Footprint Strip (sorted ascending by pkPlusSig, excluding schemes without concrete sigBytes)
  const sizedSchemes = enrichedSchemes
    .filter((s) => s.btc !== null)
    .sort((a, b) => a.btc.pkPlusSig - b.btc.pkPlusSig);

  // Use log10 scale for visual strip so 96 B and 17,120 B are both legible!
  const logMin = Math.log10(64);
  const logMax = Math.log10(18000);
  const logPct = (bytes) => {
    const val = ((Math.log10(Math.max(bytes, 64)) - logMin) / (logMax - logMin)) * 100;
    return Math.max(4, Math.min(100, val)).toFixed(1);
  };

  const witnessStripRows = sizedSchemes
    .map((s) => {
      const pct = logPct(s.btc.pkPlusSig);
      const barColor = familyBarClasses(s.family);
      return `
        <div class="grid grid-cols-12 items-center gap-2 sm:gap-3 text-xs">
          <div class="col-span-5 sm:col-span-4 truncate font-medium text-slate-800 dark:text-slate-200" title="${escapeHtml(s.name)}">
            ${escapeHtml(s.shortName)}
          </div>
          <div class="col-span-5 sm:col-span-6">
            <div class="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800/90 overflow-hidden">
              <div class="h-full rounded-full ${barColor}" style="width: ${pct}%"></div>
            </div>
          </div>
          <div class="col-span-2 text-right font-mono text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-300">
            ${formatInt(s.btc.pkPlusSig)} B
          </div>
        </div>`;
    })
    .join('\n');

  // Master Table Rows
  const tableRows = enrichedSchemes
    .map((s) => {
      const pkSig = s.btc ? s.btc.pkPlusSig : '';
      const vBytesSort = s.btc ? s.btc.vBytes.toFixed(2) : '';
      const hwwMinSort =
        Array.isArray(s.hardwareWallet.coldStartRangeSec)
          ? s.hardwareWallet.coldStartRangeSec[0]
          : '';

      const citeLinks = (s.sourceIds ?? [])
        .map((sid) => {
          const idx = sourceIndex.get(sid);
          return `<a href="#src-${escapeHtml(sid)}" class="inline-block px-1 text-[10px] font-mono text-amber-700 hover:underline dark:text-amber-400">[${idx}]</a>`;
        })
        .join('');

      const rowBg = s.highlight
        ? 'bg-amber-50/40 dark:bg-amber-500/[0.06]'
        : 'bg-white dark:bg-slate-900';

      const stickyCellBg = s.highlight
        ? 'bg-amber-50 dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800'
        : 'bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800';

      return `
        <tr class="scheme-row group border-b border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors ${rowBg}"
            data-family="${escapeHtml(s.family)}"
            data-name="${escapeHtml(s.name.toLowerCase())}"
            data-pk="${s.pkBytes ?? ''}"
            data-sig="${s.sigBytes ?? ''}"
            data-total="${pkSig}"
            data-vbytes="${vBytesSort}"
            data-hww="${hwwMinSort}">
          <td class="sticky left-0 z-10 py-3.5 pl-4 pr-3 align-top ${stickyCellBg} transition-colors border-r border-slate-100 dark:border-slate-800/80 min-w-[215px]">
            <div class="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
              ${escapeHtml(s.name)}${citeLinks}
            </div>
            <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${familyBadgeClasses(s.family)}">
                ${escapeHtml(s.familyLabel)}
              </span>
              <span class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(s.status)}</span>
            </div>
            <div class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              ${escapeHtml(s.stateModel)} · ${escapeHtml(s.assumption)}
            </div>
          </td>
          <td class="px-3 py-3.5 align-top font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-nowrap">
            <div>${s.pkBytes ? `${formatInt(s.pkBytes)} B` : 'TBD'}</div>
            <div class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">SK: ${s.skBytes ? `${formatInt(s.skBytes)} B` : 'TBD'}</div>
          </td>
          <td class="px-3 py-3.5 align-top font-mono text-xs text-slate-900 dark:text-slate-100 min-w-[165px]">
            <div class="font-semibold">${escapeHtml(s.sigBytesLabel)}</div>
            ${s.fallbackLabel && s.fallbackLabel !== '—' ? `<div class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Fallback: ${escapeHtml(s.fallbackLabel)}</div>` : ''}
          </td>
          <td class="px-3 py-3.5 align-top font-mono text-xs text-slate-800 dark:text-slate-200 whitespace-nowrap">
            ${
              s.btc
                ? `<div class="font-semibold">${formatInt(s.btc.pkPlusSig)} B</div>
                   <div class="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">~${formatDec(s.btc.vBytes, 0)} vB (${formatDec(s.btc.vsTaproot, 1)}x P2TR)</div>`
                : `<div class="text-slate-500 dark:text-slate-400">Active target</div>`
            }
          </td>
          <td class="px-3 py-3.5 align-top text-xs text-slate-700 dark:text-slate-300 min-w-[205px]">
            <div class="font-mono"><span class="text-slate-500 dark:text-slate-400">KeyGen:</span> ${escapeHtml(s.desktop.keygen)}</div>
            <div class="font-mono mt-0.5"><span class="text-slate-500 dark:text-slate-400">Sign:</span> ${escapeHtml(s.desktop.sign)}</div>
            <div class="font-mono mt-0.5"><span class="text-slate-500 dark:text-slate-400">Verify:</span> ${escapeHtml(s.desktop.verify)}</div>
            <div class="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">${escapeHtml(s.desktop.verifyNotes)}</div>
          </td>
          <td class="px-3 py-3.5 pr-4 align-top text-xs text-slate-700 dark:text-slate-300 min-w-[215px]">
            <div class="font-mono font-semibold text-slate-900 dark:text-slate-100"><span class="font-normal text-slate-500 dark:text-slate-400">Sign:</span> ${escapeHtml(s.hardwareWallet.sign)}</div>
            <div class="font-mono mt-0.5 text-[11px]"><span class="text-slate-500 dark:text-slate-400">KeyGen:</span> ${escapeHtml(s.hardwareWallet.keygen)}</div>
            <div class="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">${escapeHtml(s.hardwareWallet.notes)}</div>
          </td>
        </tr>`;
    })
    .join('\n');

  // Expandable per-scheme technical notes (native <details>)
  const schemeNotesHtml = enrichedSchemes
    .map(
      (s) => `
      <div class="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(s.name)}</h4>
          <span class="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${familyBadgeClasses(s.family)}">
            ${escapeHtml(s.securityLevel)}
          </span>
        </div>
        <p class="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(s.summary)}</p>
      </div>`
    )
    .join('\n');

  // Bitcoin Block Space & Throughput rows
  const blockMaxVBytes = Math.max(...sizedSchemes.map((s) => s.btc.vBytes));
  const blockImpactRows = sizedSchemes
    .map((s) => {
      const widthPct = Math.max(3, (s.btc.vBytes / blockMaxVBytes) * 100).toFixed(1);
      const barColor = familyBarClasses(s.family);
      return `
        <tr class="border-b border-slate-200/70 dark:border-slate-800/80">
          <td class="py-2.5 pl-4 pr-3 text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
            ${escapeHtml(s.shortName)}
          </td>
          <td class="px-3 py-2.5 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
            ${formatInt(s.btc.pkPlusSig)} B
          </td>
          <td class="px-3 py-2.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            ${formatDec(s.btc.vBytes, 1)} vB
          </td>
          <td class="px-3 py-2.5 w-44 sm:w-56">
            <div class="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div class="h-full rounded-full ${barColor}" style="width: ${widthPct}%"></div>
            </div>
          </td>
          <td class="px-3 py-2.5 font-mono text-xs text-slate-700 dark:text-slate-300 text-right whitespace-nowrap">
            ${formatInt(s.btc.txPerBlock)}
          </td>
          <td class="px-3 py-2.5 font-mono text-xs text-slate-700 dark:text-slate-300 text-right whitespace-nowrap">
            ${formatDec(s.btc.tps, 2)} tx/s
          </td>
          <td class="py-2.5 pl-3 pr-4 font-mono text-xs text-right whitespace-nowrap ${
            s.btc.vsTaproot <= 2.2
              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
              : s.btc.vsTaproot <= 8
                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                : 'text-rose-700 dark:text-rose-400 font-semibold'
          }">
            ${formatDec(s.btc.vsTaproot, 2)}x
          </td>
        </tr>`;
    })
    .join('\n');

  // Hardware Wallet Benchmark Bars (Blockstream Aug 2026)
  // Linear scale up to 130 s for standard benchmarks, with explicit overflow note for 572.78 s overgrinding
  const hwwMaxAxis = 125;
  const hwwBarsHtml = hardwareWallets.benchmarks
    .map((b) => {
      const isExtreme = b.maxSec > hwwMaxAxis;
      const startPct = isExtreme ? 72 : Math.min(96, (b.minSec / hwwMaxAxis) * 100);
      const endPct = isExtreme ? 100 : Math.min(100, (b.maxSec / hwwMaxAxis) * 100);
      const widthPct = Math.max(3, endPct - startPct);

      const barColor =
        b.category === 'stateful'
          ? 'bg-emerald-500 dark:bg-emerald-400'
          : b.category === 'stateless'
            ? 'bg-amber-500 dark:bg-amber-400'
            : 'bg-rose-500 dark:bg-rose-400';

      return `
        <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <span class="text-sm font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(b.scheme)}</span>
              <span class="ml-2 font-mono text-xs text-slate-500 dark:text-slate-400">(${escapeHtml(b.sigSize)})</span>
            </div>
            <div class="font-mono text-sm font-bold ${
              b.category === 'stateful'
                ? 'text-emerald-700 dark:text-emerald-400'
                : b.category === 'stateless'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-rose-700 dark:text-rose-400'
            }">
              ${formatDec(b.minSec, 2)} – ${formatDec(b.maxSec, 2)} s
            </div>
          </div>
          <div class="mt-2.5 relative h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            ${
              isExtreme
                ? `<div class="h-full rounded-full ${barColor} opacity-90" style="width: 100%"></div>`
                : `<div class="absolute top-0 bottom-0 rounded-full bg-slate-300/60 dark:bg-slate-700/80" style="left: 0; width: ${startPct.toFixed(1)}%"></div>
                   <div class="absolute top-0 bottom-0 rounded-full ${barColor}" style="left: ${startPct.toFixed(1)}%; width: ${widthPct.toFixed(1)}%"></div>`
            }
          </div>
          <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>${escapeHtml(b.note)}</span>
            ${
              isExtreme
                ? `<span class="font-mono text-[11px] rounded bg-rose-50 dark:bg-rose-500/15 px-2 py-0.5 text-rose-700 dark:text-rose-300">Exceeds 125 s chart axis (up to 9.5 min)</span>`
                : ''
            }
          </div>
        </div>`;
    })
    .join('\n');

  // Stateless Progression Waterfall Bars (Bram Cohen Layered-Ring vs BGS-CC vs SLH-DSA)
  const statelessMax = 7856;
  const statelessBarsHtml = frontiers.statelessProgression
    .map((item) => {
      const pct = ((item.bytes / statelessMax) * 100).toFixed(1);
      const barClass =
        item.accent === 'emerald'
          ? 'bg-emerald-600 dark:bg-emerald-400'
          : item.accent === 'sky'
            ? 'bg-sky-600 dark:bg-sky-400'
            : item.accent === 'amber'
              ? 'bg-amber-500 dark:bg-amber-400'
              : 'bg-slate-500 dark:bg-slate-400';

      return `
        <div class="space-y-1.5">
          <div class="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <div class="font-semibold text-slate-900 dark:text-slate-100">
              ${escapeHtml(item.name)}
              <span class="ml-1.5 font-normal text-slate-500 dark:text-slate-400">· ${escapeHtml(item.budget)}</span>
            </div>
            <div class="font-mono font-bold text-slate-900 dark:text-slate-100">
              ${formatInt(item.bytes)} B
              <span class="ml-1 text-[11px] font-semibold ${
                item.accent === 'emerald'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }">(${escapeHtml(item.delta)})</span>
            </div>
          </div>
          <div class="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div class="h-full rounded-full ${barClass}" style="width: ${pct}%"></div>
          </div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400">${escapeHtml(item.note)}</p>
        </div>`;
    })
    .join('\n');

  // Embedded JSON payload for the optional JS Bitcoin transaction calculator
  const calcPayload = JSON.stringify(
    sizedSchemes.map((s) => ({
      id: s.id,
      name: s.shortName,
      pkBytes: s.pkBytes,
      sigBytes: s.sigBytes,
      useP2trBaseline: Boolean(s.useP2trBaseline),
      fallbackSigBytes: s.fallbackSigBytes,
    }))
  );

  const repoLabel = site.repoUrl.replace(/^https?:\/\//, '');
  const socialImageUrl = `${site.url.replace(/\/$/, '')}/og-image.png`;
  const socialImageAlt =
    'pqc.rocks — Post-Quantum Cryptography for Bitcoin: SHRINCS, Layered-Ring FTS, hardware wallet benchmarks, and witness footprint comparison.';

  return `<!DOCTYPE html>
<html lang="en" class="scroll-pt-20">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(site.title)}</title>
  <meta name="description" content="${escapeHtml(site.tagline)}" />
  <link rel="canonical" href="${escapeHtml(site.url)}/" />
  <meta property="og:site_name" content="${escapeHtml(site.domain)}" />
  <meta property="og:title" content="${escapeHtml(site.title)}" />
  <meta property="og:description" content="${escapeHtml(site.tagline)}" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${escapeHtml(site.url)}/" />
  <meta property="og:image" content="${escapeHtml(socialImageUrl)}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${escapeHtml(socialImageAlt)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(site.title)}" />
  <meta name="twitter:description" content="${escapeHtml(site.tagline)}" />
  <meta name="twitter:image" content="${escapeHtml(socialImageUrl)}" />
  <meta name="twitter:image:alt" content="${escapeHtml(socialImageAlt)}" />
  <link rel="icon" href="./favicon.svg" type="image/svg+xml" />
  <link rel="stylesheet" href="./styles.css" />
  <script>
    (function () {
      document.documentElement.classList.add('js');
      try {
        var saved = localStorage.getItem('pqc-theme');
        if (saved === 'dark' || saved === 'light') {
          document.documentElement.dataset.theme = saved;
        }
      } catch (e) {}
    })();
  </script>
</head>
<body class="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 selection:bg-amber-200 dark:selection:bg-amber-500/30">
  <!-- Sticky Top Navigation -->
  <header class="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/90 bg-white/90 dark:bg-slate-950/90 backdrop-blur">
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div class="flex min-h-14 flex-wrap items-center justify-between gap-3 py-2">
        <a href="#top" class="flex items-center gap-2.5 group">
          <span class="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 dark:bg-amber-500 text-xs font-mono font-bold text-amber-400 dark:text-slate-950 ring-1 ring-amber-500/40">
            PQ
          </span>
          <span class="font-mono text-base font-bold tracking-tight text-slate-900 dark:text-white">
            pqc<span class="text-amber-600 dark:text-amber-400">.rocks</span>
          </span>
        </a>

        <nav aria-label="Primary sections" class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
          <a href="#matrix" class="hover:text-amber-700 dark:hover:text-amber-400 transition-colors">Matrix</a>
          <a href="#block-impact" class="hover:text-amber-700 dark:hover:text-amber-400 transition-colors">Block Impact</a>
          <a href="#hardware-wallets" class="hover:text-amber-700 dark:hover:text-amber-400 transition-colors">Hardware Wallets</a>
          <a href="#shrincs" class="hover:text-amber-700 dark:hover:text-amber-400 transition-colors">SHRINCS / +</a>
          <a href="#layered-ring" class="hover:text-amber-700 dark:hover:text-amber-400 transition-colors">Layered-Ring</a>
          <a href="#bitcoin-integration" class="hover:text-amber-700 dark:hover:text-amber-400 transition-colors">Bitcoin BIPs</a>
          <a href="#sources" class="hover:text-amber-700 dark:hover:text-amber-400 transition-colors">Sources</a>
        </nav>

        <button
          id="theme-toggle"
          type="button"
          class="js-only items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-amber-400 dark:hover:border-amber-500 transition-colors"
          aria-label="Toggle color theme"
          title="Cycle color theme (Auto / Light / Dark)"
        >
          <span id="theme-label">Theme: Auto</span>
        </button>
      </div>
    </div>
  </header>

  <main id="top">
    <!-- Hero & Executive Overview -->
    <section class="relative border-b border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-950 bg-tech-grid">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div class="max-w-4xl">
          <h1 class="mt-4 text-3xl sm:text-5xl font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
            State of Post-Quantum Cryptography for Bitcoin
          </h1>
          <p class="mt-4 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300">
            ${escapeHtml(site.tagline)} Focused primarily on conservative <strong class="font-semibold text-slate-900 dark:text-white">SHA-256 hash-based signatures</strong> — including <strong>SHRINCS</strong>, <strong>SHRINCS+</strong>, <strong>UXMSS (SHRINCS-B &amp; SHRINCS-L)</strong>, <strong>SLH-DSA (SPHINCS+)</strong>, and <strong>Bram Cohen's Layered-Ring FTS</strong> — alongside symmetric-ZK (<strong>FAEST / NAEST</strong>), lattice context, and Bitcoin BIPs.
          </p>
        </div>

        <!-- 4 Highlight Metric Cards -->
        <div class="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          ${site.highlights
            .map(
              (h) => `
          <div class="rounded-xl border p-4 ${accentCardClasses(h.accent)}">
            <div class="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              ${escapeHtml(h.label)}
            </div>
            <div class="mt-1.5 font-mono text-2xl font-bold tracking-tight ${accentMetricClasses(h.accent)}">
              ${escapeHtml(h.metric)}
            </div>
            <p class="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              ${escapeHtml(h.detail)}
            </p>
          </div>`
            )
            .join('\n')}
        </div>

        <!-- At-a-Glance Visual Scale Strip (Zero JS, Log Scale) -->
        <div class="mt-8 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/80 p-5 sm:p-6 shadow-xs">
          <div class="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 class="text-sm font-semibold text-slate-900 dark:text-white">
                At-a-Glance Witness Footprint (Public Key + Signature, Log Scale)
              </h2>
              <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Every byte spent in witness costs 0.25 vB under SegWit — smaller combined PK + Sig directly preserves Bitcoin block throughput.
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
              <span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full bg-slate-500"></span>Baseline</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full bg-amber-500"></span>SHRINCS</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400"></span>Stateless Hash</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full bg-rose-500"></span>Stateful Hash</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full bg-violet-600 dark:bg-violet-400"></span>Symmetric ZK (AES)</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-full bg-sky-600 dark:bg-sky-400"></span>Lattice Context</span>
            </div>
          </div>
          <div class="mt-4 space-y-2.5">
            ${witnessStripRows}
          </div>
        </div>
      </div>
    </section>

    <!-- Section 2: Master Comparison Matrix -->
    <section id="matrix" class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p class="font-mono text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">01 · Master Comparison</p>
          <h2 class="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Signature Sizes, KeyGen, Signing &amp; Verification Speeds
          </h2>
          <p class="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
            Side-by-side metrics for Bitcoin's classical Taproot baseline, hash-based post-quantum candidates (SHRINCS family, Layered-Ring FTS, BGS-CC, SLH-DSA / SPHINCS+, XMSS), symmetric-ZK AES schemes (FAEST-128f / NAEST), and standardized lattice schemes for context.
          </p>
        </div>
      </div>

      <!-- Optional JS Filter & Search Controls (hidden cleanly without JS) -->
      <div class="js-only-block mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3.5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter schemes by family">
            <button type="button" data-filter="all" class="filter-btn rounded-lg px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950 transition-colors">
              All (${enrichedSchemes.length})
            </button>
            <button type="button" data-filter="shrincs" class="filter-btn rounded-lg px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors">
              SHRINCS Family
            </button>
            <button type="button" data-filter="stateless-hash" class="filter-btn rounded-lg px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors">
              Stateless Hash-Based
            </button>
            <button type="button" data-filter="stateful-hash" class="filter-btn rounded-lg px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors">
              Stateful Hash-Based
            </button>
            <button type="button" data-filter="symmetric-zk" class="filter-btn rounded-lg px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors">
              Symmetric ZK (AES)
            </button>
            <button type="button" data-filter="lattice-baseline" class="filter-btn rounded-lg px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 transition-colors">
              Lattice &amp; Baseline
            </button>
          </div>
          <div class="flex items-center gap-2">
            <label for="scheme-search" class="sr-only">Filter schemes</label>
            <input
              id="scheme-search"
              type="search"
              placeholder="Filter schemes (e.g. SHRINCS, FAEST, Bram)..."
              class="w-60 sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <!-- Responsive Scroll Table -->
      <div class="mt-4 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 shadow-xs">
        <table id="schemes-table" class="min-w-full border-collapse text-left">
          <thead>
            <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              <th scope="col" class="sticky left-0 z-20 bg-slate-50 dark:bg-slate-900 py-3 pl-4 pr-3 border-r border-slate-200/70 dark:border-slate-800" data-sort-key="name" aria-sort="none">
                <button type="button" class="sort-btn inline-flex items-center gap-1 uppercase tracking-wider font-semibold text-left">
                  Scheme &amp; Model <span class="sort-indicator"></span>
                </button>
              </th>
              <th scope="col" class="px-3 py-3 whitespace-nowrap" data-sort-key="pk" aria-sort="none">
                <button type="button" class="sort-btn inline-flex items-center gap-1 uppercase tracking-wider font-semibold">
                  Key Size <span class="sort-indicator"></span>
                </button>
              </th>
              <th scope="col" class="px-3 py-3 whitespace-nowrap" data-sort-key="sig" aria-sort="none">
                <button type="button" class="sort-btn inline-flex items-center gap-1 uppercase tracking-wider font-semibold">
                  Signature Size <span class="sort-indicator"></span>
                </button>
              </th>
              <th scope="col" class="px-3 py-3 whitespace-nowrap" data-sort-key="total" aria-sort="none">
                <button type="button" class="sort-btn inline-flex items-center gap-1 uppercase tracking-wider font-semibold">
                  PK + Sig / vB <span class="sort-indicator"></span>
                </button>
              </th>
              <th scope="col" class="px-3 py-3 whitespace-nowrap">
                Desktop CPU (KeyGen / Sign / Verify)
              </th>
              <th scope="col" class="px-3 py-3 pr-4 whitespace-nowrap" data-sort-key="hww" aria-sort="none">
                <button type="button" class="sort-btn inline-flex items-center gap-1 uppercase tracking-wider font-semibold">
                  Hardware Wallet (MCU / SE) <span class="sort-indicator"></span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody id="schemes-tbody">
            ${tableRows}
          </tbody>
        </table>
      </div>

      <p class="mt-3 text-xs text-slate-500 dark:text-slate-400">
        <strong>Note on units &amp; asterisks (*):</strong> Exact measurements come directly from NIST FIPS specs, FAEST v3 / Localhost Research benchmarks, liboqs/OpenSSL/falcon-sign.info benchmarks, <code>shrincs-bip</code>, Bram Cohen's <code>ring-fts</code> analysis, and Blockstream's Aug 2026 hardware wallet benchmarks. Entries marked <code>*</code> indicate order-of-magnitude, formula-derived, or compression-count-derived ranges where standalone wall-clock benchmarks on desktop or embedded C hardware wallets are still pending.
      </p>

      <!-- Native Expandable Per-Scheme Notes (Zero JS) -->
      <details class="mt-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
        <summary class="flex cursor-pointer items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl">
          <span>Read scheme-by-scheme cryptographic summaries &amp; security levels (${enrichedSchemes.length} schemes)</span>
          <span class="details-chevron text-slate-400 transition-transform duration-150" aria-hidden="true">▸</span>
        </summary>
        <div class="p-4 pt-2 grid grid-cols-1 md:grid-cols-2 gap-3 border-t border-slate-100 dark:border-slate-800">
          ${schemeNotesHtml}
        </div>
      </details>
    </section>

    <!-- Section 3: Bitcoin Block Space & Throughput Impact -->
    <section id="block-impact" class="border-t border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/35">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <p class="font-mono text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">02 · Bitcoin Block Space</p>
        <h2 class="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
          Transaction Weight &amp; Throughput Impact (1-in-2-out P2MR Model)
        </h2>
        <p class="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-3xl">
          ${escapeHtml(site.bitcoinModel.formulaNote)}
        </p>

        <div class="mt-6 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 shadow-xs">
          <table class="min-w-full border-collapse text-left">
            <thead>
              <tr class="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                <th scope="col" class="py-3 pl-4 pr-3">Scheme</th>
                <th scope="col" class="px-3 py-3">PK + Sig</th>
                <th scope="col" class="px-3 py-3">1-in-2-out vSize</th>
                <th scope="col" class="px-3 py-3">Relative vSize Bar</th>
                <th scope="col" class="px-3 py-3 text-right">Max tx / Block</th>
                <th scope="col" class="px-3 py-3 text-right">Max TPS</th>
                <th scope="col" class="py-3 pl-3 pr-4 text-right">vs. Taproot</th>
              </tr>
            </thead>
            <tbody>
              ${blockImpactRows}
            </tbody>
          </table>
        </div>

        <!-- Optional JS Interactive Transaction Estimator -->
        <div id="tx-calculator" class="js-only-block mt-6 rounded-2xl border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/5 p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-bold text-slate-900 dark:text-white">Interactive Multi-Input Bitcoin PQ Transaction Estimator</h3>
              <p class="text-xs text-slate-600 dark:text-slate-300">Simulate multi-input consolidation or batch spends under SegWit witness discounting (1 MvB block = 4 MWU).</p>
            </div>
          </div>

          <div class="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label for="calc-scheme" class="block text-xs font-medium text-slate-700 dark:text-slate-300">Signature Scheme</label>
              <select id="calc-scheme" class="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"></select>
            </div>
            <div>
              <label for="calc-inputs" class="block text-xs font-medium text-slate-700 dark:text-slate-300">Inputs (signatures): <span id="calc-inputs-val" class="font-mono font-bold">1</span></label>
              <input id="calc-inputs" type="range" min="1" max="12" value="1" class="mt-2.5 w-full accent-amber-500" />
            </div>
            <div>
              <label for="calc-outputs" class="block text-xs font-medium text-slate-700 dark:text-slate-300">Outputs: <span id="calc-outputs-val" class="font-mono font-bold">2</span></label>
              <input id="calc-outputs" type="range" min="1" max="12" value="2" class="mt-2.5 w-full accent-amber-500" />
            </div>
            <div>
              <label for="calc-feerate" class="block text-xs font-medium text-slate-700 dark:text-slate-300">Fee Rate (sat/vB)</label>
              <input id="calc-feerate" type="number" min="1" max="1000" value="10" class="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100" />
            </div>
          </div>

          <div class="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-3">
              <div class="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Estimated vSize</div>
              <div id="calc-out-vbytes" class="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">—</div>
            </div>
            <div class="rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-3">
              <div class="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Total Fee</div>
              <div id="calc-out-fee" class="mt-1 font-mono text-lg font-bold text-amber-700 dark:text-amber-400">—</div>
            </div>
            <div class="rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-3">
              <div class="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Max Txs / Block</div>
              <div id="calc-out-block" class="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white">—</div>
            </div>
            <div class="rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 p-3">
              <div class="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">vs. Taproot Same Shape</div>
              <div id="calc-out-ratio" class="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">—</div>
            </div>
          </div>
          <script id="calc-data" type="application/json">${calcPayload}</script>
        </div>
      </div>
    </section>

    <!-- Section 4: Computer vs Hardware Wallets -->
    <section id="hardware-wallets" class="border-t border-slate-200/80 dark:border-slate-800/90">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div class="max-w-3xl">
          <p class="font-mono text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">03 · Desktop vs. Hardware Wallets</p>
          <h2 class="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            ${escapeHtml(hardwareWallets.studyTitle)}
          </h2>
          <p class="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            ${escapeHtml(hardwareWallets.studySummary)}
            <a href="#src-${escapeHtml(hardwareWallets.tweetSourceId)}" class="font-mono text-xs text-amber-700 dark:text-amber-400 hover:underline">[${sourceIndex.get(hardwareWallets.tweetSourceId)}]</a>
            <a href="#src-${escapeHtml(hardwareWallets.sourceId)}" class="font-mono text-xs text-amber-700 dark:text-amber-400 hover:underline">[${sourceIndex.get(hardwareWallets.sourceId)}]</a>
          </p>
        </div>

        <!-- Hardware Wallet Signing Time Range Chart -->
        <div class="mt-7">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-slate-500 dark:text-slate-400">
            <span>Cold-start signature generation time across tested devices (seconds — lower is better)</span>
            <span class="font-mono">Axis: 0 s → 125 s</span>
          </div>
          <div class="space-y-3">
            ${hwwBarsHtml}
          </div>
        </div>

        <!-- 4 Engineering Bottlenecks / Takeaways -->
        <div class="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
          ${hardwareWallets.engineeringFactors
            .map(
              (f) => `
          <div class="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-5">
            <span class="inline-block rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              ${escapeHtml(f.badge)}
            </span>
            <h3 class="mt-2.5 text-base font-bold text-slate-900 dark:text-white">${escapeHtml(f.title)}</h3>
            <p class="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(f.body)}</p>
          </div>`
            )
            .join('\n')}
        </div>

        <!-- Hardware Wallet Vendor Readiness -->
        <h3 class="mt-10 text-lg font-bold text-slate-950 dark:text-white">Evaluated Hardware Wallet Platforms</h3>
        <div class="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          ${hardwareWallets.devices
            .map(
              (d) => `
          <div class="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4">
            <div class="text-sm font-bold text-slate-900 dark:text-white">${escapeHtml(d.name)}</div>
            <div class="mt-1 font-mono text-[11px] text-amber-700 dark:text-amber-400">${escapeHtml(d.architecture)}</div>
            <div class="mt-2 inline-block rounded bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
              ${escapeHtml(d.status)}
            </div>
            <p class="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(d.details)}</p>
          </div>`
            )
            .join('\n')}
        </div>
      </div>
    </section>

    <!-- Section 5: SHRINCS, UXMSS, SHRINCS-B, SHRINCS-L & SHRINCS+ -->
    <section id="shrincs" class="border-t border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/35">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div class="max-w-3xl">
          <p class="font-mono text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">04 · Hybrid Hash-Based Architecture</p>
          <h2 class="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            SHRINCS, UXMSS (SHRINCS-B &amp; SHRINCS-L) &amp; SHRINCS+
          </h2>
          <p class="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Designed by Blockstream Research (Mikhail Kudinov &amp; Jonas Nick), SHRINCS binds a <strong>compact stateful signing path</strong> and a <strong>safe stateless fallback path</strong> under one 32- or 48-byte SHA-256 public key — capturing tiny signatures for everyday spends without risking catastrophic fund loss on static BIP-39 seed restores.
          </p>
        </div>

        <!-- Inline SVG Dual-Path Architecture Diagram (Zero JS) -->
        <div class="mt-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 p-4 sm:p-6 overflow-x-auto">
          <svg viewBox="0 0 860 230" class="w-full min-w-[620px] h-auto" role="img" aria-label="SHRINCS dual-path signature architecture diagram">
            <!-- Root PK Box -->
            <rect x="245" y="12" width="370" height="58" rx="12" class="fill-white dark:fill-slate-900 stroke-amber-500" stroke-width="2" />
            <text x="430" y="36" text-anchor="middle" class="fill-slate-900 dark:fill-white font-semibold" style="font-size:14px;">Single SHRINCS Public Key</text>
            <text x="430" y="55" text-anchor="middle" class="fill-amber-700 dark:fill-amber-400 font-mono" style="font-size:9.5px;">32 B (SHRINCS-B/L) · 48 B (shrincs-bip) · SHA-256</text>

            <!-- Connectors -->
            <path d="M350 70 L350 94 L215 94 L215 118" fill="none" class="stroke-emerald-500" stroke-width="2.2" />
            <path d="M510 70 L510 94 L645 94 L645 118" fill="none" class="stroke-amber-500" stroke-width="2.2" stroke-dasharray="6 4" />

            <!-- Left Branch: Stateful UXMSS -->
            <rect x="12" y="118" width="406" height="98" rx="12" class="fill-emerald-50/70 dark:fill-emerald-500/10 stroke-emerald-500/70" stroke-width="1.8" />
            <text x="28" y="143" class="fill-emerald-800 dark:fill-emerald-300 font-bold" style="font-size:12px;">PATH A · Stateful UXMSS / FXMSS + WOTS+C (Everyday)</text>
            <text x="28" y="164" class="fill-slate-700 dark:fill-slate-300 font-mono" style="font-size:9px;">SHRINCS-B: 324 B (q=1) · shrincs-bip: 548 B min (+16 B/reuse)</text>
            <text x="28" y="183" class="fill-slate-600 dark:fill-slate-400" style="font-size:10.5px;">Unbalanced tree puts early keys near root. Requires counter tracking.</text>
            <text x="28" y="201" class="fill-emerald-700 dark:fill-emerald-400 font-mono" style="font-size:8px;">HWW sign: 21.75–42.83 s (SHRINCS-B) · 3–8 s (SHRINCS-L no OG)</text>

            <!-- Right Branch: Stateless Fallback -->
            <rect x="442" y="118" width="406" height="98" rx="12" class="fill-amber-50/70 dark:fill-amber-500/10 stroke-amber-500/70" stroke-width="1.8" />
            <text x="458" y="143" class="fill-amber-900 dark:fill-amber-300 font-bold" style="font-size:12px;">PATH B · Stateless SPHINCS+-Style Fallback (Recovery)</text>
            <text x="458" y="164" class="fill-slate-700 dark:fill-slate-300 font-mono" style="font-size:9px;">shrincs-bip: 5,777 B (-26% vs SLH-DSA) · SHRINCS-L: 4,396 B</text>
            <text x="458" y="183" class="fill-slate-600 dark:fill-slate-400" style="font-size:10.5px;">Always safe after seed restore or lost state; zero risk of key-reuse theft.</text>
            <text x="458" y="201" class="fill-amber-800 dark:fill-amber-400 font-mono" style="font-size:8px;">Worst-case verify: 2,792 SHA-256 compressions (4x–16x/byte vs Schnorr)</text>
          </svg>
        </div>

        <!-- 4 Variant Cards -->
        <div class="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          ${frontiers.shrincsVariants
            .map(
              (v) => `
          <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="text-base font-bold text-slate-950 dark:text-white">${escapeHtml(v.name)}</h3>
              <span class="font-mono text-xs text-amber-700 dark:text-amber-400">${escapeHtml(v.subtitle)}</span>
            </div>
            <dl class="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/70 p-3 font-mono text-[11px]">
              <div>
                <dt class="text-slate-500 dark:text-slate-400">Public Key</dt>
                <dd class="font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(v.pk)}</dd>
              </div>
              <div>
                <dt class="text-slate-500 dark:text-slate-400">HWW Sign</dt>
                <dd class="font-semibold text-slate-900 dark:text-slate-100">${escapeHtml(v.hwwTime)}</dd>
              </div>
              <div>
                <dt class="text-slate-500 dark:text-slate-400">Stateful Sig</dt>
                <dd class="font-semibold text-emerald-700 dark:text-emerald-400">${escapeHtml(v.statefulSig)}</dd>
              </div>
              <div>
                <dt class="text-slate-500 dark:text-slate-400">Stateless Fallback</dt>
                <dd class="font-semibold text-amber-700 dark:text-amber-400">${escapeHtml(v.statelessSig)}</dd>
              </div>
            </dl>
            <p class="mt-3 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(v.focus)}</p>
          </div>`
            )
            .join('\n')}
        </div>

        <!-- SHRINCS+ / shrincspl.us Callout -->
        <div class="mt-6 rounded-2xl border border-violet-200 dark:border-violet-500/30 bg-violet-50/60 dark:bg-violet-500/10 p-5 sm:p-6">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span class="font-mono text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-300">
                SHRINCS+ · Blockstream × sig.golf (Dec 2026)
              </span>
              <h3 class="mt-1 text-lg font-bold text-slate-950 dark:text-white">
                shrincspl.us: Machine-Checked Optimization Loop for Bitcoin Signatures
              </h3>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <a href="https://shrincspl.us/" target="_blank" rel="noopener noreferrer" class="rounded-lg bg-violet-700 hover:bg-violet-800 dark:bg-violet-500 dark:hover:bg-violet-400 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-950 transition-colors">
                Visit shrincspl.us ↗
              </a>
              <a href="https://x.com/Blockstream/status/2129737802254520649" target="_blank" rel="noopener noreferrer" class="rounded-lg border border-violet-300 dark:border-violet-500/40 px-3 py-2 text-xs font-medium text-violet-900 dark:text-violet-200 hover:bg-violet-100/70 dark:hover:bg-violet-500/20 transition-colors">
                Blockstream X Post ↗
              </a>
            </div>
          </div>
          <p class="mt-3 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            Adapting the automated-research framework of <strong>sig.golf</strong> (Yukon) to Bitcoin's weight and verification limits, <code>shrincspl.us</code> invites cryptographers and human-guided AI agents to beat the <code>shrincs-bip</code> baselines (<strong>548 B</strong> stateful / <strong>5,777 B</strong> stateless). Every candidate entry must satisfy <strong>127-bit Bitcoin security constraints</strong> and pass automated verification with machine-checked formal proofs (e.g., in <strong>Lean</strong>) before climbing the public leaderboard.
          </p>
        </div>
      </div>
    </section>

    <!-- Section 6: Bram Cohen's Layered-Ring FTS -->
    <section id="layered-ring" class="border-t border-slate-200/80 dark:border-slate-800/90">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div class="lg:col-span-5">
            <p class="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">05 · Stateless Compression Frontier</p>
            <h2 class="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              Bram Cohen's Layered-Ring Few-Time Signatures
            </h2>
            <p class="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Published in December 2026 (<a href="https://x.com/bramcohen/status/2129679722837930235" target="_blank" rel="noopener noreferrer" class="text-emerald-700 dark:text-emerald-400 hover:underline font-medium">X thread ↗</a> · <a href="https://github.com/bramcohen/layered-ring-hash-signatures" target="_blank" rel="noopener noreferrer" class="text-emerald-700 dark:text-emerald-400 hover:underline font-medium">GitHub repo ↗</a> · <a href="https://github.com/judeallred/layered-ring-hash-signatures-for-dummies/blob/main/annotated/ring-fts-annotated.pdf" target="_blank" rel="noopener noreferrer" class="text-emerald-700 dark:text-emerald-400 hover:underline font-medium">Annotated PDF ↗</a>), <em>"A Layered-Ring Few-Time Signature for Stateless Hash-Based Signatures"</em> targets the bottom FTS layer of SPHINCS-style trees (historically FORS) under Blockstream's <code>SPHINCS-Parameters</code> / <code>shrincs-bip</code> cost model (<code>2^40</code> sig cap).
            </p>
            <ul class="mt-4 space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <li class="flex gap-2">
                <span class="font-mono text-emerald-600 dark:text-emerald-400 font-bold">→</span>
                <span><strong>Mechanism:</strong> Replaces independent Merkle trees with a <em>stack of identical rings of hash nodes whose offsets halve from layer to layer</em> (avoiding BGS-CC's per-leaf guard secrets), squeezing more security bits per revealed authentication byte.</span>
              </li>
              <li class="flex gap-2">
                <span class="font-mono text-emerald-600 dark:text-emerald-400 font-bold">→</span>
                <span><strong>3,429 B at ~1x signing (0.99x <code>shrincs-bip</code>):</strong> ~5% smaller than <strong>BGS-CC (3,605 B)</strong> and <strong>56% smaller</strong> than NIST SLH-DSA-128s (7,856 B), using just <strong>1,406</strong> verify hashes (0.89x <code>shrincs-bip</code> avg). The ring FTS itself is only <strong>884 B</strong> — the remaining <strong>2,544 B (74%)</strong> is still the WOTS hypertree.</span>
              </li>
              <li class="flex gap-2">
                <span class="font-mono text-emerald-600 dark:text-emerald-400 font-bold">→</span>
                <span><strong>2,561 B at ~8x signing (7.87x <code>shrincs-bip</code>):</strong> 948 B ring + 1,612 B hypertree, putting pure stateless hash signatures near ML-DSA-44's 2,420 B footprint while keeping verification at <strong>1,570</strong> hashes (1.00x <code>shrincs-bip</code> avg).</span>
              </li>
              <li class="flex gap-2">
                <span class="font-mono text-emerald-600 dark:text-emerald-400 font-bold">→</span>
                <span><strong>Proof &amp; Hardware Wallet Caveats:</strong> Currently paper + Python modeling (no C/MCU port yet), and the layer-by-layer coverage count is validated by sampling rather than a formal reduction proof. At ~13.4M hashes (8x), cold signing on non-accelerated HWWs would take minutes — best suited for desktop signers, future SHA hardware, or shrinking <strong>SHRINCS's stateless fallback</strong>.</span>
              </li>
            </ul>
          </div>

          <div class="lg:col-span-7 space-y-4">
            <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 sm:p-6 shadow-xs">
              <h3 class="text-sm font-bold text-slate-900 dark:text-white">
                Stateless Hash-Based Signature Compression Progression (Bytes)
              </h3>
              <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Pure stateless schemes require zero wallet state tracking — every byte saved directly improves both standalone PQ spending and SHRINCS fallback recovery.
              </p>
              <div class="mt-5 space-y-4">
                ${statelessBarsHtml}
              </div>
            </div>

            <!-- Annotated "For Dummies" Study Edition Callout -->
            <div class="rounded-2xl border border-emerald-200/90 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-500/10 p-5">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span class="font-mono text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Study Companion · Shared by @bramcohen (Dec 2026)
                  </span>
                  <h3 class="mt-0.5 text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                    Annotated "For Dummies" Edition (43-Page Walkthrough)
                  </h3>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <a href="https://github.com/judeallred/layered-ring-hash-signatures-for-dummies/blob/main/annotated/ring-fts-annotated.pdf" target="_blank" rel="noopener noreferrer" class="rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 transition-colors">
                    Read Annotated PDF ↗
                  </a>
                  <a href="https://x.com/bramcohen/status/2130025368094716126" target="_blank" rel="noopener noreferrer" class="rounded-lg border border-emerald-300 dark:border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 transition-colors">
                    Bram's X Post ↗
                  </a>
                </div>
              </div>
              <p class="mt-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                Created by Jude Allred and recommended by Bram Cohen, this 43-page annotated guide starts with a ground-up primer on hash-based signatures (from a single hash function to SPHINCS-style hypertrees and FTS), then walks through the entire paper paragraph by paragraph with worked numerical examples, explicit proof-status caveats, and independently recomputed parameter checks.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 7: Bitcoin Integration Path & Consensus -->
    <section id="bitcoin-integration" class="border-t border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/35">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div class="max-w-3xl">
          <p class="font-mono text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">06 · Protocol Roadmap</p>
          <h2 class="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Integrating Post-Quantum Signatures into Bitcoin
          </h2>
          <p class="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Hardware wallet readiness is only half the equation: end-to-end quantum protection requires Bitcoin consensus upgrades for both quantum-safe output commitments and script-level signature verification.
          </p>
        </div>

        ${
          frontiers.upgradeProposal
            ? (() => {
                const p = frontiers.upgradeProposal;
                const pCites = (p.sourceIds ?? [])
                  .map((sid) => {
                    const idx = sourceIndex.get(sid);
                    return `<a href="#src-${escapeHtml(sid)}" class="inline-block px-1 text-[11px] font-mono font-medium text-amber-700 hover:underline dark:text-amber-400">[${idx}]</a>`;
                  })
                  .join('');
                return `
        <!-- Featured Cryptography Upgrade Blueprint (Delving Bitcoin #3338) -->
        <article id="upgrade-proposal" class="mt-7 rounded-2xl border border-amber-200/90 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/[0.06] p-5 sm:p-6 shadow-xs">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex-1 min-w-[260px]">
              <span class="font-mono text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                ${escapeHtml(p.eyebrow)}
              </span>
              <h3 class="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
                ${escapeHtml(p.title)}${pCites ? ` <span class="whitespace-nowrap align-middle">${pCites}</span>` : ''}
              </h3>
              <div class="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-600 dark:text-slate-400">
                <span>${escapeHtml(p.authors)}</span>
                <span class="rounded bg-amber-100/80 dark:bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">${escapeHtml(p.status)}</span>
              </div>
            </div>
            <a
              href="${escapeHtml(p.url)}"
              target="_blank"
              rel="noopener noreferrer"
              class="shrink-0 rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-950 transition-colors"
            >
              Read Delving #3338 ↗
            </a>
          </div>

          <p class="mt-3 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 max-w-4xl">
            ${escapeHtml(p.summary)}
          </p>

          <!-- Inline SVG: Proposed P2MR Output & Two-Leaf Architecture (Zero JS) -->
          <div class="mt-5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-950/80 p-4 sm:p-5 overflow-x-auto">
            <svg viewBox="0 0 860 444" class="w-full min-w-[620px] h-auto" role="img" aria-label="Proposed P2MR scriptPubKey Merkle tree with unconditional PQC leaves (SHRINCS, SHRINCS+P-521, or SHRINCS+P-521+secp256k1) and disableable ECC leaves (P-521 or P-521+secp256k1)">
              <!-- Top label & P2MR scriptPubKey -->
              <text x="160" y="19" class="fill-slate-600 dark:fill-slate-400 font-semibold" style="font-size:11px;">P2MR scriptPubKey</text>
              <rect x="160" y="27" width="360" height="42" rx="10" class="fill-slate-50 dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" stroke-width="1.8" />
              <line x1="336" y1="27" x2="336" y2="69" class="stroke-slate-300 dark:stroke-slate-700" stroke-width="1.5" />
              <text x="248" y="52" text-anchor="middle" class="fill-slate-700 dark:fill-slate-300 font-mono" style="font-size:11.5px;">new segwit version</text>
              <text x="428" y="52" text-anchor="middle" class="fill-slate-950 dark:fill-white font-bold" style="font-size:13px;">Merkle root</text>

              <text x="538" y="44" class="fill-slate-600 dark:fill-slate-400" style="font-size:11px;">Script tree as in Taproot (BIP-341),</text>
              <text x="538" y="60" class="fill-slate-600 dark:fill-slate-400" style="font-size:11px;">but without a key path.</text>

              <!-- Merkle tree branches -->
              <path d="M428 69 L428 84 L320 84 L320 94" fill="none" class="stroke-slate-400 dark:stroke-slate-600" stroke-width="1.8" />
              <path d="M428 84 L560 84 L560 136" fill="none" class="stroke-slate-400 dark:stroke-slate-600" stroke-width="1.8" />

              <!-- Internal node -->
              <rect x="284" y="94" width="72" height="22" rx="6" class="fill-slate-50 dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" stroke-width="1.5" />
              <text x="320" y="109" text-anchor="middle" class="fill-slate-600 dark:fill-slate-300 font-mono" style="font-size:10.5px;">node</text>
              <text x="580" y="104" class="fill-slate-800 dark:fill-slate-200 font-semibold" style="font-size:11px;">Merkle tree</text>
              <text x="580" y="117" class="fill-slate-500 dark:fill-slate-400" style="font-size:10.5px;">example with 3 leaves</text>

              <path d="M320 116 L320 126 L240 126 L240 136" fill="none" class="stroke-slate-400 dark:stroke-slate-600" stroke-width="1.8" />
              <path d="M320 126 L400 126 L400 136" fill="none" class="stroke-slate-400 dark:stroke-slate-600" stroke-width="1.8" />

              <!-- Leaves -->
              <rect x="194" y="136" width="92" height="26" rx="7" class="fill-emerald-50/70 dark:fill-emerald-500/10 stroke-emerald-600 dark:stroke-emerald-400" stroke-width="1.8" />
              <text x="240" y="153" text-anchor="middle" class="fill-emerald-900 dark:fill-emerald-300 font-mono font-semibold" style="font-size:11px;">leaf (a)</text>

              <rect x="354" y="136" width="92" height="26" rx="7" class="fill-amber-50/70 dark:fill-amber-500/10 stroke-amber-500" stroke-width="1.8" stroke-dasharray="5 3" />
              <text x="400" y="153" text-anchor="middle" class="fill-amber-900 dark:fill-amber-300 font-mono font-semibold" style="font-size:11px;">leaf (b)</text>

              <rect x="514" y="136" width="92" height="26" rx="7" class="fill-amber-50/70 dark:fill-amber-500/10 stroke-amber-500" stroke-width="1.8" stroke-dasharray="5 3" />
              <text x="560" y="153" text-anchor="middle" class="fill-amber-900 dark:fill-amber-300 font-mono font-semibold" style="font-size:11px;">leaf (b)</text>

              <!-- Caption -->
              <text x="430" y="184" text-anchor="middle" class="fill-slate-700 dark:fill-slate-300 font-semibold" style="font-size:11px;">The following leaf versions exist (updated Dec 8, 2026):</text>

              <!-- Leaf version (a): PQC leaves -->
              <rect x="16" y="198" width="404" height="208" rx="12" class="fill-emerald-50/50 dark:fill-emerald-500/10 stroke-emerald-600/80 dark:stroke-emerald-400/80" stroke-width="1.8" />
              <text x="32" y="222" class="fill-slate-950 dark:fill-white font-bold" style="font-size:13px;">Leaf version (a)</text>
              <rect x="316" y="208" width="88" height="20" rx="10" class="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700" stroke-width="1.2" />
              <text x="360" y="222" text-anchor="middle" class="fill-slate-700 dark:fill-slate-300 font-semibold" style="font-size:10px;">PQC leaves</text>

              <text x="32" y="242" class="fill-slate-600 dark:fill-slate-400" style="font-size:10.5px;">Checksig opcodes use:</text>

              <!-- Option 1: SHRINCS -->
              <rect x="56" y="250" width="84" height="24" rx="12" class="fill-emerald-100/80 dark:fill-emerald-500/20 stroke-emerald-600 dark:stroke-emerald-400" stroke-width="1.5" />
              <text x="98" y="266" text-anchor="middle" class="fill-emerald-900 dark:fill-emerald-200 font-mono font-bold" style="font-size:11px;">SHRINCS</text>

              <!-- Option 2: SHRINCS + P-521 -->
              <text x="32" y="298" class="fill-slate-500 dark:fill-slate-400" style="font-size:11px;">or</text>
              <path d="M68 282 H140 V306 H68 A12 12 0 0 1 68 282 Z" class="fill-emerald-100/80 dark:fill-emerald-500/20 stroke-emerald-600 dark:stroke-emerald-400" stroke-width="1.5" />
              <text x="98" y="298" text-anchor="middle" class="fill-emerald-900 dark:fill-emerald-200 font-mono font-bold" style="font-size:11px;">SHRINCS</text>
              <rect x="140" y="282" width="24" height="24" class="fill-white dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" stroke-width="1.5" />
              <text x="152" y="298" text-anchor="middle" class="fill-slate-800 dark:fill-slate-200 font-mono font-bold" style="font-size:12px;">+</text>
              <path d="M164 282 H222 A12 12 0 0 1 222 306 H164 Z" class="fill-amber-100/80 dark:fill-amber-500/20 stroke-amber-600 dark:stroke-amber-400" stroke-width="1.5" />
              <text x="198" y="298" text-anchor="middle" class="fill-amber-900 dark:fill-amber-200 font-mono font-bold" style="font-size:11px;">P-521</text>

              <!-- Option 3: SHRINCS + P-521 + secp256k1 -->
              <text x="32" y="330" class="fill-slate-500 dark:fill-slate-400" style="font-size:11px;">or</text>
              <path d="M68 314 H140 V338 H68 A12 12 0 0 1 68 314 Z" class="fill-emerald-100/80 dark:fill-emerald-500/20 stroke-emerald-600 dark:stroke-emerald-400" stroke-width="1.5" />
              <text x="98" y="330" text-anchor="middle" class="fill-emerald-900 dark:fill-emerald-200 font-mono font-bold" style="font-size:11px;">SHRINCS</text>
              <rect x="140" y="314" width="24" height="24" class="fill-white dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" stroke-width="1.5" />
              <text x="152" y="330" text-anchor="middle" class="fill-slate-800 dark:fill-slate-200 font-mono font-bold" style="font-size:12px;">+</text>
              <rect x="164" y="314" width="64" height="24" class="fill-amber-100/80 dark:fill-amber-500/20 stroke-amber-600 dark:stroke-amber-400" stroke-width="1.5" />
              <text x="196" y="330" text-anchor="middle" class="fill-amber-900 dark:fill-amber-200 font-mono font-bold" style="font-size:11px;">P-521</text>
              <rect x="228" y="314" width="24" height="24" class="fill-white dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" stroke-width="1.5" />
              <text x="240" y="330" text-anchor="middle" class="fill-slate-800 dark:fill-slate-200 font-mono font-bold" style="font-size:12px;">+</text>
              <path d="M252 314 H342 A12 12 0 0 1 342 338 H252 Z" class="fill-amber-100/80 dark:fill-amber-500/20 stroke-amber-600 dark:stroke-amber-400" stroke-width="1.5" />
              <text x="302" y="330" text-anchor="middle" class="fill-amber-900 dark:fill-amber-200 font-mono font-bold" style="font-size:11px;">secp256k1</text>

              <text x="56" y="354" class="fill-slate-500 dark:fill-slate-400" style="font-size:9.5px;">hybrids: all signatures must verify</text>

              <line x1="32" y1="364" x2="404" y2="364" class="stroke-emerald-300/80 dark:stroke-emerald-500/30" stroke-width="1" />
              <text x="32" y="381" class="fill-emerald-800 dark:fill-emerald-300 font-bold" style="font-size:11.5px;">Unaffected by the tripwire</text>
              <text x="32" y="395" class="fill-slate-600 dark:fill-slate-400" style="font-size:10.5px;">Every tree/wallet must carry a PQC leaf for recovery.</text>

              <!-- Leaf version (b): ECC leaves -->
              <rect x="440" y="198" width="404" height="208" rx="12" class="fill-amber-50/50 dark:fill-amber-500/10 stroke-amber-500" stroke-width="1.8" stroke-dasharray="6 4" />
              <text x="456" y="222" class="fill-slate-950 dark:fill-white font-bold" style="font-size:13px;">Leaf version (b)</text>
              <rect x="740" y="208" width="88" height="20" rx="10" class="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700" stroke-width="1.2" />
              <text x="784" y="222" text-anchor="middle" class="fill-slate-700 dark:fill-slate-300 font-semibold" style="font-size:10px;">ECC leaves</text>

              <text x="456" y="242" class="fill-slate-600 dark:fill-slate-400" style="font-size:10.5px;">Checksig opcodes use only:</text>

              <!-- Option 1: P-521 -->
              <rect x="480" y="250" width="72" height="24" rx="12" class="fill-amber-100/80 dark:fill-amber-500/20 stroke-amber-600 dark:stroke-amber-400" stroke-width="1.5" />
              <text x="516" y="266" text-anchor="middle" class="fill-amber-900 dark:fill-amber-200 font-mono font-bold" style="font-size:11px;">P-521</text>
              <text x="560" y="266" class="fill-slate-500 dark:fill-slate-400 font-mono" style="font-size:10px;">(secp521r1)</text>

              <!-- Option 2: P-521 + secp256k1 -->
              <text x="456" y="298" class="fill-slate-500 dark:fill-slate-400" style="font-size:11px;">or</text>
              <path d="M492 282 H552 V306 H492 A12 12 0 0 1 492 282 Z" class="fill-amber-100/80 dark:fill-amber-500/20 stroke-amber-600 dark:stroke-amber-400" stroke-width="1.5" />
              <text x="516" y="298" text-anchor="middle" class="fill-amber-900 dark:fill-amber-200 font-mono font-bold" style="font-size:11px;">P-521</text>
              <rect x="552" y="282" width="24" height="24" class="fill-white dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" stroke-width="1.5" />
              <text x="564" y="298" text-anchor="middle" class="fill-slate-800 dark:fill-slate-200 font-mono font-bold" style="font-size:12px;">+</text>
              <path d="M576 282 H666 A12 12 0 0 1 666 306 H576 Z" class="fill-amber-100/80 dark:fill-amber-500/20 stroke-amber-600 dark:stroke-amber-400" stroke-width="1.5" />
              <text x="626" y="298" text-anchor="middle" class="fill-amber-900 dark:fill-amber-200 font-mono font-bold" style="font-size:11px;">secp256k1</text>

              <text x="480" y="324" class="fill-slate-500 dark:fill-slate-400" style="font-size:9.5px;">hybrid: both signatures must verify</text>
              <text x="480" y="340" class="fill-slate-500 dark:fill-slate-400" style="font-size:9.5px;">No standalone secp256k1 spending path.</text>

              <line x1="456" y1="364" x2="828" y2="364" class="stroke-amber-300/80 dark:stroke-amber-500/30" stroke-width="1" />
              <text x="456" y="381" class="fill-amber-800 dark:fill-amber-300 font-bold" style="font-size:11.5px;">May be disabled in the future</text>
              <text x="456" y="395" class="fill-slate-600 dark:fill-slate-400" style="font-size:10.5px;">Tripwire on a P-521 NUMS point (or later soft fork).</text>

              <!-- Legend & Footnote -->
              <rect x="16" y="419" width="12" height="12" rx="3" class="fill-amber-100/80 dark:fill-amber-500/20 stroke-amber-600 dark:stroke-amber-400" stroke-width="1.5" />
              <text x="34" y="429" class="fill-slate-600 dark:fill-slate-400" style="font-size:10px;">elliptic curve</text>
              <rect x="116" y="419" width="12" height="12" rx="3" class="fill-emerald-100/80 dark:fill-emerald-500/20 stroke-emerald-600 dark:stroke-emerald-400" stroke-width="1.5" />
              <text x="134" y="429" class="fill-slate-600 dark:fill-slate-400" style="font-size:10px;">hash-based</text>
              <text x="844" y="429" text-anchor="end" class="fill-slate-500 dark:fill-slate-400" style="font-size:10px;">Other trees can have more or fewer leaves, each of either version.</text>
            </svg>
          </div>

          <!-- Key Design Rationale (2x2 Grid) -->
          <div class="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
            ${p.rationale
              .map(
                (r) => `
            <div class="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/85 p-4">
              <h4 class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">${escapeHtml(r.question)}</h4>
              <p class="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(r.answer)}</p>
            </div>`
              )
              .join('\n')}
          </div>
        </article>`;
              })()
            : ''
        }

        <div class="mt-7 grid grid-cols-1 md:grid-cols-2 gap-5">
          ${frontiers.bitcoinIntegration
            .map((item) => {
              const citeLinks = (item.sourceIds ?? [])
                .map((sid) => {
                  const idx = sourceIndex.get(sid);
                  return `<a href="#src-${escapeHtml(sid)}" class="inline-block px-1 text-[11px] font-mono font-medium text-amber-700 hover:underline dark:text-amber-400">[${idx}]</a>`;
                })
                .join('');
              return `
          <article class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 sm:p-6">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="inline-flex items-center rounded-md bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                ${escapeHtml(item.badge)}
              </span>
              <span class="text-xs font-medium text-slate-500 dark:text-slate-400">${escapeHtml(item.status)}</span>
            </div>
            <h3 class="mt-3 text-lg font-bold text-slate-950 dark:text-white">${escapeHtml(item.title)}${citeLinks ? ` <span class="whitespace-nowrap">${citeLinks}</span>` : ''}</h3>
            <p class="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(item.summary)}</p>
            <ul class="mt-3.5 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              ${item.details
                .map(
                  (d) =>
                    `<li class="flex gap-2"><span class="text-amber-600 dark:text-amber-400 font-bold">•</span><span>${escapeHtml(d)}</span></li>`
                )
                .join('\n')}
            </ul>
          </article>`;
            })
            .join('\n')}
        </div>
      </div>
    </section>

    <!-- Section 8: Glossary & Primary Sources -->
    <section id="sources" class="border-t border-slate-200/80 dark:border-slate-800/90">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <!-- Collapsible Glossary (Zero JS) -->
        <details class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60" open>
          <summary class="flex cursor-pointer items-center justify-between px-5 py-4 text-base font-bold text-slate-950 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-2xl">
            <span>Quick Glossary of Bitcoin Post-Quantum Terms</span>
            <span class="details-chevron text-slate-400 transition-transform duration-150" aria-hidden="true">▸</span>
          </summary>
          <dl class="px-5 pb-5 pt-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 border-t border-slate-100 dark:border-slate-800">
            ${site.glossary
              .map(
                (g) => `
            <div class="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-3.5 border border-slate-100 dark:border-slate-800/80">
              <dt class="font-mono text-xs font-bold text-amber-800 dark:text-amber-400">${escapeHtml(g.term)}</dt>
              <dd class="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(g.definition)}</dd>
            </div>`
              )
              .join('\n')}
          </dl>
        </details>

        <!-- Primary Sources List -->
        <div class="mt-10">
          <p class="font-mono text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">07 · References</p>
          <h2 class="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-white">Primary Sources, Papers &amp; Repositories</h2>
          <ol class="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
            ${sources
              .map(
                (src, idx) => `
            <li id="src-${escapeHtml(src.id)}" class="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-4 scroll-mt-24">
              <div class="flex items-start justify-between gap-2">
                <div class="flex items-baseline gap-2">
                  <span class="font-mono text-xs font-bold text-amber-700 dark:text-amber-400">[${idx + 1}]</span>
                  <a href="${escapeHtml(src.url)}" target="_blank" rel="noopener noreferrer" class="text-sm font-semibold text-slate-900 dark:text-white hover:text-amber-700 dark:hover:text-amber-400 hover:underline leading-snug">
                    ${escapeHtml(src.title)} ↗
                  </a>
                </div>
                <span class="shrink-0 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-400">
                  ${escapeHtml(sourceCategoryLabel(src.category))}
                </span>
              </div>
              <div class="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                ${escapeHtml(src.author)} · ${escapeHtml(src.date)}
              </div>
              <p class="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">${escapeHtml(src.summary)}</p>
            </li>`
              )
              .join('\n')}
          </ol>
        </div>
      </div>
    </section>
  </main>

  <footer class="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
      <div>
        <span class="font-mono font-bold text-slate-800 dark:text-slate-200">pqc.rocks</span>
        <span class="mx-2">·</span>
        <span>Last updated ${escapeHtml(site.lastUpdated)}</span>
        <noscript>
          <span class="ml-2 inline-block rounded bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">No-JS mode active — full content available</span>
        </noscript>
      </div>
      <div class="flex flex-col sm:flex-row sm:items-center gap-x-2 gap-y-1">
        <a
          href="${escapeHtml(site.repoUrl)}"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 font-mono font-medium text-slate-700 dark:text-slate-200 hover:text-amber-700 dark:hover:text-amber-400 hover:underline transition-colors"
        >
          <svg class="h-3.5 w-3.5 shrink-0 fill-current" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/>
          </svg>
          <span>${escapeHtml(repoLabel)} ↗</span>
        </a>
        <span class="hidden sm:inline" aria-hidden="true">·</span>
        <span>Pull requests are welcome.</span>
      </div>
    </div>
  </footer>

  <script src="./enhance.js" defer></script>
</body>
</html>
`;
}

function main() {
  const data = {
    site: readJson('site.json'),
    schemes: readJson('schemes.json'),
    hardwareWallets: readJson('hardware_wallets.json'),
    frontiers: readJson('research_frontiers.json'),
    sources: readJson('sources.json'),
  };

  validateData(data);

  const html = renderHtml(data);
  const outPath = path.join(ROOT, 'index.html');

  if (CHECK_ONLY) {
    if (!fs.existsSync(outPath)) {
      console.error('index.html does not exist. Run `npm run build`.');
      process.exit(1);
    }
    const socialImagePath = path.join(ROOT, 'og-image.png');
    if (!fs.existsSync(socialImagePath)) {
      console.error('og-image.png does not exist. Run `npm run build:social`.');
      process.exit(1);
    }
    const current = fs.readFileSync(outPath, 'utf8');
    if (current !== html) {
      console.error('index.html is out of sync with data/*.json. Run `npm run build`.');
      process.exit(1);
    }
    console.log('Check passed: data/*.json valid, index.html is up to date, and og-image.png exists.');
    return;
  }

  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`Generated index.html (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KB) from ${data.schemes.length} schemes and ${data.sources.length} sources.`);
}

main();
