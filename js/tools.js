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
    // 2. Europe 2022: drought as a continuum (GDO SPI-3, real data)
    // =====================================================================
    const IMPACTS_2022 = [
        { t: 8, lon: 10.5, lat: 45.0, place: 'Po river, Italy', text: 'Sections of the Po already in extreme hydrological drought after a dry winter.', src: 'https://publications.jrc.ec.europa.eu/repository/handle/JRC128974', srcName: 'GDO report, March 2022' },
        { t: 17, lon: 8.6, lat: 45.3, place: 'Po valley rice district, Italy', text: 'Rice paddies drying up as irrigation water runs short.', src: 'https://www.bloomberg.com/news/articles/2022-06-29/rice-fields-dry-up-as-italy-s-drought-lingers-on', srcName: 'Bloomberg, 29 June 2022' },
        { t: 19, lon: 21.6, lat: 47.3, place: 'Eastern Hungary', text: 'Soils dry out and vegetation comes under widespread stress, cutting crop prospects.', src: 'https://joint-research-centre.ec.europa.eu/jrc-news-and-updates/droughts-europe-july-2022-almost-half-eu-uk-territory-risk-2022-07-18_en', srcName: 'JRC news, 18 July 2022' },
        { t: 19, lon: 22.53, lat: 44.67, place: 'Romania and Bulgaria', text: 'Hydropower reservoir levels falling, and reduced crop yields expected in Romania.', src: 'https://joint-research-centre.ec.europa.eu/jrc-news-and-updates/droughts-europe-july-2022-almost-half-eu-uk-territory-risk-2022-07-18_en', srcName: 'JRC news, 18 July 2022' },
        { t: 20, lon: 25.37, lat: 43.65, place: 'Lower Danube, Romania', text: 'Navigation completely closed for 41 days in July and August at km 565. Near Zimnicea the river stays below the lowest navigable level on 116 days of 2022.', src: 'https://www.danubecommission.org/uploads/doc/2023/EM_HYDRO/Georgel_Negrea_-_Difficulties_encountered_in_2022_in_the_transport_of_goods_on_the_Danube.pdf', srcName: 'Danube Commission, 2023' },
        { t: 21, lon: 7.76, lat: 50.08, place: 'Rhine, Germany and the Netherlands', text: 'Very rare low flows. Ships carry reduced loads, hitting coal and oil transport, and the Netherlands report dike-stability and salt-intrusion concerns.', src: 'https://doi.org/10.2760/264241', srcName: 'GDO report, August 2022' },
        { t: 21, lon: 0.85, lat: 44.1, place: 'Garonne, France', text: 'High river temperatures force the nuclear operator to cut output at a plant in south-western France.', src: 'https://doi.org/10.2760/264241', srcName: 'GDO report, August 2022' },
        { t: 21, lon: 2.5, lat: 46.6, place: 'France', text: 'More than 100 municipalities have drinking water delivered by truck, and 66 departments reach the highest "crisis" warning level.', src: 'https://doi.org/10.2760/264241', srcName: 'GDO report, August 2022' },
        { t: 22, lon: -5.6, lat: 38.6, place: 'Southern Spain', text: 'Reservoirs in Andalucía and Extremadura near 30% of their 10-year mean (58% nationally).', src: 'https://doi.org/10.2760/264241', srcName: 'GDO report, August 2022' },
        { t: 22, lon: -8.0, lat: 39.6, place: 'Portugal', text: 'Hydroelectric energy stored in reservoirs below half the average of the previous five years.', src: 'https://doi.org/10.2760/264241', srcName: 'GDO report, August 2022' },
        { t: 22, lon: null, lat: null, place: 'EU crops', text: 'Yield forecasts cut by 16% for grain maize, 15% for soybean and 12% for sunflower, against the 5-year average.', src: 'https://doi.org/10.2760/264241', srcName: 'GDO report, August 2022 (citing the MARS Bulletin)' }
    ];
    const DEK = ['early', 'mid', 'late'];
    const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const spiCol = (v) => spiClass(v).col;
    function accCol(a) {                                // 0 = none, then yellow -> dark red
        if (a < 1) return null;
        const s = [[1, [253, 224, 71]], [4, [245, 158, 11]], [10, [220, 38, 38]], [20, [127, 29, 29]]];
        let i = 0; while (i < s.length - 2 && a > s[i + 1][0]) i++;
        const [a0, c0] = s[i], [a1, c1] = s[i + 1], f = Math.min(1, (a - a0) / (a1 - a0));
        return `rgb(${c0.map((c, k) => Math.round(c + f * (c1[k] - c))).join(',')})`;
    }
    function initD22() {
        const cv = document.getElementById('d22-canvas');
        if (!cv) return;
        let D = null, acc = null, t = 0, layer = 'acc', running = false, timer = null, area = [];
        const slider = document.getElementById('d22-t'), playBtn = document.getElementById('d22-play');
        const legend = document.getElementById('d22-legend');
        const setLegend = () => {
            legend.innerHTML = layer === 'spi' ? SPI_CLASSES.map(c => `<span class="legend-swatch" style="background:${c.col}"></span>${c.name}`).join(' ')
                : ['light', 'moderate', 'severe', 'extreme'].map((n, i) => `<span class="legend-swatch" style="background:${accCol([1.5, 6, 13, 22][i])}"></span>${n} accumulation`).join(' ') + ' <span class="legend-swatch" style="background:#d97706;border-radius:50%"></span>reported impact';
        };
        fetch('data/drought2022.json').then(r => r.json()).then(d => {
            D = d;
            const raw = atob(d.spi10), n = d.nx * d.ny;
            D.q = new Int8Array(raw.length); for (let i = 0; i < raw.length; i++) D.q[i] = (raw.charCodeAt(i) << 24) >> 24;
            acc = []; let a = new Float32Array(n);
            for (let k = 0; k < 36; k++) {
                a = Float32Array.from(a); let dry = 0, land = 0;
                for (let i = 0; i < n; i++) {
                    const v = D.q[k * n + i]; if (v === -128) continue; land++;
                    const s = v / 10; if (s < -1) { a[i] += -(s + 1); dry++; }
                }
                acc.push(a); area.push(100 * dry / land);
            }
            t = 23; slider.value = t; setLegend(); draw();
        }).catch(() => { cv.replaceWith(Object.assign(document.createElement('p'), { className: 'tool-note', textContent: 'The 2022 data could not be loaded.' })); });

        function draw() {
            if (!D) return;
            const w0 = cv.clientWidth || 600, h0 = Math.min(640, Math.round(w0 * 1.0));
            const { ctx, w, h } = prepCanvas(cv, h0);
            const lon2x = lon => (lon - D.lon0) / (D.nx * D.step) * w, lat2y = lat => h - (lat - D.lat0) / (D.ny * D.step) * h;
            const cw = w / D.nx, ch = h / D.ny, n = D.nx * D.ny;
            ctx.fillStyle = '#0b1324'; ctx.fillRect(0, 0, w, h);
            for (let j = 0; j < D.ny; j++) for (let i = 0; i < D.nx; i++) {
                const k = j * D.nx + i, v = D.q[t * n + k]; if (v === -128) continue;
                let col = layer === 'spi' ? spiCol(v / 10) : (accCol(acc[t][k]) || '#334155');
                ctx.fillStyle = col; ctx.fillRect(i * cw, h - (j + 1) * ch, cw + 0.6, ch + 0.6);
            }
            const path = (arr, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; arr.forEach(l => { ctx.beginPath(); for (let p = 0; p < l.length; p += 2) { const x = lon2x(l[p]), y = lat2y(l[p + 1]); p ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }); };
            path(D.coast, 'rgba(226,232,240,0.55)', 0.8);
            path(D.rivers, '#22d3ee', 1.8);
            IMPACTS_2022.forEach((m, idx) => {
                if (m.t > t || m.lon === null) return;
                const x = lon2x(m.lon), y = lat2y(m.lat), fresh = t - m.t < 2;
                ctx.beginPath(); ctx.arc(x, y, fresh ? 9 : 7, 0, 2 * Math.PI); ctx.fillStyle = '#d97706'; ctx.fill();
                ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
                ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Outfit, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(idx + 1, x, y + 3.5);
            });
            const date = D.dates[t], m = parseInt(date.slice(4, 6), 10) - 1, dd = parseInt(date.slice(6), 10);
            document.getElementById('d22-date').textContent = `${DEK[dd === 1 ? 0 : dd === 11 ? 1 : 2]} ${MON[m]} 2022`;
            document.getElementById('d22-area').textContent = area[t].toFixed(0);
            const shown = IMPACTS_2022.map((x, i) => [x, i]).filter(([x]) => x.t <= t);
            document.getElementById('d22-imp').textContent = shown.length;
            document.getElementById('d22-impacts').innerHTML = shown.reverse().map(([x, i]) =>
                `<li class="${t - x.t < 2 ? 'fresh' : ''}"><b>${i + 1}. ${x.place}</b> ${x.text} <a href="${x.src}" target="_blank" rel="noopener">${x.srcName}</a></li>`).join('') || '<li class="text-gray">No impacts reported yet.</li>';
            spark();
        }
        function spark() {
            const sc = document.getElementById('d22-spark'); const { ctx, w, h } = prepCanvas(sc, 70);
            ctx.clearRect(0, 0, w, h); const mx = Math.max(...area, 1);
            ctx.strokeStyle = 'rgba(148,163,184,0.4)'; ctx.beginPath(); ctx.moveTo(0, h - 12); ctx.lineTo(w, h - 12); ctx.stroke();
            ctx.fillStyle = '#f59e0b';
            area.forEach((a, k) => { const bw = w / 36, bh = (h - 16) * a / mx; ctx.globalAlpha = k <= t ? 1 : 0.25; ctx.fillRect(k * bw + 0.5, h - 12 - bh, bw - 1, bh); });
            ctx.globalAlpha = 1; ctx.fillStyle = '#94a3b8'; ctx.font = '9px Outfit, sans-serif'; ctx.textAlign = 'center';
            ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'].forEach((l, i) => ctx.fillText(l, (i * 3 + 1.5) * w / 36, h - 2));
        }
        const go = (k) => { t = Math.max(0, Math.min(35, k)); slider.value = t; draw(); };
        const setPlay = (on) => { running = on; playBtn.textContent = on ? 'Pause' : 'Play'; clearInterval(timer); if (on) timer = setInterval(() => { if (t >= 35) setPlay(false); else go(t + 1); }, 650); };
        let played = false;
        playBtn.addEventListener('click', () => { if (!running && (t >= 35 || !played)) go(0); played = true; setPlay(!running); });
        document.getElementById('d22-reset').addEventListener('click', () => { setPlay(false); go(0); });
        slider.addEventListener('input', () => { setPlay(false); go(parseInt(slider.value, 10)); });
        document.querySelectorAll('[data-d22-layer]').forEach(b => b.addEventListener('click', () => {
            document.querySelectorAll('[data-d22-layer]').forEach(x => x.classList.toggle('active', x === b)); layer = b.dataset.d22Layer; setLegend(); draw();
        }));
        window.addEventListener('resize', draw);
    }

    // =====================================================================
    // 3. Explainable AI: real SHAP values from the AOC XGBoost ensembles
    // =====================================================================
    function initXAI() {
        const wf = document.getElementById('xai-waterfall');
        if (!wf) return;
        let X = null, model = 'Drought', caseIdx = 0;
        const sel = document.getElementById('xai-case'), sig = z => 1 / (1 + Math.exp(-z));
        const pct = v => (v * 100).toFixed(v > 0.995 || v < 0.005 ? 1 : 0) + '%';
        fetch('data/xai_aoc.json').then(r => r.json()).then(d => { X = d; fillCases(); draw(); })
            .catch(() => { wf.replaceWith(Object.assign(document.createElement('p'), { className: 'tool-note', textContent: 'The model explanations could not be loaded.' })); });
        function fillCases() {
            const M = X.models[model];
            sel.innerHTML = M.cases.map((c, i) => `<option value="${i}">${c.label}, ${MON[parseInt(c.month.slice(5), 10) - 1]} ${c.month.slice(0, 4)}</option>`).join('');
            caseIdx = 0;
        }
        function draw() {
            if (!X) return;
            const M = X.models[model], c = M.cases[caseIdx], F = M.features;
            const total = c.base + c.shap.reduce((s, v) => s + v, 0);
            document.getElementById('xai-base').textContent = pct(sig(c.base));
            document.getElementById('xai-pred').textContent = pct(sig(total));
            document.getElementById('xai-obs').textContent = c.observed ? 'flagged' : 'not flagged';
            // Waterfall: 8 largest contributions plus the rest, on the log-odds scale with probability ticks
            const ord = c.shap.map((v, i) => [v, i]).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
            const top = ord.slice(0, 8), rest = ord.slice(8).reduce((s, [v]) => s + v, 0);
            const rows = top.map(([v, i]) => ({ v, label: F[i].label, val: `${c.values[i]}${F[i].unit ? ' ' + F[i].unit : ''}` }));
            rows.push({ v: rest, label: `${ord.length - 8} other predictors`, val: '' });
            const rowH = 30, padT = 24, padB = 26, labW = Math.min(250, (wf.clientWidth || 500) * 0.48);
            const { ctx, w, h } = prepCanvas(wf, padT + rows.length * rowH + padB);
            let cum = c.base; const xs = [c.base]; rows.forEach(r => { cum += r.v; xs.push(cum); });
            const lo = Math.min(...xs) - 0.5, hi = Math.max(...xs) + 0.5;
            const X0 = labW + 8, W = w - X0 - 10, x = z => X0 + (z - lo) / (hi - lo) * W;
            ctx.clearRect(0, 0, w, h); ctx.font = '11px Outfit, sans-serif';
            [0.01, 0.1, 0.5, 0.9, 0.99].forEach(p => { const z = Math.log(p / (1 - p)); if (z < lo || z > hi) return; ctx.strokeStyle = 'rgba(148,163,184,0.2)'; ctx.beginPath(); ctx.moveTo(x(z), padT - 6); ctx.lineTo(x(z), h - padB + 4); ctx.stroke(); ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'center'; ctx.fillText(p * 100 + '%', x(z), h - 8); });
            let z0 = c.base;
            rows.forEach((r, k) => {
                const y = padT + k * rowH, z1 = z0 + r.v, col = r.v >= 0 ? '#f43f5e' : '#38bdf8';
                ctx.fillStyle = col; ctx.fillRect(Math.min(x(z0), x(z1)), y + 5, Math.max(2, Math.abs(x(z1) - x(z0))), rowH - 10);
                ctx.textAlign = 'right'; ctx.fillStyle = '#e2e8f0'; ctx.fillText(r.label, labW, y + rowH / 2 - 1);
                ctx.fillStyle = '#94a3b8'; ctx.font = '10px Outfit, sans-serif'; ctx.fillText(r.val, labW, y + rowH / 2 + 10); ctx.font = '11px Outfit, sans-serif';
                ctx.textAlign = r.v >= 0 ? 'left' : 'right'; ctx.fillStyle = col;
                ctx.fillText((r.v >= 0 ? '+' : '') + r.v.toFixed(2), r.v >= 0 ? x(z1) + 4 : x(z1) - 4, y + rowH / 2 + 4);
                if (k < rows.length - 1) { ctx.strokeStyle = 'rgba(148,163,184,0.5)'; ctx.beginPath(); ctx.moveTo(x(z1), y + rowH - 5); ctx.lineTo(x(z1), y + rowH + 5); ctx.stroke(); }
                z0 = z1;
            });
            ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'left'; ctx.fillText('baseline', x(c.base) + 3, padT - 9);
            ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x(c.base), padT - 4); ctx.lineTo(x(c.base), padT + 4); ctx.stroke(); ctx.setLineDash([]);
            swarm();
        }
        function swarm() {
            const sc = document.getElementById('xai-swarm'), M = X.models[model], S = M.swarm, F = M.features;
            const rowH = 36, padT = 10, padB = 26, labW = Math.min(170, (sc.clientWidth || 500) * 0.36);
            const { ctx, w, h } = prepCanvas(sc, padT + S.features.length * rowH + padB);
            const all = S.shap.flat(), lo = Math.min(...all), hi = Math.max(...all);
            const X0 = labW + 8, W = w - X0 - 10, x = z => X0 + (z - lo) / (hi - lo) * W;
            ctx.clearRect(0, 0, w, h); ctx.font = '11px Outfit, sans-serif';
            ctx.strokeStyle = 'rgba(148,163,184,0.6)'; ctx.beginPath(); ctx.moveTo(x(0), padT); ctx.lineTo(x(0), h - padB); ctx.stroke();
            // Beeswarm: dots stacked symmetrically within value bins, so the width follows the density (violin-like)
            const NB = 70, bw = (hi - lo) / NB;
            S.features.forEach((fi, k) => {
                const y = padT + k * rowH + rowH / 2;
                ctx.fillStyle = '#e2e8f0'; ctx.textAlign = 'right'; ctx.fillText(F[fi].label, labW, y + 4);
                const bins = new Map();
                S.shap[k].forEach((v, j) => { const b = Math.min(NB - 1, Math.floor((v - lo) / bw)); if (!bins.has(b)) bins.set(b, []); bins.get(b).push(j); });
                const maxN = Math.max(...[...bins.values()].map(a => a.length));
                const step = Math.min(2.2, (rowH / 2 - 3) / Math.max(1, maxN / 2));
                bins.forEach(js => {
                    js.sort((a, b) => S.rank[k][a] - S.rank[k][b]);
                    js.forEach((j, n) => {
                        const off = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * step;
                        const r = S.rank[k][j];
                        ctx.fillStyle = `rgb(${Math.round(56 + r * (244 - 56))},${Math.round(189 - r * (189 - 63))},${Math.round(248 - r * (248 - 94))})`;
                        ctx.beginPath(); ctx.arc(x(S.shap[k][j]), y + off, 1.5, 0, 2 * Math.PI); ctx.fill();
                    });
                });
            });
            ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'center'; ctx.fillText('SHAP value (log-odds): left lowers, right raises the score', X0 + W / 2, h - 8);
        }
        sel.addEventListener('change', () => { caseIdx = parseInt(sel.value, 10); draw(); });
        document.querySelectorAll('[data-xai-model]').forEach(b => b.addEventListener('click', () => {
            document.querySelectorAll('[data-xai-model]').forEach(x2 => x2.classList.toggle('active', x2 === b)); model = b.dataset.xaiModel; fillCases(); draw();
        }));
        window.addEventListener('resize', draw);
    }

    const start = () => { initSPI(); initD22(); initXAI(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
    // Bootstrap tabs: redraw canvases once their tab becomes visible (they have no width while hidden).
    document.addEventListener('shown.bs.tab', () => window.dispatchEvent(new Event('resize')));
})();
