"""Fermate del trasporto pubblico per la mappa (metro, tram, bus, treno).

Le fermate vengono da data/OTP_data/stops.json (generato dal GTFS con build_stops.py) e restano
in memoria finché il file non cambia. Lo stato degli ascensori della metro invece si rilegge a
ogni richiesta dai file del controllo giornaliero e orario (dailyGTFSzipUpdater.py e
hourlyMonitor.py), così la mappa, che si aggiorna da sola, mostra subito i guasti nuovi.
"""
from __future__ import annotations

import gzip
import json
import re
import threading
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data" / "OTP_data"
STOPS_FILE = DATA / "stops.json"
BASELINE = DATA / "daily_accessibility_baseline.json"
BROKEN = DATA / "inaccessible_stations_till_last_GTFSzip_file_update.txt"

_cache: dict = {"key": None, "stops": [], "gz": None}
_lock = threading.Lock()


def _mtime(p: Path) -> float:
    try:
        return p.stat().st_mtime
    except OSError:
        return 0.0


def _metro_status() -> dict[str, bool]:
    """Accessibilità attuale delle stazioni metro: baseline giornaliera meno i guasti dell'ultima ora."""
    try:
        base = json.loads(BASELINE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    try:
        broken = {l.strip().upper() for l in BROKEN.read_text(encoding="utf-8").splitlines() if l.strip()}
    except OSError:
        broken = set()
    return {k.upper(): bool(v) and k.upper() not in broken for k, v in base.items()}


_ABBR = [(r"\bP\.?TA\b", "PORTA"), (r"\bP\.?ZA\b", "PIAZZA"), (r"\bS\.\s*(?=A|E|I|O|U)", "SANT"),
         (r"\bS\.\s*", "SAN "), (r"\bSAN\s+(?=[AEIOU])", "SANT"), (r"\bF\.?S\.?", "FS"), (r"\bF\.?N\.?", "FN"),
         (r"\bFIERAMILANO(CITY)?\b", "FIERA"), (r"\bM\d\b", "")]


def _norm(name: str) -> str:
    s = name.upper()
    for pat, rep in _ABBR:
        s = re.sub(pat, rep, s)
    return re.sub(r"[^A-Z0-9]", "", s)


def _match(stop_id: str, status: dict[str, bool]) -> bool | None:
    """Stessa regola di dailyGTFSzipUpdater.update_stops_file: un nome contiene l'altro."""
    k = _norm(stop_id)
    if not k:
        return None
    best = None
    for name, ok in status.items():
        n = _norm(name)
        if n and (n in k or k in n) and (best is None or len(n) > len(best[0])):
            best = (n, ok)
    return best[1] if best else None


def get_stops() -> list[dict]:
    """Fermate con l'accessibilità attuale delle stazioni metro."""
    return json.loads(gzip.decompress(get_stops_payload()[0]))["stops"]


def get_stops_payload() -> tuple[bytes, str]:
    """(JSON compresso con gzip, etag). Ricalcolato solo quando cambia uno dei tre file."""
    key = tuple(_mtime(p) for p in (STOPS_FILE, BASELINE, BROKEN))
    with _lock:
        if _cache["key"] == key and _cache["gz"] is not None:
            return _cache["gz"], _cache["etag"]
    try:
        stops = json.loads(STOPS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        stops = []
    status = _metro_status()
    for s in stops:
        if s.get("mode") == "metro":
            # "DUOMO M1", "P.TA VENEZIA" -> stazione della baseline degli ascensori
            ok = _match(str(s.get("id", "")), status)
            if ok is not None:
                s["wheelchair"] = ok
    body = json.dumps({"stops": stops, "updatedAt": int(max(key))}, ensure_ascii=False, separators=(",", ":"))
    gz = gzip.compress(body.encode("utf-8"), 6)
    etag = f'W/"stops-{int(max(key))}-{len(gz)}"'
    with _lock:
        _cache.update(key=key, gz=gz, etag=etag)
    return gz, etag
