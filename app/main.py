import OTP_routing
import router
import os
import sys
import time
import requests
import bcrypt
import json
import threading
from pathlib import Path
from urllib.parse import urlsplit

from flask import Flask, request, jsonify, send_from_directory, abort

app = Flask(__name__, static_folder=None)
# Chiave della sessione: obbligatoria in produzione. Senza, una chiave casuale per processo
# (le sessioni scadono al riavvio): mai un valore predefinito scritto nel repository.
_secret = os.getenv("FLASK_SECRET_KEY", "").strip()
if not _secret:
    import secrets as _secrets
    print("⚠️ FLASK_SECRET_KEY non impostata: uso una chiave casuale, le sessioni non sopravvivono al riavvio.")
    _secret = _secrets.token_urlsafe(48)
app.secret_key = _secret
app.config.update(
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SECURE=os.getenv("OAM_SECURE_COOKIES", "0") == "1",
)

# Dietro un proxy (Render): l'indirizzo vero del visitatore arriva in X-Forwarded-For. Serve ai
# limiti per indirizzo (tentativi di accesso, percorsi senza account). Numero di proxy fidati.
_hops = int(os.getenv("OAM_PROXY_HOPS", "0") or 0)
if _hops > 0:
    from werkzeug.middleware.proxy_fix import ProxyFix
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=_hops, x_proto=_hops)

# Interfaccia React compilata (web/dist). In sviluppo Vite serve la stessa app su :5173 e
# inoltra /api a questo server.
WEB_DIST = Path(os.getenv("OAM_WEB_DIST", Path(__file__).resolve().parent.parent / "web" / "dist"))

# URL di OpenTripPlanner
OTP_URL = os.getenv("OTP_URL", "http://localhost:8080/otp/transmodel/v3")

# =========================
# OTP helpers
# =========================

def attendi_otp(url_otp, timeout_minuti=10):
    """
    Aspetta finché OTP non risponde. Restituisce True se è pronto, False dopo il timeout
    (mai sys.exit: viene chiamata dentro le richieste e non deve fermare il processo web).
    OAM_OTP_PING_TIMEOUT: secondi di attesa per ogni verifica (sul piano gratuito di Render
    OTP si sveglia lentamente).
    """
    print(f"⏳ Attendo che OpenTripPlanner sia pronto all'indirizzo: {url_otp}")
    ping_timeout = float(os.getenv("OAM_OTP_PING_TIMEOUT", "5"))
    ping_url = url_otp.split("/otp/")[0] + "/otp/" if "/otp/" in url_otp else "http://otp:8080/otp/"
    fine = time.time() + timeout_minuti * 60
    while True:
        try:
            if requests.get(ping_url, timeout=ping_timeout).status_code < 500:
                print("✅ OTP pronto.")
                return True
        except requests.RequestException:
            pass
        if time.time() > fine:
            print("❌ Timeout: OTP non risponde")
            return False
        time.sleep(5)


# =========================
# Password helpers
# =========================

def hash_password(password: str) -> str:
    password_bytes = password.encode("utf-8")
    hashed = bcrypt.hashpw(password_bytes, bcrypt.gensalt())
    return hashed.decode("utf-8")


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        password_bytes = password.encode("utf-8")
        stored_hash_bytes = stored_hash.encode("utf-8")
        return bcrypt.checkpw(password_bytes, stored_hash_bytes)
    except Exception:
        return False


_GEO_CACHE: "dict[tuple[str, str], list]" = {}
_GEO_LOCK = threading.Lock()
_GEO_LAST = [0.0]
GEO_UA = "OpenAccessMap/2.0 (+https://github.com/mchartt/OpenAccessMap)"


@app.route("/api/geocode")
@app.route("/api/v2/geocode")
def api_geocode():
    """
    Endpoint chiamato dal frontend (dashboard.js inline nel template).

    Flusso:
    1. l'utente scrive un indirizzo
    2. il frontend chiama /api/geocode?q=...
    3. qui interroghiamo Nominatim
    4. restituiamo JSON semplificato con label / lat / lon

    Il frontend poi usa quei risultati per:
    - mostrare la lista
    - far scegliere un punto
    - salvare nei campi hidden del form
    """
    q = request.args.get("q", "").strip()[:200]
    lang = request.args.get("lang", "en")[:2]
    if not q:
        return jsonify([])
    key = (q.lower(), lang)
    if key in _GEO_CACHE:
        return jsonify(_GEO_CACHE[key])
    # Politica di Nominatim: al massimo una richiesta al secondo da questo server.
    with _GEO_LOCK:
        wait = 1.0 - (time.monotonic() - _GEO_LAST[0])
        if wait > 0:
            time.sleep(wait)
        _GEO_LAST[0] = time.monotonic()

    try:
        response = requests.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": q,
                "format": "jsonv2",
                "limit": 5,
                "addressdetails": 1,
                "countrycodes": "it",
                # solo l'area di Milano, coerente con la copertura del motore
                "viewbox": "9.04,45.54,9.28,45.39",
                "bounded": 1,
                "accept-language": lang,
            },
            headers={
                # Nominatim richiede uno User-Agent sensato
                "User-Agent": GEO_UA
            },
            timeout=10,
        )
        response.raise_for_status()
        data = response.json()

        # Normalizziamo il formato dei risultati per il frontend
        results = []
        for item in data:
            results.append({
                "label": item.get("display_name", "Risultato"),
                "lat": float(item["lat"]),
                "lon": float(item["lon"]),
            })

        if len(_GEO_CACHE) > 2000:
            _GEO_CACHE.clear()
        _GEO_CACHE[key] = results
        return jsonify(results)

    except Exception as e:
        print(f"Geocoding non riuscito: {e}")
        return jsonify({"error": "geocoding_unavailable"}), 502


