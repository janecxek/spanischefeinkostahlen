// Spanische Feinkost – static site build (Node 18+, no dependencies).
// Renders / (DE) and /en/ (EN) plus the legal pages from
//   content/site.json  – editable content (menu, prices, hours, season offer, rating, contact)
//   src/i18n.json      – fixed UI texts (DE/EN), taken 1:1 from the approved mockup
//   src/pages, src/partials, src/legal – templates
// and copies public/ to dist/. Usage: node build.mjs   (SITE_URL=https://… optional)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(ROOT, 'dist');
const read = p => readFileSync(join(ROOT, p), 'utf8');
const site = JSON.parse(read('content/site.json'));
const TEXT = JSON.parse(read('src/i18n.json'));
const LANGS = ['de', 'en'];
const B = site.business;

/* ---------------- environment ---------------- */
const env = process.env;
const SITE_URL = (env.SITE_URL || site.site.url || env.URL ||
  (env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL : '') ||
  'http://localhost:8000').replace(/\/+$/, '');
// Netlify: CONTEXT=production|deploy-preview|branch-deploy; Vercel: VERCEL_ENV=production|preview
const IS_PREVIEW = (env.CONTEXT && env.CONTEXT !== 'production') || (env.VERCEL_ENV && env.VERCEL_ENV !== 'production');

