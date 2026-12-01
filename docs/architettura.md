# Architettura dell'interfaccia (v2, 2026-12-01)

> La versione precedente (Flask + Jinja, film Remotion) è nella storia di git. Decisione in
> `docs/adr/006-react-vite-maplibre.md`.

```
app/                         backend Python (OTP, ORS, SQLite/Supabase, monitor) + API
  main.py                    logica, geocoding, servizio della SPA da frontend/dist
  api.py                     /api/v2 JSON: sessione, account, profilo, luoghi, percorso, esempi, statistiche
  maps.py                    mappa folium + copia geografica (getGeoData) per React
  gtfs_watch.py              controllo degli orari dei mezzi fatto dall'app (deploy hook)
frontend/                    interfaccia React (Vite)
  src/app/                   main.tsx (avvio), App.tsx (rotte), state.tsx (sessione, luoghi, avvisi)
  src/api/client.ts          client tipizzato dell'API, errori come codici
  src/i18n/                  base.json (testi storici EN/IT) + extra.ts (testi nuovi)
  src/components/            pezzi condivisi: cornice (Frame), popup (Dialog), ricerca Ctrl K,
                             campi (Form), foglio a scomparsa (Sheet), icone, segnali, marchio
  src/features/landing/      storia della copertina: dati, regia della camera, mappa, sezioni
  src/features/map/          stile MapLibre, MapView, strumenti, posizione dell'utente
  src/features/navigation/   navigatore: passi (steps.ts), frasi dai dati del backend (guidance.ts)
  src/features/route/        risultato del percorso: riepilogo, tratti, linee, percorsi recenti
  src/features/signs/        registro dei segnali (tipo OSM -> forma e pittogramma)
  src/assets/                brand/ (tracciati del logo), signs/ (sprite dei pittogrammi)
  src/lib/                   funzioni e hook piccoli (geometria, geocoding, recenti, zoom)
  src/pages/                 Landing, Home, Planner, Result (anche esempi), Auth, Profile, Places, Info, 404
  src/styles/                token, base, cornice, componenti, pagine
  public/                    brand/ (logo), data/ (storia della copertina), favicon
  scripts/brand.mjs          kit del logo
```

## Pattern (e perché)
- **Registro dei segnali** (Factory): tipo e nome OSM -> forma + pittogramma; mappe, elenchi e
  legende chiedono qui. Un nuovo tipo è una riga.
- **Funzioni pure di regia** (`features/landing/`): progresso 0-1 -> camera e stato dei livelli;
  testabili senza browser, la mappa applica solo il risultato.
- **Adapter** (`src/api/client.ts`): la UI non conosce URL né formati del backend.
- **Miglioramento progressivo**: senza WebGL alternativa statica; senza movimento storia in elenco.

## Test di estendibilità
- Nuova lingua: una colonna in base.json/extra.ts e un valore in `Lang`.
- Nuovo tipo di ostacolo: una regola nel registro dei segnali + un simbolo nello sprite.
- Nuovo capitolo della copertina: un valore in `CHAPTERS`, una chiave di camera, un testo.
