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
    const PLACES = [
        { lat: 45.81, lng: 8.61, name: 'Ispra, Italy', what: 'European Commission, Joint Research Centre<br>Scientific Project Officer, 2022 &ndash; present', now: true },
        { lat: 45.44, lng: 12.33, name: 'Venice, Italy', what: 'CMCC, Lead Researcher, 2017 &ndash; 2022<br>Ca&#39; Foscari University: Ph.D. (2017), lecturer 2018 &ndash; 2023' },
        { lat: 51.05, lng: 13.74, name: 'Dresden, Germany', what: 'TU Dresden, Institute for Soil Science and Site Ecology<br>Research team member' },
        { lat: -25.43, lng: -49.27, name: 'Curitiba, Brazil', what: 'Federal University of Paran&aacute;: B.Sc. Environmental Engineering<br>CEHPAR (LACTEC Institutes): research' },
        { lat: -22.91, lng: -43.17, name: 'Rio de Janeiro, Brazil', what: 'Funda&ccedil;&atilde;o Get&uacute;lio Vargas<br>Postgraduate specialisation' },
        { lat: 14.60, lng: 120.98, name: 'The Philippines', what: 'World Bank consultancy<br>High-resolution capital stock spatialisation' },
        { lat: 17.97, lng: -76.79, name: 'Jamaica', what: 'World Bank consultancy<br>High-resolution capital stock spatialisation' },
        { lat: 34.02, lng: -6.84, name: 'Morocco', what: 'World Bank consultancy<br>High-resolution capital stock spatialisation' },
        { lat: 36.60, lng: -119.60, name: 'California, USA', what: 'ClimateAI consultancy<br>Deep learning for crop chilling requirements' }
    ];

    const globeEl = document.getElementById('globe-viz');
    const wideScreen = window.matchMedia('(min-width: 768px)').matches;   // phones skip the ~2 MB globe
    if (globeEl && wideScreen && typeof Globe === 'function') {
        const IMG = 'img/globe/';
        const world = new Globe(globeEl)
            .globeImageUrl(IMG + 'earth-blue-marble.jpg')
            .bumpImageUrl(IMG + 'earth-topology.png')
            .backgroundImageUrl(IMG + 'night-sky.png')
            .pointsData(PLACES)
            .pointLat('lat').pointLng('lng')
            .pointAltitude(d => d.now ? 0.07 : 0.035)
            .pointRadius(0.55)
            .pointColor(d => d.now ? '#06b6d4' : '#fbbf24')
            .pointsMerge(false)
            .pointLabel(d => `<div class="globe-tip"><b>${d.name}</b><br>${d.what}</div>`)
            .ringsData(PLACES.filter(d => d.now))
            .ringColor(() => t => `rgba(6, 182, 212, ${1 - t})`)
            .ringMaxRadius(4).ringPropagationSpeed(1.6).ringRepeatPeriod(1400);
        world.controls().autoRotate = !reduceMotion;
        world.controls().autoRotateSpeed = 0.45;
        world.controls().enableZoom = false;              // the wheel scrolls the page
        world.pointOfView({ lat: 20, lng: 5, altitude: 2.4 });
        world.onPointHover(p => { world.controls().autoRotate = !p && !reduceMotion; });
        const resize = () => world.width(globeEl.clientWidth).height(globeEl.clientHeight);
        window.addEventListener('resize', resize);
        resize();
    } else {
        const hint = document.querySelector('.globe-hint');
        if (hint) hint.remove();
    }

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
