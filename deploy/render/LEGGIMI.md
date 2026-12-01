# OpenAccessMap su Render (piano gratuito), interfaccia del redesign 2026

Stessi due servizi già creati nello spazio di lavoro Render (regione Frankfurt):

| Servizio | Indirizzo | Dockerfile | Cosa fa |
|---|---|---|---|
| `openaccessmap` | https://openaccessmap.onrender.com | `deploy/render/Dockerfile.web` | interfaccia Flask (copertina, planner, profilo...) |
| `openaccessmap-otp` | https://openaccessmap-otp.onrender.com | `deploy/render/Dockerfile.otp` | OpenTripPlanner con il grafo di Milano (300 MB di heap) |

I percorsi dei Dockerfile sono gli stessi della versione precedente: per pubblicare questa
interfaccia basta collegare i servizi a questo branch.

## Passare a questo branch
Per ciascuno dei due servizi: Dashboard → servizio → **Settings** → **Build & Deploy** →
**Branch** → `claude/lucid-noether-4r7ok9` → Save. Render ricostruisce e pubblica da solo; da quel
momento ogni push sul branch si ripubblica.

## Variabili (già impostate nel pannello, restano valide)
`OTP_URL`, `OAM_OTP_PING_TIMEOUT=20`, `ORS_API_KEY`, `FLASK_SECRET_KEY`, `LITESTREAM_BUCKET`.

**Account su Supabase (consigliato)**: `DATABASE_URL` = stringa di connessione del progetto
Supabase (Project Settings → Database → Connection string → "Transaction pooler", porta 6543,
con la password del database al posto di `[YOUR-PASSWORD]`). Le tabelle `users`, `favourites` e
`recent_routes` si creano da sole al primo avvio, con Row Level Security attiva (nessun accesso
dalle API pubbliche di Supabase: le legge solo il server). Valore segreto solo nel pannello di
Render, mai nel repository. Con `DATABASE_URL` impostata Litestream non serve.

In alternativa (SQLite copiato su Supabase Storage), per non perdere account e luoghi a ogni riavvio: `LITESTREAM_ENDPOINT`,
`LITESTREAM_REGION`, `LITESTREAM_ACCESS_KEY_ID`, `LITESTREAM_SECRET_ACCESS_KEY` (Supabase →
Project Settings → Storage → S3 Connection). Valori segreti solo nel pannello, mai nel repository.

## Limiti del piano gratuito
- Dopo 15 minuti senza visite i servizi si fermano: la prima visita attende circa 1 minuto e il
  primo calcolo di un percorso 30-60 s (OTP si sveglia; la pagina mostra l'attesa).
- CPU ridotta: i calcoli successivi richiedono qualche secondo.
- 750 ore gratuite al mese condivise nello spazio di lavoro: da controllare in Billing.
- Il server web è waitress (non il server di sviluppo di Flask).
