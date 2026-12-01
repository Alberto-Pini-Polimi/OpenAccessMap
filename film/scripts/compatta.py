"""Riduce film/public/map.json per il browser: coordinate intere in metri e linee semplificate.
Uscita: app/static/film/map.json (letto da app/static/js/live-map.js)."""
import json, math
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
d = json.loads((ROOT / 'film/public/map.json').read_text())

def rdp(pts, eps):
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]; dx, dy = b[0]-a[0], b[1]-a[1]; L = math.hypot(dx, dy) or 1e-9
    i_max, d_max = 0, 0
    for i in range(1, len(pts)-1):
        dd = abs(dy*pts[i][0] - dx*pts[i][1] + b[0]*a[1] - b[1]*a[0]) / L
        if dd > d_max: i_max, d_max = i, dd
    if d_max <= eps: return [a, b]
    return rdp(pts[:i_max+1], eps)[:-1] + rdp(pts[i_max:], eps)

def ring(pts, eps):
    # anello chiuso: si divide a metà, altrimenti RDP lo riduce a due punti
    if len(pts) < 5: return pts
    body = pts[:-1]; h = len(body) // 2
    out = rdp(body[:h+1], eps)[:-1] + rdp(body[h:] + [body[0]], eps)
    return out if len(out) >= 4 else pts

def r(p): return [round(p[0]), round(p[1])]
def poly(pts, eps): return [r(p) for p in ring(pts, eps)]
def line(pts, eps): return [r(p) for p in rdp(pts, eps)]
out = {
  'A': r(d['A']), 'B': r(d['B']), 'lima': r(d['lima']),
  'roads': [[c, line(p, 6 if c < 3 else 10)] for c, p in d['roads']],
  'focusRoads': [[c, line(p, 1.5)] for c, p in d['focusRoads']],
  'rail': [line(p, 6) for p in d['rail']],
  'buildings': [poly(p, 0.8) for p in d['buildings'] if len(p) > 3],
  'parks': [poly(p, 1.5) for p in d['parks']],
  'water': [poly(p, 1.5) for p in d['water']],
  'barriers': [r(p) for p in d['kerbs'] + d['otherBarriers']],
  'usual': [r(p) for p in d['usual']], 'usualKerbs': [r(p) for p in d['usualKerbs']],
  'access': [r(p) for p in d['access']], 'stats': d['stats'],
}
dst = ROOT / 'app/static/film/map.json'; dst.parent.mkdir(parents=True, exist_ok=True)
dst.write_text(json.dumps(out, separators=(',', ':')))
print('map.json', round(dst.stat().st_size / 1e6, 2), 'MB')
