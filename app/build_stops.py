"""Genera data/OTP_data/stops.json dal GTFS: fermate di metro, tram, bus e treno con le linee.

Uso: python app/build_stops.py [percorso/Milano-gtfs.zip]
Lo chiama anche dailyGTFSzipUpdater.py quando scarica orari nuovi. Il file finisce nell'immagine
web di Render (COPY data/OTP_data/*.json), così la mappa non deve interrogare OTP.
"""
from __future__ import annotations

import csv
import io
import json
import re
import sys
import zipfile
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent / "data" / "OTP_data"
GTFS_ZIP = BASE / "staging" / "Milano-gtfs.zip"
OUT = BASE / "stops.json"

# route_type GTFS -> modo mostrato in mappa
ROUTE_MODE = {0: "tram", 1: "metro", 2: "rail", 3: "bus", 11: "bus", 12: "rail"}
MODE_RANK = {"metro": 0, "rail": 1, "tram": 2, "bus": 3}
# colori ufficiali delle linee metro (il GTFS del Comune non li riporta)
METRO_COLOURS = {"M1": "#E3001B", "M2": "#00924A", "M3": "#FFCC00", "M4": "#1A3D8F", "M5": "#9B6FB0"}


def _rows(z: zipfile.ZipFile, name: str):
    with z.open(name) as fh:
        yield from csv.DictReader(io.TextIOWrapper(fh, "utf-8-sig"))


def _title(name: str) -> str:
    words = []
    for w in name.split():
        u = w.upper()
        words.append(u if (len(u) <= 3 and u[:1] == "M" and u[1:].isdigit()) or u in {"FS", "FN", "QT8"} else w.capitalize())
    return " ".join(words)


def build(zip_path: Path = GTFS_ZIP, out: Path = OUT) -> int:
    with zipfile.ZipFile(zip_path) as z:
        routes = {}
        for r in _rows(z, "routes.txt"):
            try:
                mode = ROUTE_MODE.get(int(r.get("route_type") or -1))
            except ValueError:
                mode = None
            if mode:
                code = (r.get("route_short_name") or r["route_id"]).strip()
                if mode == "metro" and not code.upper().startswith("M"):
                    code = "M" + code
                routes[r["route_id"]] = (mode, code.upper() if mode == "metro" else code)
        trip_route = {t["trip_id"]: t["route_id"] for t in _rows(z, "trips.txt") if t["route_id"] in routes}
        # una corsa per percorso basta: le fermate di una corsa sono quelle della sua linea
        seen_routes_per_stop: dict[str, set[str]] = {}
        for st in _rows(z, "stop_times.txt"):
            rid = trip_route.get(st["trip_id"])
            if rid:
                seen_routes_per_stop.setdefault(st["stop_id"], set()).add(rid)
        stops = []
        for s in _rows(z, "stops.txt"):
            rids = seen_routes_per_stop.get(s["stop_id"])
            if not rids:
                continue
            modes = sorted({routes[r][0] for r in rids}, key=MODE_RANK.get)
            lines = sorted({routes[r][1] for r in rids if routes[r][0] == modes[0]},
                           key=lambda c: (len(c), c))
            colour = METRO_COLOURS.get(lines[0]) if modes[0] == "metro" and lines else None
            wb = (s.get("wheelchair_boarding") or "").strip()
            name = _title(s["stop_name"])
            if modes[0] == "metro":  # "Duomo M1" -> "Duomo": la linea è già nel distintivo
                name = re.sub(r"\s+M\d(\s*[-/]?\s*M\d)*$", "", name)
            stops.append({
                "id": s["stop_id"],
                "name": name,
                "lat": round(float(s["stop_lat"]), 6),
                "lon": round(float(s["stop_lon"]), 6),
                "mode": modes[0],
                "lines": lines[:12],
                "colour": colour,
                "wheelchair": True if wb == "1" else False if wb == "2" else None,
            })
    stops.sort(key=lambda s: (MODE_RANK[s["mode"]], s["name"]))
    out.write_text(json.dumps(stops, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return len(stops)


if __name__ == "__main__":
    n = build(Path(sys.argv[1]) if len(sys.argv) > 1 else GTFS_ZIP)
    print(f"stops.json: {n} fermate")
