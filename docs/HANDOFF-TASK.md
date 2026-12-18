You are taking over a finished, client-approved website mockup for the restaurant "Spanische Feinkost" in Ahlen, Germany. Read README.md and FACTS.md first. reference/SPANISCHE-FEINKOST.html is the approved mockup as one file: the result must match it pixel for pixel and in every animation. Then open index.html locally (python -m http.server 8000) and look at it at 1440, 1024, 390 and 320 px before you change anything.

Goal: turn this mockup into the production website, keeping the design, layout, motion and texts 1:1. Do not redesign, do not add sections, do not invent reviews, prices or facts.

Tasks:
1. Keep it a fast static site (plain HTML/CSS/JS, or Astro if a build step helps), deployable to Netlify or Vercel. German stays the default language; keep the DE/EN switch, but give each language its own URL (/ and /en/) with hreflang tags.
2. GDPR (Germany): self-host the Google Fonts (Ibarra Real Nova, Manrope) as woff2 instead of loading them from fonts.googleapis.com; no external requests before consent. Open Google Maps only as a link (as now), never as an embed without consent.
3. Add the legally required pages: Impressum and Datenschutzerklärung (DE + EN), linked in the footer. Leave clearly marked placeholders for the owner's legal data; do not make it up.
4. SEO: title and meta description per language, Open Graph image, Restaurant JSON-LD (name, address Freiheit 2, 59227 Ahlen, phone +49 2382 7729007, servesCuisine Spanish/Tapas, opening hours once confirmed), sitemap.xml, robots.txt, favicon set from img/stier-logo.png.
5. Content placeholders (see README "to confirm"): make the menu, prices, opening hours, the New Year's Eve offer and the Google rating easy to edit in one data file (JSON or a JS object) so the client's updates do not touch the layout. Keep the "[zu bestätigen]" labels until I give you the confirmed data.
6. Performance: keep images as WebP with width/height set, responsive srcset for the wide images, lazy loading below the fold, Lighthouse 95+ on mobile. Keep Lenis and all animations, and keep the reduced-motion fallbacks working.
7. Accessibility: check contrast, focus states, alt texts (DE + EN), keyboard use of the menu slices, the mobile menu and the language switch.
8. Test every button: phone links, WhatsApp links with their prefilled DE/EN messages, route link, language switch, mobile menu, menu category slices. Check there is no horizontal scroll at 1440, 1024, 390 and 320 px.

When done, give me: the deployed preview URL, a list of what you changed, and the remaining placeholders the client must fill in.
