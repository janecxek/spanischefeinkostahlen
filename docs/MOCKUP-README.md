# Spanische Feinkost Ahlen – website mockup (handoff)

Static one-page mockup for the restaurant **Spanische Feinkost**, Freiheit 2, 59227 Ahlen (historic half-timbered house "Geisthövel"). German is the default language; an EN switch in the nav translates every text.

## Structure
```
index.html          one page, all sections (DE texts inline, data-i18n keys)
css/style.css       all styles (desktop first, mobile in max-width media queries)
js/main.js          i18n (EN dictionary at the top), Lenis smooth scroll, reveal/parallax,
                    warm "lights" on real light sources, sliced menu, WhatsApp prefill
js/lenis.min.js, js/lenis.css   local copy of Lenis smooth scroll
img/                WebP photos, line-art drawings (draw-*.webp), logo (stier-logo.png)
reference/           the approved mockup as single files (DE + EN). Open with a double click; the final site must look and move exactly like these.
FACTS.md            facts collected about the client (sources and what is unverified)
CLAUDE-PROMPT.md    the task for Claude Code
```
Run locally: `python -m http.server 8000` in this folder, then open http://127.0.0.1:8000.

## Sections (top to bottom)
Top strip (New Year's Eve tapas menu) · hero with wordmark and "Book a table" (phone) · "Im alten Geisthövel" (the house) · wide tapas photo · menu ("Karte") with diagonal sliced category picker · rules/info · weekly programme · celebrations (WhatsApp request) · Google rating + guests · season block (New Year's Eve) · visit (address, route, hours) · closing "heute" call to action · footer.

## Contact data used
- Phone: 02382 7729007 (`tel:+4923827729007`)
- WhatsApp: +49 1575 7265348 (`wa.me/4915757265348`, prefilled messages per button)
- Instagram: @spanischefeinkostahlen

## Placeholders / to confirm with the client
- Menu items and prices: taken from an older 2023 menu, shown as "Auszug · [aktuelle Karte & Preise zu bestätigen]". Replace with the current menu.
- Paella "on pre-order, from 2 persons" [zu bestätigen].
- Gift vouchers available in the restaurant [zu bestätigen].
- Opening hours: from a third-party listing, must be confirmed.
- New Year's Eve tapas menu (31.12., 4 courses, 100 € p. P. incl. drinks except cocktails): check it is still current, remove after the date.
- Google rating line (4,8 ★ · 1.057 reviews): update to the live numbers before launch.

## Images
- Photos come from the client's Instagram. The wide versions (`hero-wide`, `stier-wide`, `kerzen-wide`, `tapas-wide`) are the real photos extended to 16:9 with AI; check them with the client or replace them with real wide shots.
- `draw-*.webp` are AI-generated line drawings used as subtle background decoration.
- Replace any image the client does not approve.
