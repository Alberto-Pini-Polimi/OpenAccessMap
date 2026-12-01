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

## Attenzione: il GTFS scade
`data/OTP_data/staging/Milano-gtfs.zip` copre dal 26/10/2026 al **30/11/2026**. Dopo quella data
OTP non trova corse e i percorsi diventano solo a piedi, anche su Render, che costruisce il grafo
dallo stesso file. Va sostituito con il GTFS aggiornato di AMAT/ATM (portale Open Data del Comune
di Milano) e il grafo ricostruito.

Per provare comunque con il file vecchio: `OAM_ROUTING_TIME=2026-11-27T09:30` (ora di Milano) fa
calcolare i percorsi come in quel momento. Solo per prove, mai in produzione.
