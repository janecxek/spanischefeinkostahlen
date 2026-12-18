# Spanische Feinkost · Selección Gourmet – website

Production website for the restaurant **Spanische Feinkost**, Freiheit 2, 59227 Ahlen (historic half-timbered house "Geisthövel"), built 1:1 from the client-approved mockup (`reference/`, `docs/MOCKUP-README.md`).

- German at **`/`**, English at **`/en/`** (own URLs, `hreflang`, canonical). The DE/EN switch swaps the texts in place without a reload and updates the URL; without JavaScript it is a normal link.
- Static HTML/CSS/JS, no framework, no runtime dependencies. A small Node build (`build.mjs`, no npm packages) renders the pages from one content file.
- No cookies, no tracking, **no external requests**: fonts are self-hosted, Google Maps / WhatsApp / Instagram are plain links.

## Structure

```
content/site.json        ← the one file the client edits: menu, prices, hours, season offer, rating, contact
src/i18n.json            fixed UI texts DE/EN (taken 1:1 from the mockup)
src/pages/home.html      page template ({{key}} = text or generated block)
src/pages/legal.html     template for Impressum / Datenschutz / 404
src/partials/            head, top strip, season block, footer
src/legal/               Impressum + Datenschutzerklärung, DE and EN (with marked placeholders)
public/                  copied as-is: css/, js/ (main.js, Lenis), fonts/ (woff2), img/, favicons
build.mjs                build → dist/  (also writes sitemap.xml, robots.txt, manifest, _headers, _redirects)
tests/site.test.cjs      Playwright end-to-end checks (npm test)
scripts/build-images.py  one-off image pipeline (responsive variants, OG image, favicons); outputs are committed
reference/               the approved mockup as single HTML files (DE + EN), for comparison
docs/                    mockup README, collected facts, original task
```

## Run locally

```bash
npm run build
```

```bash
python3 -m http.server 8000 --directory dist
```

Then open http://127.0.0.1:8000 (German) and http://127.0.0.1:8000/en/ (English). `npm run serve` does both.

Tests (need Playwright with Chromium: `npm i -D playwright && npx playwright install chromium`):

```bash
npm test
```

They check every page for external requests, JS errors and horizontal scroll at 1440 / 1024 / 390 / 320 px, all phone, WhatsApp (DE/EN prefilled text), route, Instagram and legal links, the language switch (in place, URL, back button, keyboard, no-JS), the mobile menu (focus, Esc, inert background), the menu slices (mouse, arrows, Home/End), opening-hours logic, the season auto-hide, reduced motion and full motion.

## Deploy

**Netlify:** connect the repository (or drag in `dist/`). `netlify.toml` sets `npm run build` → `dist`. Security/cache headers and the old `?lang=en` redirect come from the generated `dist/_headers` and `dist/_redirects`. Deploy previews and branch deploys get `noindex` automatically.

**Vercel:** import the repository; `vercel.json` sets the build, output directory, headers and redirect. Preview deployments get `noindex`.

**Domain:** canonical URLs, `hreflang`, the sitemap and Open Graph tags need the final address. Put it in `content/site.json` → `site.url` (e.g. `https://www.example.de`), or set the `SITE_URL` environment variable. If both are empty, Netlify's `URL` / Vercel's production URL is used.

The Content-Security-Policy allows exactly one inline script (the tiny boot script in `<head>`) by its hash. If that script ever changes, the build stops and prints the new policy to paste into `vercel.json`.

## Inhalte pflegen (for the client) – `content/site.json`

Edit the file (e.g. directly on GitHub), commit, and Netlify/Vercel rebuild the site within a minute. Texts with `"de"` / `"en"` appear on the German / English page. Prices are numbers with a dot (`12.9` = 12,90 €). The layout never needs to be touched.

| What | Where in `site.json` | Notes |
|---|---|---|
| Menu (Die Karte) | `menu.categories[]` | Each category is one diagonal photo slice. `items[]` with `name` and `desc`; `layout: "priced"` shows name … price (lunch menu). `image` = file in `public/img/` without `.webp` (portrait, ~1200 × 2133). |
| Menu note | `menu.note` | Currently "Auszug · [aktuelle Karte & Preise zu bestätigen]" – shorten once the menu is confirmed. |
| Weekly programme | `weekly` | All-you-can-eat price, texts. The lunch "ab …" price is calculated from the cheapest lunch dish. |
| Opening hours | `hours.weekly`, `hours.special` | `"17:00-01:00"` means until 1 am. Holidays in `special` (`"12-24"` every year or `"2027-04-05"` once); entries with a `label` also appear in the season block. The "open now" badge uses these (Europe/Berlin time). |
| Hours confirmed | `hours.confirmed` | Set to `true` once the owner confirms – then the hours are also published to Google as structured data. |
| New Year's Eve offer | `season` | Top strip + season block. `show: false` hides both; from `until` (e.g. `2027-01-01`) they disappear automatically, even without a new build. |
| Google rating | `rating.value`, `rating.count` | Formatted per language (4,8 / 1.057 vs 4.8 / 1,057). |
| Contact | `business` | Phone, mobile, WhatsApp number, address, Instagram, Maps search text. |
| WhatsApp texts | `whatsappMessages.table` / `.party` | Prefilled message per button and language. |

Fixed UI texts (headings, buttons, alt texts, reviews) are in `src/i18n.json`; images in `public/img/` (after replacing a wide photo, re-run `python3 scripts/build-images.py` for the responsive variants).

## Open placeholders – to be filled in / confirmed by the client

Shown on the site with the `[zu bestätigen]` / `[Platzhalter]` style until confirmed:

1. **Menu and prices** – items and prices come from a 2023 menu (`menu`, note "[aktuelle Karte & Preise zu bestätigen]").
2. **Paella** "auf Vorbestellung, ab 2 Personen [zu bestätigen]".
3. **Gift vouchers** "… direkt im Restaurant. [zu bestätigen]".
4. **Opening hours** – from a third-party listing ("Öffnungszeiten laut Google"); set `hours.confirmed: true` when confirmed.
5. **Holiday hours** 24.–26.12. (`hours.special`).
6. **New Year's Eve menu** 31.12., 4 courses, 100 € incl. drinks except cocktails – still current? Auto-hides from 1 Jan 2027.
7. **Google rating** 4,8 ★ · 1.057 reviews – update to the live numbers before launch.
8. **Impressum** (`src/legal/impressum.*.html`): owner name / company and legal form, address for service, representative (if a company), e-mail, register entry, VAT ID, person responsible under § 18 MStV, consumer dispute statement.
9. **Datenschutzerklärung** (`src/legal/datenschutz.*.html`): controller and e-mail, hosting provider name/address, data processing agreement, log retention, DPF certification of the host, retention of enquiries. Have both legal pages reviewed by a lawyer.
10. **Domain** – `site.url` (see Deploy).
11. **Images** – the wide hero/bull/candle/tapas photos are AI-extended versions of the client's Instagram photos, and the line drawings are AI-generated: the client should approve or replace them.