/* ---------------- helpers ---------------- */
const fail = msg => { console.error('\u2716 build: ' + msg); process.exit(1); };
const escAttr = s => String(s).replace(/&(?![a-zA-Z]+;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;').replace(/"/g, '&quot;');
const escText = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const L = (v, lang) => (v && typeof v === 'object' && !Array.isArray(v)) ? (v[lang] ?? v.de) : v;
const isLocalized = v => v && typeof v === 'object' && !Array.isArray(v);
const digits = s => String(s).replace(/[^\d+]/g, '');
const fmtPrice = (v, lang) => { const s = v.toFixed(Number.isInteger(v) ? 0 : 2); return lang === 'en' ? '€' + s : s.replace('.', ',') + '\u00a0€'; };
const priceRaw = v => Number.isInteger(v) ? String(v) : v.toFixed(2);
const priceHtml = (v, lang) => `<span data-price="${priceRaw(v)}">${fmtPrice(v, lang)}</span>`;
const NUM = { de: 'de-DE', en: 'en-GB' };
const fmtNum = (v, lang, frac) => new Intl.NumberFormat(NUM[lang], { minimumFractionDigits: frac, maximumFractionDigits: frac }).format(v);
const hash = buf => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const write = (rel, data) => { const p = join(OUT, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };

/* WebP size from the file header (VP8 / VP8L / VP8X), so width/height always match the image */
function webpSize(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') fail(file + ' is not a WebP file');
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (chunk === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  if (chunk === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  fail('unknown WebP chunk in ' + file);
}
const IMG = join(ROOT, 'public/img');
function srcset(name) {
  const file = join(IMG, name + '.webp');
  if (!existsSync(file)) fail(`image public/img/${name}.webp not found`);
  const [w] = webpSize(file);
  const variants = readdirSync(IMG).map(f => f.match(new RegExp('^' + name + '-(\\d+)\\.webp$'))).filter(Boolean)
    .map(m => +m[1]).filter(v => v < w).sort((a, b) => a - b);
  return [...variants.map(v => `/img/${name}-${v}.webp ${v}w`), `/img/${name}.webp ${w}w`].join(', ');
}

/* ---------------- opening hours ---------------- */
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = {
  de: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
};
function parseSlot(s) {
  const m = String(s).match(/^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/);
  if (!m) fail(`opening hours: "${s}" is not "HH:MM-HH:MM"`);
  const o = +m[1] * 60 + +m[2]; let c = +m[3] * 60 + +m[4];
  if (c <= o) c += 1440;
  return [o, c];
}
const hm = m => String(Math.floor((m % 1440) / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const slotHtml = slots => slots.map(([o, c]) => `<span class="nw">${hm(o)}–${hm(c)}</span>`);
const WEEK = Object.fromEntries(DAY_KEYS.map((k, i) => {
  if (!Array.isArray(site.hours.weekly[k])) fail(`hours.weekly.${k} missing`);
  return [i, site.hours.weekly[k].map(parseSlot)];
}));
const SPECIAL = (site.hours.special || []).map(s => {
  (s.dates || []).forEach(d => { if (!/^(\d{4}-)?\d{2}-\d{2}$/.test(d)) fail(`hours.special date "${d}" must be MM-DD or YYYY-MM-DD`); });
  return { ...s, slots: (s.slots || []).map(parseSlot) };
});
function hoursRows(lang) {
  return [1, 2, 3, 4, 5, 6, 0].map(i => {
    const t = WEEK[i].length ? slotHtml(WEEK[i]).join('<i class="sep"> · </i>') : TEXT.hol1v[lang];
    return `<tr><td>${DAY_NAMES[lang][i]}</td><td>${t}</td></tr>`;
  }).join('');
}

/* ---------------- dates (Europe/Berlin) ---------------- */
const berlinToday = (() => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return p; // YYYY-MM-DD
})();
const S = site.season;
const seasonOn = !!S.show && !(S.until && berlinToday >= S.until);
const year = berlinToday.slice(0, 4);
const legalDate = {
  de: new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' }).format(new Date()),
  en: new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' }).format(new Date())
};

/* ---------------- URLs ---------------- */
const PAGES = {
  home: { de: '/', en: '/en/' },
  impressum: { de: '/impressum/', en: '/en/legal-notice/' },
  datenschutz: { de: '/datenschutz/', en: '/en/privacy/' }
};
const abs = p => SITE_URL + p;
const mapsDir = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(B.mapsQuery).replace(/%20/g, '+');
const mapsSearch = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(B.reviewsQuery).replace(/%20/g, '+');
const waHref = (key, lang) => `https://wa.me/${digits(B.whatsapp).replace('+', '')}?text=${encodeURIComponent(L(site.whatsappMessages[key], lang))}`;

/* ---------------- assets (hashed css/js) ---------------- */
const ASSETS = {};
function buildAssets() {
  const css = ['css/fonts.css', 'js/lenis.css', 'css/style.css'].map(f => `/* ${f} */\n` + read('public/' + f)).join('\n');
  const cssName = `css/site.${hash(css)}.css`;
  write(cssName, css); ASSETS['css/site.css'] = '/' + cssName;
  for (const f of ['js/lenis.min.js', 'js/main.js']) {
    const src = read('public/' + f), name = f.replace(/\.js$/, `.${hash(src)}.js`);
    write(name, src); ASSETS[f] = '/' + name;
  }
}

/* ---------------- template engine ---------------- */
// {{key}} → raw HTML from ctx · {{@key}} → escaped for an attribute · {{asset:path}} · {{srcset:image}}
function render(tpl, ctx, where) {
  return tpl.replace(/\{\{(@?)([\w.:\/-]+)\}\}/g, (_, at, key) => {
    let v;
    if (key.startsWith('asset:')) v = ASSETS[key.slice(6)];
    else if (key.startsWith('srcset:')) v = srcset(key.slice(7));
    else v = ctx[key];
    if (v === undefined || v === null) fail(`unknown placeholder {{${at}${key}}} in ${where}`);
    return at ? escAttr(v) : String(v);
  });
}

/* ---------------- blocks from content/site.json ---------------- */
const CATS = site.menu.categories;
const lunchIdx = CATS.findIndex(c => c.id === site.weekly.lunchCategory);
if (lunchIdx < 0) fail(`weekly.lunchCategory "${site.weekly.lunchCategory}" is not a menu category id`);
const lunchMin = Math.min(...CATS[lunchIdx].items.map(i => i.price).filter(p => typeof p === 'number'));

const nameHtml = (v, lang, key, tag = 'b') => isLocalized(v) ? `<${tag} data-i18n="${key}">${L(v, lang)}</${tag}>` : `<${tag}>${v}</${tag}>`;

function menuSlices(lang) {
  return CATS.map((c, i) => {
    const file = join(IMG, c.image + '.webp');
    if (!existsSync(file)) fail(`menu image public/img/${c.image}.webp not found`);
    const [w, h] = webpSize(file), on = i === 0, loc = isLocalized(c.name);
    const vName = loc ? `<span class="sl-v" aria-hidden="true" data-i18n="cat${i}_name">${L(c.name, lang)}</span>` : `<span class="sl-v" aria-hidden="true">${c.name}</span>`;
    return `      <button class="slice${on ? ' is-on' : ''}" role="tab" id="t-${i}" aria-controls="p-${i}" aria-selected="${on}"${on ? '' : ' tabindex="-1"'}>
        <img data-src="/img/${c.image}.webp" data-srcset="${srcset(c.image)}" sizes="(max-width: 760px) 62vw, 720px" alt="" width="${w}" height="${h}"><noscript><img src="/img/${c.image}.webp" srcset="${srcset(c.image)}" sizes="(max-width: 760px) 62vw, 720px" alt="" loading="lazy" width="${w}" height="${h}"></noscript>
        ${vName}
        <span class="sl-h">${nameHtml(c.name, lang, `cat${i}_name`)}<i data-i18n="cat${i}_caption">${L(c.caption, lang)}</i></span>
      </button>`;
  }).join('\n');
}
function menuPanels(lang) {
  return CATS.map((c, i) => {
    const on = i === 0, priced = c.layout === 'priced';
    const items = c.items.map((it, k) => {
      const key = `m${i}_${k}`;
      if (priced) {
        if (typeof it.price !== 'number') fail(`menu "${c.id}" item ${k + 1}: price must be a number`);
        return `          <li>${nameHtml(it.name, lang, key + '_n')}<em class="lead" aria-hidden="true"></em><strong data-price="${priceRaw(it.price)}">${fmtPrice(it.price, lang)}</strong></li>`;
      }
      const desc = it.desc ? (isLocalized(it.desc) ? `<span data-i18n="${key}">${L(it.desc, lang)}</span>` : `<span>${it.desc}</span>`) : '';
      return `          <li>${nameHtml(it.name, lang, key + '_n')}${desc}</li>`;
    }).join('\n');
    const foot = c.footnote ? `\n        <p class="menu-foot" data-i18n="cat${i}_foot">${L(c.footnote, lang)}</p>` : '';
    return `      <div class="menu-p${on ? ' is-on' : ''}" role="tabpanel" id="p-${i}" aria-labelledby="t-${i}" tabindex="0"${on ? '' : ' hidden'}>
        <ul class="dishes${priced ? ' priced' : ''}">
${items}
        </ul>${foot}
      </div>`;
  }).join('\n');
}
function seasonHolidays(lang) {
  const rows = SPECIAL.filter(s => s.label).map((s, i) => {
    const dd = s.slots.length ? `<dd>${slotHtml(s.slots).join(' · ')}</dd>` : `<dd data-i18n="hol1v">${TEXT.hol1v[lang]}</dd>`;
    return `        <div><dt data-i18n="hol${i}">${L(s.label, lang)}</dt>${dd}</div>`;
  });
  return rows.length ? `      <dl class="hol">\n${rows.join('\n')}\n      </dl>` : '';
}

/* ---------------- structured data ---------------- */
function jsonLd(lang) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': abs('/#restaurant'),
    name: B.name,
    alternateName: `${B.name} · ${B.tagline}`,
    url: abs(PAGES.home[lang]),
    image: [abs('/img/og-image.jpg')],
    logo: abs('/img/logo.png'),
    telephone: B.phoneIntl,
    address: { '@type': 'PostalAddress', streetAddress: B.street, postalCode: B.zip, addressLocality: B.city, addressCountry: B.country },
    servesCuisine: ['Spanish', 'Tapas'],
    acceptsReservations: true,
    hasMap: mapsSearch,
    sameAs: [B.instagram]
  };
  if (site.hours.confirmed) {
    const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    data.openingHoursSpecification = [];
    for (let i = 0; i < 7; i++) for (const [o, c] of WEEK[i])
      data.openingHoursSpecification.push({ '@type': 'OpeningHoursSpecification', dayOfWeek: 'https://schema.org/' + NAMES[i], opens: hm(o), closes: hm(c) });
  }
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/* ---------------- page context ---------------- */
const BOOT = "document.documentElement.classList.add('js');try{if(localStorage.getItem('sf-strip')==='closed')document.documentElement.classList.add('strip-closed')}catch(e){}setTimeout(function(){document.documentElement.classList.add('is-ready')},2500);";
const BOOT_HASH = "'sha256-" + createHash('sha256').update(BOOT).digest('base64') + "'";

function langLinks(page, lang, long) {
  return LANGS.map(l => `<a href="${PAGES[page][l]}" hreflang="${l}" lang="${l}" data-lang="${l}"${l === lang ? ' aria-current="true"' : ''}>${long ? (l === 'de' ? 'Deutsch' : 'English') : l.toUpperCase()}</a>`).join('<span aria-hidden="true">|</span>');
}
function baseCtx(lang, page) {
  const ctx = {};
  for (const [k, v] of Object.entries(TEXT)) ctx[k] = v[lang] ?? v.de;
  Object.assign(ctx, {
    lang, year,
    street: B.street, zip: B.zip, city: B.city,
    phone: B.phone, phone_intl: B.phoneIntl, tel: 'tel:' + digits(B.phoneIntl),
    mobile: B.mobile, mobile_tel: 'tel:' + digits(B.mobileIntl),
    instagram: B.instagram,
    route_url: escAttr(mapsDir), reviews_url: escAttr(mapsSearch),
    impressum_href: PAGES.impressum[lang], datenschutz_href: PAGES.datenschutz[lang],
    home_href: PAGES.home[lang],
    canonical: abs(PAGES[page][lang]), url_de: abs(PAGES[page].de), url_en: abs(PAGES[page].en),
    og_locale: lang === 'de' ? 'de_DE' : 'en_GB', og_locale_alt: lang === 'de' ? 'en_GB' : 'de_DE',
    og_image: abs(`/img/${lang === 'en' ? 'og-image-en' : 'og-image'}.jpg?v=${hash(readFileSync(join(ROOT, 'public/img', lang === 'en' ? 'og-image-en.jpg' : 'og-image.jpg')))}`),
    robots_meta: IS_PREVIEW ? '<meta name="robots" content="noindex">\n' : '',
    lang_links_short: langLinks(page, lang, false), lang_links_long: langLinks(page, lang, true),
    legal_date_de: legalDate.de, legal_date_en: legalDate.en,
    jsonld: ''
  });
  ctx.footer = render(read('src/partials/footer.html'), ctx, 'footer.html');
  return ctx;
}
function homeCtx(lang) {
  const ctx = baseCtx(lang, 'home');
  const W = site.weekly, R = site.rating;
  Object.assign(ctx, {
    jsonld: jsonLd(lang),
    boot_script: BOOT,
    menu_note: L(site.menu.note, lang),
    menu_slices: menuSlices(lang), menu_panels: menuPanels(lang),
    lunch_slice: lunchIdx,
    wk1_d: L(W.prawns.day, lang), wk1_t: L(W.prawns.title, lang), wk1_p: L(W.prawns.text, lang),
    wk1_price: fmtPrice(W.prawns.price, lang), wk1_price_raw: priceRaw(W.prawns.price),
    wk2_d: L(W.lunch.day, lang), wk2_t: L(W.lunch.title, lang), wk2_p: L(W.lunch.text, lang),
    wk2_price: fmtPrice(lunchMin, lang), wk2_price_raw: priceRaw(lunchMin),
    wk3_d: L(W.candle.day, lang), wk3_t: L(W.candle.title, lang),
    sizes_wk: '(max-width: 560px) 100vw, (max-width: 960px) 520px, 31vw',
    wa_table_href: waHref('table', lang), wa_party_href: waHref('party', lang),
    proof: TEXT.proof[lang].replace('{value}', fmtNum(R.value, lang, 1)).replace('{count}', fmtNum(R.count, lang, 0)),
    hours_rows: hoursRows(lang), hours_note: L(site.hours.note, lang),
    mobile_l: TEXT.mobile_l[lang],
    runtime_data: JSON.stringify({
      hours: { weekly: WEEK, special: SPECIAL.map(s => ({ dates: s.dates, slots: s.slots })) },
      seasonUntil: seasonOn ? (S.until || '') : ''
    }).replace(/</g, '\\u003c')
  });
  if (seasonOn) {
    Object.assign(ctx, {
      season_strip: L(S.strip, lang).replace('{price}', priceHtml(S.price, lang)),
      season_title: L(S.title, lang), season_text: L(S.text, lang), season_gift: L(S.gift, lang),
      season_price: fmtPrice(S.price, lang), season_price_raw: priceRaw(S.price),
      season_holidays: seasonHolidays(lang)
    });
    ctx.strip_block = render(read('src/partials/strip.html'), ctx, 'strip.html');
    ctx.season_block = render(read('src/partials/season.html'), ctx, 'season.html');
  } else { ctx.strip_block = ''; ctx.season_block = ''; }
  ctx.head = render(read('src/partials/head.html'), ctx, 'head.html');
  return ctx;
}
function legalCtx(lang, page) {
  const ctx = baseCtx(lang, page);
  const title = page === 'impressum' ? TEXT.impressum[lang] : (lang === 'de' ? 'Datenschutzerklärung' : 'Privacy policy');
  ctx.meta_title = `${title} · Spanische Feinkost · Selección Gourmet, Ahlen`;
  ctx.meta_desc = page === 'impressum'
    ? (lang === 'de' ? 'Impressum der Spanischen Feinkost, Freiheit 2, 59227 Ahlen.' : 'Legal notice of Spanische Feinkost, Freiheit 2, 59227 Ahlen.')
    : (lang === 'de' ? 'Datenschutzerklärung der Spanischen Feinkost, Freiheit 2, 59227 Ahlen.' : 'Privacy policy of Spanische Feinkost, Freiheit 2, 59227 Ahlen.');
  ctx.head = render(read('src/partials/head.html'), ctx, 'head.html');
  ctx.legal_body = render(read(`src/legal/${page}.${lang}.html`), ctx, `${page}.${lang}.html`);
  return ctx;
}

/* ---------------- write site ---------------- */
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(ROOT, 'public'), OUT, { recursive: true, filter: src => !/[\\/]public[\\/](css|js)[\\/]/.test(src) });
buildAssets();

const outPath = p => (p === '/' ? '' : p.slice(1)) + 'index.html';
for (const lang of LANGS) {
  write(outPath(PAGES.home[lang]), render(read('src/pages/home.html'), homeCtx(lang), `home (${lang})`));
  for (const page of ['impressum', 'datenschutz'])
    write(outPath(PAGES[page][lang]), render(read('src/pages/legal.html'), legalCtx(lang, page), `${page} (${lang})`));
}

/* 404 (bilingual, uses the legal page layout) */
{
  const ctx = baseCtx('de', 'home');
  ctx.meta_title = 'Seite nicht gefunden · Spanische Feinkost'; ctx.meta_desc = TEXT.meta_desc.de;
  ctx.robots_meta = '<meta name="robots" content="noindex">\n';
  ctx.head = render(read('src/partials/head.html'), ctx, '404 head');
  ctx.legal_body = `<h1 class="h2">Seite nicht gefunden</h1>\n<p class="legal-lead"><a class="ulink" href="/">Zur Startseite</a></p>\n<p class="legal-lead" lang="en">Page not found. <a class="ulink" href="/en/">Go to the English homepage</a></p>`;
  write('404.html', render(read('src/pages/legal.html'), ctx, '404'));
}

/* sitemap, robots, manifest */
const today = berlinToday;
const urls = Object.values(PAGES).map(p => `  <url>\n    <loc>${abs(p.de)}</loc>\n    <lastmod>${today}</lastmod>\n${LANGS.map(l => `    <xhtml:link rel="alternate" hreflang="${l}" href="${abs(p[l])}"/>`).join('\n')}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(p.de)}"/>\n  </url>\n  <url>\n    <loc>${abs(p.en)}</loc>\n    <lastmod>${today}</lastmod>\n${LANGS.map(l => `    <xhtml:link rel="alternate" hreflang="${l}" href="${abs(p[l])}"/>`).join('\n')}\n    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(p.de)}"/>\n  </url>`).join('\n');
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`);
write('robots.txt', IS_PREVIEW ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${abs('/sitemap.xml')}\n`);
write('site.webmanifest', JSON.stringify({
  name: `${B.name} · ${B.tagline}`, short_name: B.name, lang: 'de', start_url: '/', display: 'browser',
  background_color: '#120D09', theme_color: '#120D09',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
  ]
}, null, 2));

/* security + cache headers (Netlify: _headers; Vercel: vercel.json must carry the same CSP) */
const CSP = `default-src 'self'; script-src 'self' ${BOOT_HASH}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests`;
write('_headers', `/*
  Content-Security-Policy: ${CSP}
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  X-Frame-Options: DENY
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/css/*
  Cache-Control: public, max-age=31536000, immutable
/js/*
  Cache-Control: public, max-age=31536000, immutable
/img/*
  Cache-Control: public, max-age=604800
`);
write('_redirects', '/  lang=en  /en/  301!\n/  lang=de  /  301!\n');
const vercel = JSON.parse(read('vercel.json'));
const vCsp = vercel.headers?.find(h => h.source === '/(.*)')?.headers.find(h => h.key === 'Content-Security-Policy')?.value;
if (vCsp !== CSP) fail('vercel.json Content-Security-Policy is out of date. Set it to:\n' + CSP);

/* final check: no unresolved placeholders anywhere */
for (const f of ['index.html', 'en/index.html', 'impressum/index.html', 'datenschutz/index.html', 'en/legal-notice/index.html', 'en/privacy/index.html', '404.html']) {
  const html = readFileSync(join(OUT, f), 'utf8');
  if (/\{\{|\}\}/.test(html)) fail(`unresolved {{…}} in ${f}`);
}
console.log(`\u2714 built dist/ for ${SITE_URL}${IS_PREVIEW ? ' (preview: noindex)' : ''} · season block ${seasonOn ? 'on' : 'off'} · hours ${site.hours.confirmed ? 'confirmed' : 'unconfirmed (not in JSON-LD)'}`);
