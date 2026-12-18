/* End-to-end checks for the built site (dist/). Run: npm test
   Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium, or a global install). */
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  try { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); } catch (e2) {
    console.error('Playwright not found. Install it with: npm i -D playwright && npx playwright install chromium'); process.exit(2);
  }
}

const DIST = path.join(__dirname, '..', 'dist');
const SITE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'site.json'), 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(DIST, p);
  if (!f.startsWith(DIST)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404, { 'Content-Type': TYPES['.html'] }); return res.end(fs.readFileSync(path.join(DIST, '404.html'))); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

const results = [];
async function test(name, fn) {
  try { await fn(); results.push(['ok', name]); console.log('  \u2714 ' + name); }
  catch (e) { results.push(['FAIL', name, e]); console.log('  \u2716 ' + name + '\n      ' + String(e.message).split('\n').join('\n      ')); }
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  // Friday 18 Dec 2026, 15:00 in Ahlen
  const FRI_15 = new Date('2026-12-18T14:00:00Z');
  async function open(url, { width = 1440, height = 900, reduce = false, time = FRI_15, ctxOpts = {} } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: reduce ? 'reduce' : 'no-preference', ...ctxOpts });
    const page = await ctx.newPage();
    if (time) await page.clock.setFixedTime(time);
    const external = [], errors = [];
    page.on('request', r => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && u.host !== new URL(BASE).host) external.push(r.url()); });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(BASE + url, { waitUntil: 'networkidle' });
    return { ctx, page, external, errors };
  }
  const PAGES = ['/', '/en/', '/impressum/', '/datenschutz/', '/en/legal-notice/', '/en/privacy/'];
  const telMain = 'tel:' + SITE.business.phoneIntl.replace(/[^\d+]/g, '');
  const telMobile = 'tel:' + SITE.business.mobileIntl.replace(/[^\d+]/g, '');
  const waNumber = SITE.business.whatsapp.replace(/[^\d]/g, '');

  console.log('Pages, privacy, layout');
  for (const url of PAGES) {
    await test(`${url}: no external requests, no JS errors, no horizontal scroll at 1440/1024/390/320`, async () => {
      for (const width of [1440, 1024, 390, 320]) {
        const { ctx, page, external, errors } = await open(url, { width, height: width < 500 ? 844 : 900 });
        // scroll through the whole page so lazy images, masks and reveals all load
        const H = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < H; y += 600) { await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(30); }
        await page.waitForLoadState('networkidle');
        const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert.equal(sw, iw, `horizontal scroll at ${width}px: scrollWidth ${sw}`);
        assert.deepEqual(external, [], `external requests at ${width}px`);
        assert.deepEqual(errors, [], `JS errors at ${width}px`);
        await ctx.close();
      }
    });
  }

  console.log('SEO');
  await test('title, description, canonical, hreflang, OG and JSON-LD per language', async () => {
    for (const [url, lang] of [['/', 'de'], ['/en/', 'en']]) {
      const { ctx, page } = await open(url);
      const m = await page.evaluate(() => ({
        lang: document.documentElement.lang, title: document.title,
        desc: document.querySelector('meta[name=description]').content,
        canonical: document.querySelector('link[rel=canonical]').href,
        alts: [...document.querySelectorAll('link[rel=alternate]')].map(l => l.hreflang + ' ' + new URL(l.href).pathname),
        og: document.querySelector('meta[property="og:image"]').content,
        ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)
      }));
      assert.equal(m.lang, lang);
      assert.ok(m.title.length > 20 && m.desc.length > 50);
      assert.equal(new URL(m.canonical).pathname, url);
      assert.deepEqual(m.alts, ['de /', 'en /en/', 'x-default /']);
      assert.match(m.og, lang === "en" ? /\/img\/og-image-en\.jpg\?v=\w+$/ : /\/img\/og-image\.jpg\?v=\w+$/);
      assert.equal(m.ld['@type'], 'Restaurant');
      assert.equal(m.ld.telephone, '+49 2382 7729007');
      assert.deepEqual(m.ld.address, { '@type': 'PostalAddress', streetAddress: 'Freiheit 2', postalCode: '59227', addressLocality: 'Ahlen', addressCountry: 'DE' });
      assert.deepEqual(m.ld.servesCuisine, ['Spanish', 'Tapas']);
      assert.equal('openingHoursSpecification' in m.ld, !!SITE.hours.confirmed, 'opening hours only once confirmed');
      await ctx.close();
    }
    for (const f of ['sitemap.xml', 'robots.txt', 'site.webmanifest', 'favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'img/og-image.jpg'])
      assert.ok(fs.existsSync(path.join(DIST, f)), f + ' missing');
    const sm = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
    for (const p of PAGES) assert.ok(sm.includes(p === '/' ? '/</loc>' : p + '</loc>'), 'sitemap lacks ' + p);
  });

  console.log('Buttons and links');
  await test('phone links all call the restaurant (or the listed mobile number)', async () => {
    for (const url of ['/', '/en/']) {
      const { ctx, page } = await open(url);
      const tels = await page.$$eval('a[href^="tel:"]', as => as.map(a => a.getAttribute('href')));
      assert.ok(tels.length >= 10, 'expected many phone links, got ' + tels.length);
      for (const t of tels) assert.ok(t === telMain || t === telMobile, 'unexpected ' + t);
      assert.equal(tels.filter(t => t === telMobile).length, 1);
      await ctx.close();
    }
  });
  await test('WhatsApp links carry the prefilled DE / EN message, open in a new tab', async () => {
    for (const [url, lang] of [['/', 'de'], ['/en/', 'en']]) {
      const { ctx, page } = await open(url);
      const was = await page.$$eval('a[href*="wa.me"]', as => as.map(a => ({ href: a.href, target: a.target, rel: a.rel })));
      assert.equal(was.length, 2);
      const msgs = was.map(w => { const u = new URL(w.href); assert.equal(u.hostname, 'wa.me'); assert.equal(u.pathname, '/' + waNumber); assert.equal(w.target, '_blank'); assert.match(w.rel, /noopener/); return u.searchParams.get('text'); });
      assert.deepEqual(msgs, [SITE.whatsappMessages.table[lang], SITE.whatsappMessages.party[lang]]);
      await ctx.close();
    }
  });
  await test('route links open Google Maps directions to Freiheit 2, 59227 Ahlen in a new tab', async () => {
    const { ctx, page } = await open('/');
    const routes = await page.$$eval('a[href*="google.com/maps/dir"]', as => as.map(a => ({ href: a.href, target: a.target, rel: a.rel })));
    assert.equal(routes.length, 3);
    for (const r of routes) { const u = new URL(r.href); assert.equal(u.searchParams.get('destination'), 'Spanische Feinkost Freiheit 2 59227 Ahlen'); assert.equal(r.target, '_blank'); assert.match(r.rel, /noopener/); }
    const ig = await page.$eval('a[href*="instagram.com"]', a => a.href);
    assert.equal(ig, SITE.business.instagram);
    await ctx.close();
  });
  await test('footer links reach Impressum and Datenschutz in both languages, legal pages link to each other', async () => {
    for (const [url, imp, ds] of [['/', '/impressum/', '/datenschutz/'], ['/en/', '/en/legal-notice/', '/en/privacy/']]) {
      const { ctx, page } = await open(url);
      const links = await page.$$eval('.foot-legal a', as => as.map(a => new URL(a.href).pathname));
      assert.deepEqual(links, [imp, ds]);
      for (const l of links) {
        const r = await page.request.get(BASE + l); assert.equal(r.status(), 200);
        const body = await r.text(); assert.match(body, /class="ph"/, l + ' should show marked placeholders');
      }
      await ctx.close();
    }
    const { ctx, page } = await open('/impressum/');
    await page.click('.nav-in .lang a[data-lang="en"]');
    await page.waitForURL('**/en/legal-notice/');
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en');
    await ctx.close();
  });

  console.log('Language switch');
  await test('DE → EN swaps every text in place, URL becomes /en/, back button returns to DE', async () => {
    const fresh = await open('/en/');
    const enText = await fresh.page.evaluate(() => document.body.innerText);
    const enTitle = await fresh.page.title();
    await fresh.ctx.close();
    const { ctx, page, errors } = await open('/');
    await page.evaluate(() => window.scrollTo(0, 3000));
    await page.click('.nav-in .lang a[data-lang="en"]');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    assert.equal(new URL(page.url()).pathname, '/en/');
    assert.equal(await page.title(), enTitle);
    assert.equal(await page.evaluate(() => document.body.innerText), enText, 'switched page text equals /en/');
    assert.ok(await page.evaluate(() => scrollY) > 2000, 'scroll position kept');
    assert.equal(await page.getAttribute('.nav-in .lang a[data-lang="en"]', 'aria-current'), 'true');
    const wa = await page.$eval('a[href*="wa.me"]', a => new URL(a.href).searchParams.get('text'));
    assert.equal(wa, SITE.whatsappMessages.table.en);
    assert.equal(await page.$eval('.price', b => b.textContent), '€35.90');
    await page.goBack();
    await page.waitForFunction(() => document.documentElement.lang === 'de');
    assert.equal(new URL(page.url()).pathname, '/');
    assert.match(await page.$eval('.price', b => b.textContent), /^35,90\u00a0€$/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
  await test('language switch works with the keyboard and without JavaScript', async () => {
    const { ctx, page } = await open('/en/');
    await page.focus('.nav-in .lang a[data-lang="de"]');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.documentElement.lang === 'de');
    assert.equal(new URL(page.url()).pathname, '/');
    await ctx.close();
    const nojs = await open('/', { ctxOpts: { javaScriptEnabled: false } });
    await nojs.page.click('.nav-in .lang a[data-lang="en"]');
    await nojs.page.waitForURL('**/en/');
    assert.match(await nojs.page.textContent('#karte-t'), /The menu/);
    await nojs.ctx.close();
  });

  console.log('Mobile menu');
  await test('burger opens/closes the menu, traps the page behind it, Esc returns focus, links scroll and close', async () => {
    const { ctx, page } = await open('/', { width: 390, height: 844, reduce: true });
    const burger = page.locator('.burger');
    assert.equal(await burger.getAttribute('aria-label'), 'Menü öffnen');
    await burger.click();
    assert.equal(await burger.getAttribute('aria-expanded'), 'true');
    assert.equal(await burger.getAttribute('aria-label'), 'Menü schließen');
    assert.equal(await page.getAttribute('#menu', 'aria-hidden'), 'false');
    assert.ok(await page.evaluate(() => document.querySelector('#main').inert), 'main is inert while the menu is open');
    // Tab never leaves header + menu
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('#menu, #nav')); // body = browser UI
      assert.ok(inside, 'focus escaped the open menu');
    }
    await page.keyboard.press('Escape');
    assert.equal(await burger.getAttribute('aria-expanded'), 'false');
    assert.ok(await page.evaluate(() => document.activeElement.classList.contains('burger')), 'focus back on burger');
    await burger.click();
    await page.click('.menu-links a[href="#besuch"]');
    await page.waitForTimeout(300);
    assert.equal(await burger.getAttribute('aria-expanded'), 'false');
    const top = await page.evaluate(() => document.querySelector('#besuch').getBoundingClientRect().top);
    assert.ok(Math.abs(top) < 120, 'scrolled to #besuch, top=' + top);
    // the menu's own language switch
    await burger.click();
    await page.click('.menu-bottom .lang a[data-lang="en"]');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    assert.equal(await burger.getAttribute('aria-label'), 'Close menu');
    await ctx.close();
  });
  await test('mobile bottom bar appears after the hero and only then is focusable', async () => {
    const { ctx, page } = await open('/', { width: 390, height: 844, reduce: true });
    assert.equal(await page.getAttribute('.mbar a', 'tabindex'), '-1');
    await page.evaluate(() => window.scrollTo(0, 2000)); await page.waitForTimeout(200);
    assert.equal(await page.getAttribute('.mbar', 'aria-hidden'), 'false');
    assert.equal(await page.getAttribute('.mbar a', 'tabindex'), '0');
    assert.equal(await page.getAttribute('.mbar a', 'href'), telMain);
    await ctx.close();
  });

  console.log('Menu slices');
  await test('slices: click, arrow keys, Home/End, "Zur Mittagskarte" link', async () => {
    for (const width of [1440, 390]) {
      const { ctx, page } = await open('/', { width, height: 900, reduce: true });
      const n = SITE.menu.categories.length;
      const state = () => page.evaluate(() => ({ sel: [...document.querySelectorAll('.slice')].findIndex(s => s.getAttribute('aria-selected') === 'true'), vis: [...document.querySelectorAll('.menu-p')].findIndex(p => !p.hidden), tab: [...document.querySelectorAll('.slice')].map(s => s.tabIndex).join('') }));
      for (let i = 0; i < n; i++) { await page.click(`#t-${i}`); await page.waitForTimeout(50); const s = await state(); assert.equal(s.sel, i); assert.equal(s.vis, i); }
      await page.focus('#t-0'); await page.click('#t-0');
      await page.keyboard.press('ArrowRight'); assert.equal((await state()).sel, 1);
      await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); assert.equal((await state()).sel, n - 1);
      await page.keyboard.press('Home'); let s = await state(); assert.equal(s.sel, 0); assert.equal(s.tab, '0' + '-1'.repeat(n - 1));
      await page.keyboard.press('End'); assert.equal((await state()).vis, n - 1);
      assert.ok(await page.evaluate(() => document.activeElement.id === 't-' + (document.querySelectorAll('.slice').length - 1)), 'focus follows selection');
      await page.click('#t-0');
      await page.click('.wk-2 .ulink');
      await page.waitForTimeout(100);
      const lunch = SITE.menu.categories.findIndex(c => c.id === SITE.weekly.lunchCategory);
      assert.equal((await state()).vis, lunch);
      await ctx.close();
    }
  });

  console.log('Content and hours logic');
  await test('opening badge and hours table follow content/site.json (Europe/Berlin)', async () => {
    const cases = [
      ['2026-12-18T14:00:00Z', 'Öffnet heute um 17:00', false],       // Fri 15:00
      ['2026-12-18T19:00:00Z', 'Heute geöffnet bis 01:00', true],     // Fri 20:00
      ['2026-12-19T23:30:00Z', 'Geöffnet bis 01:00', true],           // Sun 00:30 (after Saturday)
      ['2026-12-24T12:00:00Z', 'Geschlossen – öffnet Fr 11:30', false],// 24.12. closed, 25.12. 11:30
      ['2026-12-25T12:00:00Z', 'Heute geöffnet bis 15:00', true]       // 25.12. 13:00
    ];
    for (const [iso, text, isOpen] of cases) {
      const { ctx, page } = await open('/', { time: new Date(iso) });
      const b = await page.$eval('.hero-status .open-badge', el => ({ t: el.textContent.trim(), open: el.classList.contains('is-open') }));
      assert.equal(b.t, text, iso); assert.equal(b.open, isOpen, iso);
      await ctx.close();
    }
    const { ctx, page } = await open('/');
    const today = await page.$eval('.hours tr.is-today td', td => td.textContent);
    assert.equal(today, 'Freitagheute');
    await ctx.close();
  });
  await test('prices, rating and menu come from content/site.json', async () => {
    const { ctx, page } = await open('/');
    const lunch = SITE.menu.categories.find(c => c.id === SITE.weekly.lunchCategory);
    const prices = await page.$$eval('#p-' + SITE.menu.categories.indexOf(lunch) + ' strong', s => s.map(x => +x.dataset.price));
    assert.deepEqual(prices, lunch.items.map(i => i.price));
    assert.equal(await page.$eval('.wk-2 .price', b => +b.dataset.price), Math.min(...prices));
    assert.equal(await page.$eval('[data-i18n="proof"]', s => s.textContent), '4,8 ★ bei Google · 1.057 Bewertungen');
    assert.equal(await page.$$eval('.menu-p', p => p.length), SITE.menu.categories.length);
    assert.match(await page.textContent('.karte-note'), /\[aktuelle Karte & Preise zu bestätigen\]/);
    await ctx.close();
  });
  await test('season offer disappears automatically after its end date', async () => {
    const { ctx, page } = await open('/', { time: new Date(SITE.season.until + 'T12:00:00Z') });
    assert.equal(await page.$('#silvester'), null);
    assert.equal(await page.$('#strip'), null);
    await ctx.close();
  });
  await test('closing the top strip is remembered', async () => {
    const { ctx, page } = await open('/', { reduce: true });
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains('strip-show')));
    await page.click('.strip-x');
    assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains('strip-show'))));
    await page.reload({ waitUntil: 'networkidle' });
    assert.ok(await page.evaluate(() => document.documentElement.classList.contains('strip-closed')));
    await ctx.close();
  });

  console.log('Motion');
  await test('reduced motion: no smooth scroll, headings visible at once, wordmark fills the width', async () => {
    const { ctx, page } = await open('/', { reduce: true });
    assert.ok(!(await page.evaluate(() => document.documentElement.classList.contains('lenis'))));
    const op = await page.$eval('#karte-t', el => getComputedStyle(el).opacity);
    assert.equal(op, '1');
    const fit = await page.evaluate(() => { const ws = document.querySelectorAll('.wm-w'); return ws[1].getBoundingClientRect().right / (innerWidth - parseFloat(getComputedStyle(document.querySelector('.hero-bottom')).paddingRight)); });
    assert.ok(fit > 0.97 && fit < 1.01, 'wordmark width ratio ' + fit);
    await ctx.close();
  });
  await test('full motion: Lenis on, hero intro runs, warm lights placed', async () => {
    const { ctx, page } = await open('/');
    await page.waitForTimeout(3000);
    const m = await page.evaluate(() => ({ lenis: document.documentElement.classList.contains('lenis'), ready: document.documentElement.classList.contains('is-ready'), go: document.querySelector('.wordmark').classList.contains('go'), lights: document.querySelectorAll('.hero-media .light').length }));
    assert.deepEqual(m, { lenis: true, ready: true, go: true, lights: 11 });
    await ctx.close();
  });

  await browser.close(); server.close();
  const failed = results.filter(r => r[0] === 'FAIL');
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
