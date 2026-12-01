import OTP_routing
import router
import os
import sqlite3
import time
import requests
import sys
import bcrypt
import traceback
import json
from functools import wraps
from pathlib import Path
from urllib.parse import urlsplit
import math

from flask import (
    Flask,
    render_template,
    request,
    redirect,
    url_for,
    session,
    flash,
    jsonify,
    send_from_directory,
    abort,
)

from DB.database import (
    get_connection,
    create_user,
    get_user_by_username,
    get_user_by_email,
    get_user_favourites,
    add_favourite,
    get_user_by_id,
    update_user_profile,
    update_user_password,
    delete_user,
    rename_favourite_by_id,
    delete_favourite_by_id,
)
from i18n import init_app as init_i18n, t, LANGS, get_lang

app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "dev-secret-key-change-me")
app.config.update(SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_HTTPONLY=True)
init_i18n(app)


# =========================
# CSRF: un token per sessione, controllato su ogni POST
# =========================

import secrets


def csrf_token():
    if "csrf" not in session:
        session["csrf"] = secrets.token_urlsafe(32)
    return session["csrf"]


@app.context_processor
def _inject_csrf():
    return {"csrf_token": csrf_token}


@app.before_request
def _check_csrf():
    if request.method == "POST":
        sent = request.form.get("csrf_token", "")
        if not sent or not secrets.compare_digest(sent.encode(), session.get("csrf", "").encode()):
            abort(400)


@app.errorhandler(400)
def bad_request(_e):
    return render_template("pages/error.html", message=t("err_csrf")), 400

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


# =========================
# Utils
# =========================

def get_logged_user():
    """
    Recupera i dati minimi dell'utente loggato dalla sessione Flask.
    Se non c'è user_id, l'utente non è autenticato.
    """
    user_id = session.get("user_id")
    username = session.get("username")
    if not user_id:
        return None
    return {"id": user_id, "username": username}


def build_point_from_form(prefix: str):
    """
    Costruisce il punto 'from' o 'to' leggendo i campi hidden:
    - from_lat / from_lon
    - to_lat / to_lon

    Questi campi vengono riempiti dal frontend quando l'utente seleziona
    un indirizzo dalla lista dei risultati geocodificati.

    prefix sarà quindi "from" oppure "to".
    """
    lat = request.form.get(f"{prefix}_lat", "").strip().replace(",", ".")
    lon = request.form.get(f"{prefix}_lon", "").strip().replace(",", ".")

    if not lat or not lon:
        raise ValueError(f"Seleziona un indirizzo valido per {prefix}")

    try:
        lat = float(lat)
        lon = float(lon)
    except ValueError:
        raise ValueError(f"Coordinate non valide per {prefix}")

    return {
        "coordinates": {
            "latitude": lat,
            "longitude": lon,
        }
    }


def point_from_favourite(fav):
    """
    Converte un preferito salvato nel formato atteso dal payload OTP.
    """
    return {
        "coordinates": {
            "latitude": fav["latitude"],
            "longitude": fav["longitude"],
        }
    }


# =========================
# API geocoding
# =========================

