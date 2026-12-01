"""Periodo coperto dagli orari dei mezzi (GTFS) e data di ripiego per i giorni scoperti.

Il Comune di Milano pubblica gli orari a blocchi di qualche settimana; tra la fine di un file e
l'uscita del successivo i mezzi pubblici non avrebbero corse. In quei giorni si calcola il
percorso con gli orari dello stesso giorno della settimana e alla stessa ora nell'ultima settimana
coperta, e l'interfaccia lo dice chiaramente ("orari stimati").

Fonti del periodo, in ordine: il GTFS in staging (stesso disco di OTP, installazione Docker),
`data/OTP_data/gtfs_coverage.json` (scritto da dailyGTFSzipUpdater.py e copiato nell'immagine
web di Render), la variabile OAM_GTFS_END (AAAAMMGG).
"""
from __future__ import annotations

import csv
import io
import json
import os
import zipfile
from datetime import date, datetime, timedelta
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent / "data" / "OTP_data"
GTFS_ZIP = BASE / "staging" / "Milano-gtfs.zip"
COVERAGE_JSON = BASE / "gtfs_coverage.json"

_cache: dict = {"key": None, "value": None}


def _d(s: str) -> date | None:
    try:
        return datetime.strptime(str(s).strip(), "%Y%m%d").date()
    except (TypeError, ValueError):
        return None


def coverage_from_zip(zip_path: Path) -> tuple[date, date] | None:
    """(inizio, fine) del servizio: feed_info se c'è, altrimenti calendar e calendar_dates."""
    try:
        z = zipfile.ZipFile(zip_path)
    except (OSError, zipfile.BadZipFile):
        return None
    with z:
        names = set(z.namelist())

        def rows(name):
            if name not in names:
                return []
            return list(csv.DictReader(io.TextIOWrapper(z.open(name), "utf-8-sig")))

        days: list[date] = []
        for r in rows("calendar.txt"):
            days += [x for x in (_d(r.get("start_date")), _d(r.get("end_date"))) if x]
        for r in rows("calendar_dates.txt"):
            if str(r.get("exception_type", "")).strip() == "1":
                x = _d(r.get("date"))
                if x:
                    days.append(x)
        if days:
            return min(days), max(days)
        for r in rows("feed_info.txt"):
            a, b = _d(r.get("feed_start_date")), _d(r.get("feed_end_date"))
            if a and b:
                return a, b
    return None


def write_coverage_json(zip_path: Path = GTFS_ZIP, out: Path = COVERAGE_JSON) -> tuple[date, date] | None:
    cov = coverage_from_zip(zip_path)
    if cov:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps({"start": cov[0].strftime("%Y%m%d"), "end": cov[1].strftime("%Y%m%d")}) + "\n")
    return cov


def coverage() -> tuple[date | None, date | None]:
    """Periodo coperto, riletto solo quando cambiano i file."""
    key = tuple(
        (p.stat().st_mtime if p.exists() else 0) for p in (GTFS_ZIP, COVERAGE_JSON)
    ) + (os.getenv("OAM_GTFS_END", ""),)
    if _cache["key"] == key:
        return _cache["value"]
    value: tuple[date | None, date | None] = (None, None)
    cov = coverage_from_zip(GTFS_ZIP) if GTFS_ZIP.exists() else None
    if cov:
        value = cov
    elif COVERAGE_JSON.exists():
        try:
            data = json.loads(COVERAGE_JSON.read_text())
            value = (_d(data.get("start")), _d(data.get("end")))
        except (OSError, ValueError):
            pass
    env_end = _d(os.getenv("OAM_GTFS_END", ""))
    if env_end:
        value = (value[0], env_end)
    _cache.update(key=key, value=value)
    return value


def fallback_moment(now: datetime) -> datetime | None:
    """Stesso giorno della settimana e stessa ora nell'ultima settimana coperta; None se non serve."""
    start, end = coverage()
    if end is None or now.date() <= end:
        return None
    weeks = (now.date() - end).days // 7 + 1
    moved = now - timedelta(weeks=weeks)
    if start is not None and moved.date() < start:
        return None  # file troppo corto per avere lo stesso giorno della settimana
    return moved
