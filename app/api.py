"""API JSON `/api/v2` per l'interfaccia React.

Regole:
- ogni risposta è JSON; un errore è sempre `{"error": {"code": str, "field"?: str}}` con un codice
  stabile che l'interfaccia traduce (mai testo del backend verso il browser);
- protezione CSRF: le richieste che modificano dati devono portare `X-OAM-Client: 1` (un modulo
  di un altro sito non può aggiungere intestazioni senza un preflight CORS, che qui non è
  permesso) e, se presente, un `Origin` uguale all'host;
- la sessione è il cookie firmato di Flask (HttpOnly, SameSite=Lax), come prima.

Il modulo riceve `M`, il modulo `main` già caricato (funziona anche quando main è `__main__`).
"""
from __future__ import annotations

import gzip
import math
import os
import re
import threading
import time
import traceback
from urllib.parse import urlsplit

from flask import Blueprint, Response, jsonify, request, session

import refresh
import stops as stops_data
from keyed_cache import KeyedCache

from DB.database import (
    IntegrityError,
    add_favourite,
    add_recent_route,
    delete_recent_route,
    get_recent_routes,
    create_user,
    delete_favourite_by_id,
    delete_user,
    get_connection,
    get_user_by_email,
    get_user_by_id,
    get_user_by_username,
    get_user_favourites,
    rename_favourite_by_id,
    update_user_password,
    update_user_profile,
)

MILAN_BOX = (45.39, 9.04, 45.54, 9.28)  # s, w, n, e: stessa area del geocoding
PUBLIC_ORIGINS = frozenset(
    h.strip().lower() for h in os.environ.get("OAM_PUBLIC_ORIGINS", "").split(",") if h.strip()
)


EMAIL_RX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
LOGIN_WINDOW_S, LOGIN_MAX_FAILS = 300, 8
# Percorsi senza account: ogni calcolo usa OTP e la chiave openrouteservice, quindi un tetto per indirizzo.
GUEST_WINDOW_S, GUEST_MAX_ROUTES = 600, 20
MAX_PLACES = 100


def _valid_email(email: str) -> bool:
    return bool(EMAIL_RX.match(email))


def _pw_ver(row) -> str:
    """Impronta corta dell'hash: cambia quando cambia la password e invalida i cookie vecchi."""
    return str(row["password_hash"])[-12:]


class ApiError(Exception):
    def __init__(self, code: str, status: int = 400, field: str | None = None):
        super().__init__(code)
        self.code, self.status, self.field = code, status, field


def _in_milan(lat, lon) -> bool:
    return (
        isinstance(lat, (int, float)) and isinstance(lon, (int, float))
        and math.isfinite(lat) and math.isfinite(lon)
        and MILAN_BOX[0] <= lat <= MILAN_BOX[2] and MILAN_BOX[1] <= lon <= MILAN_BOX[3]
    )


def _body() -> dict:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def _str(data: dict, key: str, limit: int = 200) -> str:
    v = data.get(key, "")
    return str(v).strip()[:limit] if v is not None else ""


def _prefs(row) -> dict:
    keys = row.keys() if row is not None else []
    return {
        "wheelchair": bool(row["pref_wheelchair"]) if "pref_wheelchair" in keys else True,
        "onFoot": bool(row["pref_on_foot"]) if "pref_on_foot" in keys else False,
        "speed": float(row["pref_speed"]) if "pref_speed" in keys and row["pref_speed"] is not None else 4.0,
    }


def _user_json(row) -> dict:
    keys = row.keys()
    return {
        "id": int(row["id"]),
        "username": row["username"],
        "email": row["email"],
        "mobilityProblem": (row["mobility_problem"] if "mobility_problem" in keys else None) or "",
        "prefs": _prefs(row),
    }


def _recent_json(r) -> dict:
    return {
        "id": int(r["id"]),
        "from": {"lat": float(r["from_lat"]), "lon": float(r["from_lon"]), "label": r["from_label"] or ""},
        "to": {"lat": float(r["to_lat"]), "lon": float(r["to_lon"]), "label": r["to_label"] or ""},
        "wheelchair": bool(r["wheelchair"]), "onFoot": bool(r["on_foot"]), "speed": float(r["speed"]),
    }


def _place_json(f) -> dict:
    return {"id": int(f["id"]), "label": f["label"], "lat": float(f["latitude"]), "lon": float(f["longitude"])}