@app.route("/api/geocode")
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
    q = request.args.get("q", "").strip()
    if not q:
        return jsonify([])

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
                "accept-language": get_lang(),
            },
            headers={
                # Nominatim richiede uno User-Agent sensato
                "User-Agent": "route-app/1.0"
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


class FormError(Exception):
    """Errore di compilazione del form: porta la chiave del messaggio da mostrare."""


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not session.get("user_id"):
            flash(t("need_login"), "info")
            return redirect(url_for("login", next=request.full_path.rstrip("?")))
        return view(*args, **kwargs)
    return wrapped


def current_user_row(conn):
    user_id = session.get("user_id")
    return get_user_by_id(conn, user_id) if user_id else None


def user_prefs(row):
    """Preferenze con valori predefiniti se le colonne mancano."""
    keys = row.keys() if row is not None else []
    return {
        "wheelchair": bool(row["pref_wheelchair"]) if "pref_wheelchair" in keys else True,
        "on_foot": bool(row["pref_on_foot"]) if "pref_on_foot" in keys else False,
        "speed": float(row["pref_speed"]) if "pref_speed" in keys else 4.0,
    }


def safe_next(target):
    """Accetta solo percorsi interni per il redirect dopo il login (niente //host, \\host, caratteri di controllo)."""
    if not target or "\\" in target or any(ord(c) < 32 for c in target):
        return None
    parts = urlsplit(target)
    if target.startswith("/") and not target.startswith("//") and not parts.scheme and not parts.netloc:
        return target
    return None


def parse_speed(raw, default=4.0):
    try:
        v = float(str(raw).replace(",", "."))
    except (TypeError, ValueError):
        return default
    return v if 0.5 <= v <= 10 else None


# =========================
# Routes
# =========================

@app.route("/lang/<code>")
def set_lang(code):
    if code in LANGS:
        session["lang"] = code
    return redirect(safe_next(request.args.get("next")) or url_for("home"))


@app.route("/")
def home():
    """Copertina pubblica: resta visibile anche a chi ha già fatto l'accesso."""
    closed, total = load_station_baseline()
    return render_template(
        "pages/landing.html",
        stats=OSM_STATS, film=FILM_STATS, closed_stations=closed, total_stations=total,
        examples=EXAMPLES,
    )


@app.route("/home")
@login_required
def user_home():
    conn = get_connection()
    row = current_user_row(conn)
    if row is None:
        conn.close()
        session.clear()
        return redirect(url_for("login"))
    favourites = get_user_favourites(conn, row["id"])
    conn.close()
    closed, total = load_station_baseline()
    return render_template(
        "pages/home.html", user=row, prefs=user_prefs(row), favourites=favourites,
        fav_json=[{"id": f["id"], "label": f["label"], "lat": f["latitude"], "lon": f["longitude"]} for f in favourites],
        closed_stations=closed, total_stations=total, examples=EXAMPLES,
    )


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        conn = get_connection()
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "")
        user = get_user_by_username(conn, username)
        conn.close()

        if not user:
            return render_template("pages/login.html", error_field="username", error=t("err_user_not_found"), username=username), 400
        # i vecchi form toglievano gli spazi ai bordi della password: accettiamo anche quella forma
        ok = verify_password(password, user["password_hash"]) or (
            password != password.strip() and verify_password(password.strip(), user["password_hash"]))
        if not ok:
            return render_template("pages/login.html", error_field="password", error=t("err_wrong_password"), username=username), 400

        session["user_id"] = user["id"]
        session["username"] = user["username"]
        flash(t("ok_welcome", name=user["username"]), "success")
        return redirect(safe_next(request.args.get("next")) or url_for("user_home"))

    return render_template("pages/login.html")


@app.route("/signup", methods=["GET", "POST"])
def signup():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        mobility_problem = request.form.get("mobility_problem", "").strip() or None
        form = {"username": username, "email": email, "mobility_problem": mobility_problem or ""}

        def fail(field, key):
            return render_template("pages/signup.html", error_field=field, error=t(key), form=form), 400

        if not username or not email or not password:
            return fail("username" if not username else "email" if not email else "password", "err_required")
        if len(password) < 8:
            return fail("password", "err_password_short")
        if len(password.encode("utf-8")) > 72:
            return fail("password", "err_password_long")

        conn = get_connection()
        try:
            if get_user_by_username(conn, username):
                return fail("username", "err_username_taken")
            if get_user_by_email(conn, email):
                return fail("email", "err_email_taken")
            create_user(conn=conn, username=username, email=email,
                        password_hash=hash_password(password), mobility_problem=mobility_problem)
        except sqlite3.IntegrityError:
            return fail("username", "err_username_taken")
        finally:
            conn.close()

        flash(t("ok_signup"), "success")
        return redirect(url_for("login"))

    return render_template("pages/signup.html", form={})


@app.route("/logout")
def logout():
    lang = session.get("lang")
    session.clear()
    if lang:
        session["lang"] = lang
    flash(t("ok_logout"), "success")
    return redirect(url_for("home"))


def render_result(input_vars, result_map, result_data, example=None):
    return render_template(
        "pages/result.html",
        inputQueryVars=input_vars,
        result=result_map.getMappaInHTML(),
        resultData=result_data,
        example=example,
    )


