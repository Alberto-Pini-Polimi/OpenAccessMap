# Manutenzione: cosa si aggiorna da solo e come controllarlo

Il sito rinnova i suoi dati senza interventi (decisione in `docs/adr/008-aggiornamento-automatico-dati.md`).

## Cosa si aggiorna da solo

| Fonte | Ogni | Se la fonte non risponde | Dove finisce |
|---|---|---|---|
| `osm`: ostacoli e servizi da OpenStreetMap | 7 giorni | riprova dopo 6 h, 12 h… (max 7 g); dati vecchi intatti | `data/ORS_data/fromOSM.json` |
| `lifts`: ascensori della metro fuori servizio | 1 ora | riprova dopo 10, 20, 40 min… | `data/OTP_data/inaccessible_stations_…txt` |
| `gtfs`: orari del Comune | 12 ore | riprova dopo 1, 2, 4 h… | `gtfs_coverage.json`; con `OAM_DEPLOY_HOOKS` ricostruisce OTP |

L'ultima versione buona di ogni fonte è salvata nel database (tabella `refresh_jobs`) e torna su
disco a ogni avvio. Con `DATABASE_URL` (Supabase) sopravvive anche ai riavvii di Render.

## Come vedo se va tutto bene
- `GET /api/v2/health` → `"stale": []` se tutte le fonti sono fresche; altrimenti i nomi delle
  fonti ferme da più di 3 intervalli (OSM: 28 giorni, ascensori: 3 ore, orari: 3 giorni).
  Si può dare questo URL a un servizio di uptime gratuito con controllo sulla parola `"stale":[]`.
- `GET /api/v2/stats` → campo `data`: per ogni fonte `updatedAt`, `nextAt`, `error`,
  `failures` e conteggi (`points`, `barriers`, `broken`, `coverageEnd`).
- Pagina "Come funziona": riga "Si aggiorna da solo" con le date.
- Log del server: righe `[refresh] …`.

## Variabili (facoltative)

| Variabile | Predefinito | A cosa serve |
|---|---|---|
| `OAM_REFRESH_JOBS` | `all` | fonti attive: `all`, `off`, o elenco (`osm,gtfs`) |
| `OAM_OSM_REFRESH_DAYS` | `7` | ogni quanti giorni rinnovare OSM |
| `OAM_OSM_MIN_RATIO` | `0.8` | quota minima di elementi rispetto all'estrazione precedente |
| `OAM_OVERPASS_URL` | overpass-api.de | server Overpass alternativo |
| `OAM_GTFS_CHECK_HOURS` | `12` | ogni quante ore cercare un GTFS nuovo |
| `OAM_DEPLOY_HOOKS` | vuoto | deploy hook di Render da chiamare quando esce un GTFS nuovo |

## Estendere
- **Nuovo tipo di ostacolo o servizio OSM**: un file `.txt` con la query in
  `data/ORS_data/data_extractor_from_OSM/queries/` e, se serve, una regola in `classifica_dati`
  dell'estrattore. Al deploy l'impronta cambia e i dati si rigenerano subito.
- **Nuova fonte di dati**: una sottoclasse di `Job` in `app/refresh/` con `name`, `interval_s`,
  `files` e `run()` (procura, controlla, installa con `atomic_write`; solleva se qualcosa non va),
  poi una riga in `refresh.jobs()`. Test sul modello di `app/test_refresh.py`.

## Quando serve una persona
- `osm` rifiutato per calo di elementi (`error` dice i numeri): se il calo è reale (pulizia in
  OSM), alzare/abbassare `OAM_OSM_MIN_RATIO` per un giro.
- `lifts` fermo: lo scraper ATM del team (repository `ISB_ATM-scraper`) non pubblica più.
- `gtfs` con errore per giorni: il portale del Comune ha cambiato indirizzo; impostare `OAM_GTFS_URL`.

## Prove
```bash
cd app && python -m unittest test_refresh
```
