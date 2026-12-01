# Architettura dell'interfaccia (v2, 2026-12-01)

> Sostituisce la versione Flask + Jinja qui sotto (tenuta come storia). Decisione in
> `docs/adr/006-react-vite-maplibre.md`.

```
app/                       backend Python (OTP, ORS, SQLite, monitor) + API
  main.py                  logica, geocoding, servizio della SPA da web/dist
  api.py                   /api/v2 JSON: sessione, account, profilo, luoghi, percorso, esempi, statistiche
  maps.py                  mappa folium + copia geografica (getGeoData) per React
web/                       interfaccia React (Vite)
  src/api/client.ts        client tipizzato dell'API, errori come codici
  src/state.tsx            sessione, luoghi, statistiche, avvisi (toast)
  src/i18n/                base.json (testi storici EN/IT) + extra.ts (testi nuovi)
  src/components/          cornice e barra (Frame), popup (Dialog), ricerca Ctrl K (CommandSearch),
                           campi (Form: Field, Toggle, SpeedField, PlaceField), icone, segnali, marchio
  src/signs/               sprite dei pittogrammi + registro (tipo OSM -> forma e pittogramma)
  src/map/                 stile MapLibre, MapView, immagini dei segnali, livelli del percorso, modelli 3D
  src/landing/             storia della copertina: dati, regia della camera, mappa, sezioni
  src/pages/               Landing, Home, Planner, Result (anche esempi), Auth, Profile, Places, Info, 404
  public/                  brand/ (logo), data/story.json, models/ (GLB opzionali), favicon
  scripts/                 story.py (GeoJSON della copertina), brand.mjs (kit del logo)
```

## Pattern (e perché)
- **Registro dei segnali** (Factory): tipo e nome OSM -> forma + pittogramma; mappe, elenchi e
  legende chiedono qui. Un nuovo tipo è una riga.
- **Funzioni pure di regia** (`landing/story.ts`): progresso 0-1 -> camera e stato dei livelli;
  testabili senza browser, la mappa applica solo il risultato.
- **Adapter** (`api/client.ts`): la UI non conosce URL né formati del backend.
- **Miglioramento progressivo**: senza WebGL alternativa statica; senza movimento storia in elenco.

## Test di estendibilità
- Nuova lingua: una colonna in base.json/extra.ts e un valore in `Lang`.
- Nuovo tipo di ostacolo: una regola nel registro dei segnali + un simbolo nello sprite.
- Nuovo capitolo della copertina: un valore in `CHAPTERS`, una chiave di camera, un testo.

---

# Architettura dell'interfaccia

**Tecnologia**: resta Flask + Jinja (il flusso funziona e il backend non cambia). Nessun
framework JavaScript: HTML reso dal server, CSS a token, JavaScript modulare senza build. Le
librerie (GSAP, ScrollTrigger, Lenis, Leaflet) sono copiate da npm in `app/static/vendor/` e
servite in locale (niente CDN a runtime).

**Film della copertina**: progetto Remotion separato in `film/` (fuori dall'immagine Docker,
in `.dockerignore`). Remotion disegna con React e three.js una ripresa continua su geometrie
reali di Milano estratte da `data/OTP_data/staging/MyMilan.osm.pbf`; l'mp4 passa da
`assembla-film.py` (fotogrammi JPEG + `film.json`) e il motore `scroll-film` del plugin lo
proietta su canvas in base allo scroll.

## Struttura

```
app/
  i18n.py                 dizionario EN/IT, funzione t(), lingua in sessione
  main.py                 rotte (esistenti + home, profile, places, pagine di servizio, lingua)
  DB/                     + colonne preferenze utente, update/delete utente
  templates/
    layouts/              base.html, marketing.html, app.html, auth.html
    partials/             nav, footer, flash, icone SVG, campo luogo, parametri
    pages/                landing, login, signup, home, planner, result, profile, places,
                          how, accessibility, privacy, 404
  static/
    css/                  tokens.css (primitivi → semantici → componenti), base.css,
                          components.css, landing.css, app.css
    js/                   core.js (menu, lingua, flash), planner.js (geocoding, mappa,
                          luoghi), landing.js (Lenis, ScrollTrigger, film), scroll-film/ (motore)
    vendor/               gsap, ScrollTrigger, lenis, leaflet
    film/                 desktop/ mobile/ fotogrammi + film.json
film/                     sorgente Remotion (non va nell'immagine)
```

## Contratti
- `t(key, **kw)` restituisce la stringa nella lingua della sessione; chiave mancante: ricade
  sull'inglese, poi sulla chiave stessa (si vede subito in sviluppo).
- Il form di ricerca invia gli **stessi campi di oggi** (`from_mode`, `from_lat`, `from_lon`,
  `from_favourite`, `to_*`, `wheelchair`, `on_foot`, `speed`, `save_from`, `from_label`...):
  `dashboard()` non cambia comportamento.
- Preferenze utente: `pref_wheelchair` (0/1), `pref_on_foot` (0/1), `pref_speed` (km/h,
  0,5-10). Migrazione idempotente all'apertura della connessione (`ALTER TABLE ... ADD COLUMN`
  solo se manca).
- Geocoding: `/api/geocode` limitato a un riquadro attorno a Milano (`viewbox` + `bounded=1`),
  coerente con l'area servita.

## Pattern usati (e perché)
- **Template method con i layout Jinja**: un `base.html` e tre layout figli; ogni pagina riempie
  solo i blocchi. Problema risolto: oggi ogni template ripete stili inline.
- **Registro delle stringhe** (`i18n.py`): una sola fonte per i testi, così si aggiunge una
  lingua senza toccare i template.
- **Miglioramento progressivo**: ogni pagina funziona senza JavaScript (form normali); JS
  aggiunge ricerca dal vivo, mappa e movimento.

## Test di estendibilità (sulla carta)
- Aggiungere il francese: un blocco nel dizionario, zero template toccati.
- Aggiungere una città: cambia il riquadro del geocoding e il testo dell'area servita; il resto
  regge.
- Sostituire il film: nuove cartelle in `static/film/`, nessuna modifica al codice.
