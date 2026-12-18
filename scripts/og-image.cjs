/* Renders the link-preview images (1200x630) with the site's own fonts and hero photo.
   Run once after changing them:  node scripts/og-image.cjs   (needs Playwright with Chromium)
   Output: public/img/og-image.jpg (DE) and public/img/og-image-en.jpg (EN) – committed. */
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright'))); }
const PUB = path.join(__dirname, '..', 'public');
const LINES = {
  de: { out: 'og-image.jpg', line: 'Tapas · Vino · Cocktails — im alten Geisthövel, Ahlen' },
  en: { out: 'og-image-en.jpg', line: 'Tapas · Vino · Cocktails — in the old Geisthövel, Ahlen' }
};
const html = line => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/css/fonts.css"><style>
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;overflow:hidden;background:#120D09;color:#EFE4CF}
.ph{position:absolute;inset:0;background:url(/img/hero-wide-1600.webp) 50% 30%/cover}
.sh{position:absolute;inset:0;background:
  linear-gradient(to bottom,rgba(18,13,9,.6) 0,rgba(18,13,9,0) 26%),
  radial-gradient(120% 95% at 50% 35%,rgba(18,13,9,0) 50%,rgba(18,13,9,.6) 100%),
  linear-gradient(to top,#120D09 0,rgba(18,13,9,.88) 22%,rgba(18,13,9,.4) 42%,rgba(18,13,9,0) 58%)}
.glow{position:absolute;left:54%;top:12%;width:420px;height:420px;transform:translate(-50%,-50%);border-radius:50%;mix-blend-mode:screen;background:radial-gradient(circle,rgba(255,214,160,.34) 0%,rgba(255,190,125,.16) 30%,rgba(255,175,105,.05) 50%,rgba(255,170,100,0) 68%)}
.logo{position:absolute;left:64px;top:52px;width:86px}
.txt{position:absolute;left:60px;right:60px;bottom:52px}
.line{font:600 17px/1.5 Manrope,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:#C08A4D;margin-bottom:12px;padding-left:4px}
.wm{font:400 134px/.88 "Ibarra Real Nova",serif;letter-spacing:-.022em;white-space:nowrap;margin-left:-.04em}
</style></head><body><div class="ph"></div><div class="sh"></div><div class="glow"></div>
<img class="logo" src="/img/stier-logo.png" alt=""><div class="txt"><p class="line">${line}</p><h1 class="wm">Spanische Feinkost</h1></div></body></html>`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.route('**/*', (route, req) => {
    const u = new URL(req.url());
    if (u.pathname === '/og') return route.fulfill({ contentType: 'text/html', body: html(decodeURIComponent(u.search.slice(1))) });
    return route.fulfill({ path: path.join(PUB, u.pathname) });
  });
  for (const { out, line } of Object.values(LINES)) {
    await p.goto('http://og.local/og?' + encodeURIComponent(line), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(PUB, 'img', out), type: 'jpeg', quality: 86 });
    console.log('wrote public/img/' + out);
  }
  await b.close();
})();
