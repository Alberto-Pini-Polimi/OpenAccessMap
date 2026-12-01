"""Aggiorna il GTFS di Milano (orari dei mezzi) e, se è scaduto, lo prolunga con orari stimati.

Uso:
    python app/gtfs_fetch.py               scarica, prolunga se serve, scrive staging + stato
    python app/gtfs_fetch.py --status-only  calcola solo lo stato (per l'immagine del sito)

1. Scarica il GTFS ufficiale del Comune di Milano (OAM_GTFS_URL). Lo usa se è valido e copre
   almeno quanto quello già presente in data/OTP_data/staging/Milano-gtfs.zip.
2. Se gli orari finiscono prima di oggi + OAM_GTFS_MARGIN_DAYS (14), ripete le ultime 4 settimane
   di servizio (stesso giorno della settimana) fino a oggi + OAM_GTFS_EXTEND_DAYS (60). Sono
   orari stimati: il sito lo dice con un avviso finché il Comune non pubblica i nuovi.
3. Scrive data/OTP_data/gtfs_status.json, letto dall'API (/api/v2/stats).

Mai bloccante: se la rete non risponde si tiene il file del repository.
"""
from __future__ import annotations

import csv
import io
import json
import os
import shutil
import sys
import tempfile
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

BASE = Path(__file__).resolve().parent.parent / "data" / "OTP_data"
STAGING_ZIP = BASE / "staging" / "Milano-gtfs.zip"
STATUS_FILE = BASE / "gtfs_status.json"
URL = os.getenv("OAM_GTFS_URL", "https://dati.comune.milano.it/gtfs.zip")
MARGIN = int(os.getenv("OAM_GTFS_MARGIN_DAYS", "14"))
EXTEND = int(os.getenv("OAM_GTFS_EXTEND_DAYS", "60"))
REQUIRED = {"stops.txt", "routes.txt", "trips.txt", "stop_times.txt"}
MARK = "oam_estimated.txt"  # dentro lo zip prolungato: data di fine degli orari ufficiali


def log(msg: str) -> None:
    print(f"[gtfs] {msg}", flush=True)


def _d(s: str) -> date:
    return datetime.strptime(s.strip().strip('"'), "%Y%m%d").date()


def _read_csv(z: zipfile.ZipFile, name: str) -> tuple[list[str], list[dict]]:
    if name not in z.namelist():
        return [], []
    with z.open(name) as fh:
        reader = csv.DictReader(io.TextIOWrapper(fh, encoding="utf-8-sig"))
        return list(reader.fieldnames or []), list(reader)


def service_range(path: Path) -> tuple[date, date] | None:
    """Prima e ultima data con servizio (calendar.txt + calendar_dates.txt)."""
    try:
        with zipfile.ZipFile(path) as z:
            if not REQUIRED.issubset(set(z.namelist())):
                return None
            days: list[date] = []
            for row in _read_csv(z, "calendar.txt")[1]:
                if row.get("start_date") and row.get("end_date"):
                    days += [_d(row["start_date"]), _d(row["end_date"])]
            for row in _read_csv(z, "calendar_dates.txt")[1]:
                if row.get("exception_type", "").strip() == "1" and row.get("date"):
                    days.append(_d(row["date"]))
            return (min(days), max(days)) if days else None
    except (zipfile.BadZipFile, OSError, ValueError, KeyError):
        return None


def official_end(path: Path) -> date | None:
    """Fine degli orari ufficiali: dal segno lasciato da extend(), altrimenti dal calendario."""
    try:
        with zipfile.ZipFile(path) as z:
            if MARK in z.namelist():
                return _d(z.read(MARK).decode().strip())
    except (zipfile.BadZipFile, OSError, ValueError):
        return None
    rng = service_range(path)
    return rng[1] if rng else None


def download(dest: Path) -> bool:
    try:
        with requests.get(URL, stream=True, timeout=(15, 300), headers={"User-Agent": "OpenAccessMap/2.0 (+https://github.com/mchartt/OpenAccessMap)"}) as r:
            r.raise_for_status()
            with open(dest, "wb") as fh:
                for chunk in r.iter_content(1 << 20):
                    fh.write(chunk)
        return True
    except requests.RequestException as e:
        log(f"download non riuscito ({e}); tengo il file presente")
        return False


