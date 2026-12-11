/* Educational tools: SPI calculator, drought-as-a-continuum animation, explainable-AI demo.
   Plain JavaScript, no libraries, nothing sent anywhere: all computation stays in the browser. */
(function () {
    'use strict';
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

    // HiDPI-aware canvas: draw in CSS pixels whatever the screen density.
    function prepCanvas(cv, cssH) {
        const dpr = window.devicePixelRatio || 1;
        const w = cv.clientWidth || cv.parentElement.clientWidth;
        cv.width = Math.round(w * dpr); cv.height = Math.round(cssH * dpr); cv.style.height = cssH + 'px';
        const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { ctx, w, h: cssH };
    }

    // =====================================================================
    // 1. SPI calculator
    // =====================================================================
    // Log-gamma (Lanczos), regularised lower incomplete gamma, inverse normal (Acklam).
    function lnGamma(z) {
        const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
        let x = z, y = z, tmp = x + 5.5; tmp -= (x + 0.5) * Math.log(tmp);
        let ser = 1.000000000190015; for (let j = 0; j < 6; j++) ser += g[j] / ++y;
        return -tmp + Math.log(2.5066282746310005 * ser / x);
    }
    function gammaP(a, x) {
        if (x <= 0) return 0;
        const gln = lnGamma(a);
        if (x < a + 1) {                         // series
            let ap = a, sum = 1 / a, del = sum;
            for (let n = 0; n < 500; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-12) break; }
            return sum * Math.exp(-x + a * Math.log(x) - gln);
        }
        let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;   // continued fraction
        for (let i = 1; i < 500; i++) {
            const an = -i * (i - a); b += 2;
            d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
            c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
            d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break;
        }
        return 1 - Math.exp(-x + a * Math.log(x) - gln) * h;
    }
    function normInv(p) {
        const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239];
        const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
        const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
        const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
        const pl = 0.02425;
        if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
        if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
        const q = p - 0.5, r = q * q;
        return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    }

    // SPI: k-month sums, gamma fitted per calendar month (Thom 1958 MLE), zeros as a point mass, then Phi^-1.
    function computeSPI(precip, k, startMonth) {
        const n = precip.length, sums = new Array(n).fill(null);
        for (let i = k - 1; i < n; i++) { let s = 0; for (let j = i - k + 1; j <= i; j++) s += precip[j]; sums[i] = s; }
        const spi = new Array(n).fill(null), fits = [];
        for (let m = 0; m < 12; m++) {
            const idx = []; for (let i = k - 1; i < n; i++) if ((startMonth + i) % 12 === m) idx.push(i);
            const vals = idx.map(i => sums[i]), pos = vals.filter(v => v > 0);
            const q = (vals.length - pos.length) / vals.length;
            if (pos.length < 3) { fits.push(null); continue; }
            const mean = pos.reduce((s, v) => s + v, 0) / pos.length;
            const A = Math.log(mean) - pos.reduce((s, v) => s + Math.log(v), 0) / pos.length;
            const alpha = A > 0 ? (1 + Math.sqrt(1 + 4 * A / 3)) / (4 * A) : 1e3;
            const beta = mean / alpha;
            fits.push({ alpha, beta, q, n: vals.length });
            idx.forEach(i => {
                let H = q + (1 - q) * gammaP(alpha, sums[i] / beta);
                H = Math.min(Math.max(H, 1e-6), 1 - 1e-6);
                spi[i] = normInv(H);
            });
        }
        return { spi, fits };
    }

    // Seven SPI classes (WMO / EDO convention).
    const SPI_CLASSES = [
        { lo: 2.0, name: 'Extremely wet', col: '#1d4ed8' },
        { lo: 1.5, name: 'Very wet', col: '#3b82f6' },
        { lo: 1.0, name: 'Moderately wet', col: '#93c5fd' },
        { lo: -1.0, name: 'Normal', col: '#64748b' },
        { lo: -1.5, name: 'Moderately dry', col: '#fcd34d' },
        { lo: -2.0, name: 'Very dry', col: '#f59e0b' },
        { lo: -Infinity, name: 'Extremely dry', col: '#dc2626' }
    ];
    const spiClass = (v) => v > 2.0 ? SPI_CLASSES[0] : v > 1.5 ? SPI_CLASSES[1] : v > 1.0 ? SPI_CLASSES[2] : v > -1.0 ? SPI_CLASSES[3] : v > -1.5 ? SPI_CLASSES[4] : v > -2.0 ? SPI_CLASSES[5] : SPI_CLASSES[6];

    // Seeded synthetic series: 40 years of monthly rainfall with a seasonal cycle, one dry and one wet spell.
    function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function gammaSample(shape, rnd) {            // Marsaglia and Tsang, shape >= 1
        const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
        for (;;) {
            let x, v; do { const u1 = rnd(), u2 = rnd(); x = Math.sqrt(-2 * Math.log(u1 || 1e-12)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0);
            v = v * v * v; const u = rnd();
            if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
        }
    }
    function syntheticSeries() {
        const rnd = mulberry32(20261211), clim = [80, 70, 65, 60, 50, 30, 15, 20, 45, 85, 100, 90], out = [];
        for (let y = 1981; y <= 2020; y++) for (let m = 0; m < 12; m++) {
            let v = gammaSample(2.5, rnd) * clim[m] / 2.5;
            const t = (y - 1981) * 12 + m;
            if (t >= 35 * 12 + 8 && t <= 36 * 12 + 11) v *= 0.3;    // synthetic multi-season drought, Sep 2016 - Dec 2017
            if (t >= 21 * 12 + 9 && t <= 21 * 12 + 11) v *= 1.9;    // synthetic wet autumn 2002
            out.push(Math.round(v * 10) / 10);
        }
        return out;
    }

    function initSPI() {
        const ta = document.getElementById('spi-data'), acc = document.getElementById('spi-k'), start = document.getElementById('spi-start');
        const cv = document.getElementById('spi-canvas'), msg = document.getElementById('spi-msg');
        if (!ta) return;
        const legend = document.getElementById('spi-legend');
        legend.innerHTML = SPI_CLASSES.map(c => `<span class="legend-swatch" style="background:${c.col}"></span>${c.name}`).join(' ');
        const loadExample = () => { ta.value = syntheticSeries().join(', '); start.value = 1981; run(); };
        function run() {
            const vals = ta.value.split(/[\s,;]+/).filter(s => s !== '').map(Number);
            const startYear = parseInt(start.value, 10) || 2000, k = parseInt(acc.value, 10);
            if (vals.some(v => !isFinite(v) || v < 0)) { msg.textContent = 'Please enter non-negative numbers only (monthly totals, mm).'; return; }
            if (vals.length < 24 + k) { msg.textContent = 'Please enter at least a few years of monthly values.'; return; }
            const { spi } = computeSPI(vals, k, 0);
            const years = Math.floor(vals.length / 12);
            msg.textContent = `${vals.length} months (${years} years) from January ${startYear}, SPI-${k}. ` +
                (years < 30 ? 'Fewer than 30 years: the fit is indicative only, as SPI normally needs a 30-year reference period.' : 'Gamma distribution fitted separately for each calendar month.');
            draw(spi, startYear);
        }
        function draw(spi, startYear) {
            const { ctx, w, h } = prepCanvas(cv, 260);
            const padL = 34, padB = 22, padT = 8, ph = h - padB - padT, pw = w - padL - 8;
            const y = v => padT + ph / 2 - (Math.max(-3.2, Math.min(3.2, v)) / 3.2) * (ph / 2);
            ctx.clearRect(0, 0, w, h);
            ctx.font = '11px Outfit, sans-serif'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'right';
            [-3, -2, -1, 0, 1, 2, 3].forEach(v => {
                ctx.strokeStyle = v === 0 ? 'rgba(148,163,184,0.6)' : 'rgba(148,163,184,0.18)';
                ctx.beginPath(); ctx.moveTo(padL, y(v)); ctx.lineTo(w - 8, y(v)); ctx.stroke(); ctx.fillText(v, padL - 6, y(v) + 4);
            });
            const bw = pw / spi.length;
            spi.forEach((v, i) => {
                if (v === null) return;
                ctx.fillStyle = spiClass(v).col;
                const y0 = y(0), y1 = y(v); ctx.fillRect(padL + i * bw, Math.min(y0, y1), Math.max(bw - 0.4, 0.6), Math.abs(y1 - y0));
            });
            ctx.textAlign = 'center'; ctx.fillStyle = '#94a3b8';
            for (let i = 0; i < spi.length; i += 12) {
                const yr = startYear + i / 12;
                if (yr % 5 === 0) ctx.fillText(yr, padL + i * bw, h - 6);
            }
        }
        document.getElementById('spi-run').addEventListener('click', run);
        document.getElementById('spi-example').addEventListener('click', loadExample);
        acc.addEventListener('change', run);
        window.addEventListener('resize', () => { if (ta.value) run(); });
        loadExample();
    }

    // =====================================================================
    // 2. Drought as a continuum: tracking dry patches through time
    // =====================================================================
    function initContinuum() {
        const cv = document.getElementById('cont-canvas');
        if (!cv) return;
        const GW = 96, GH = 54, thr = document.getElementById('cont-thr'), trackBox = document.getElementById('cont-track');
        const playBtn = document.getElementById('cont-play');
        const stat = { active: document.getElementById('cont-active'), total: document.getElementById('cont-total'), merges: document.getElementById('cont-merges'), splits: document.getElementById('cont-splits') };
        let rnd = mulberry32(7), blobs = [], t = 0, prevLab = null, nextId = 1, total = 0, merges = 0, splits = 0, running = !reduceMotion, visible = false, raf = null, frame = 0;
        const spawn = () => ({ x: rnd() * GW, y: rnd() * GH, vx: (rnd() - 0.5) * 0.35, vy: (rnd() - 0.5) * 0.22, r: 3 + rnd() * 4.5, life: 0, max: 160 + rnd() * 260, amp: 0.8 + rnd() * 0.6 });
        const reset = () => { rnd = mulberry32(7); blobs = Array.from({ length: 9 }, spawn); blobs.forEach(b => b.life = rnd() * b.max); t = 0; prevLab = null; nextId = 1; total = 0; merges = 0; splits = 0; };
        reset();
        const hue = id => (id * 47) % 360;

        function step() {
            t++;
            blobs.forEach(b => { b.x += b.vx; b.y += b.vy; b.life++; b.r += Math.sin(b.life / 40) * 0.03; });
            blobs = blobs.filter(b => b.life < b.max && b.x > -10 && b.x < GW + 10 && b.y > -10 && b.y < GH + 10);
            while (blobs.length < 9) blobs.push(spawn());
            // dryness field: growing then fading blobs plus a slow background ripple
            const field = new Float32Array(GW * GH);
            for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
                let v = 0.12 * Math.sin(i / 9 + t / 60) * Math.cos(j / 7 - t / 80);
                for (const b of blobs) { const env = Math.sin(Math.PI * b.life / b.max); const dx = i - b.x, dy = j - b.y; v += b.amp * env * Math.exp(-(dx * dx + dy * dy) / (2 * b.r * b.r)); }
                field[j * GW + i] = v;
            }
            // connected components of dry cells (4-neighbour)
            const T = parseFloat(thr.value), lab = new Int32Array(GW * GH).fill(0), comps = [];
            for (let s = 0; s < GW * GH; s++) {
                if (lab[s] || field[s] < T) continue;
                const cells = [s]; lab[s] = -1;
                for (let q = 0; q < cells.length; q++) {
                    const c = cells[q], ci = c % GW, cj = (c / GW) | 0;
                    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj]) => {
                        const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) return;
                        const nn = nj * GW + ni; if (!lab[nn] && field[nn] >= T) { lab[nn] = -1; cells.push(nn); }
                    });
                }
                if (cells.length >= 6) comps.push(cells); else cells.forEach(c => lab[c] = 0);
            }
            // match to the previous frame by overlap: largest overlap keeps the identity
            const ids = new Array(comps.length);
            if (trackBox.checked && prevLab) {
                const claims = new Map();
                comps.forEach((cells, k) => {
                    const ov = new Map(); cells.forEach(c => { const p = prevLab[c]; if (p > 0) ov.set(p, (ov.get(p) || 0) + 1); });
                    if (ov.size > 1) merges++;
                    let best = 0, bestN = 0; ov.forEach((n, p) => { if (n > bestN) { best = p; bestN = n; } });
                    ids[k] = { best, bestN, ov };
                });
                comps.forEach((_, k) => { const o = ids[k]; if (o.best && (!claims.has(o.best) || claims.get(o.best).n < o.bestN)) claims.set(o.best, { k, n: o.bestN }); });
                const prevCounts = new Map(); comps.forEach((_, k) => ids[k].ov.forEach((n, p) => prevCounts.set(p, (prevCounts.get(p) || 0) + 1)));
                prevCounts.forEach(c => { if (c > 1) splits++; });
                comps.forEach((_, k) => {
                    const o = ids[k];
                    if (o.best && claims.get(o.best) && claims.get(o.best).k === k) ids[k] = o.best;
                    else { ids[k] = nextId++; total++; }
                });
            } else {
                comps.forEach((_, k) => { ids[k] = trackBox.checked ? (total++, nextId++) : k + 1 + (frame % 7) * 13; });
            }
            const cur = new Int32Array(GW * GH);
            comps.forEach((cells, k) => cells.forEach(c => cur[c] = ids[k]));
            prevLab = trackBox.checked ? cur : null;
            frame++;
            render(field, cur, comps.length);
        }
        let lastFrame = null;
        function render(field, cur, nActive) {
            lastFrame = [field, cur, nActive];
            const { ctx, w, h } = prepCanvas(cv, Math.min(360, Math.round((cv.clientWidth || 600) * GH / GW)));
            const cw = w / GW, ch = h / GH;
            ctx.fillStyle = '#0b1324'; ctx.fillRect(0, 0, w, h);
            for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
                const s = j * GW + i, id = cur[s];
                if (id) { const a = Math.min(1, 0.45 + field[s] * 0.5); ctx.fillStyle = `hsla(${hue(id)}, 85%, 55%, ${a})`; }
                else { const v = Math.max(0, field[s]); ctx.fillStyle = `rgba(56, 189, 248, ${0.06 + v * 0.15})`; }
                ctx.fillRect(i * cw, j * ch, cw + 0.5, ch + 0.5);
            }
            stat.active.textContent = nActive;
            stat.total.textContent = trackBox.checked ? total : '–';
            stat.merges.textContent = trackBox.checked ? merges : '–';
            stat.splits.textContent = trackBox.checked ? splits : '–';
        }
        let last = 0;
        function loop(ts) { if (running && visible && ts - last > 70) { step(); last = ts; } raf = requestAnimationFrame(loop); }
        const setPlay = (on) => { running = on; playBtn.innerHTML = on ? '<i class="fas fa-pause me-1"></i>Pause' : '<i class="fas fa-play me-1"></i>Play'; };
        playBtn.addEventListener('click', () => setPlay(!running));
        document.getElementById('cont-step').addEventListener('click', () => { setPlay(false); step(); });
        document.getElementById('cont-reset').addEventListener('click', () => { reset(); step(); });
        trackBox.addEventListener('change', () => { prevLab = null; total = 0; merges = 0; splits = 0; step(); });
        new IntersectionObserver(es => es.forEach(e => visible = e.isIntersecting)).observe(cv);   // pause when off-screen
        window.addEventListener('resize', () => { if (lastFrame) render(...lastFrame); });
        setPlay(running); step(); raf = requestAnimationFrame(loop);
    }

    // =====================================================================
    // 3. Explainable AI: exact Shapley values for a three-feature toy model
    // =====================================================================
    function initXAI() {
        const box = document.getElementById('xai-bars');
        if (!box) return;
        const FEATS = [
            { id: 'xai-spi', name: 'Rainfall anomaly (SPI-3)', unit: '' },
            { id: 'xai-tmp', name: 'Temperature anomaly', unit: ' °C' },
            { id: 'xai-sma', name: 'Soil moisture anomaly', unit: ' σ' }
        ];
        const BASE = [0, 0, 0];                                            // reference point: average conditions
        const sig = z => 1 / (1 + Math.exp(-z));
        // Toy model with invented coefficients: drier, hotter and drier soils raise risk; heat compounds dryness.
        const f = ([spi, tmp, sma]) => sig(-1.4 + 0.6 * -spi + 0.3 * tmp + 0.6 * -sma + 0.25 * Math.max(0, -spi) * Math.max(0, tmp));
        const fact = n => n <= 1 ? 1 : n * fact(n - 1);
        function shapley(x) {                                              // exact: all 2^3 coalitions
            const n = x.length, phi = new Array(n).fill(0);
            for (let i = 0; i < n; i++) for (let mask = 0; mask < (1 << n); mask++) {
                if (mask & (1 << i)) continue;
                const s = [...Array(n).keys()].filter(j => mask & (1 << j)).length;
                const wgt = fact(s) * fact(n - s - 1) / fact(n);
                const withI = x.map((v, j) => (mask & (1 << j)) || j === i ? v : BASE[j]);
                const without = x.map((v, j) => (mask & (1 << j)) ? v : BASE[j]);
                phi[i] += wgt * (f(withI) - f(without));
            }
            return phi;
        }
        function update() {
            const x = FEATS.map(ft => parseFloat(document.getElementById(ft.id).value));
            FEATS.forEach((ft, i) => document.getElementById(ft.id + '-v').textContent = (x[i] > 0 ? '+' : '') + x[i].toFixed(1) + ft.unit);
            const phi = shapley(x), base = f(BASE), pred = f(x);
            const maxAbs = Math.max(0.15, ...phi.map(Math.abs));
            box.innerHTML = phi.map((v, i) => {
                const pct = Math.abs(v) / maxAbs * 50, col = v >= 0 ? '#f97316' : '#38bdf8';
                const side = v >= 0 ? `left:50%;width:${pct}%` : `left:${50 - pct}%;width:${pct}%`;
                return `<div class="mb-2"><div class="d-flex justify-content-between small"><span class="text-gray">${FEATS[i].name}</span><b style="color:${col}">${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)} pts</b></div>
                    <div style="position:relative;height:14px;background:rgba(148,163,184,0.12);border-radius:7px"><div style="position:absolute;top:0;bottom:0;${side};background:${col};border-radius:7px"></div><div style="position:absolute;left:50%;top:-3px;bottom:-3px;width:1px;background:#94a3b8"></div></div></div>`;
            }).join('');
            document.getElementById('xai-base').textContent = (base * 100).toFixed(1) + '%';
            document.getElementById('xai-pred').textContent = (pred * 100).toFixed(1) + '%';
            document.getElementById('xai-sum').textContent = `${(base * 100).toFixed(1)}% + (${phi.map(v => (v >= 0 ? '+' : '') + (v * 100).toFixed(1)).join(') + (')}) = ${(pred * 100).toFixed(1)}%`;
        }
        FEATS.forEach(ft => document.getElementById(ft.id).addEventListener('input', update));
        const PRESETS = { normal: [0, 0, 0], hotdry: [-1.5, 2.5, -1.2], drywet: [-1.5, -0.5, 0.8], heat: [0.3, 4, 0.2] };
        document.querySelectorAll('[data-xai-preset]').forEach(b => b.addEventListener('click', () => {
            PRESETS[b.dataset.xaiPreset].forEach((v, i) => document.getElementById(FEATS[i].id).value = v); update();
        }));
        update();
    }

    const start = () => { initSPI(); initContinuum(); initXAI(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    // Bootstrap tabs: redraw canvases once their tab becomes visible (they have no width while hidden).
    document.addEventListener('shown.bs.tab', () => window.dispatchEvent(new Event('resize')));
})();
