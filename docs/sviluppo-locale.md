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

## Orari dei mezzi (GTFS): aggiornamento automatico
- `app/gtfs_fetch.py` scarica il GTFS ufficiale (`https://dati.comune.milano.it/gtfs.zip`) e lo usa
  se copre almeno quanto quello presente. Se gli orari finiscono entro 14 giorni, ripete le ultime
  4 settimane (stesso giorno della settimana) fino a 60 giorni da oggi: sono **orari stimati** e il
  sito mostra un avviso finché il Comune non pubblica i nuovi. Lo stato va in
  `data/OTP_data/gtfs_status.json` (letto da `/api/v2/stats`).
- Lo script gira: nella build di OTP su Render (`deploy/render/Dockerfile.otp`), nella build del
  sito (`--status-only`, per l'avviso), e nella routine dello stack Docker (`serverRoutine.sh`,
  ogni 4 ore).
- `.github/workflows/aggiorna-orari.yml` ogni giorno alle 04:17 UTC controlla se il file del
  Comune è cambiato (ETag) o se l'ultimo aggiornamento ha più di 7 giorni: in quel caso fa un
  commit di `data/OTP_data/gtfs_source.json` su `main`, e Render ricostruisce i servizi collegati
  a `main`. Si può lanciare a mano da GitHub, scheda Actions, "Aggiorna orari dei mezzi".

Per provare in locale con un orario fisso: `OAM_ROUTING_TIME=2026-11-27T09:30` (solo prove).
