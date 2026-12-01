"""Estrae da MyMilan.osm.pbf le geometrie per il film della copertina.
Uscita: film/public/map.json (coordinate in metri, origine al centro della zona).
Percorsi calcolati sul grafo pedonale reale: 'usuale' (più corto, ammette gradini e cordoli)
e 'accessibile' (evita gradini e cordoli inadatti mappati in data/ORS_data/fromOSM.json)."""
import json, math, sys
from pathlib import Path
import osmium, networkx as nx

ROOT = Path(__file__).resolve().parents[2]
PBF = ROOT / 'data/OTP_data/staging/MyMilan.osm.pbf'
A = (45.4933879, 9.2053582)   # nodo OSM 257533047: il più corto passa su 17 cordoli inadatti
B = (45.48095, 9.2095643)    # marciapiede accanto alla stazione Lima (M1)
LIMA = (45.480346, 9.210983)
LAT0, LON0 = (A[0] + B[0]) / 2, (A[1] + B[1]) / 2
KX = 111320 * math.cos(math.radians(LAT0)); KY = 110540
def xy(lat, lon): return (round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KY, 1))
FOCUS = (45.4715, 9.1880, 45.5000, 9.2235)  # s, w, n, e
def in_focus(lat, lon): return FOCUS[0] <= lat <= FOCUS[2] and FOCUS[1] <= lon <= FOCUS[3]
CITY_CLASSES = {'motorway':0,'trunk':0,'primary':1,'secondary':1,'tertiary':2,'motorway_link':2,'trunk_link':2,'primary_link':2,'secondary_link':2,'tertiary_link':2,'residential':3,'unclassified':3,'living_street':3,'pedestrian':3}
WALK = {'primary','secondary','tertiary','residential','unclassified','living_street','pedestrian','footway','path','service','primary_link','secondary_link','tertiary_link','steps','cycleway','crossing','track'}

class H(osmium.SimpleHandler):
    def __init__(s):
        super().__init__(); s.roads=[]; s.focus_roads=[]; s.buildings=[]; s.parks=[]; s.water=[]; s.walk=[]; s.rail=[]; s.names={}
    def way(s, w):
        t = w.tags
        try: pts = [(n.lat, n.lon) for n in w.nodes]
        except osmium.InvalidLocationError: return
        if len(pts) < 2: return
        hw = t.get('highway'); foc = any(in_focus(*p) for p in pts)
        if hw in CITY_CLASSES:
            s.roads.append((CITY_CLASSES[hw], [xy(*p) for p in pts]))
        if foc and hw and hw not in CITY_CLASSES:
            s.focus_roads.append((4 if hw != 'steps' else 5, [xy(*p) for p in pts]))
        if foc and hw in WALK and t.get('access') not in ('private','no') and t.get('foot') != 'no':
            s.walk.append((w.id, hw, [n.ref for n in w.nodes], pts))
            if t.get('name'):
                for n in w.nodes: s.names.setdefault(n.ref, t.get('name'))
        if t.get('railway') in ('rail',) and t.get('service') is None:
            s.rail.append([xy(*p) for p in pts])
        if not foc: return
        if 'building' in t and pts[0] == pts[-1]:
            s.buildings.append([xy(*p) for p in pts])
        elif t.get('leisure') == 'park' or t.get('landuse') in ('grass','recreation_ground') :
            if pts[0] == pts[-1]: s.parks.append([xy(*p) for p in pts])
        elif t.get('natural') == 'water' and pts[0] == pts[-1]:
            s.water.append([xy(*p) for p in pts])

h = H(); h.apply_file(str(PBF), locations=True)
print('roads', len(h.roads), 'focus', len(h.focus_roads), 'buildings', len(h.buildings), 'parks', len(h.parks), 'walk', len(h.walk), file=sys.stderr)

