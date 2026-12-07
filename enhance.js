/**
 * Optional progressive enhancement for pqc.rocks.
 * The site is fully readable and functional with JavaScript disabled.
 */
(function () {
  'use strict';

  // 1. Theme Toggle (Auto -> Dark -> Light -> Auto)
  const themeBtn = document.getElementById('theme-toggle');
  const themeLabel = document.getElementById('theme-label');
  const root = document.documentElement;

  function currentMode() {
    const attr = root.dataset.theme;
    return attr === 'dark' || attr === 'light' ? attr : 'auto';
  }

  function renderThemeLabel() {
    if (!themeLabel) return;
    const mode = currentMode();
    const labels = { auto: 'Theme: Auto', dark: 'Theme: Dark', light: 'Theme: Light' };
    themeLabel.textContent = labels[mode];
  }

  if (themeBtn) {
    renderThemeLabel();
    themeBtn.addEventListener('click', () => {
      const next = { auto: 'dark', dark: 'light', light: 'auto' }[currentMode()];
      if (next === 'auto') {
        delete root.dataset.theme;
        try { localStorage.removeItem('pqc-theme'); } catch (_) {}
      } else {
        root.dataset.theme = next;
        try { localStorage.setItem('pqc-theme', next); } catch (_) {}
      }
      renderThemeLabel();
    });
  }

  // 2. Master Table Filtering & Sorting
  const tbody = document.getElementById('schemes-tbody');
  const filterButtons = Array.from(document.querySelectorAll('.filter-btn'));
  const searchInput = document.getElementById('scheme-search');
  const sortHeaders = Array.from(document.querySelectorAll('th[data-sort-key]'));

  let activeFilter = 'all';
  let activeQuery = '';

  function applyFilters() {
    if (!tbody) return;
    const rows = Array.from(tbody.querySelectorAll('tr.scheme-row'));
    const q = activeQuery.trim().toLowerCase();

    for (const row of rows) {
      const fam = row.dataset.family || '';
      const text = row.textContent ? row.textContent.toLowerCase() : '';

      let famMatch = true;
      if (activeFilter === 'lattice-baseline') {
        famMatch = fam === 'lattice' || fam === 'baseline';
      } else if (activeFilter !== 'all') {
        famMatch = fam === activeFilter;
      }

      const queryMatch = !q || text.includes(q);
      row.hidden = !(famMatch && queryMatch);
    }
  }

  const activeBtnClasses = ['bg-slate-900', 'text-white', 'dark:bg-amber-500', 'dark:text-slate-950', 'font-semibold'];
  const inactiveBtnClasses = ['bg-slate-100', 'text-slate-700', 'hover:bg-slate-200', 'dark:bg-slate-800', 'dark:text-slate-300', 'dark:hover:bg-slate-700', 'font-medium'];

  filterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.filter || 'all';
      filterButtons.forEach((b) => {
        const isSelected = b === btn;
        b.classList.remove(...(isSelected ? inactiveBtnClasses : activeBtnClasses));
        b.classList.add(...(isSelected ? activeBtnClasses : inactiveBtnClasses));
      });
      applyFilters();
    });
  });

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      activeQuery = searchInput.value;
      applyFilters();
    });
  }

  sortHeaders.forEach((th) => {
    const btn = th.querySelector('.sort-btn');
    if (!btn || !tbody) return;

    btn.addEventListener('click', () => {
      const key = th.dataset.sortKey;
      const currentSort = th.getAttribute('aria-sort') || 'none';
      const nextDir = currentSort === 'ascending' ? 'descending' : 'ascending';

      sortHeaders.forEach((other) => other.setAttribute('aria-sort', 'none'));
      th.setAttribute('aria-sort', nextDir);

      const rows = Array.from(tbody.querySelectorAll('tr.scheme-row'));
      rows.sort((a, b) => {
        const ra = a.dataset[key] || '';
        const rb = b.dataset[key] || '';
        if (key !== 'name') {
          const va = ra === '' ? Number.NaN : parseFloat(ra);
          const vb = rb === '' ? Number.NaN : parseFloat(rb);
          const aMissing = Number.isNaN(va);
          const bMissing = Number.isNaN(vb);
          if (aMissing && bMissing) return 0;
          if (aMissing) return 1;
          if (bMissing) return -1;
          return nextDir === 'ascending' ? va - vb : vb - va;
        }
        return nextDir === 'ascending' ? ra.localeCompare(rb) : rb.localeCompare(ra);
      });

      rows.forEach((r) => tbody.appendChild(r));
    });
  });

  // 3. Interactive Multi-Input Bitcoin PQ Transaction Estimator
  const calcDataEl = document.getElementById('calc-data');
  const calcSelect = document.getElementById('calc-scheme');
  const calcInputs = document.getElementById('calc-inputs');
  const calcOutputs = document.getElementById('calc-outputs');
  const calcFeeRate = document.getElementById('calc-feerate');
  const calcInputsVal = document.getElementById('calc-inputs-val');
  const calcOutputsVal = document.getElementById('calc-outputs-val');
  const outVBytes = document.getElementById('calc-out-vbytes');
  const outFee = document.getElementById('calc-out-fee');
  const outBlock = document.getElementById('calc-out-block');
  const outRatio = document.getElementById('calc-out-ratio');

  if (calcDataEl && calcSelect && calcInputs && calcOutputs && calcFeeRate) {
    let schemes = [];
    try {
      schemes = JSON.parse(calcDataEl.textContent || '[]');
    } catch (_) {
      schemes = [];
    }

    schemes.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = `${s.name} (${s.pkBytes + s.sigBytes} B PK+Sig)`;
      if (s.id === 'shrincs-bip') opt.selected = true;
      calcSelect.appendChild(opt);
    });

    function estimateVBytes(scheme, nIn, nOut) {
      // Base tx header (version 4 + inCount 1 + outCount 1 + locktime 4 = 10 B) + 0.5 vB SegWit marker/flag
      // Non-witness input = 41 B each; P2TR/P2MR output = 43 B each
      const nonWitness = 10 + 41 * nIn + 43 * nOut + 0.5;
      const perInputWitness = scheme.useP2trBaseline
        ? 66
        : 40 + scheme.pkBytes + scheme.sigBytes;
      return nonWitness + (perInputWitness * nIn) / 4;
    }

    function updateCalculator() {
      const selected = schemes.find((s) => s.id === calcSelect.value) || schemes[0];
      const taproot = schemes.find((s) => s.useP2trBaseline) || { useP2trBaseline: true, pkBytes: 32, sigBytes: 64 };
      if (!selected) return;

      const nIn = Math.max(1, parseInt(calcInputs.value, 10) || 1);
      const nOut = Math.max(1, parseInt(calcOutputs.value, 10) || 2);
      const feeRate = Math.max(1, parseFloat(calcFeeRate.value) || 10);

      if (calcInputsVal) calcInputsVal.textContent = String(nIn);
      if (calcOutputsVal) calcOutputsVal.textContent = String(nOut);

      const vBytes = estimateVBytes(selected, nIn, nOut);
      const taprootVBytes = estimateVBytes(taproot, nIn, nOut);
      const totalSats = Math.round(vBytes * feeRate);
      const txPerBlock = Math.floor(1_000_000 / vBytes);
      const ratio = vBytes / taprootVBytes;

      if (outVBytes) outVBytes.textContent = `${Math.round(vBytes).toLocaleString('en-US')} vB`;
      if (outFee) {
        outFee.textContent =
          totalSats >= 100_000
            ? `${(totalSats / 1e8).toFixed(5)} BTC`
            : `${totalSats.toLocaleString('en-US')} sats`;
      }
      if (outBlock) outBlock.textContent = txPerBlock.toLocaleString('en-US');
      if (outRatio) outRatio.textContent = `${ratio.toFixed(2)}x`;
    }

    [calcSelect, calcInputs, calcOutputs, calcFeeRate].forEach((el) => {
      el.addEventListener('input', updateCalculator);
      el.addEventListener('change', updateCalculator);
    });
    updateCalculator();
  }
})();
