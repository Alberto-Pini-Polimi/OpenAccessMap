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

# Interfaccia React compilata (frontend/dist). In sviluppo Vite serve la stessa app su :5173 e
# inoltra /api a questo server.
WEB_DIST = Path(os.getenv("OAM_WEB_DIST", Path(__file__).resolve().parent.parent / "frontend" / "dist"))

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
GEO_LIMIT = 6
# Area di Milano coperta dal motore: ovest, sud, est, nord
GEO_BBOX = (9.04, 45.39, 9.28, 45.54)
GEO_CENTER = (45.4642, 9.1900)
# Una sola sessione HTTP: connessioni riusate e due nuovi tentativi se la connessione cade.
_GEO_HTTP = requests.Session()
_GEO_HTTP.headers["User-Agent"] = GEO_UA
_GEO_HTTP.mount("https://", requests.adapters.HTTPAdapter(
    max_retries=requests.adapters.Retry(total=2, backoff_factor=0.2, allowed_methods=["GET"],
                                        status_forcelist=[502, 503, 504])))


def _photon_label(props: dict) -> "tuple[str, str]":
    """Etichetta leggibile da un risultato Photon, più la chiave per riconoscere i doppioni."""
    name = (props.get("name") or "").strip()
    street = (props.get("street") or "").strip()
    number = (props.get("housenumber") or "").strip()
    address = f"{street} {number}".strip() if street else ""
    primary = name or address
    parts = [primary]
    if name and address and address.lower() != name.lower():
        parts.append(address)
    area = props.get("district") or props.get("locality")
    if area and area.lower() not in primary.lower():
        parts.append(area)
    city = " ".join(x for x in (props.get("postcode"), props.get("city")) if x)
    if city:
        parts.append(city)
    label = ", ".join(p for p in parts if p)
    # Una via lunga è divisa in OSM in più tratti (anche con CAP diversi): un solo suggerimento.
    key = f"{primary.lower()}|{(props.get('city') or '').lower()}"
    return label, key


def _geocode_photon(q: str, lang: str) -> list:
    """Photon (komoot): dati OpenStreetMap, pensato per i suggerimenti mentre si scrive."""
    w, s, e, n = GEO_BBOX
    params = {
        "q": q,
        "limit": GEO_LIMIT * 2,
        "bbox": f"{w},{s},{e},{n}",
        "lat": GEO_CENTER[0],
        "lon": GEO_CENTER[1],
    }
    # Photon accetta solo queste lingue; senza, restituisce i nomi locali (italiano a Milano).
    if lang in ("en", "de", "fr"):
        params["lang"] = lang
    # Un solo tentativo e attesa breve: se Photon non risponde si passa subito alla fonte dopo.
    r = requests.get("https://photon.komoot.io/api/", params=params, headers={"User-Agent": GEO_UA}, timeout=2.5)
    r.raise_for_status()
    out = []
    for f in r.json().get("features", []):
        lon, lat = f["geometry"]["coordinates"][:2]
        label, key = _photon_label(f.get("properties") or {})
        if label:
            out.append({"label": label, "lat": float(lat), "lon": float(lon), "_key": key})
    return out


