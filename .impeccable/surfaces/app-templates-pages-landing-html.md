---
version: 1
slug: "app-templates-pages-landing-html"
primary_target: "app/templates/pages/landing.html"
related_targets: []
---

Scope: landing page `/` (Persuade). Audience: people in Milan with reduced mobility, then evaluators. Action: try an example route without an account; then create an account. Proof: real OSM counts in `data/`, live station baseline, real example routes via `/debug-route`. Constraints: Milan only; EN default + IT; reduced motion gets a complete static page; copy uses only project words (no metaphors, slogans, filler).

## Direction contract

THESIS: The page is the map. A scroll-driven film of a real Milan map shows the mechanism: the usual route over kerbs, then barriers light up, a stepless station switches off, the accessible route redraws. Refuses the category default of headline + phone mockup + feature cards.

OWN-WORLD: Daylight cartography. Land #ECECE8, streets white, water #BFD7E6, parks #D7E5CF; ink #15181C; route in wheelchair-symbol blue #0B4EA2; obstacles signal orange #C2470A as triangles (white text 5.0:1); no height labels: the OSM extract has no kerb heights and numbers are never invented; inaccessible station grey with strike. Map-app components: pill search "Where to?", floating white panels with 1px ink-10% edge, bottom sheet on phone. Atkinson Hyperlegible Next only.

STORY: Visitor sees Milan, understands the map avoids kerbs, steps and broken lifts at their speed, sees the real numbers, opens an example route, then signs up.

FIRST VIEWPORT: Full-bleed map film canvas. Top-left floating panel: H1 "Routes in Milan you can actually take.", one sentence, two example route links (Centrale to Lima, Baracca to Ortomercato) and "Plan your own" (signup). Nav as a floating pill top-right with language EN/IT. Chapter progress as a thin route line on the right edge, with chapter names in a small white panel beside it (reason: plain text over a moving map fails contrast).

FORM: Pinned scroll film (canvas frames) + map-app panels; seed: none (pinned) "un google maps per persone con problemi o difficoltà motorie", "One map that switches on", "Daytime map, wheelchair-symbol blue".

SIGNATURE INTERACTION: the scroll redraws the route around obstacles; motion grammar: camera moves only forward and down, overlays slide with the map, never bounce.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