# barriere reali dal dataset del progetto
pts = json.load(open(ROOT / 'data/ORS_data/fromOSM.json'))
def ll(p):
    c = p.get('coordinateCentroide') or {}
    return c.get('latitudine'), c.get('longitudine')
kerbs, crossings, lifts, other_barriers = [], [], [], []
kerb_nodes = set()
for p in pts:
    la, lo = ll(p)
    if la is None or not in_focus(la, lo): continue
    eo = p.get('elementoOSM') or {}
    if p['nome'] == 'Bordo Marciapiede':
        kerbs.append(xy(la, lo))
        if eo.get('type') == 'node': kerb_nodes.add(eo.get('id'))
    elif p['nome'] == 'Ascensore': lifts.append(xy(la, lo))
    elif p['barrieraPer']: other_barriers.append(xy(la, lo))

# grafo pedonale
G = nx.Graph(); coords = {}
def dist(a, b):
    return math.hypot((a[1]-b[1]) * KX, (a[0]-b[0]) * KY)
for wid, hw, refs, ll_ in h.walk:
    for i in range(len(refs) - 1):
        a, b = refs[i], refs[i+1]; coords[a] = ll_[i]; coords[b] = ll_[i+1]
        d = dist(ll_[i], ll_[i+1])
        G.add_edge(a, b, length=d, steps=(hw == 'steps'))
def nearest(p):
    return min(coords, key=lambda n: dist(coords[n], p))
na, nb = nearest(A), nearest(B)
# vicino a un cordolo inadatto anche se non è un nodo del grafo: entro 6 m
kerb_ll = [(c[1] / -KY + LAT0, c[0] / KX + LON0) for c in kerbs]
bad = set(n for n in G.nodes if n in kerb_nodes)
for n in G.nodes:
    if n in bad: continue
    for k in kerb_ll:
        if abs(coords[n][0]-k[0]) < 0.0001 and dist(coords[n], k) < 6: bad.add(n); break
def w_usual(u, v, d): return d['length']
def w_access(u, v, d):
    if d['steps']: return 1e6
    pen = 400 if (u in bad or v in bad) else 0
    return d['length'] + pen
r1 = nx.shortest_path(G, na, nb, weight=w_usual)
r2 = nx.shortest_path(G, na, nb, weight=w_access)
def L(r): return sum(G[r[i]][r[i+1]]['length'] for i in range(len(r)-1))
on1 = [n for n in r1 if n in bad]; on2 = [n for n in r2 if n in bad]
steps1 = sum(1 for i in range(len(r1)-1) if G[r1[i]][r1[i+1]]['steps'])
print('usual m', round(L(r1)), 'kerbs', len(on1), 'steps', steps1, '| access m', round(L(r2)), 'kerbs', len(on2), file=sys.stderr)

out = {
  'origin': [LAT0, LON0], 'A': xy(*A), 'B': xy(*B), 'lima': xy(*LIMA), 'centrale': xy(45.484440, 9.202613),
  'roads': [[c, p] for c, p in h.roads], 'focusRoads': [[c, p] for c, p in h.focus_roads],
  'rail': h.rail, 'buildings': h.buildings, 'parks': h.parks, 'water': h.water,
  'kerbs': kerbs, 'lifts': lifts, 'otherBarriers': other_barriers,
  'usual': [xy(*coords[n]) for n in r1], 'usualKerbs': [xy(*coords[n]) for n in on1],
  'access': [xy(*coords[n]) for n in r2],
  'names': {'A': h.names.get(na), 'B': h.names.get(nb)},
  'stats': {'usualM': round(L(r1)), 'accessM': round(L(r2)), 'usualKerbs': len(on1), 'usualSteps': steps1, 'accessKerbs': len(on2)},
}
(ROOT / 'film/public/map.json').write_text(json.dumps(out, separators=(',', ':')))
print('ok', round((ROOT / 'film/public/map.json').stat().st_size / 1e6, 2), 'MB', file=sys.stderr)
