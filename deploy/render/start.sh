#!/bin/sh
# Avvio del servizio web su Render gratuito.
set -eu
cd /app
PORT="${PORT:-10000}"
LOG() { echo "[start] $*"; }

if [ -z "${FLASK_SECRET_KEY:-}" ]; then
  # Senza chiave impostata nel pannello di Render: chiave casuale (le sessioni scadono al riavvio).
  FLASK_SECRET_KEY="$(python -c 'import secrets;print(secrets.token_hex(32))')"; export FLASK_SECRET_KEY
  LOG "FLASK_SECRET_KEY non impostata: generata per questa esecuzione"
fi

# Sveglia OpenTripPlanner (servizio separato che dorme dopo 15 minuti) e lo tiene sveglio
# finché questo servizio è sveglio; controllo orario delle stazioni come lo scheduler del team.
OTP_BASE="$(printf '%s' "${OTP_URL:-}" | sed 's#/otp/.*#/otp/#')"
( while true; do [ -n "$OTP_BASE" ] && python - "$OTP_BASE" <<'PY' || true
import sys, urllib.request
try: urllib.request.urlopen(sys.argv[1], timeout=90)
except Exception as e: print("[start] OTP non ancora pronto:", e)
PY
  sleep 600; done ) &
( while true; do sleep 3600; python app/hourlyMonitor.py || LOG "controllo orario non riuscito"; done ) &

APP="waitress-serve --listen=0.0.0.0:${PORT} --threads=8 --channel-timeout=240 --call main:create_app"
if [ -n "${DATABASE_URL:-}" ]; then
  # Account su Supabase (PostgreSQL): niente da ripristinare, il database vive fuori dal server.
  LOG "database degli account: Supabase (DATABASE_URL)"
  cd /app/app && exec $APP
fi
if [ -n "${LITESTREAM_ACCESS_KEY_ID:-}" ] && [ -n "${LITESTREAM_SECRET_ACCESS_KEY:-}" ]; then
  LOG "ripristino del database da Supabase (se esiste una copia)"
  litestream restore -config deploy/litestream.yml -if-db-not-exists -if-replica-exists /app/data/database.db
  exec litestream replicate -config deploy/litestream.yml -exec "sh -c 'cd /app/app && $APP'"
fi
LOG "ATTENZIONE: Litestream non configurato, account e preferiti si perdono a ogni riavvio"
cd /app/app && exec $APP
