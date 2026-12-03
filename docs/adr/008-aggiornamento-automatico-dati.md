# ADR-008: Aggiornamento automatico dei dati dentro l'app

- **Stato**: accettata
- **Data**: 2026-12-03
- **Chi decide**: la persona (niente GitHub Actions, tutto nell'app), proposta del team

## Contesto
Il sito vive di quattro fonti esterne, ognuna con un suo ritmo:

| Fonte | File | Prima | Ritmo giusto |
|---|---|---|---|
| Ostacoli e servizi OSM (Overpass) | `data/ORS_data/fromOSM.json` | estratti una volta a mano | settimana |
| Ascensori della metro (scraper ATM del team) | `inaccessible_stations_…txt` | ciclo `sleep 3600` in `start.sh` (Render), ofelia (Docker) | ora |
| Orari GTFS del Comune | `gtfs_coverage.json` + deploy hook | controllo al passaggio di una richiesta (`before_request`) | 12 ore |
| Grafo OTP | `graph.obj` | build dell'immagine / `serverRoutine.sh` | quando cambia il GTFS (già gestito dai deploy hook) |

Problemi: OSM non si aggiornava mai; ogni fonte aveva un meccanismo diverso; su Render gratuito
il disco si azzera a ogni riavvio, quindi un dato aggiornato si perdeva; nessuno vedeva se una
fonte smetteva di aggiornarsi; l'estrattore dava id casuali (ogni estrazione = file tutto diverso)
e chiudeva il processo con `exit(-1)` al primo problema.

Requisiti: nessun intervento umano; nessun servizio esterno in più (niente CI, niente cron
esterno); un errore della fonte non deve mai rovinare i dati buoni; reggere i riavvii e il sonno
di Render; aggiungere una fonte senza toccare il resto; rispettare Overpass (servizio gratuito).

## Decisione
Un pacchetto `app/refresh/` nel processo web:

```mermaid
graph TD
    Main["main.py: refresh.start()"] --> Sched["Scheduler (1 thread daemon)"]
    Sched -->|"claim / succeed / fail"| Store[("Store: tabella refresh_jobs<br/>Supabase con DATABASE_URL, altrimenti SQLite")]
    Sched --> Osm["OsmJob (7 g)"]
    Sched --> Lifts["LiftsJob (1 h)"]
    Sched --> Gtfs["GtfsJob (12 h)"]
    Osm -->|"extractor.estrai() + validate()"| Overpass["Overpass API"]
    Lifts --> Scraper["scraper ATM (GitHub raw)"]
    Gtfs -->|"gtfs_watch.check()"| Comune["Open Data Comune + deploy hook OTP"]
    Osm & Lifts & Gtfs -->|"atomic_write"| Files["data/*.json, *.txt"]
    Files --> ORS["ORS_utility / stops.py / statistiche<br/>(rileggono quando cambia il file)"]
    Api["/api/v2/stats .data<br/>/api/v2/health .stale"] --> Sched
```

- **Job** (Template: `run()` procura, controlla, installa; `fingerprint()`; `files`): sa *come*.
- **Scheduler**: sa *quando* e *cosa fare se fallisce*: intervallo dopo un successo, attesa
  esponenziale dopo un errore (`retry_s · 2^(n-1)`, al massimo l'intervallo), un thread per lavoro
  in corso, mai due volte lo stesso.
- **Store**: una riga per lavoro (stato, metadati, ultimi file buoni compressi in zip).
  `claim` è un solo `UPDATE … WHERE next_at <= now AND lease_until <= now`: esclusivo anche con
  più processi o server; una prenotazione di un processo morto scade dopo un'ora.
- **Ripristino all'avvio**: i file dell'ultimo successo tornano su disco prima del primo giro,
  solo se l'impronta della definizione (query + estrattore) è la stessa; se le query cambiano nel
  repository, i dati salvati non valgono e il lavoro riparte subito.
- **Validazione OSM** prima di sostituire: ogni query ha risultati, totale ≥ 80% del precedente
  (`OAM_OSM_MIN_RATIO`), coordinate dentro Milano (al massimo 1% fuori). Scrittura atomica.
- **Id stabili** nell'estrattore (`uuid5` da tipo/id OSM): due estrazioni uguali = file uguale.
- **Osservabilità**: `/api/v2/stats` campo `data` (per fonte: ultimo successo, prossimo
  tentativo, errore, conteggi); `/api/v2/health` campo `stale` con le fonti ferme da oltre 3
  intervalli; la pagina "Come funziona" mostra le date.
- `OAM_REFRESH_JOBS` sceglie le fonti (`all`, `off`, `osm,gtfs`…). Nello stack Docker gli
  ascensori restano a ofelia (`osm,gtfs`).

## Alternative considerate
- **GitHub Actions programmate** che rigenerano i file e fanno commit: scartate dalla persona;
  inoltre ogni settimana 13 MB nella storia di git e un secondo posto dove guardare i guasti.
- **Cron esterno / Render Cron Job**: servizio in più da pagare o configurare; il piano gratuito
  non lo offre.
- **APScheduler / Celery**: dipendenza o infrastruttura (broker) per tre lavori; lo Scheduler
  è 150 righe testate e usa il database che c'è già.
- **Stato in file** (come `gtfs_watch.json`): su Render si perde a ogni riavvio; il database no.
- **Leggere Overpass in diretta a ogni percorso**: lento, fragile, contro le regole d'uso.

## Conseguenze
- Positive: dati che si rinnovano da soli; un dato rotto non entra mai; riavvii e sonno di
  Render non perdono nulla (con `DATABASE_URL`); una fonte nuova è una classe + una riga;
  lo stato di ogni fonte si legge da un URL.
- Negative: il lavoro OSM gira nel processo web (circa 2-5 minuti, ~100 MB di picco una volta a
  settimana); senza `DATABASE_URL` su Render lo stato vive in SQLite sul disco effimero, quindi
  dopo un riavvio si riparte dai file del repository finché il ciclo non li rinnova.
- Rischi e rimedi: Overpass lento o giù → errore registrato, nuovo tentativo dopo 6 h, 12 h…
  dati vecchi intatti; query cambiata in OSM con risultati vuoti → validazione rifiuta;
  calo reale di dati oltre il 20% → serve abbassare `OAM_OSM_MIN_RATIO` (l'errore lo dice).

## Trade-off
Semplicità operativa (nessun servizio in più) prima dell'isolamento: un lavoro pesante condivide
il processo con le richieste. Se un giorno pesasse, lo stesso `Scheduler` gira in un processo a
parte senza cambiare i lavori.
