"""Ostacoli e servizi da OpenStreetMap (data/ORS_data/fromOSM.json), ogni settimana.

Riusa l'estrattore storico (data/ORS_data/data_extractor_from_OSM/extractor.py) e le sue query:
una query nuova è un file .txt in più in queries/, niente codice.
"""
from __future__ import annotations

import importlib.util
import json
import os
import time
from pathlib import Path

from .job import DATA_DIR, Job, ValidationError, atomic_write, hash_files

ORS_DIR = DATA_DIR / "ORS_data"
EXTRACTOR_DIR = ORS_DIR / "data_extractor_from_OSM"
TARGET = ORS_DIR / "fromOSM.json"
# Milano con 1,5 km di margine (le query prendono anche il bordo esterno della città)
BBOX = (45.33, 9.02, 45.58, 9.33)  # lat min, lon min, lat max, lon max


def _extractor():
    spec = importlib.util.spec_from_file_location("oam_osm_extractor", EXTRACTOR_DIR / "extractor.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def validate(items: list, per_query: dict[str, int], previous_total: int, min_ratio: float) -> None:
    """Regole che i dati nuovi devono rispettare per sostituire i vecchi."""
    empty = sorted(q for q, n in per_query.items() if n == 0)
    if empty:
        raise ValidationError(f"query senza risultati: {', '.join(empty)}")
    if previous_total and len(items) < previous_total * min_ratio:
        raise ValidationError(f"{len(items)} elementi contro {previous_total} di prima (minimo {min_ratio:.0%})")
    lat0, lon0, lat1, lon1 = BBOX
    outside = 0
    for it in items:
        c = it.get("coordinateCentroide") or {}
        lat, lon = c.get("latitudine"), c.get("longitudine")
        if not (isinstance(lat, (int, float)) and isinstance(lon, (int, float))):
            raise ValidationError(f"coordinate non valide in {it.get('id')}")
        if not (lat0 <= lat <= lat1 and lon0 <= lon <= lon1):
            outside += 1
    if outside > len(items) * 0.01:
        raise ValidationError(f"{outside} elementi fuori da Milano")


def summarize(items: list) -> dict:
    return {"points": len(items), "barriers": sum(1 for it in items if it.get("barrieraPer"))}


class OsmJob(Job):
    name = "osm"
    interval_s = int(float(os.getenv("OAM_OSM_REFRESH_DAYS", "7")) * 86400)
    retry_s = 6 * 3600          # Overpass è un servizio gratuito condiviso: niente insistenza
    stale_after_s = 4 * interval_s
    def __init__(self, min_ratio: float | None = None, pause_s: float = 5.0, target: Path = TARGET):
        self.target = target
        self.files = (target,)
        self.min_ratio = min_ratio if min_ratio is not None else float(os.getenv("OAM_OSM_MIN_RATIO", "0.8"))
        self.pause_s = pause_s

    def fingerprint(self) -> str:
        return hash_files(list((EXTRACTOR_DIR / "queries").glob("*.txt")) + [EXTRACTOR_DIR / "extractor.py"])

    def _previous_total(self) -> int:
        try:
            with open(self.target, encoding="utf-8") as fh:
                return len(json.load(fh))
        except (OSError, ValueError):
            return 0

    def run(self) -> dict:
        ex = _extractor()
        real = ex.esegui_query_overpass
        pause = self.pause_s

        def polite(query):  # una query alla volta, con una pausa: regole d'uso di Overpass
            time.sleep(pause)
            return real(query)

        ex.esegui_query_overpass = polite
        items, per_query = ex.estrai(log=lambda m: print(f"[refresh] osm {m.strip()}"))
        validate(items, per_query, self._previous_total(), self.min_ratio)
        atomic_write(self.target, ex.serializza(items))  # ORS_utility e le statistiche lo rileggono da soli
        return summarize(items) | {"perQuery": per_query}
