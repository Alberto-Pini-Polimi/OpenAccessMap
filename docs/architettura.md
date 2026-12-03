# Architettura dell'interfaccia (v2, 2026-12-01)

> La versione precedente (Flask + Jinja, film Remotion) è nella storia di git. Decisione in
> `docs/adr/006-react-vite-maplibre.md`.

```
app/                         backend Python (OTP, ORS, SQLite/Supabase, monitor) + API
  main.py                    logica, geocoding, servizio della SPA da frontend/dist
  api.py                     /api/v2 JSON: sessione, account, profilo, luoghi, percorso, esempi, statistiche
  maps.py                    mappa folium + copia geografica (getGeoData) per React
  gtfs_watch.py              controllo degli orari dei mezzi fatto dall'app (deploy hook)
  refresh/                   aggiornamento automatico dei dati: Job, Scheduler, Store (ADR-008)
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

## Pattern (e il problema che risolvono)
- **Registro dei segnali** (Factory, `features/signs/registry.ts`): tipo e nome OSM -> forma +
  pittogramma. Problema: senza un punto unico mappe, elenchi e legende disegnerebbero lo stesso ostacolo in
  modi diversi.
  Un nuovo tipo è una riga.
- **Adapter** (`src/api/client.ts`): la UI non conosce URL né formati del backend; gli errori
  arrivano come codici stabili. Problema: cambiare il backend non deve toccare le pagine.
- **Observer** (`features/navigation/liveLocation.ts`, `subscribeLive`): un solo GPS, più
  ascoltatori (pallino sulla mappa, navigatore). Problema: due `watchPosition` separati
  darebbero due posizioni diverse e consumerebbero batteria il doppio.
- **Facade** di fatto (`app/router.py`, `route`): una chiamata nasconde OTP, ORS, ostacoli e
  mappa. Problema: `main.py` e `api.py` non devono sapere in che ordine si combinano.
- **Macchina a stati** (`pages/resultState.ts`): stati e transizioni della pagina Risultato in
  un reducer puro, con un test per transizione. Problema: "in attesa del risveglio" e
  "navigatore acceso" potevano esistere in stati dove non hanno senso.
- **Funzioni pure di regia** (`features/landing/`): progresso 0-1 -> camera e stato dei livelli;
  testabili senza browser, la mappa applica solo il risultato.
- **Miglioramento progressivo**: senza WebGL alternativa statica; senza movimento storia in elenco.

Non usati di proposito (vedi ADR-007): Strategy per la fonte di posizione (basta il flag dei
passi, con default dal profilo), Command per i luoghi (c'è il dialogo di conferma).

## Backend: flusso di un percorso
1. `router.route` apre il registro dei tempi (`app/tempi.py`): a fine calcolo una riga
   `tempi percorso: totale=… otp=… ors=… ostacoli=…` nei log del server.
2. OTP calcola l'itinerario. Per ogni tratto a piedi si usa il tracciato di OTP; ORS si chiama
   solo se manca, o per aggirare le barriere (in carrozzina, fino a 3 tentativi, timeout 20 s).
3. Ostacoli: `ORS_utility.archivioElementi` legge `data/ORS_data/*.json` una volta per processo
   (precaricato all'avvio da `main.py`, riletto da solo se i file cambiano); ogni tratto filtra
   per bbox e buffer in memoria.

Indirizzi (`/api/v2/geocode`): Photon, poi autocompletamento di openrouteservice, poi
Nominatim (al massimo una richiesta al secondo). Vince la prima fonte con risultati; se Photon
dà errore lo si salta per 30 minuti (per processo). Cache in memoria per testo e lingua.

- **Job + Scheduler + Store** (`app/refresh/`, ADR-008): ogni fonte di dati sa come rinnovarsi
  (Job); quando, con quali attese dopo un errore e senza doppioni lo decide lo Scheduler; lo Store
  ricorda stato e ultima versione buona nel database. Problema: OSM non si aggiornava mai, ogni
  fonte aveva un meccanismo diverso e Render cancella il disco a ogni riavvio.

## Test di estendibilità
- Nuova fonte di dati: una sottoclasse di `Job` + una riga in `refresh.jobs()` (`docs/manutenzione.md`).
- Nuova lingua: una colonna in base.json/extra.ts e un valore in `Lang`.
- Nuovo tipo di ostacolo: una regola nel registro dei segnali + un simbolo nello sprite.
- Nuovo capitolo della copertina: un valore in `CHAPTERS`, una chiave di camera, un testo.
