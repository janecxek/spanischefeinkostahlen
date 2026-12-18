/* Spanische Feinkost · Selección Gourmet – page logic (production)
   Content (menu, prices, hours, season offer, rating) is rendered at build time from content/site.json.
   Each language has its own URL (/ and /en/). The DE/EN switch swaps the texts in place from the other
   language's page (no reload, the animations keep running) and updates the URL with history.pushState. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ================= data from the build ================= */
  let DATA = { hours: { weekly: {}, special: [] }, seasonUntil: '' };
  try { DATA = JSON.parse($('#sf-data').textContent); } catch (e) { /* keep defaults */ }
  const UI = {
    de: { open: 'Menü öffnen', close: 'Menü schließen', long: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], short: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], today: 'heute', closed: 'geschlossen',
      openUntil: t => `Geöffnet bis ${t}`, openToday: t => `Heute geöffnet bis ${t}`, opensToday: t => `Öffnet heute um ${t}`, closedNext: (d, t) => `Geschlossen – öffnet ${d} ${t}` },
    en: { open: 'Open menu', close: 'Close menu', long: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], short: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], today: 'today', closed: 'closed',
      openUntil: t => `Open until ${t}`, openToday: t => `Open today until ${t}`, opensToday: t => `Opens today at ${t}`, closedNext: (d, t) => `Closed – opens ${d} ${t}` }
  };
  let lang = html.lang === 'en' ? 'en' : 'de';

  /* ================= storage ================= */
  const store = {
    get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* sandboxed */ } }
  };

  /* ================= opening hours (Europe/Berlin) ================= */
  const WEEK = DATA.hours.weekly;
  const pad2 = n => String(n).padStart(2, '0');
  const hm = m => pad2(Math.floor((m % 1440) / 60)) + ':' + pad2(m % 60);
  function slotsFor(y, mo, d, dow) {
    const md = pad2(mo) + '-' + pad2(d), ymd = y + '-' + md;
    for (const s of DATA.hours.special) if (s.dates.includes(ymd) || s.dates.includes(md)) return s.slots;
    return WEEK[dow] || [];
  }
  function berlinNow() {
    try {
      const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
      const g = t => +p.find(x => x.type === t).value;
      return { y: g('year'), mo: g('month'), d: g('day'), mins: (g('hour') % 24) * 60 + g('minute') };
    } catch (e) { const n = new Date(); return { y: n.getFullYear(), mo: n.getMonth() + 1, d: n.getDate(), mins: n.getHours() * 60 + n.getMinutes() }; }
  }
  const dayAt = (now, k) => { const t = new Date(Date.UTC(now.y, now.mo - 1, now.d) + k * 864e5); return { y: t.getUTCFullYear(), mo: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay() }; };
  function status() {
    const now = berlinNow(), D = UI[lang], yd = dayAt(now, -1), td = dayAt(now, 0);
    for (const [, c] of slotsFor(yd.y, yd.mo, yd.d, yd.dow)) if (c > 1440 && now.mins < c - 1440) return { open: true, text: D.openUntil(hm(c)) };
    const ts = slotsFor(td.y, td.mo, td.d, td.dow);
    for (const [o, c] of ts) if (now.mins >= o && now.mins < c) return { open: true, text: D.openToday(hm(c)) };
    for (const [o] of ts) if (o > now.mins) return { open: false, text: D.opensToday(hm(o)) };
    for (let k = 1; k <= 8; k++) { const d = dayAt(now, k), s = slotsFor(d.y, d.mo, d.d, d.dow); if (s.length) return { open: false, text: D.closedNext(D.short[d.dow], hm(s[0][0])) }; }
    return { open: false, text: '' };
  }
  function renderHours() {
    const st = status();
    $$('[data-open-badge]').forEach(b => { b.classList.toggle('is-open', st.open); b.querySelector('span').textContent = st.text; });
    const tbl = $('[data-hours]'); if (!tbl) return;
    const dow = dayAt(berlinNow(), 0).dow, D = UI[lang];
    tbl.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => {
      const sl = WEEK[i] || [];
      const t = sl.length ? sl.map(([o, c]) => `<span class="nw">${hm(o)}–${hm(c)}</span>`).join('<i class="sep"> · </i>') : D.closed;
      return `<tr${i === dow ? ' class="is-today"' : ''}><td>${D.long[i]}${i === dow ? `<span class="today">${D.today}</span>` : ''}</td><td>${t}</td></tr>`;
    }).join('');
  }
  const fmtPrice = v => { const s = v.toFixed(Number.isInteger(v) ? 0 : 2); return lang === 'en' ? '€' + s : s.replace('.', ',') + '\u00a0€'; };

  /* ================= season offer: hide after its end date, even without a new build ================= */
  if (DATA.seasonUntil) {
    const n = berlinNow(), today = n.y + '-' + pad2(n.mo) + '-' + pad2(n.d);
    if (today >= DATA.seasonUntil) { const s = $('#strip'); if (s) s.remove(); const b = $('#silvester'); if (b) b.remove(); }
  }

  /* ================= language: own URL per language, texts swapped in place ================= */
  const docs = {};             // lang -> snapshot of all translatable strings
  const snapshot = root => ({
    title: (root.querySelector('title') || {}).textContent,
    desc: (root.querySelector('meta[name="description"]') || {}).content,
    texts: $$('[data-i18n]', root).map(el => [el.dataset.i18n, el.innerHTML]),
    attrs: $$('[data-i18n-attr]', root).map(el => el.dataset.i18nAttr.split(';').map(p => p.split(':')[0].trim()).map(a => [a, el.getAttribute(a)]))
  });
  function loadLang(l) {
    if (docs[l]) return Promise.resolve(docs[l]);
    const a = $(`.lang a[data-lang="${l}"]`);
    return fetch(a.getAttribute('href'), { credentials: 'same-origin' })
      .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(t => { const d = new DOMParser().parseFromString(t, 'text/html'); const s = snapshot(d); if (s.texts.length !== $$('[data-i18n]').length) throw new Error('structure'); return (docs[l] = s); });
  }
  function applyDoc(l, s) {
    const els = $$('[data-i18n]'), aels = $$('[data-i18n-attr]');
    s.texts.forEach(([key, v], i) => { const el = els[i]; if (el && el.dataset.i18n === key) el.innerHTML = v; });
    s.attrs.forEach((pairs, i) => { const el = aels[i]; if (el) pairs.forEach(([a, v]) => { if (v !== null) el.setAttribute(a, v); }); });
    if (s.title) document.title = s.title;
    const md = $('meta[name="description"]'); if (md && s.desc) md.content = s.desc;
    applyLang(l);
  }
  function applyLang(l) {
    lang = l;
    html.lang = l;
    $$('[data-price]').forEach(el => { el.textContent = fmtPrice(parseFloat(el.dataset.price)); });
    $$('.lang a').forEach(a => { if (a.dataset.lang === l) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    renderHours();
    setMenuLabel();
    if (typeof setCtaW === 'function') setCtaW();
  }
  function switchLang(l, push) {
    if (l === lang) return Promise.resolve();
    if (!docs[lang]) docs[lang] = snapshot(document);
    return loadLang(l).then(s => {
      applyDoc(l, s);
      if (push) { const a = $(`.lang a[data-lang="${l}"]`); history.pushState({ lang: l }, '', a.getAttribute('href') + location.hash); }
    });
  }
  $$('.lang a').forEach(a => {
    const warm = () => { loadLang(a.dataset.lang).catch(() => {}); };
    a.addEventListener('pointerenter', warm, { once: true });
    a.addEventListener('focus', warm, { once: true });
    a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      const l = a.dataset.lang; if (l === lang) return;
      switchLang(l, true).catch(() => { location.href = a.href; });
    });
  });
  addEventListener('popstate', () => {
    const l = /^\/en(\/|$)/.test(location.pathname) ? 'en' : 'de';
    if (l !== lang) switchLang(l, false).catch(() => location.reload());
  });

  /* ================= Lenis ================= */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new window.Lenis({ duration: 1.15, easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const id = a.getAttribute('href'); if (id.length < 2) return;
    const t = document.querySelector(id); if (!t) return;
    e.preventDefault();
    if (menuOpen) setMenu(false);
    if (lenis) lenis.scrollTo(t, { offset: id === '#top' ? 0 : -70 }); else t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    // keyboard users: move focus to the target section (skip link, nav links)
    if (id === '#main' || e.detail === 0) { if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1'); t.focus({ preventScroll: true }); }
  });

  /* ================= top strip + nav ================= */
  const nav = $('#nav'), hero = $('.hero');
  const strip = () => $('#strip');
  let stripClosed = html.classList.contains('strip-closed');
  const stripX = $('.strip-x');
  if (stripX) stripX.addEventListener('click', () => { stripClosed = true; store.set('sf-strip', 'closed'); tickChrome(); const b = $('.brand'); if (b && document.activeElement === stripX) b.focus(); });
  function tickChrome() {
    const y = scrollY;
    const showStrip = !!strip() && !stripClosed && y < 60 && !menuOpen;
    html.classList.toggle('strip-show', showStrip);
    if (strip()) strip().inert = !showStrip;
    nav.classList.toggle('is-solid', y > hero.offsetHeight * 0.55 || menuOpen);
    const barOn = y > hero.offsetHeight * 0.6 && y + innerHeight * 0.5 < $('#besuch').offsetTop && !menuOpen;
    mbar.classList.toggle('is-on', barOn);
    mbar.setAttribute('aria-hidden', String(!barOn));
    $$('a', mbar).forEach(a => a.tabIndex = barOn ? 0 : -1);
    const cta = $('.nav-cta'); if (cta) { const on = nav.classList.contains('is-solid') && getComputedStyle(cta).display !== 'none'; cta.tabIndex = on ? 0 : -1; cta.setAttribute('aria-hidden', String(!on)); }
  }

  const setCtaW = () => { const c = $('.nav-cta'); if (c) nav.style.setProperty('--ctaw', (c.offsetWidth + 30) + 'px'); };
  /* ================= mobile menu ================= */
  const burger = $('.burger'), menu = $('#menu'), mbar = $('.mbar');
  let menuOpen = false;
  function setMenuLabel() { if (burger) burger.setAttribute('aria-label', menuOpen ? UI[lang].close : UI[lang].open); }
  function setMenu(open) {
    menuOpen = open;
    html.classList.toggle('menu-open', open);
    burger.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-hidden', String(!open));
    // everything behind the open menu is out of reach for keyboard and screen readers
    ['#main', '#footer', '.mbar', '#strip', '.skip'].forEach(s => { const el = $(s); if (el) el.inert = open; });
    $$('.nav-links, .nav-cta, .brand').forEach(el => { el.inert = open; });
    setMenuLabel();
    if (lenis) open ? lenis.stop() : lenis.start();
    html.style.overflow = open && !lenis ? 'hidden' : '';
    tickChrome();
  }
  burger.addEventListener('click', () => setMenu(!menuOpen));
  addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) { setMenu(false); burger.focus(); } });
  addEventListener('resize', () => { if (menuOpen && innerWidth > 960) setMenu(false); });

  /* ================= menu slice photos: fetched when the menu comes near, not with the first screen ================= */
  const deferred = $$('img[data-srcset]');
  const loadImg = img => { img.srcset = img.dataset.srcset; img.src = img.dataset.src; img.removeAttribute('data-srcset'); };
  if ('IntersectionObserver' in window) {
    const dio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { loadImg(e.target); dio.unobserve(e.target); } }), { rootMargin: '700px 0px' });
    deferred.forEach(img => dio.observe(img));
  } else deferred.forEach(loadImg);

  /* ================= line-art drawings: load each mask image only when its section comes near ================= */
  const sketches = $$('.sketch');
  if ('IntersectionObserver' in window) {
    const sio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('sk-on'); sio.unobserve(e.target); } }), { rootMargin: '600px 0px' });
    sketches.forEach(s => sio.observe(s));
  } else sketches.forEach(s => s.classList.add('sk-on'));

  /* ================= warm lights on the real light sources ================= */
  // x, y: position in the image (0–1); s: diameter as a share of the rendered image width; b: chandelier bloom
  const LIGHTS = {
    'hero-wide': [
      { x: .552, y: .15, s: .30, b: 1 }, { x: .518, y: .04, s: .045 }, { x: .578, y: .066, s: .045 },
      { x: .122, y: .735, s: .065 }, { x: .066, y: .647, s: .055 }, { x: .20, y: .53, s: .05 }, { x: .415, y: .61, s: .07 },
      { x: .862, y: .667, s: .05 }, { x: .95, y: .745, s: .065 }, { x: .957, y: .413, s: .085 }, { x: .86, y: .487, s: .06 }
    ],
    'hero': [
      { x: .68, y: .15, s: .8, b: 1 }, { x: .59, y: .04, s: .1 }, { x: .76, y: .066, s: .1 }, { x: .34, y: .572, s: .16 }, { x: .388, y: .576, s: .13 }
    ],
    'stier-wide': [
      { x: .53, y: .14, s: .28, b: 1 }, { x: .0375, y: .278, s: .06 }, { x: .18, y: .381, s: .05 }, { x: .251, y: .431, s: .04 },
      { x: .843, y: .395, s: .06 }, { x: .983, y: .445, s: .05 }, { x: .026, y: .59, s: .045 }, { x: .113, y: .629, s: .04 },
      { x: .802, y: .661, s: .045 }, { x: .95, y: .626, s: .04 }, { x: .408, y: .686, s: .05 }
    ],
    'stier': [ { x: .60, y: .15, s: .75, b: 1 }, { x: .19, y: .648, s: .16 } ],
    'tapas-wide': [ { x: .234, y: .53, s: .07 }, { x: .234, y: .585, s: .2 } ],
    // phones: public/img/tapas.webp is the visible 948 px strip of tapas-wide (x from 319 px), same two candles
    'tapas': [ { x: .2559, y: .53, s: .1772 }, { x: .2559, y: .585, s: .5063 } ],
    'kerzen-wide': [
      { x: .53, y: .17, s: .3, b: 1 }, { x: .466, y: .178, s: .03 }, { x: .49, y: .117, s: .03 }, { x: .554, y: .109, s: .03 }, { x: .582, y: .18, s: .03 },
      { x: .025, y: .627, s: .045 }, { x: .157, y: .578, s: .03 }, { x: .319, y: .64, s: .045 }, { x: .387, y: .625, s: .04 },
      { x: .437, y: .59, s: .055 }, { x: .505, y: .59, s: .05 }, { x: .57, y: .59, s: .055 }, { x: .655, y: .62, s: .05 },
      { x: .98, y: .63, s: .055 }, { x: .238, y: .955, s: .13 }, { x: .34, y: .38, s: .035 }, { x: .60, y: .36, s: .035 },
      { x: .035, y: .465, s: .04 }, { x: .139, y: .48, s: .035 }, { x: .932, y: .37, s: .045 }, { x: .849, y: .47, s: .035 }
    ],
    'salon': [
      { x: .65, y: .25, s: .7, b: 1 }, { x: .53, y: .163, s: .06 }, { x: .57, y: .155, s: .06 }, { x: .715, y: .155, s: .06 }, { x: .775, y: .163, s: .06 },
      { x: .43, y: .225, s: .055 }, { x: .455, y: .23, s: .055 }, { x: .50, y: .22, s: .055 }, { x: .87, y: .225, s: .055 }
    ],
    'kerzen': [
      { x: .53, y: .19, s: .7, b: 1 }, { x: .35, y: .18, s: .06 }, { x: .60, y: .11, s: .06 },
      { x: .26, y: .545, s: .08 }, { x: .31, y: .55, s: .07 }, { x: .60, y: .545, s: .07 }, { x: .70, y: .55, s: .08 }, { x: .77, y: .575, s: .09 }, { x: .77, y: .51, s: .07 }
    ]
  };
  const lits = $$('.lit[data-lights]');
  function lightKey(box) { const m = box.dataset.m; return m && box.dataset.lightsM && matchMedia(m).matches ? box.dataset.lightsM : box.dataset.lights; }
  function buildLights(box) {
    const inner = $('.lit-in', box), img = $('img', box); if (!inner || !img) return;
    const key = lightKey(box);
    if (box._key !== key) {
      $$('.light', inner).forEach(l => l.remove());
      box._lights = (LIGHTS[key] || []).map((L, i) => {
        const el = document.createElement('span');
        el.className = 'light' + (L.b ? ' bloom' : ' l' + (1 + (i % 3)));
        el.setAttribute('aria-hidden', 'true');
        if (!L.b) { el.style.animationDuration = (3 + Math.random() * 1.5).toFixed(2) + 's'; el.style.animationDelay = (-Math.random() * 4).toFixed(2) + 's'; }
        inner.appendChild(el); return { el, L };
      });
      box._key = key;
    }
    placeLights(box);
  }
  function placeLights(box) {
    const inner = $('.lit-in', box), img = $('img', box);
    if (!box._lights || !img.naturalWidth) return;
    const W = inner.offsetWidth, H = inner.offsetHeight, iw = img.naturalWidth, ih = img.naturalHeight;
    const sc = Math.max(W / iw, H / ih), dw = iw * sc, dh = ih * sc;
    const op = getComputedStyle(img).objectPosition.split(' ').map(v => parseFloat(v) / 100);
    const ox = (W - dw) * (isNaN(op[0]) ? .5 : op[0]), oy = (H - dh) * (isNaN(op[1]) ? .5 : op[1]);
    box._lights.forEach(({ el, L }) => {
      const d = L.s * dw;
      el.style.left = (ox + L.x * dw).toFixed(1) + 'px'; el.style.top = (oy + L.y * dh).toFixed(1) + 'px';
      el.style.width = el.style.height = d.toFixed(1) + 'px';
    });
  }
  lits.forEach(box => { const img = $('img', box); if (img.complete && img.naturalWidth) buildLights(box); img.addEventListener('load', () => { box._key = null; buildLights(box); }); });
  if ('IntersectionObserver' in window) {
    const lio = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('is-off', !e.isIntersecting)), { rootMargin: '80px' });
    lits.forEach(b => lio.observe(b));
  }

  /* ================= hero: image fade + zoom, wordmark letters ================= */
  const heroMedia = $('.hero-media'), heroImg = $('img', heroMedia), wm = $('.wordmark');
  $$('.wm-w', wm).forEach(w => { const t = w.textContent; w.textContent = ''; [...t].forEach(c => { const s = document.createElement('span'); s.className = 'ch'; s.setAttribute('aria-hidden', 'true'); s.textContent = c; w.appendChild(s); }); });
  // (reduced motion: no per-letter delays – with the global .001ms transitions they made the letters lag behind fitWordmark())
  if (!reduce) $$('.ch', wm).forEach((c, i) => { c.style.transitionDelay = (i * 0.04).toFixed(2) + 's'; });
  function fitWordmark() {
    wm.style.fontSize = '100px';
    const words = $$('.wm-w', wm), stacked = getComputedStyle(words[0]).display === 'block';
    const w = stacked ? Math.max(...words.map(x => x.getBoundingClientRect().width)) : words[words.length - 1].getBoundingClientRect().right - words[0].getBoundingClientRect().left;
    const avail = wm.parentElement.clientWidth - parseFloat(getComputedStyle(wm.parentElement).paddingLeft) * 2;
    wm.style.fontSize = Math.max(56, Math.min(innerWidth >= 2200 ? 330 : 230, 100 * avail / w * 0.995)).toFixed(1) + 'px';
  }
  if ('ResizeObserver' in window) { let lastW = 0; new ResizeObserver(() => { const w = Math.round($('.wm-w', wm).getBoundingClientRect().width); if (w !== lastW) { lastW = w; requestAnimationFrame(fitWordmark); } }).observe($('.wm-w', wm)); }
  /* the Das Haus photo rises over the hero edge while scrolling (static overlap with reduced motion) */
  const hausFig = $('.haus-fig');
  function tickRise() { if (reduce || !hausFig) return; const vh = innerHeight, p = clamp(scrollY / (vh * 0.6)); hausFig.style.transform = `translate3d(0,${((1 - p) * 0.1 * vh).toFixed(1)}px,0)`; }
  let heroShown = false;
  function showHero() {
    if (heroShown) return; heroShown = true;
    heroMedia.classList.add('img-in');
    setTimeout(() => { wm.classList.add('go'); setTimeout(() => $$('.ch', wm).forEach(c => c.style.clipPath = 'none'), 2200); }, 300);
  }
  if (heroImg.complete && heroImg.naturalWidth) requestAnimationFrame(showHero); else { heroImg.addEventListener('load', showHero); setTimeout(showHero, 2500); }

  /* ================= one reveal type: headings only ================= */
  if ('IntersectionObserver' in window && !reduce) {
    const rio = new IntersectionObserver(es => {
      const ins = es.filter(e => e.isIntersecting).map(e => e.target);
      ins.forEach((el, i) => { el.style.setProperty('--rd', (i * 0.08).toFixed(2) + 's'); el.classList.add('in'); rio.unobserve(el); });
    }, { threshold: 0.2, rootMargin: '0px 0px -6% 0px' });
    $$('.rv').forEach(el => rio.observe(el));
  } else $$('.rv').forEach(el => el.classList.add('in'));

  /* ================= parallax on the big wide photos ================= */
  const pars = $$('[data-par]');
  const bull = $('.sk-bull');
  function tickBull() { if (reduce || !bull) return; const r = bull.parentElement.getBoundingClientRect(), vh = innerHeight; if (r.bottom < 0 || r.top > vh) return; const k = clamp((vh - r.top) / (vh + r.height)); bull.style.transform = `translate3d(${((0.5 - k) * 3).toFixed(2)}%,0,0)`; }
  function tickPar() {
    tickBull();
    if (reduce) return;
    const vh = innerHeight;
    pars.forEach(el => {
      const box = el.parentElement, r = box.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      const k = clamp((r.top + r.height / 2 - vh / 2) / vh, -1, 1);
      el.style.transform = `translate3d(0,${(-k * parseFloat(el.dataset.par) * r.height).toFixed(1)}px,0)`;
    });
  }

  /* ================= Die Karte: diagonal slices ================= */
  const slices = $$('.slice'), mpanels = $$('.menu-p');
  let sIdx = 0, sTok = 0;
  function setSlice(i, focus) {
    if (focus) slices[i].focus({ preventScroll: true });
    if (i === sIdx) return;
    const prev = mpanels[sIdx], next = mpanels[i], tok = ++sTok; sIdx = i;
    slices.forEach((sl, k) => { const on = k === i; sl.classList.toggle('is-on', on); sl.setAttribute('aria-selected', String(on)); sl.tabIndex = on ? 0 : -1; });
    prev.classList.remove('is-on');
    const swap = () => { if (tok !== sTok) return; mpanels.forEach(p => { if (p !== next) p.hidden = true; }); next.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => { if (tok === sTok) next.classList.add('is-on'); })); };
    reduce ? swap() : setTimeout(swap, 220);
  }
  slices.forEach((sl, k) => {
    sl.addEventListener('click', () => setSlice(k));
    sl.addEventListener('keydown', e => {
      const n = slices.length; let to = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (k + 1) % n;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (k + n - 1) % n;
      if (e.key === 'Home') to = 0; if (e.key === 'End') to = n - 1;
      if (to !== null) { e.preventDefault(); setSlice(to, true); }
    });
  });
  $$('[data-slice]').forEach(a => a.addEventListener('click', () => setSlice(+a.dataset.slice)));

  /* ================= Feiern: festoon string lights (one inline SVG) ================= */
  const festoon = $('.festoon');
  const JIT = [.3, -.45, .1, .55, -.2, .4, -.6, .15, -.35, .5, -.1, .35, -.5, .2, -.3, .45, -.15, .25];
  function buildFestoon() {
    if (!festoon) return;
    const W = festoon.clientWidth, H = festoon.clientHeight; if (!W) return;
    const n = W < 700 ? 10 : 17, y0 = 10, y2 = 18, sag = H - 52;
    const P0 = [-30, y0], P1 = [W * 0.52, y0 + 2 * sag], P2 = [W + 30, y2];
    const at = t => [(1 - t) * (1 - t) * P0[0] + 2 * (1 - t) * t * P1[0] + t * t * P2[0], (1 - t) * (1 - t) * P0[1] + 2 * (1 - t) * t * P1[1] + t * t * P2[1]];
    let bulbs = '';
    for (let i = 0; i < n; i++) {
      const t = 0.03 + 0.94 * (i + 0.5 + JIT[i % JIT.length] * 0.35) / n, [x, y] = at(t);
      const fl = [2, 5, 8, 11, 14].includes(i) ? ` fl fl${i % 3}` : '';
      const tilt = (JIT[(i + 3) % JIT.length] * 8).toFixed(1);
      bulbs += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt})"><circle class="halo${fl}" cx="0" cy="16" r="${W < 700 ? 22 : 30}" fill="url(#fhalo)"/><line x1="0" y1="0" x2="0" y2="7" stroke="#3a2c20" stroke-width="1.4"/><rect x="-2.6" y="6" width="5.2" height="4" rx="1" fill="#4a3b2c"/><ellipse cx="0" cy="16" rx="4.4" ry="6.2" fill="#FFE6B8"/><ellipse cx="-1.2" cy="14" rx="1.4" ry="2.4" fill="#FFF6E2"/></g>`;
    }
    festoon.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" focusable="false"><defs><radialGradient id="fhalo"><stop offset="0" stop-color="#FFC98A" stop-opacity=".7"/><stop offset=".3" stop-color="#FFB46A" stop-opacity=".26"/><stop offset="1" stop-color="#FFA050" stop-opacity="0"/></radialGradient></defs><path d="M${P0[0]} ${P0[1]} Q${P1[0].toFixed(1)} ${P1[1].toFixed(1)} ${P2[0]} ${P2[1]}" fill="none" stroke="#5a4532" stroke-width="1.4"/>${bulbs}</svg>`;
  }

  /* ================= scroll loop ================= */
  let ticking = false;
  addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; tickChrome(); tickPar(); tickRise(); }); }, { passive: true });
  let rT = 0;
  addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { fitWordmark(); lits.forEach(buildLights); buildFestoon(); tickChrome(); tickPar(); }, 80); });

  /* ================= init ================= */
  mpanels.forEach((p, k) => { if (k) p.hidden = true; });
  buildFestoon();
  applyLang(lang);
  fitWordmark();
  tickChrome(); tickPar(); tickRise();
  setInterval(renderHours, 60000);
  const fontsReady = document.fonts && document.fonts.load ? Promise.race([document.fonts.load('400 100px "Ibarra Real Nova"').catch(() => {}), new Promise(r => setTimeout(r, 2000))]) : Promise.resolve();
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => fitWordmark());
  fontsReady.then(() => { fitWordmark(); setCtaW(); html.classList.add('is-ready'); });
  addEventListener('load', () => { fitWordmark(); lits.forEach(buildLights); tickPar(); });
})();
