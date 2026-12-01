"""Sfondo delle pagine di accesso: mappa statica (vie, parchi, percorso accessibile) dai dati reali.
Uscita: app/static/img/auth-map.svg"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
d = json.loads((ROOT / 'app/static/film/map.json').read_text())
xs = [p[0] for p in d['access']]; ys = [p[1] for p in d['access']]
cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; W, H = 3200, 2000
x0, y0 = cx - W / 2, cy - H / 2
def inside(p): return x0 - 100 < p[0] < x0 + W + 100 and y0 - 100 < p[1] < y0 + H + 100
def path(pts): return 'M' + ' '.join(f'{round(p[0]-x0)} {round(p[1]-y0)}' for p in pts)
out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice"><rect width="{W}" height="{H}" fill="#ecece8"/>']
out.append('<path fill="#d3e3cb" d="' + ''.join(path(p) + 'Z' for p in d['parks'] if any(inside(q) for q in p)) + '"/>')
for color, extra in (('#d3d4d2', 3), ('#fff', 0)):
    for cls, w in ((3, 9), (2, 13), (1, 17), (0, 24)):
        ps = [p for c, p in d['roads'] if c == cls and any(inside(q) for q in p)]
        out.append(f'<path fill="none" stroke="{color}" stroke-width="{w+extra}" stroke-linecap="round" stroke-linejoin="round" d="' + ''.join(path(p) for p in ps) + '"/>')
for color, w in (('#fff', 20), ('#0b4ea2', 12)):
    out.append(f'<path fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" d="{path(d["access"])}"/>')
out.append('</svg>')
dst = ROOT / 'app/static/img/auth-map.svg'; dst.write_text(''.join(out))
print('auth-map.svg', dst.stat().st_size // 1024, 'KB')