def extend(path: Path, until: date) -> date:
    """Ripete le ultime 4 settimane di calendar_dates (giorno per giorno, +28 giorni) fino a `until`."""
    with zipfile.ZipFile(path) as z:
        fields, rows = _read_csv(z, "calendar_dates.txt")
        cal_fields, cal_rows = _read_csv(z, "calendar.txt")
        members = {n: z.read(n) for n in z.namelist()}
    if not rows and not cal_rows:
        return service_range(path)[1]  # type: ignore[index]
    by_day: dict[date, list[dict]] = {}
    for r in rows:
        if r.get("exception_type", "").strip() == "1":
            by_day.setdefault(_d(r["date"]), []).append(r)
    last = max(by_day) if by_day else max(_d(r["end_date"]) for r in cal_rows)
    window = [last - timedelta(days=i) for i in range(27, -1, -1)]
    added = 0
    day = last + timedelta(days=1)
    while day <= until:
        src = window[(day - last - timedelta(days=1)).days % 28]
        for r in by_day.get(src, []):
            rows.append({**r, "date": day.strftime("%Y%m%d"), "exception_type": "1"})
            added += 1
        day += timedelta(days=1)
    # calendar.txt (se usato): si allunga la data di fine
    for r in cal_rows:
        if r.get("end_date") and _d(r["end_date"]) >= last - timedelta(days=27):
            r["end_date"] = until.strftime("%Y%m%d")
    out = io.StringIO()
    w = csv.DictWriter(out, fieldnames=fields or ["service_id", "date", "exception_type"], quoting=csv.QUOTE_ALL, lineterminator="\n")
    w.writeheader()
    w.writerows(rows)
    members["calendar_dates.txt"] = out.getvalue().encode("utf-8")
    members.setdefault(MARK, last.strftime("%Y%m%d").encode())
    if cal_fields:
        out = io.StringIO()
        w = csv.DictWriter(out, fieldnames=cal_fields, quoting=csv.QUOTE_ALL, lineterminator="\n")
        w.writeheader()
        w.writerows(cal_rows)
        members["calendar.txt"] = out.getvalue().encode("utf-8")
    tmp = path.with_suffix(".tmp.zip")
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in members.items():
            z.writestr(name, data)
    tmp.replace(path)
    log(f"prolungato di {added} giorni-servizio fino al {until.isoformat()}")
    return until


def main(status_only: bool = False) -> int:
    today = datetime.now(timezone.utc).date()
    work = Path(tempfile.mkdtemp(prefix="oam-gtfs-"))
    try:
        fresh = work / "gtfs.zip"
        current_end = official_end(STAGING_ZIP) if STAGING_ZIP.exists() else None
        got = download(fresh) and service_range(fresh)
        source = "repository"
        chosen = STAGING_ZIP if current_end else None
        if got and (not current_end or got[1] >= current_end):
            source = "comune-di-milano"
            chosen = fresh
            log(f"GTFS ufficiale: {got[0]} - {got[1]}")
        elif got:
            log(f"GTFS ufficiale più vecchio di quello presente ({got[1]} < {current_end}): lo ignoro")
        if chosen is None:
            log("nessun GTFS valido disponibile")
            return 1
        rng = service_range(chosen)
        off = official_end(chosen)
        assert rng is not None and off is not None
        official_end_d = off
        valid_until = rng[1]
        estimated = False
        if not status_only:
            if chosen is fresh:
                STAGING_ZIP.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(fresh, STAGING_ZIP)
            if rng[1] < today + timedelta(days=MARGIN):
                valid_until = extend(STAGING_ZIP, max(today, rng[1]) + timedelta(days=EXTEND))
        else:
            valid_until = max(rng[1], today + timedelta(days=EXTEND)) if official_end_d < today else rng[1]
        estimated = official_end_d < today
        status = {
            "source": source,
            "officialFrom": rng[0].isoformat(),
            "officialUntil": official_end_d.isoformat(),
            "validUntil": valid_until.isoformat(),
            "estimated": estimated,
            "checkedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        }
        STATUS_FILE.write_text(json.dumps(status, indent=2))
        log(json.dumps(status))
        return 0
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main(status_only="--status-only" in sys.argv))