# =========================
# Dati per le pagine pubbliche
# =========================

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def _load_osm_stats():
    """Conteggi reali dai file del progetto (calcolati una volta all'avvio)."""
    stats = {"points": 0, "barriers": 0, "motor": 0, "visual": 0, "kerbs": 0, "crossings": 0, "lifts": 0}
    try:
        with open(DATA_DIR / "ORS_data" / "fromOSM.json", encoding="utf-8") as fh:
            items = json.load(fh)
        stats["points"] = len(items)
        for it in items:
            nome = it.get("nome")
            barr = it.get("barrieraPer") or []
            if barr:
                stats["barriers"] += 1
            if "Motoria" in barr:
                stats["motor"] += 1
            if "Visiva" in barr:
                stats["visual"] += 1
            if nome == "Bordo Marciapiede":
                stats["kerbs"] += 1
            elif nome == "Attraversamento Pedonale":
                stats["crossings"] += 1
            elif nome == "Ascensore":
                stats["lifts"] += 1
    except (OSError, ValueError) as e:
        print(f"⚠️ Statistiche OSM non disponibili: {e}")
    return stats


OSM_STATS = _load_osm_stats()

# Numeri del film della copertina (calcolati da film/scripts/estrai.py sullo stesso grafo OSM)
FILM_STATS = {"usualM": 1878, "usualKerbs": 17, "accessM": 2157}


def load_station_baseline():
    """Stazioni della metro dalla baseline giornaliera: (non accessibili, totale)."""
    try:
        with open(DATA_DIR / "OTP_data" / "daily_accessibility_baseline.json", encoding="utf-8") as fh:
            data = json.load(fh)
        closed = sorted(name.title() for name, ok in data.items() if not ok)
        return closed, len(data)
    except (OSError, ValueError):
        return [], 0


EXAMPLES = [
    {"id": 1, "key": "ex1", "wheel": True, "transit": True, "speed": 5},
    {"id": 2, "key": "ex2", "wheel": True, "transit": True, "speed": 1},
    {"id": 3, "key": "ex3", "wheel": True, "transit": False, "speed": 5},
    {"id": 4, "key": "ex4", "wheel": True, "transit": True, "speed": 5},
    {"id": 5, "key": "ex5", "wheel": True, "transit": True, "speed": 5},
    {"id": 6, "key": "ex6", "wheel": True, "transit": False, "speed": 5},
]



def parse_speed(raw, default=4.0):
    """km/h tra 0,5 e 10; None se fuori intervallo, default se vuoto o non numerico."""
    if raw is None or raw == "":
        return default
    try:
        v = float(str(raw).replace(",", "."))
    except (TypeError, ValueError):
        return default
    return v if 0.5 <= v <= 10 else None


# Percorsi d'esempio, senza account
DEBUG_INPUTS = {
    1: ((45.487047, 9.1977011), (45.480357, 9.2109589), False, 5),
    2: ((45.487047, 9.1977011), (45.480357, 9.2109589), False, 1),
    3: ((45.4636319, 9.1830183), (45.462278, 9.1861004), True, 5),
    4: ((45.4684915, 9.1819853), (45.4632501, 9.1841895), False, 5),
    5: ((45.4667204, 9.1653304), (45.453304, 9.2305929), False, 5),
    6: ((45.4667204, 9.1653304), (45.453304, 9.2305929), True, 5),
}


_EXAMPLE_CACHE = {}  # (path_id, ora) -> (html della mappa, dati dei tratti, ora di calcolo)




# =========================
# Interfaccia React (SPA)
# =========================

@app.route("/robots.txt")
def robots():
    return app.response_class("User-agent: *\nDisallow: /api/\n", mimetype="text/plain")


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def spa(path):
    """File compilati da web/dist; ogni altro indirizzo riceve index.html (il router React decide)."""
    if path.startswith("api/"):
        return jsonify({"error": {"code": "not_found"}}), 404
    if path.startswith("assets/") and not (WEB_DIST / path).is_file():
        abort(404)
    target = (WEB_DIST / path).resolve()
    if path and WEB_DIST.resolve() in target.parents and target.is_file():
        resp = send_from_directory(WEB_DIST, path)
        if path.startswith("assets/"):
            resp.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        return resp
    if not (WEB_DIST / "index.html").is_file():
        return ("Interfaccia non compilata: esegui `npm run build` in web/.", 503)
    resp = send_from_directory(WEB_DIST, "index.html")
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.after_request
def _security_headers(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    return resp


from api import create_api  # noqa: E402

app.register_blueprint(create_api(sys.modules[__name__]))


def create_app():
    """Punto d'ingresso per un server WSGI (waitress su Render)."""
    return app


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