@app.route("/dashboard", methods=["GET", "POST"])
@login_required
def dashboard():
    """Planner. GET mostra il form; POST calcola il percorso (stessi campi di prima)."""
    conn = get_connection()
    row = current_user_row(conn)
    if row is None:
        conn.close()
        session.clear()
        return redirect(url_for("login"))
    favourites = get_user_favourites(conn, row["id"])
    prefs = user_prefs(row)

    def back(key=None, details=None, **kw):
        conn.close()
        if key:
            flash(t(key, **kw), "error")
        return render_template("pages/planner.html", favourites=favourites, prefs=prefs,
                               form=request.form, details=details), (400 if key else 200)

    if request.method == "GET":
        conn.close()
        own = {str(f["id"]) for f in favourites}
        preset = {k: v for k, v in (("from_favourite", request.args.get("from")), ("to_favourite", request.args.get("to"))) if v in own}
        return render_template("pages/planner.html", favourites=favourites, prefs=prefs, form=preset)

    speed = parse_speed(request.form.get("speed"), prefs["speed"])
    if speed is None:
        return back("err_speed")

    def point(prefix):
        mode = request.form.get(f"{prefix}_mode", "manual")
        if mode == "favourite":
            fav_id = request.form.get(f"{prefix}_favourite")
            selected = next((f for f in favourites if str(f["id"]) == str(fav_id)), None)
            if not selected:
                raise FormError("err_fav_invalid")
            return point_from_favourite(selected)
        try:
            obj = build_point_from_form(prefix)
        except ValueError:
            raise FormError("err_pick_from" if prefix == "from" else "err_pick_to")
        if request.form.get(f"save_{prefix}"):
            label = request.form.get(f"{prefix}_label", "").strip()
            if label:
                try:
                    add_favourite(conn, row["id"], label, obj["coordinates"]["latitude"], obj["coordinates"]["longitude"])
                except sqlite3.IntegrityError:
                    flash(t("err_label_exists", label=label), "error")
        return obj

    try:
        from_obj = point("from")
        to_obj = point("to")
    except FormError as e:
        return back(str(e.args[0]))

    if not attendi_otp(OTP_URL, timeout_minuti=3):
        return back("err_otp")

    wheelchair = request.form.get("wheelchair") == "on"
    on_foot = request.form.get("on_foot") == "on"
    try:
        result_map, result_data = router.route(
            from_obj=from_obj, to_obj=to_obj, on_foot=on_foot, wheelchair=wheelchair,
            walkSpeed=speed / 3.6,  # km/h -> m/s
        )
    except RuntimeError:
        return back("err_outside")
    except Exception:
        details = traceback.format_exc()
        print("=== ERROR DETAILS ===\n" + details)
        return back("err_route", details=details if app.debug else None)

    conn.close()
    input_vars = {
        "from_coordinates": from_obj.get("coordinates"),
        "to_coordinates": to_obj.get("coordinates"),
        "from_label": request.form.get("from_display", "").strip(),
        "to_label": request.form.get("to_display", "").strip(),
        "on_foot": on_foot, "wheelchair": wheelchair, "speed": speed,
        "dateTime": OTP_routing.get_now_local_iso(),
    }
    return render_result(input_vars, result_map, result_data)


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


@app.route("/robots.txt")
def robots():
    return app.response_class("User-agent: *\nDisallow: /debug-route\nDisallow: /api/\n", mimetype="text/plain")


@app.route("/debug-route")
def debug_route():
    path_id = request.args.get("path_id", type=int)
    if path_id not in DEBUG_INPUTS:
        abort(404)
    (a, b, on_foot, speed_kmh) = DEBUG_INPUTS[path_id]
    example = next(e for e in EXAMPLES if e["id"] == path_id)
    hour_key = (path_id, time.strftime("%Y%m%d%H"))
    cached = _EXAMPLE_CACHE.get(hour_key)
    if cached:
        map_html, result_data, when = cached
        return render_template("pages/result.html", inputQueryVars={
            "from_coordinates": {"latitude": a[0], "longitude": a[1]}, "to_coordinates": {"latitude": b[0], "longitude": b[1]},
            "from_label": "", "to_label": "", "on_foot": on_foot, "wheelchair": True, "speed": float(speed_kmh), "dateTime": when,
        }, result=map_html, resultData=result_data, example=example)
    if not attendi_otp(OTP_URL, timeout_minuti=3):
        flash(t("err_otp"), "error")
        return redirect(url_for("home") + "#examples")
    from_obj = {"coordinates": {"latitude": a[0], "longitude": a[1]}}
    to_obj = {"coordinates": {"latitude": b[0], "longitude": b[1]}}
    try:
        result_map, result_data = router.route(
            from_obj=from_obj, to_obj=to_obj, on_foot=on_foot, wheelchair=True, walkSpeed=speed_kmh / 3.6,
        )
    except Exception:
        print("=== ERROR DETAILS ===\n" + traceback.format_exc())
        flash(t("err_route"), "error")
        return redirect(url_for("home") + "#examples")
    when = OTP_routing.get_now_local_iso()
    map_html = result_map.getMappaInHTML()
    _EXAMPLE_CACHE.clear() if len(_EXAMPLE_CACHE) > 24 else None
    _EXAMPLE_CACHE[hour_key] = (map_html, result_data, when)
    input_vars = {
        "from_coordinates": from_obj["coordinates"], "to_coordinates": to_obj["coordinates"],
        "from_label": "", "to_label": "",
        "on_foot": on_foot, "wheelchair": True, "speed": float(speed_kmh),
        "dateTime": when,
    }
    return render_template("pages/result.html", inputQueryVars=input_vars, result=map_html, resultData=result_data, example=example)