def _geocode_ors(q: str, lang: str) -> list:
    """
    Autocompletamento di openrouteservice (Pelias), con la stessa chiave dei percorsi a piedi.
    Tollera parole a metà; limite del piano gratuito ~1000 richieste al giorno.
    """
    api_key = os.getenv("ORS_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("ORS_API_KEY non impostata")
    w, s, e, n = GEO_BBOX
    r = _GEO_HTTP.get(
        "https://api.heigit.org/pelias/v1/autocomplete",
        params={
            "text": q,
            "focus.point.lat": GEO_CENTER[0],
            "focus.point.lon": GEO_CENTER[1],
            "boundary.rect.min_lon": w,
            "boundary.rect.min_lat": s,
            "boundary.rect.max_lon": e,
            "boundary.rect.max_lat": n,
            "lang": lang,
            "size": GEO_LIMIT * 2,
        },
        headers={"Authorization": api_key},
        timeout=5,
    )
    r.raise_for_status()
    out = []
    for f in r.json().get("features", []):
        p = f.get("properties") or {}
        lon, lat = f["geometry"]["coordinates"][:2]
        # "Via Torino, Milano, MI, Italia" -> "Via Torino, Milano"
        parts = [x.strip() for x in (p.get("label") or "").split(",")]
        parts = [x for x in parts if x and x not in ("Italia", "Italy", p.get("region_a") or "-")]
        label = ", ".join(parts)
        if label:
            out.append({"label": label, "lat": float(lat), "lon": float(lon), "_key": label.lower()})
    return out


# Photon pubblico a volte rifiuta gli IP condivisi dei server: dopo un errore lo si salta per
# 30 minuti (per ogni processo del server), così le ricerche non aspettano il suo timeout.
_PHOTON_DOWN_UNTIL = [0.0]


def _geocode_nominatim(q: str, lang: str) -> list:
    """Nominatim, di riserva. Politica d'uso: al massimo una richiesta al secondo da questo server."""
    with _GEO_LOCK:
        wait = 1.0 - (time.monotonic() - _GEO_LAST[0])
        if wait > 0:
            time.sleep(wait)
        _GEO_LAST[0] = time.monotonic()
    w, s, e, n = GEO_BBOX
    r = _GEO_HTTP.get(
        "https://nominatim.openstreetmap.org/search",
        params={
            "q": q,
            "format": "jsonv2",
            "limit": GEO_LIMIT,
            "countrycodes": "it",
            "viewbox": f"{w},{n},{e},{s}",
            "bounded": 1,
            "accept-language": lang,
        },
        timeout=6,
    )
    r.raise_for_status()
    # Quando blocca gli IP condivisi Nominatim risponde con una pagina HTML: .json() fallisce.
    return [
        {
            # Senza regione e nazione: "Via X, Quartiere, Milano"
            "label": ", ".join([p.strip() for p in (it.get("display_name") or "Risultato").split(",")
                                if p.strip() not in ("Italia", "Lombardia")][:4]),
            "lat": float(it["lat"]),
            "lon": float(it["lon"]),
            "_key": (it.get("display_name") or "").split(",")[0].strip().lower(),
        }
        for it in r.json()
    ]


def _merge_geo(*lists) -> list:
    """Unisce i risultati togliendo i doppioni (stessa etichetta o punti a meno di ~30 m)."""
    out, keys = [], set()
    for lst in lists:
        for it in lst:
            key = it.pop("_key", None) or it["label"].lower()
            near = any(abs(o["lat"] - it["lat"]) < 0.0003 and abs(o["lon"] - it["lon"]) < 0.0004
                       and o["label"].split(",")[0].lower() == it["label"].split(",")[0].lower()
                       for o in out)
            if key in keys or near:
                continue
            keys.add(key)
            out.append(it)
            if len(out) >= GEO_LIMIT:
                return out
    return out


@app.route("/api/geocode")
@app.route("/api/v2/geocode")
def api_geocode():
    """
    Suggerimenti di indirizzi e luoghi per il campo di ricerca: [{label, lat, lon}].

    Fonti: Photon (tollera parole a metà, nomi di luoghi), poi l'autocompletamento di
    openrouteservice, infine Nominatim. 502 solo se falliscono tutte.
    """
    q = request.args.get("q", "").strip()[:200]
    lang = request.args.get("lang", "en")[:2]
    if not q:
        return jsonify([])
    key = (q.lower(), lang)
    if key in _GEO_CACHE:
        return jsonify(_GEO_CACHE[key])

    # Fonti in ordine: la prima che trova qualcosa vince. 502 solo se falliscono tutte.
    sources = []
    if time.monotonic() >= _PHOTON_DOWN_UNTIL[0]:
        sources.append(("Photon", _geocode_photon))
    sources += [("openrouteservice", _geocode_ors), ("Nominatim", _geocode_nominatim)]
    found, failures = [], 0
    for name, fn in sources:
        try:
            found = fn(q, lang)
        except Exception as e:
            failures += 1
            if fn is _geocode_photon:
                _PHOTON_DOWN_UNTIL[0] = time.monotonic() + 1800
            print(f"Geocoding {name} non riuscito: {type(e).__name__}: {str(e)[:200]}")
            continue
        if found:
            break
    if failures == len(sources):
        return jsonify({"error": "geocoding_unavailable"}), 502

    results = _merge_geo(found)
    if len(_GEO_CACHE) > 2000:
        _GEO_CACHE.clear()
    _GEO_CACHE[key] = results
    return jsonify(results)


# =========================
# Dati per le pagine pubbliche
# =========================

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


def _load_osm_stats():
    """Conteggi reali dal file degli ostacoli (vedi osm_stats: si ricalcolano quando cambia)."""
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


_OSM_STATS_CACHE: dict = {"mtime": None, "stats": None}


def osm_stats():
    """Conteggi OSM, ricalcolati solo quando l'aggiornamento automatico cambia il file."""
    try:
        mtime = (DATA_DIR / "ORS_data" / "fromOSM.json").stat().st_mtime_ns
    except OSError:
        mtime = None
    if _OSM_STATS_CACHE["mtime"] != mtime or _OSM_STATS_CACHE["stats"] is None:
        _OSM_STATS_CACHE.update(mtime=mtime, stats=_load_osm_stats())
    return _OSM_STATS_CACHE["stats"]


OSM_STATS = osm_stats()  # compatibilità: valore all'avvio


def _preload_obstacles():
    """Carica in memoria l'archivio degli ostacoli, così il primo percorso non aspetta la lettura."""
    try:
        import ORS_utility
        n = len(ORS_utility.archivioElementi(DATA_DIR / "ORS_data"))
        print(f"Archivio ostacoli in memoria: {n} elementi")
    except Exception as e:
        print(f"Archivio ostacoli non precaricato: {type(e).__name__}: {e}")


threading.Thread(target=_preload_obstacles, name="preload-ostacoli", daemon=True).start()

# Numeri della storia della copertina (calcolati una volta sullo stesso grafo OSM)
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
    """File compilati da frontend/dist; ogni altro indirizzo riceve index.html (il router React decide)."""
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
        return ("Interfaccia non compilata: esegui `npm run build` in frontend/.", 503)
    resp = send_from_directory(WEB_DIST, "index.html")
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.after_request
def _security_headers(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    return resp


import gtfs_watch  # noqa: E402,F401  (stato degli orari per /api/v2/stats)
import refresh  # noqa: E402

# Aggiornamento automatico dei dati (OSM, ascensori, orari): un thread nel processo web.
# Vedi app/refresh/ e docs/manutenzione.md; OAM_REFRESH_JOBS=off lo spegne.
refresh.start()


from api import create_api  # noqa: E402

app.register_blueprint(create_api(sys.modules[__name__]))


def create_app():
    """Punto d'ingresso per un server WSGI (waitress su Render)."""
    return app


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
