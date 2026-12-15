/* Site behaviour: theme, animations, globe with workplace markers, ORCID list.
   Everything is self-hosted; nothing here contacts a third party. */
(function () {
    'use strict';

    // ---------- Theme (dark by default, choice remembered on this device) ----------
    const root = document.documentElement;
    const toggle = document.getElementById('theme-toggle');
    const setTheme = (t) => {
        root.setAttribute('data-theme', t);
        if (toggle) {
            toggle.innerHTML = t === 'light' ? '<i class="fas fa-moon" aria-hidden="true"></i>' : '<i class="fas fa-sun" aria-hidden="true"></i>';
            toggle.setAttribute('aria-label', t === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
        }
        document.dispatchEvent(new CustomEvent('themechange', { detail: t }));
    };
    let saved = null;
    try { saved = localStorage.getItem('theme'); } catch (e) { /* storage blocked */ }
    setTheme(saved === 'light' ? 'light' : 'dark');
    if (toggle) toggle.addEventListener('click', () => {
        const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        setTheme(next);
        try { localStorage.setItem('theme', next); } catch (e) { /* storage blocked */ }
    });

    document.getElementById('year').textContent = new Date().getFullYear();

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (window.AOS) AOS.init({ once: true, offset: 100, disable: reduceMotion });

    // ---------- Globe: Earth imagery and points only (no borders, no country labels) ----------
    // kind: work (cyan), study (violet), project case study (amber). icon: FontAwesome name.
    const PLACES = [
        { lat: 45.81, lng: 8.61, kind: 'work', icon: 'sun', name: 'Ispra, Italy', group: 'it', what: 'European Commission, Joint Research Centre (2022 &ndash; present)<br>Drought hazard and risk indicators for the European and Global Drought Observatories', now: true },
        { lat: 45.44, lng: 12.33, kind: 'work', icon: 'building-columns', name: 'Venice, Italy', group: 'it', what: 'CMCC, Lead Researcher (2017 &ndash; 2022)<br>Ca&#39; Foscari University: Ph.D. (2017) and lecturer (2018 &ndash; 2023)<br>FEEM, Ph.D. researcher (2016 &ndash; 2017)' },
        { lat: 50.98, lng: 13.58, kind: 'study', icon: 'graduation-cap', name: 'Tharandt, Germany', what: 'TU Dresden, visiting Ph.D. researcher (2015)<br>SWAT modelling, retention basins and nutrient balances' },
        { lat: -25.45, lng: -49.23, kind: 'study', icon: 'graduation-cap', name: 'Curitiba, Brazil', what: 'Federal University of Paran&aacute;: B.Sc. Environmental Engineering<br>LACTEC-CEHPAR: reservoir water-quality research' },
        { lat: 36.60, lng: -119.60, kind: 'work', icon: 'temperature-high', name: 'California, USA', what: 'ClimateAi (2019 &ndash; 2020)<br>Deep learning for sub-daily temperature and crop chilling requirements' },
        { lat: 14.60, lng: 120.98, kind: 'work', icon: 'city', name: 'The Philippines', what: 'World Bank (2020 &ndash; 2022)<br>High-resolution capital stock spatialisation for disaster risk' },
        { lat: 17.97, lng: -76.79, kind: 'work', icon: 'city', name: 'Jamaica', what: 'World Bank (2020 &ndash; 2022)<br>High-resolution capital stock spatialisation for disaster risk' },
        { lat: 34.02, lng: -6.84, kind: 'work', icon: 'city', name: 'Morocco', what: 'World Bank (2020 &ndash; 2022)<br>High-resolution capital stock spatialisation for disaster risk' },
        { lat: 48.0, lng: 67.0, kind: 'case', icon: 'map-location-dot', name: 'Kazakhstan', what: 'World Bank, CCDR-tools (2022)<br>Climate-change indices from CMIP6 and exposure mapping for the Country Climate and Development Report' },
        { lat: 22.5, lng: 79.0, kind: 'case', icon: 'map-location-dot', name: 'India', what: 'World Bank, CCDR-tools (2023)<br>Risk screening of floods, coastal floods, heat stress, agricultural drought, air pollution, tropical cyclones and landslides' },
        { lat: 14.4, lng: -14.9, kind: 'case', icon: 'map-location-dot', name: 'Senegal', what: 'World Bank, CCDR-tools (2023)<br>Risk screening of floods, coastal floods, heat stress, agricultural drought and air pollution' },
        { lat: 20.6, lng: -10.6, kind: 'case', icon: 'map-location-dot', name: 'Mauritania', what: 'World Bank, CCDR-tools (2023)<br>Screening of flood and landslide hazards' },
        { lat: 16.6, lng: 100.0, kind: 'case', icon: 'map-location-dot', name: 'Thailand', what: 'World Bank, CCDR-tools (2023 &ndash; 2024)<br>Screening of climate-related natural hazards and poverty' },
        { lat: 12.3, lng: 105.3, kind: 'case', icon: 'map-location-dot', name: 'Cambodia', what: 'World Bank, CCDR-tools (2024)<br>Screening of climate-related natural hazards' },
        { lat: -1.95, lng: 29.9, kind: 'case', icon: 'map-location-dot', name: 'Rwanda', what: 'World Bank, CCDR-tools (2023)<br>River, surface-water and urban flood risk by sector' },
        { lat: 46.8, lng: 103.0, kind: 'case', icon: 'map-location-dot', name: 'Mongolia', what: 'World Bank, CCDR-tools (2023)<br>Drought indices (SPEI, scPDSI) and vegetation anomalies' },
        { lat: 35.0, lng: 38.5, kind: 'case', icon: 'map-location-dot', name: 'Syria', what: 'World Bank, CCDR-tools (2023)<br>Population and settlement mapping' },
        { lat: 30.0, lng: 69.5, kind: 'case', icon: 'map-location-dot', name: 'Pakistan', what: 'World Bank, CCDR-tools (2024)<br>Air pollution and hazard maps' },
        { lat: 32.5, lng: 54.0, kind: 'case', icon: 'map-location-dot', name: 'Iran', what: 'World Bank, CCDR-tools (2023 &ndash; 2025)<br>Country Climate and Development Report: machine learning for poverty under climate change' },
        { lat: 44.06, lng: 12.57, kind: 'case', icon: 'house-flood-water', name: 'Rimini, Italy', group: 'it', what: 'SaferPLACES (EIT Climate-KIC)<br>Pluvial, river and coastal flood hazard and damage' },
        { lat: 44.85, lng: 11.25, kind: 'case', icon: 'house-flood-water', name: 'Burana reclamation district, Italy', group: 'it', what: 'CLARA (H2020), FLOODMAGE service<br>Economic assessment of flood risk' },
        { lat: 45.46, lng: 9.19, kind: 'case', icon: 'tree-city', name: 'Milan, Italy', group: 'it', what: 'Connected urban green spaces for pluvial flood risk reduction' },
        { lat: 45.36, lng: 12.42, kind: 'case', icon: 'water', name: 'Venice Lido, Italy', group: 'it', what: 'SAVEMEDCOASTS-2 (DG ECHO) and Venezia 2021<br>Sea-level rise and coastal flood impacts on the Lido, Pellestrina and Cavallino-Treporti<br>Cost&ndash;benefit analysis of coastal flood defences in the North Adriatic Sea (NHESS, 2022)' },
        { lat: 45.58, lng: 12.05, kind: 'case', icon: 'droplet', name: 'Venice Lagoon Watershed, Italy', group: 'it', what: 'Ph.D. case study<br>Climate change impacts on watershed hydrology (SWAT and neural networks)<br>Dese-Zero River Basin: coupled hydrologic and machine-learning model of interbasin water transfers (Environ. Model. Softw., 2020)' },
        { lat: -26.92, lng: -49.07, kind: 'case', icon: 'house-flood-water', name: 'Itaja&iacute; River Watershed, Brazil', what: 'Ph.D. case study<br>River flood risk under climate change' },
        { lat: 44.13, lng: 9.68, kind: 'case', icon: 'water', name: 'Cinque Terre (Monterosso and Vernazza), Italy', group: 'it', what: 'SAVEMEDCOASTS (DG ECHO)<br>Sea-level rise, coastal flood damage and regional economic impacts (Liguria)' },
        { lat: 38.48, lng: 14.95, kind: 'case', icon: 'water', name: 'Lipari, Aeolian Islands, Italy', what: 'SAVEMEDCOASTS (DG ECHO)<br>Sea-level rise and coastal flood damage at five pilot areas; regional economic impacts (Sicily)' },
        { lat: 38.75, lng: 20.68, kind: 'case', icon: 'water', name: 'Lefkada, Greece', what: 'SAVEMEDCOASTS (DG ECHO)<br>Sea-level rise and coastal flood damage in Lefkas town and Vassiliki' },
        { lat: 44.45, lng: 12.28, kind: 'case', icon: 'house-tsunami', name: 'Emilia-Romagna coast, Italy', group: 'it', what: 'Storm-surge storyline: coastal flooding, sea-level rise and critical infrastructure (Sustain. Resilient Infrastruct., 2023)' },
        { lat: 45.55, lng: 11.55, kind: 'case', icon: 'house-flood-water', name: 'Adda, Bacchiglione and Secchia floods, Italy', group: 'it', what: 'Floods of 2002, 2010 and 2014: testing empirical and synthetic flood damage models (NHESS, 2019)' },
        { lat: 40.55, lng: -2.65, kind: 'case', icon: 'wheat-awn', name: 'Upper Tagus River Basin, Spain', group: 'es', what: 'Modular hydro-economic modelling of adaptation policies in irrigated agriculture (Environ. Model. Softw., 2021)<br>Tagus-Segura inter-basin water markets and return flows (J. Hydrol., 2020)' },
        { lat: 38.45, lng: -2.0, kind: 'case', icon: 'wheat-awn', name: 'Segura River Basin (R&iacute;o Mundo), Spain', group: 'es', what: 'Irrigation restriction policies, SWAT coupled with a farmer-behaviour model (Earth&#39;s Future, 2018)<br>Tagus-Segura inter-basin water markets and return flows (J. Hydrol., 2020)' },
        { lat: 40.85, lng: -5.75, kind: 'case', icon: 'wheat-awn', name: 'Douro River Basin (Tormes), Spain', group: 'es', what: 'Water charging and farmers&#39; adaptation, hydro-micro-macro-economic modelling (J. Clean. Prod., 2022)<br>Multi-model ensemble for agricultural water management (Agric. Water Manag., 2026)' },
        { lat: 54.3, lng: 8.9, kind: 'case', icon: 'house-tsunami', name: 'North Sea coast, Germany', what: 'Storm Xaver (2013) storyline: coastal flooding, sea-level rise and critical infrastructure (Sustain. Resilient Infrastruct., 2023)' },
        { lat: 46.2, lng: -1.2, kind: 'case', icon: 'house-tsunami', name: 'Atlantic coast, France', what: 'Storm Xynthia (2010) storyline: coastal flooding, sea-level rise and critical infrastructure (Sustain. Resilient Infrastruct., 2023)' },
        { lat: 2.68, lng: -75.43, kind: 'case', icon: 'bolt', name: 'Betania hydropower plant, Colombia', group: 'co', what: 'Smart Climate Hydropower Tool (Atmosphere, 2020)<br>Machine-learning seasonal forecasts of reservoir inflows, R&iacute;o Magdalena (540 MW)' },
        { lat: 4.70, lng: -73.85, kind: 'case', icon: 'bolt', name: 'Guavio hydropower plant, Colombia', group: 'co', what: 'Smart Climate Hydropower Tool (Atmosphere, 2020)<br>Machine-learning seasonal forecasts of reservoir inflows (1250 MW)' },
    ];
    PLACES.push({ lat: 45.1, lng: 10.6, kind: 'cluster', icon: 'magnifying-glass-plus', name: 'Northern Italy: 10 places', what: 'JRC Ispra, Venice (CMCC, Ca&#39; Foscari, FEEM) and eight project and article case studies.<br>Click to zoom in.', cluster: true, fly: { lat: 45.0, lng: 10.9, altitude: 0.16 } });
    PLACES.push({ lat: 39.9, lng: -3.4, kind: 'cluster', icon: 'magnifying-glass-plus', name: 'Spain: 3 river basins', what: 'Tagus, Segura and Douro: hydro-economic modelling of irrigated agriculture.<br>Click to zoom in.', cluster: true, fly: { lat: 39.9, lng: -3.6, altitude: 0.3 } });
    PLACES.push({ lat: 3.7, lng: -74.6, kind: 'cluster', icon: 'magnifying-glass-plus', name: 'Colombia: 2 hydropower plants', what: 'Betania and Guavio: machine-learning seasonal forecasts of reservoir inflows.<br>Click to zoom in.', cluster: true, fly: { lat: 3.7, lng: -76.5, altitude: 0.3 } });
    const KIND_COL = { work: '#06b6d4', study: '#a78bfa', case: '#f59e0b', cluster: '#f8fafc' };
    const decode = s => { const x = document.createElement('textarea'); x.innerHTML = s; return x.value; };

    const globeEl = document.getElementById('globe-viz');
    const wideScreen = window.matchMedia('(min-width: 768px)').matches;   // phones skip the ~2 MB globe
    if (globeEl && wideScreen && typeof Globe === 'function') {
        const IMG = 'img/globe/';
        const tip = document.createElement('div'); tip.className = 'globe-tip globe-tip-float'; tip.hidden = true;
        // Slow rotation after the opening glide: stops while the pointer is over the globe or a pin, or on click,
        // and resumes 6 s after the pointer leaves or the last click/wheel
        const rot = { on: false, over: false, timer: 0 };
        const rotPause = () => { clearTimeout(rot.timer); world.controls().autoRotate = false; };
        const rotLater = () => { clearTimeout(rot.timer); rot.timer = setTimeout(() => { if (rot.on && !rot.over) world.controls().autoRotate = true; }, 6000); };
        const world = new Globe(globeEl)
            // Self-hosted tiles from NASA Blue Marble Next Generation (public domain): levels 0-5 worldwide,
            // 500 m levels 6-8 around Europe, the Caribbean and southern Brazil (see scripts/build_globe_tiles.py)
            .globeTileEngineUrl((x, y, l) => `${IMG}tiles/${l}/${x}/${y}.jpg`)
            .globeTileEngineMaxLevel(5)
            .backgroundImageUrl(IMG + 'night-sky.png')
            .htmlElementsData(PLACES)
            .htmlLat('lat').htmlLng('lng').htmlAltitude(0.01)
            .htmlElement(d => {
                const el = document.createElement('button');
                el.type = 'button'; el.className = 'globe-pin' + (d.now ? ' now' : '');
                el.style.setProperty('--pin', KIND_COL[d.kind]);
                el.setAttribute('aria-label', decode(d.name));
                if (d.group) el.dataset.group = d.group; if (d.cluster) el.classList.add('cluster');
                el.innerHTML = `<i class="fas fa-${d.icon}" aria-hidden="true"></i>`;
                const show = (ev) => {
                    tip.innerHTML = `<b>${d.name}</b><br>${d.what}`; tip.hidden = false;
                    const e = el.getBoundingClientRect();
                    tip.style.left = Math.min(window.innerWidth - 290, e.right + 8) + 'px'; tip.style.top = Math.max(60, e.top - 8) + 'px';
                    rotPause();
                };
                const hide = () => { tip.hidden = true; rotLater(); };
                el.addEventListener('mouseenter', show); el.addEventListener('focus', show);
                el.addEventListener('mouseleave', hide); el.addEventListener('blur', hide);
                el.addEventListener('click', (ev) => { ev.stopPropagation(); if (d.cluster) { tip.hidden = true; rotPause(); rotLater(); flyUntil = Date.now() + 1800; world.controls().minDistance = R * (1 + ALT_MIN); world.pointOfView(d.fly, 1500); setTimeout(() => world.controls().dispatchEvent({ type: 'change' }), 1600); } else { show(); rotLater(); } });
                return el;
            });
        world.controls().autoRotate = false;
        world.controls().autoRotateSpeed = 0.3;
        globeEl.addEventListener('mouseenter', () => { rot.over = true; rotPause(); });
        globeEl.addEventListener('mouseleave', () => { rot.over = false; rotLater(); });
        globeEl.addEventListener('pointerdown', () => { rotPause(); rotLater(); });
        // Wheel zooms the globe; at full zoom-out a further scroll down passes through and scrolls the page
        const R = world.getGlobeRadius(), ALT_MIN = 0.06, ALT_MAX = 2.6;
        world.controls().enableZoom = true;
        world.controls().minDistance = R * (1 + ALT_MIN);
        world.controls().maxDistance = R * (1 + ALT_MAX);
        world.controls().zoomSpeed = 0.8;
        globeEl.addEventListener('wheel', (ev) => {
            if (ev.deltaY > 0 && world.pointOfView().altitude >= ALT_MAX - 0.02) ev.stopPropagation();
        }, { capture: true });
        globeEl.addEventListener('wheel', () => { rotPause(); rotLater(); }, { passive: true });
        world.pointOfView({ lat: 30, lng: 0, altitude: 2.6 });
        // Show the Italian and Spanish pins individually only when zoomed in; otherwise one cluster pin per country
        const resetBtn = document.createElement('button'); resetBtn.type = 'button'; resetBtn.className = 'globe-reset'; resetBtn.hidden = true;
        resetBtn.innerHTML = '<i class="fas fa-earth-europe me-1" aria-hidden="true"></i>Back to the world';
        resetBtn.addEventListener('click', () => { flyUntil = Date.now() + 1800; world.pointOfView({ lat: 30, lng: 0, altitude: 2.6 }, 1500); setTimeout(() => { world.controls().dispatchEvent({ type: 'change' }); rotLater(); }, 1600); });
        globeEl.appendChild(resetBtn);
        document.body.appendChild(tip);
        window.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
        // 500 m tiles exist only in these boxes (lon0, lon1, lat0, lat1); elsewhere stay at level 5 to avoid holes
        const HIRES = [[-25, 45, 25, 70], [-90, -60, 5, 28], [-65, -35, -40, -12]];
        let tileMax = 5, flyUntil = 0;
        const syncTiles = () => {
            const { lat, lng, altitude } = world.pointOfView(), m = 3 + altitude * 30;   // margin grows with the view
            const inside = HIRES.some(([a, b, c, d]) => lng > a + m && lng < b - m && lat > c + m * 0.7 && lat < d - m * 0.7);
            const want = inside ? 7 : 5;
            if (want !== tileMax) { tileMax = want; world.globeTileEngineMaxLevel(want); }
            if (Date.now() > flyUntil) world.controls().minDistance = R * (1 + (inside ? ALT_MIN : 0.3));     // outside the 500 m boxes, stop before the imagery blurs
        };
        const syncZoom = () => {
            syncTiles();
            const near = world.pointOfView().altitude < 0.9;
            globeEl.classList.toggle('zoomed', near); resetBtn.hidden = !near;
        };
        world.controls().addEventListener('change', syncZoom); syncZoom();
        // Opening view: start on the whole Earth, then settle over Europe with Ispra (JRC) in view
        const HOME = { lat: 49.5, lng: 8, altitude: 0.68 };
        world.controls().autoRotate = false;
        {   // played for every visitor, including those with reduced motion (the user's choice): it is a slow, even glide
            // Own slow glide instead of the built-in tween, which packs most of the motion into its middle second.
            // Progress advances by frame time capped at 40 ms, so a tab opened in the background, a slow first
            // render or tile decoding pauses the glide instead of skipping it; it starts only once the page is
            // loaded and visible. Sine easing over 12 s, altitude interpolated in log space for an even zoom rate.
            const DUR = 12000, ease = t => 0.5 - 0.5 * Math.cos(Math.PI * t);
            let stop = false, started = false;
            const cancel = () => { stop = true; };
            const begin = () => {
                if (started || document.hidden) return;
                started = true;
                globeEl.addEventListener('pointerdown', cancel, { once: true });
                globeEl.addEventListener('wheel', cancel, { once: true, passive: true });
                const A = world.pointOfView();
                let done = 0, last = performance.now();
                flyUntil = Infinity;
                const step = (now) => {
                    if (stop) { flyUntil = 0; world.controls().dispatchEvent({ type: 'change' }); rot.on = true; rotLater(); return; }
                    done += Math.min(40, now - last); last = now;
                    const t = Math.min(1, done / DUR), e = ease(t);
                    world.pointOfView({
                        lat: A.lat + (HOME.lat - A.lat) * e,
                        lng: A.lng + (HOME.lng - A.lng) * e,
                        altitude: Math.exp(Math.log(A.altitude) + (Math.log(HOME.altitude) - Math.log(A.altitude)) * e)
                    }, 0);
                    if (t < 1) requestAnimationFrame(step); else { flyUntil = 0; world.controls().dispatchEvent({ type: 'change' }); rot.on = true; if (!rot.over) world.controls().autoRotate = true; }
                };
                requestAnimationFrame(step);
            };
            const arm = () => setTimeout(begin, 1500);
            if (document.readyState === 'complete') arm(); else window.addEventListener('load', arm, { once: true });
            document.addEventListener('visibilitychange', () => { if (!document.hidden && !started) arm(); });
        }
        const resize = () => world.width(globeEl.clientWidth).height(globeEl.clientHeight);
        window.addEventListener('resize', resize);
        resize();
    } else {
        const hint = document.querySelector('.globe-hint');
        if (hint) hint.remove();
    }

    // ---------- News carousel (data/news.json) and click-to-load LinkedIn post ----------
    const car = document.getElementById('news-carousel');
    if (car) fetch('data/news.json').then(r => r.json()).then(N => {
        const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const items = N.items || [], slide = car.querySelector('.news-slide'), dots = document.getElementById('news-dots');
        let k = 0, paused = reduceMotion, timer = null;
        dots.innerHTML = items.map((_, i) => `<button type="button" class="news-dot" aria-label="News item ${i + 1}"></button>`).join('');
        const render = () => {
            const it = items[k], ext = /^https?:/.test(it.url || '');
            const thumb = it.thumb ? `<img src="${esc(it.thumb)}" alt="" width="64" height="88">` : `<span class="news-tile">${esc(it.tile || '')}</span>`;
            slide.innerHTML = `<div class="news-thumb">${thumb}</div><div><span class="news-date">${esc(it.date)}</span><h3 class="h6 text-white mb-1"><a href="${esc(it.url || '#')}"${ext ? ' target="_blank" rel="noopener"' : ''}>${esc(it.title)}</a></h3><p class="small text-gray mb-0">${esc(it.text)}</p></div>`;
            dots.querySelectorAll('.news-dot').forEach((d, i) => d.classList.toggle('active', i === k));
        };
        const go = (i) => { k = (i + items.length) % items.length; render(); };
        const arm = () => { clearInterval(timer); if (!paused) timer = setInterval(() => go(k + 1), 1000 * (N.interval_seconds || 7)); };
        const pauseBtn = document.getElementById('news-pause');
        const setPaused = (p) => { paused = p; pauseBtn.innerHTML = `<i class="fas fa-${p ? 'play' : 'pause'}" aria-hidden="true"></i>`; pauseBtn.setAttribute('aria-label', p ? 'Resume rotation' : 'Pause rotation'); arm(); };
        document.getElementById('news-prev').addEventListener('click', () => { go(k - 1); arm(); });
        document.getElementById('news-next').addEventListener('click', () => { go(k + 1); arm(); });
        pauseBtn.addEventListener('click', () => setPaused(!paused));
        dots.querySelectorAll('.news-dot').forEach((d, i) => d.addEventListener('click', () => { go(i); arm(); }));
        car.addEventListener('mouseenter', () => clearInterval(timer)); car.addEventListener('mouseleave', arm);
        render(); setPaused(paused);
        // LinkedIn: nothing is requested from LinkedIn until the visitor clicks
        const li = N.linkedin || {}, slot = document.getElementById('linkedin-slot');
        if (li.embed && /^https:\/\/www\.linkedin\.com\/embed\//.test(li.embed)) {
            slot.innerHTML = '<p class="small text-gray mb-2">Loading the post contacts LinkedIn, which may set cookies.</p><button type="button" class="btn btn-outline-glow btn-sm" id="li-load">Show latest post</button>';
            document.getElementById('li-load').addEventListener('click', () => {
                slot.innerHTML = `<iframe src="${esc(li.embed)}" title="Latest LinkedIn post" height="420" width="100%" frameborder="0" allowfullscreen loading="lazy" style="border-radius:10px;background:#fff"></iframe>`;
            });
        }
    }).catch(() => { /* static fallback stays */ });

    // ---------- Citation metrics, from data/scholar.json (refreshed weekly from Google Scholar) ----------
    const gs = document.getElementById('gs-chart');
    if (gs) fetch('data/scholar.json')
        .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(S => {
            const fmt = n => Number(n).toLocaleString('en-GB');
            document.getElementById('gs-cit').textContent = fmt(S.citations.all);
            document.getElementById('gs-h').textContent = S.h_index.all;
            document.getElementById('gs-i10').textContent = S.i10_index.all;
            document.getElementById('gs-date').textContent = new Date(S.updated + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
            const Y = S.per_year || [], max = Math.max(1, ...Y.map(d => d.citations));
            const W = 34, H = 70, top = 14;
            const bars = Y.map((d, i) => {
                const h = Math.max(1, Math.round(d.citations / max * H));
                return `<g><title>${d.year}: ${fmt(d.citations)} citations</title>` +
                    `<rect x="${i * W + 5}" y="${top + H - h}" width="${W - 10}" height="${h}" rx="2"/>` +
                    `<text class="v" x="${i * W + W / 2}" y="${top + H - h - 3}">${d.citations}</text>` +
                    `<text x="${i * W + W / 2}" y="${top + H + 13}">${String(d.year).slice(2)}</text></g>`;
            }).join('');
            gs.innerHTML = `<svg viewBox="0 0 ${Y.length * W} ${top + H + 17}" preserveAspectRatio="xMidYMid meet">${bars}</svg>`;
            gs.setAttribute('aria-label', 'Citations per year: ' + Y.map(d => `${d.year} ${d.citations}`).join(', '));
        }).catch(() => { /* static figures in the HTML stay */ });

    // ---------- All publications, from data/publications.json (refreshed weekly from ORCID) ----------
    const list = document.getElementById('orcid-list');
    const filters = document.getElementById('orcid-filter');
    if (list) {
        fetch('data/publications.json')
            .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(data => {
                const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
                const works = data.works || [];
                const render = (type) => {
                    const shown = works.filter(w => type === 'All' || (type === 'Other' ? !['Article', 'Preprint'].includes(w.type) : w.type === type));
                    list.innerHTML = shown.map(w => {
                        const title = w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener">${esc(w.title)}</a>` : esc(w.title);
                        return `<li><span class="type-pill">${esc(w.type)}</span><b class="me-2">${w.year || ''}</b>${title}${w.venue ? ` <em class="d-block d-sm-inline ms-sm-1">${esc(w.venue)}</em>` : ''}</li>`;
                    }).join('');
                };
                const count = document.getElementById('orcid-count');
                if (count) count.textContent = works.length;
                filters.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
                    filters.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
                    render(b.dataset.type);
                }));
                render('All');
            })
            .catch(() => { list.innerHTML = '<li>The full list is available on <a href="https://orcid.org/0000-0001-9396-6928" target="_blank" rel="noopener">ORCID</a>.</li>'; });
    }
})();