@app.route("/profile", methods=["GET", "POST"])
@login_required
def profile():
    conn = get_connection()
    row = current_user_row(conn)
    if row is None:
        conn.close()
        session.clear()
        return redirect(url_for("login"))

    if request.method == "POST":
        action = request.form.get("action")
        try:
            if action == "profile":
                username = request.form.get("username", "").strip()
                email = request.form.get("email", "").strip().lower()
                speed = parse_speed(request.form.get("pref_speed"), 4.0)
                if not username or not email:
                    flash(t("err_required"), "error")
                elif speed is None:
                    flash(t("err_speed"), "error")
                else:
                    other = get_user_by_username(conn, username)
                    other_mail = get_user_by_email(conn, email)
                    if other and other["id"] != row["id"]:
                        flash(t("err_username_taken"), "error")
                    elif other_mail and other_mail["id"] != row["id"]:
                        flash(t("err_email_taken"), "error")
                    else:
                        update_user_profile(conn, row["id"], username, email,
                                            request.form.get("mobility_problem", "").strip() or None,
                                            request.form.get("pref_wheelchair") == "on",
                                            request.form.get("pref_on_foot") == "on", speed)
                        session["username"] = username
                        flash(t("ok_saved"), "success")
            elif action == "password":
                current = request.form.get("current_password", "")
                new = request.form.get("new_password", "")
                confirm = request.form.get("confirm_password", "")
                if not verify_password(current, row["password_hash"]):
                    flash(t("err_current_wrong"), "error")
                elif len(new) < 8:
                    flash(t("err_password_short"), "error")
                elif len(new.encode("utf-8")) > 72:
                    flash(t("err_password_long"), "error")
                elif new != confirm:
                    flash(t("err_password_mismatch"), "error")
                else:
                    update_user_password(conn, row["id"], hash_password(new))
                    flash(t("ok_password"), "success")
            elif action == "delete":
                if request.form.get("confirm_username", "").strip() != row["username"]:
                    flash(t("err_confirm_username"), "error")
                else:
                    delete_user(conn, row["id"])
                    conn.close()
                    lang = session.get("lang")
                    session.clear()
                    if lang:
                        session["lang"] = lang
                    flash(t("ok_deleted"), "success")
                    return redirect(url_for("home"))
        except sqlite3.IntegrityError:
            flash(t("err_username_taken"), "error")
        finally:
            conn.close()
        return redirect(url_for("profile") + ("#" + action if action in ("password", "delete") else ""))

    prefs = user_prefs(row)
    conn.close()
    return render_template("pages/profile.html", user=row, prefs=prefs)


@app.route("/places", methods=["GET", "POST"])
@login_required
def places():
    conn = get_connection()
    user_id = session["user_id"]
    if request.method == "POST":
        action = request.form.get("action")
        if action == "add":
            label = request.form.get("label", "").strip()
            try:
                lat = float(request.form.get("new_lat", ""))
                lon = float(request.form.get("new_lon", ""))
            except ValueError:
                lat = lon = None
            if not label:
                flash(t("err_place_name"), "error")
            elif lat is None or not (math.isfinite(lat) and math.isfinite(lon)) or not (45.39 <= lat <= 45.54 and 9.04 <= lon <= 9.28):
                flash(t("err_pick_place"), "error")
            else:
                try:
                    add_favourite(conn, user_id, label, lat, lon)
                    flash(t("ok_place_added"), "success")
                except sqlite3.IntegrityError:
                    flash(t("err_label_exists", label=label), "error")
        elif action == "rename":
            label = request.form.get("label", "").strip()
            if not label:
                flash(t("err_place_name"), "error")
            else:
                try:
                    if rename_favourite_by_id(conn, user_id, request.form.get("id"), label):
                        flash(t("ok_place_renamed"), "success")
                    else:
                        flash(t("err_fav_invalid"), "error")
                except sqlite3.IntegrityError:
                    flash(t("err_label_exists", label=label), "error")
        elif action == "delete":
            if delete_favourite_by_id(conn, user_id, request.form.get("id")):
                flash(t("ok_place_deleted"), "success")
            else:
                flash(t("err_fav_invalid"), "error")
        conn.close()
        return redirect(url_for("places"))

    favourites = get_user_favourites(conn, user_id)
    conn.close()
    return render_template("pages/places.html", favourites=favourites)


@app.route("/how-it-works")
def how_it_works():
    closed, total = load_station_baseline()
    return render_template("pages/how.html", stats=OSM_STATS, total_stations=total)


@app.route("/accessibility")
def accessibility():
    return render_template("pages/accessibility.html")


@app.route("/privacy")
def privacy():
    return render_template("pages/privacy.html")


@app.errorhandler(404)
def not_found(_e):
    return render_template("pages/404.html"), 404


def create_app():
    """Punto d'ingresso per un server WSGI (waitress su Render)."""
    return app


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=False)