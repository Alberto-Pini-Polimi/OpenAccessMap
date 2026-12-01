"""Converte i dati della copertina (app/static/film/map.json, metri locali) in GeoJSON per la mappa 3D.

Origine e scala identiche a film/scripts/estrai.py: x = (lon - LON0) * KX, y = -(lat - LAT0) * KY.
Uscita: web/public/data/story.json (percorsi, cordoli, barriere, stazione Lima, numeri).
"""
import json, math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
A = (45.4933879, 9.2053582)
B = (45.48095, 9.2095643)
LAT0, LON0 = (A[0] + B[0]) / 2, (A[1] + B[1]) / 2
KX = 111320 * math.cos(math.radians(LAT0)); KY = 110540


def ll(p):
    return [round(LON0 + p[0] / KX, 6), round(LAT0 - p[1] / KY, 6)]


d = json.loads((ROOT / 'app/static/film/map.json').read_text())
line = lambda pts: {"type": "LineString", "coordinates": [ll(p) for p in pts]}
pts = lambda arr, kind: [{"type": "Feature", "properties": {"kind": kind}, "geometry": {"type": "Point", "coordinates": ll(p)}} for p in arr]
out = {
    "A": ll(d["A"]), "B": ll(d["B"]), "lima": ll(d["lima"]),
    "usual": line(d["usual"]), "access": line(d["access"]),
    "kerbs": {"type": "FeatureCollection", "features": pts(d["usualKerbs"], "kerb")},
    "barriers": {"type": "FeatureCollection", "features": pts(d["barriers"], "barrier")},
    "stats": d["stats"],
}
dst = ROOT / 'web/public/data/story.json'
dst.write_text(json.dumps(out, separators=(',', ':')))
print(dst, dst.stat().st_size, 'byte')
