"""Controllo degli orari dei mezzi fatto dall'app stessa.

A ogni richiesta l'app verifica (al massimo ogni OAM_GTFS_CHECK_HOURS ore, in un thread a parte,
senza rallentare la risposta) se il Comune di Milano ha pubblicato un GTFS nuovo:

1. trova lo ZIP con la stessa ricerca di dailyGTFSzipUpdater (portale Open Data del Comune);
2. confronta ETag / Last-Modified con l'ultimo controllo (data/OTP_data/gtfs_watch.json);
3. se è cambiato lo scarica e aggiorna data/OTP_data/gtfs_coverage.json: da subito il sito sa
   quali giorni sono coperti e smette di mostrare "orari stimati";
4. se il file è stato pubblicato dopo l'ultima ricostruzione (build di questa immagine o ultimo
   hook), oppure sono passati OAM_GTFS_REBUILD_DAYS giorni da allora,
   chiama i deploy hook in OAM_DEPLOY_HOOKS (URL separati da virgole, per esempio quelli di Render
   dei servizi OTP e sito): OTP si ricostruisce con gli orari nuovi e le stazioni aggiornate.

Senza OAM_DEPLOY_HOOKS (stack Docker con la routine di ofelia) si aggiorna solo il periodo coperto.
Lo stato si legge in /api/v2/stats, campo "timetableCheck".
"""
from __future__ import annotations

import json
import os
import tempfile
import threading
import time
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

import requests

BASE = Path(__file__).resolve().parent.parent / "data" / "OTP_data"
STATE_FILE = BASE / "gtfs_watch.json"
CHECK_S = float(os.getenv("OAM_GTFS_CHECK_HOURS", "12")) * 3600
REBUILD_S = float(os.getenv("OAM_GTFS_REBUILD_DAYS", "7")) * 86400
# Ora di build di questa versione del sito (la cartella compilata nasce con l'immagine): su Render
# lo stato si perde a ogni deploy, quindi "già ricostruito" si misura anche da qui, altrimenti ogni
# nuovo container richiamerebbe gli hook e i deploy non finirebbero mai.
_DIST_INDEX = Path(__file__).resolve().parent.parent / "frontend" / "dist" / "index.html"
try:
    BUILD_TS = _DIST_INDEX.stat().st_mtime
except OSError:
    BUILD_TS = time.time()
UA = "OpenAccessMap/2.0 (+https://github.com/mchartt/OpenAccessMap)"

_lock = threading.Lock()
_running = False
_last_try = 0.0


def _now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _ts(iso: str | None) -> float:
    try:
        return datetime.fromisoformat(iso).timestamp() if iso else 0.0
    except ValueError:
        return 0.0


def _load() -> dict:
    try:
        return json.loads(STATE_FILE.read_text())
    except (OSError, ValueError):
        return {}


def _save(state: dict) -> None:
    try:
        STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        STATE_FILE.write_text(json.dumps(state, indent=2))
    except OSError as e:
        print(f"⚠️ [gtfs] stato non salvato: {e}")


def _hooks() -> list[str]:
    return [h.strip() for h in os.getenv("OAM_DEPLOY_HOOKS", "").split(",") if h.strip()]


def check(force: bool = False) -> dict:
    """Un controllo completo (sincrono). Ogni errore finisce nello stato, mai in un'eccezione."""
    import dailyGTFSzipUpdater
    import gtfs_coverage

    state = _load()
    state["checkedAt"] = _now()
    try:
        url = dailyGTFSzipUpdater._find_gtfs_url() or "https://dati.comune.milano.it/gtfs.zip"
        head = requests.head(url, allow_redirects=True, timeout=30, headers={"User-Agent": UA})
        head.raise_for_status()
        version = head.headers.get("ETag") or head.headers.get("Last-Modified") or ""
        changed = bool(version) and version != state.get("version")
        try:
            published = parsedate_to_datetime(head.headers["Last-Modified"]).timestamp()
        except (KeyError, TypeError, ValueError):
            published = None
        if changed:
            with tempfile.TemporaryDirectory() as tmp:
                zp = Path(tmp) / "gtfs.zip"
                with requests.get(url, stream=True, timeout=(15, 300), headers={"User-Agent": UA}) as r:
                    r.raise_for_status()
                    with open(zp, "wb") as fh:
                        for chunk in r.iter_content(1 << 20):
                            fh.write(chunk)
                cov = gtfs_coverage.write_coverage_json(zp)
            if not cov:
                raise ValueError("GTFS scaricato non valido")
            state.update(previousVersion=state.get("version"), version=version, url=url, coverageStart=cov[0].isoformat(), coverageEnd=cov[1].isoformat(), foundAt=_now())
            print(f"✅ [gtfs] orari nuovi: {cov[0]} - {cov[1]}")
        # ultima ricostruzione nota: la più recente tra la build di questa immagine e l'ultimo hook
        last = max(BUILD_TS, _ts(state.get("rebuildAt")))
        if published is not None:
            newer = published > last  # file pubblicato dopo l'ultima ricostruzione
        else:
            newer = changed and bool(state.get("previousVersion"))  # solo ETag: cambio visto qui
        due = force or newer or time.time() - last > REBUILD_S
        hooks = _hooks()
        if due and hooks:
            ok = 0
            for h in hooks:
                try:
                    ok += requests.post(h, timeout=30).status_code < 300
                except requests.RequestException:
                    pass
            state.update(rebuildAt=_now(), rebuildResult=f"{ok}/{len(hooks)} ricostruzioni avviate")
            print(f"🔁 [gtfs] {state['rebuildResult']}")
        state["error"] = None
    except Exception as e:  # rete, portale, file: si riprova al prossimo controllo
        state["error"] = str(e)[:300]
        print(f"⚠️ [gtfs] controllo non riuscito: {e}")
    _save(state)
    return state


def maybe_check() -> None:
    """Avvia un controllo in background se è passato abbastanza tempo. Costa quasi nulla."""
    global _running, _last_try
    now = time.time()
    if _running or now - _last_try < 60:
        return
    with _lock:
        if _running:
            return
        _last_try = now
        if now - _ts(_load().get("checkedAt")) < CHECK_S:
            return
        _running = True

    def run():
        global _running
        try:
            check()
        finally:
            _running = False

    threading.Thread(target=run, name="gtfs-watch", daemon=True).start()


def status() -> dict:
    s = _load()
    return {k: s.get(k) for k in ("checkedAt", "coverageStart", "coverageEnd", "foundAt", "rebuildAt", "rebuildResult", "error")} | {
        "autoRebuild": bool(_hooks()),
        "running": _running,
    }


if __name__ == "__main__":
    import sys

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    print(json.dumps(check(force="--rebuild" in sys.argv), indent=2))
