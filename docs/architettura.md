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