def create_api(M) -> Blueprint:
    bp = Blueprint("api_v2", __name__, url_prefix="/api/v2")

    # ------------------------------------------------------------------ guardie

    @bp.before_request
    def _guard():
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return None
        if request.headers.get("X-OAM-Client") != "1":
            return jsonify({"error": {"code": "client_header_required"}}), 403
        origin = request.headers.get("Origin")
        if origin:
            netloc = urlsplit(origin).netloc.lower()
            if netloc != request.host.lower() and netloc not in PUBLIC_ORIGINS:
                return jsonify({"error": {"code": "cross_origin"}}), 403
        return None

    @bp.errorhandler(ApiError)
    def _api_error(e: ApiError):
        body = {"code": e.code}
        if e.field:
            body["field"] = e.field
        return jsonify({"error": body}), e.status

    @bp.errorhandler(Exception)
    def _unexpected(e):
        from werkzeug.exceptions import HTTPException

        if isinstance(e, HTTPException):
            return jsonify({"error": {"code": "http_%d" % (e.code or 500)}}), e.code or 500
        print("=== API ERROR ===\n" + traceback.format_exc())
        return jsonify({"error": {"code": "unknown"}}), 500

    @bp.after_request
    def _no_store(resp):
        # fermate: il browser le tiene e le riconvalida con l'ETag (la mappa le rilegge spesso)
        resp.headers["Cache-Control"] = "no-cache" if request.path.endswith("/stops") else "no-store"
        return resp

    def _require_user(conn):
        uid = session.get("user_id")
        row = get_user_by_id(conn, uid) if uid else None
        if row is None or session.get("pw") != _pw_ver(row):
            session.clear()
            raise ApiError("auth_required", 401)
        return row

    def _start_session(row):
        session.clear()
        session["user_id"], session["username"], session["pw"] = row["id"], row["username"], _pw_ver(row)

    fails: dict = {}
    fails_lock = threading.Lock()

    def _too_many(key: str) -> bool:
        now = time.monotonic()
        with fails_lock:
            recent = [t for t in fails.get(key, []) if now - t < LOGIN_WINDOW_S]
            fails[key] = recent
            return len(recent) >= LOGIN_MAX_FAILS

    def _fail(key: str):
        with fails_lock:
            fails.setdefault(key, []).append(time.monotonic())
            if len(fails) > 5000:
                fails.clear()

    # ------------------------------------------------------------------ stato pubblico

    @bp.get("/health")
    def health():
        data = refresh.status()
        stale = sorted(n for n, d in data.items() if d.get("ok") is False)
        # Sempre 200: dati vecchi non sono un motivo per riavviare il servizio (il percorso funziona
        # comunque); "stale" dice quali fonti non si aggiornano da troppo.
        return jsonify({"api": 2, "ok": True, "stale": stale})

    @bp.get("/stats")
    def stats():
        closed, total = M.load_station_baseline()
        return jsonify({
            "osm": M.osm_stats(), "story": M.FILM_STATS,
            "stations": {"total": total, "closed": closed},
            "examples": M.EXAMPLES,
            "timetableCheck": M.gtfs_watch.status(),
            "data": refresh.status(),
        })

    @bp.get("/stops")
    def stops():
        """Fermate di metro, tram, bus e treno con l'accessibilità attuale (la mappa la rilegge)."""
        gz, etag = stops_data.get_stops_payload()
        if request.headers.get("If-None-Match") == etag:
            return Response(status=304, headers={"ETag": etag})
        if "gzip" in (request.headers.get("Accept-Encoding") or ""):
            body, enc = gz, {"Content-Encoding": "gzip"}
        else:
            body, enc = gzip.decompress(gz), {}
        return Response(body, mimetype="application/json",
                        headers={"ETag": etag, "Vary": "Accept-Encoding", **enc})

    # ------------------------------------------------------------------ sessione e account

    @bp.get("/session")
    def get_session():
        uid = session.get("user_id")
        if not uid:
            return jsonify({"user": None})
        conn = get_connection()
        try:
            row = get_user_by_id(conn, uid)
        finally:
            conn.close()
        if row is None or session.get("pw") != _pw_ver(row):
            session.clear()
            return jsonify({"user": None})
        return jsonify({"user": _user_json(row)})

    @bp.post("/login")
    def login():
        data = _body()
        username, password = _str(data, "username", 80), str(data.get("password") or "")
        if not username:
            raise ApiError("required", 400, "username")
        if not password:
            raise ApiError("required", 400, "password")
        key = f"{request.remote_addr}|{username.lower()}"
        if _too_many(key):
            raise ApiError("too_many_attempts", 429)
        conn = get_connection()
        try:
            row = get_user_by_username(conn, username)
        finally:
            conn.close()
        # Stesso codice per utente inesistente e password sbagliata: niente enumerazione.
        ok = bool(row) and (M.verify_password(password, row["password_hash"]) or (
            password != password.strip() and M.verify_password(password.strip(), row["password_hash"])))
        if not ok:
            _fail(key)
            raise ApiError("bad_credentials", 401)
        _start_session(row)
        return jsonify({"user": _user_json(row)})

    @bp.post("/signup")
    def signup():
        data = _body()
        username, email = _str(data, "username", 40), _str(data, "email", 120).lower()
        password = str(data.get("password") or "")
        mobility = _str(data, "mobilityProblem", 300) or None
        for field, value in (("username", username), ("email", email), ("password", password)):
            if not value:
                raise ApiError("required", 400, field)
        if not _valid_email(email):
            raise ApiError("email_invalid", 400, "email")
        prefs = data.get("prefs") if isinstance(data.get("prefs"), dict) else {}
        speed = M.parse_speed(prefs.get("speed"), 4.0)
        if speed is None:
            raise ApiError("speed_range", 400, "speed")
        if len(password) < 8:
            raise ApiError("password_short", 400, "password")
        if len(password.encode("utf-8")) > 72:
            raise ApiError("password_long", 400, "password")
        conn = get_connection()
        try:
            if get_user_by_username(conn, username):
                raise ApiError("username_taken", 409, "username")
            if get_user_by_email(conn, email):
                raise ApiError("email_taken", 409, "email")
            create_user(conn=conn, username=username, email=email,
                        password_hash=M.hash_password(password), mobility_problem=mobility)
            row = get_user_by_username(conn, username)
            update_user_profile(conn, row["id"], username, email, mobility,
                                bool(prefs.get("wheelchair", True)), bool(prefs.get("onFoot", False)), speed)
            row = get_user_by_id(conn, row["id"])
        except IntegrityError:
            raise ApiError("username_taken", 409, "username")
        finally:
            conn.close()
        _start_session(row)
        return jsonify({"user": _user_json(row)}), 201

    @bp.post("/logout")
    def logout():
        session.clear()
        return jsonify({"user": None})

    # ------------------------------------------------------------------ profilo

    @bp.patch("/me")
    def update_me():
        data = _body()
        conn = get_connection()
        try:
            row = _require_user(conn)
            username = _str(data, "username", 40) or row["username"]
            email = (_str(data, "email", 120) or row["email"]).lower()
            prefs = data.get("prefs") if isinstance(data.get("prefs"), dict) else {}
            current = _prefs(row)
            speed = M.parse_speed(prefs.get("speed"), current["speed"])
            if speed is None:
                raise ApiError("speed_range", 400, "speed")
            if not _valid_email(email):
                raise ApiError("email_invalid", 400, "email")
            other = get_user_by_username(conn, username)
            if other and other["id"] != row["id"]:
                raise ApiError("username_taken", 409, "username")
            other = get_user_by_email(conn, email)
            if other and other["id"] != row["id"]:
                raise ApiError("email_taken", 409, "email")
            mobility = data.get("mobilityProblem", row["mobility_problem"] if "mobility_problem" in row.keys() else None)
            mobility = (str(mobility).strip()[:300] or None) if mobility is not None else None
            update_user_profile(
                conn, row["id"], username, email, mobility,
                bool(prefs.get("wheelchair", current["wheelchair"])),
                bool(prefs.get("onFoot", current["onFoot"])), speed,
            )
            session["username"] = username
            return jsonify({"user": _user_json(get_user_by_id(conn, row["id"]))})
        except IntegrityError:
            raise ApiError("username_taken", 409, "username")
        finally:
            conn.close()

    @bp.post("/me/password")
    def change_password():
        data = _body()
        current, new = str(data.get("current") or ""), str(data.get("new") or "")
        conn = get_connection()
        try:
            row = _require_user(conn)
            if not M.verify_password(current, row["password_hash"]):
                raise ApiError("current_wrong", 400, "current")
            if len(new) < 8:
                raise ApiError("password_short", 400, "new")
            if len(new.encode("utf-8")) > 72:
                raise ApiError("password_long", 400, "new")
            update_user_password(conn, row["id"], M.hash_password(new))
            _start_session(get_user_by_id(conn, row["id"]))  # questo dispositivo resta connesso, gli altri no
        finally:
            conn.close()
        return jsonify({"ok": True})

    @bp.delete("/me")
    def delete_me():
        data = _body()
        conn = get_connection()
        try:
            row = _require_user(conn)
            if _str(data, "confirmUsername", 40) != row["username"]:
                raise ApiError("confirm_username", 400, "confirmUsername")
            delete_user(conn, row["id"])
        finally:
            conn.close()
        session.clear()
        return jsonify({"user": None})

    # ------------------------------------------------------------------ luoghi salvati

    @bp.get("/places")
    def list_places():
        conn = get_connection()
        try:
            row = _require_user(conn)
            return jsonify({"places": [_place_json(f) for f in get_user_favourites(conn, row["id"])]})
        finally:
            conn.close()

    @bp.post("/places")
    def add_place():
        data = _body()
        label = _str(data, "label", 60)
        lat, lon = data.get("lat"), data.get("lon")
        if not label:
            raise ApiError("required", 400, "label")
        if not _in_milan(lat, lon):
            raise ApiError("outside_area", 400, "place")
        conn = get_connection()
        try:
            row = _require_user(conn)
            if len(get_user_favourites(conn, row["id"])) >= MAX_PLACES:
                raise ApiError("too_many_places", 409)
            try:
                add_favourite(conn, row["id"], label, float(lat), float(lon))
            except IntegrityError:
                raise ApiError("label_exists", 409, "label")
            places = [_place_json(f) for f in get_user_favourites(conn, row["id"])]
        finally:
            conn.close()
        return jsonify({"places": places}), 201

    @bp.patch("/places/<int:place_id>")
    def rename_place(place_id: int):
        label = _str(_body(), "label", 60)
        if not label:
            raise ApiError("required", 400, "label")
        conn = get_connection()
        try:
            row = _require_user(conn)
            try:
                if not rename_favourite_by_id(conn, row["id"], place_id, label):
                    raise ApiError("not_found", 404)
            except IntegrityError:
                raise ApiError("label_exists", 409, "label")
            places = [_place_json(f) for f in get_user_favourites(conn, row["id"])]
        finally:
            conn.close()
        return jsonify({"places": places})

    @bp.delete("/places/<int:place_id>")
    def remove_place(place_id: int):
        conn = get_connection()
        try:
            row = _require_user(conn)
            if not delete_favourite_by_id(conn, row["id"], place_id):
                raise ApiError("not_found", 404)
            places = [_place_json(f) for f in get_user_favourites(conn, row["id"])]
        finally:
            conn.close()
        return jsonify({"places": places})

    # ------------------------------------------------------------------ percorsi

    # Una ricerca OTP alla volta. Sul piano gratuito OTP ha 0,15 CPU: con più ricerche insieme
    # ognuna dura minuti, il backend rinuncia dopo OAM_OTP_TIMEOUT ma OTP continua a calcolarle, e la
    # coda non si svuota più. Chi trova il posto occupato riceve subito "otp_busy" e riprova dopo:
    # nessun thread del server resta fermo ad aspettare e OTP non accumula lavoro abbandonato.
    otp_slot = threading.BoundedSemaphore(max(1, int(os.getenv("OAM_OTP_CONCURRENCY", "1"))))

    def _compute(a, b, on_foot: bool, wheelchair: bool, speed_kmh: float):
        if not otp_slot.acquire(blocking=False):
            raise ApiError("otp_busy", 503)
        try:
            return _compute_one(a, b, on_foot, wheelchair, speed_kmh)
        finally:
            otp_slot.release()

    def _compute_one(a, b, on_foot: bool, wheelchair: bool, speed_kmh: float):
        # Il controllo avviene col posto già preso: se OTP non risponde, non è occupato da noi ma
        # spento o in avvio.
        if not M.attendi_otp(M.OTP_URL, timeout_minuti=0):
            raise ApiError("otp_unavailable", 503)
        from_obj = {"coordinates": {"latitude": a[0], "longitude": a[1]}}
        to_obj = {"coordinates": {"latitude": b[0], "longitude": b[1]}}
        try:
            result_map, legs = M.router.route(
                from_obj=from_obj, to_obj=to_obj, on_foot=on_foot, wheelchair=wheelchair,
                walkSpeed=speed_kmh / 3.6,
            )
        except RuntimeError:
            raise ApiError("no_route", 422)
        except Exception:
            print("=== ROUTE ERROR ===\n" + traceback.format_exc())
            raise ApiError("route_failed", 500)
        geo = result_map.getGeoData()
        return {
            "query": {
                "from": {"lat": a[0], "lon": a[1]}, "to": {"lat": b[0], "lon": b[1]},
                "wheelchair": wheelchair, "publicTransport": not on_foot, "speed": speed_kmh,
                "computedAt": M.OTP_routing.get_now_local_iso(),
            },
            "legs": [
                {
                    "mode": str(l.get("mode", "")).upper(),
                    "line": l.get("line_name") or l.get("line") or None,
                    "from": l.get("start_name"), "to": l.get("end_name"),
                    "start": l.get("start_time"), "end": l.get("end_time"),
                    "durationS": l.get("duration"), "distanceM": l.get("distance"),
                    "estimated": bool(l.get("estimated")),
                }
                for l in (legs or [])
            ],
            "walk": geo["walk"], "transit": geo["transit"], "elements": geo["elements"],
            # orari stimati quando il Comune non ha ancora pubblicato quelli dei giorni correnti
            "schedule": getattr(result_map, "schedule", None),
        }

    def _point(data: dict, key: str):
        p = data.get(key)
        if not isinstance(p, dict):
            raise ApiError("pick_" + key, 400, key)
        try:
            lat, lon = float(p.get("lat")), float(p.get("lon"))
        except (TypeError, ValueError):
            raise ApiError("pick_" + key, 400, key)
        if not _in_milan(lat, lon):
            raise ApiError("outside_area", 400, key)
        return lat, lon

    guest_hits: dict = {}

    def _guest_allowed() -> bool:
        now = time.monotonic()
        key = request.remote_addr or "?"
        with fails_lock:
            recent = [t for t in guest_hits.get(key, []) if now - t < GUEST_WINDOW_S]
            if len(recent) >= GUEST_MAX_ROUTES:
                guest_hits[key] = recent
                return False
            recent.append(now)
            guest_hits[key] = recent
            if len(guest_hits) > 5000:
                guest_hits.clear()
        return True

    @bp.post("/route")
    def route():
        """Percorso su misura: aperto a tutti. Con l'account finisce anche tra i recenti."""
        data = _body()
        a, b = _point(data, "from"), _point(data, "to")
        speed = M.parse_speed(data.get("speed"), 4.0)
        if speed is None:
            raise ApiError("speed_range", 400, "speed")
        uid = session.get("user_id")
        if not uid and not _guest_allowed():
            raise ApiError("too_many_routes", 429)
        on_foot, wheelchair = bool(data.get("onFoot")), bool(data.get("wheelchair", True))
        result = _compute(a, b, on_foot, wheelchair, speed)
        result["query"]["from"]["label"] = _str(data["from"], "label", 200)
        result["query"]["to"]["label"] = _str(data["to"], "label", 200)
        if uid:
            conn = get_connection()
            try:
                row = get_user_by_id(conn, uid)
                if row is not None and session.get("pw") == _pw_ver(row):
                    add_recent_route(conn, row["id"], result["query"]["from"], result["query"]["to"], wheelchair, on_foot, speed)
            except Exception:
                print("=== RECENT ROUTE NOT SAVED ===\n" + traceback.format_exc())
            finally:
                conn.close()
        return jsonify(result)

    @bp.get("/recent")
    def list_recent():
        conn = get_connection()
        try:
            row = _require_user(conn)
            return jsonify({"routes": [_recent_json(r) for r in get_recent_routes(conn, row["id"])]})
        finally:
            conn.close()

    @bp.delete("/recent/<int:route_id>")
    def remove_recent(route_id: int):
        conn = get_connection()
        try:
            row = _require_user(conn)
            if not delete_recent_route(conn, row["id"], route_id):
                raise ApiError("not_found", 404)
            return jsonify({"routes": [_recent_json(r) for r in get_recent_routes(conn, row["id"])]})
        finally:
            conn.close()

    _cache = KeyedCache(max_entries=24)

    @bp.get("/examples/<int:ex_id>")
    def example(ex_id: int):
        """Percorsi d'esempio, senza account; un calcolo all'ora per esempio."""
        if ex_id not in M.DEBUG_INPUTS:
            raise ApiError("not_found", 404)
        a, b, on_foot, speed = M.DEBUG_INPUTS[ex_id]
        key = (ex_id, time.strftime("%Y%m%d%H"))
        # Un solo calcolo per esempio e per ora, anche con richieste simultanee.
        # Lucchetto per chiave: un esempio lento (OTP che si sveglia) non blocca gli altri.
        out = dict(_cache.get(key, lambda: _compute(a, b, on_foot, True, float(speed))))
        out["example"] = next((e for e in M.EXAMPLES if e["id"] == ex_id), None)
        return jsonify(out)

    return bp
