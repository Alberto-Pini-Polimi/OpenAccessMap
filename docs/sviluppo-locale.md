# Provare il sito in locale con il backend vero

Servono Java 21, Python 3.10+, Node 22. Nessuna chiave da mettere nel codice.

## 1. OpenTripPlanner (orari dei mezzi)
```bash
mkdir -p ~/otp-work/graph && cd ~/otp-work
curl -o otp.jar https://repo1.maven.org/maven2/org/opentripplanner/otp-shaded/2.7.0/otp-shaded-2.7.0.jar
cp /percorso/OpenAccessMap/data/OTP_data/*.json graph/
cp /percorso/OpenAccessMap/data/OTP_data/staging/* graph/
java -Xmx6g -jar otp.jar --build --save graph      # circa 2 minuti
java -Xmx4g -jar otp.jar --load --port 8080 graph  # resta acceso
```

## 2. Interfaccia e API
```bash
cd web && npm ci && npm run build && cd ..
python -m venv .venv && .venv/bin/pip install -r app/requirements.txt
cd app
FLASK_SECRET_KEY=una-chiave-lunga ORS_API_KEY=la-tua-chiave-openrouteservice \
OTP_URL=http://127.0.0.1:8080/otp/transmodel/v3 ../.venv/bin/python main.py
```
Il sito risponde su http://127.0.0.1:5000. Per lavorare sull'interfaccia con il ricaricamento
automatico: `cd web && npm run dev` (porta 5173, inoltra `/api` a Flask).

## Orari dei mezzi (GTFS) e giorni scoperti
Il Comune di Milano pubblica gli orari a blocchi di qualche settimana. `app/dailyGTFSzipUpdater.py`
(serverRoutine ogni 4 ore, build di OTP su Render) cerca sul portale Open Data del Comune il GTFS
più recente e sostituisce `data/OTP_data/staging/Milano-gtfs.zip` solo se copre giorni più avanti;
poi scrive il periodo coperto in `data/OTP_data/gtfs_coverage.json`. Con `OAM_GTFS_URL` si indica
direttamente lo ZIP da scaricare.

Nei giorni dopo la fine del file (es. dal 1/12/2026 con il file che finisce il 30/11) i percorsi
usano gli **orari stimati**: se OTP non trova mezzi, si ricalcola con lo stesso giorno della
settimana e la stessa ora dell'ultima settimana coperta, e l'interfaccia lo dice con un avviso
(`schedule.estimated` nella risposta di `/api/v2/route`). Il grafo di OTP va comunque ricostruito
quando arriva il file nuovo.

`OAM_ROUTING_TIME=2026-11-27T09:30` (ora di Milano) resta per le prove: calcola come in quel momento.

## Account: SQLite o Supabase
Senza `DATABASE_URL` gli account stanno in SQLite (`DATABASE_PATH`). Con `DATABASE_URL` (stringa di
connessione PostgreSQL di Supabase, "Transaction pooler") stanno su Supabase; le tabelle si creano
da sole. Per provare in locale con PostgreSQL:
`DATABASE_URL=postgresql://postgres@localhost:5432/postgres python main.py`.

## Aggiornamento automatico su Render
`.github/workflows/aggiorna-orari.yml` ogni giorno alle 04:17 UTC controlla il GTFS del Comune
(`https://dati.comune.milano.it/gtfs.zip`). Se è cambiato aggiorna `data/OTP_data/gtfs_coverage.json`
e `data/OTP_data/gtfs_source.json`; se non è cambiato ma sono passati 7 giorni aggiorna solo il
secondo. Il commit su `main` fa ricostruire a Render i servizi collegati a `main` (OTP scarica il
GTFS e ricostruisce il grafo, il sito rilegge il periodo coperto). Si lancia anche a mano da GitHub,
scheda Actions, "Aggiorna orari dei mezzi". Requisito: su Render i servizi `openaccessmap` e
`openaccessmap-otp` devono essere collegati al branch `main`.
