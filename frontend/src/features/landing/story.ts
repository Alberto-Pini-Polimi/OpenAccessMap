// La storia della copertina: dati (web/public/data/story.json, dai percorsi reali sul grafo OSM)
// e regia della camera. Funzioni pure: progresso 0-1 -> camera e stato dei livelli.

export interface StoryData {
  A: [number, number];
  B: [number, number];
  lima: [number, number];
  usual: { type: "LineString"; coordinates: [number, number][] };
  access: { type: "LineString"; coordinates: [number, number][] };
  kerbs: GeoJSON.FeatureCollection;
  barriers: GeoJSON.FeatureCollection;
  stats: { usualM: number; accessM: number; usualKerbs: number };
}

/** Inizio di ogni capitolo (progresso 0-1). L'ultimo valore chiude la storia. */
// I due capitoli in cui si disegna un percorso (2: quello solito, 6: quello accessibile) hanno
// più spazio degli altri, così la linea cresce piano mentre si scorre invece che in un colpo.
export const CHAPTERS = [0, 0.06, 0.14, 0.33, 0.42, 0.5, 0.58, 0.9, 1] as const;
export const CHAPTER_COUNT = CHAPTERS.length - 1;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const range = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

export function chapterAt(p: number): number {
  for (let i = CHAPTER_COUNT - 1; i >= 0; i--) if (p >= CHAPTERS[i]) return i;
  return 0;
}

interface Cam {
  lng: number;
  lat: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

/** Punto a una frazione della lunghezza di una linea (gradi, sufficiente su 2 km). */
export function along(coords: [number, number][], f: number): [number, number] {
  if (f <= 0) return coords[0];
  if (f >= 1) return coords[coords.length - 1];
  let total = 0;
  const seg: number[] = [];
  for (let i = 1; i < coords.length; i++) {
    const d = Math.hypot(coords[i][0] - coords[i - 1][0], (coords[i][1] - coords[i - 1][1]) * 1.42);
    seg.push(d);
    total += d;
  }
  let target = total * f;
  for (let i = 0; i < seg.length; i++) {
    if (target <= seg[i]) {
      const u = seg[i] ? target / seg[i] : 0;
      return [coords[i][0] + (coords[i + 1][0] - coords[i][0]) * u, coords[i][1] + (coords[i + 1][1] - coords[i][1]) * u];
    }
    target -= seg[i];
  }
  return coords[coords.length - 1];
}

/** Prima parte di una linea fino alla frazione f (per disegnarla mentre si scorre). */
export function sliceLine(coords: [number, number][], f: number): [number, number][] {
  if (f <= 0) return [coords[0], coords[0]];
  if (f >= 1) return coords;
  const end = along(coords, f);
  let total = 0;
  const lens = [0];
  for (let i = 1; i < coords.length; i++) {
    total += Math.hypot(coords[i][0] - coords[i - 1][0], (coords[i][1] - coords[i - 1][1]) * 1.42);
    lens.push(total);
  }
  const out = coords.filter((_, i) => lens[i] <= total * f);
  out.push(end);
  return out;
}

/** Frazione (0-1) della lunghezza di una linea in cui cade il punto della linea più vicino a `pt`. */
export function fractionAlong(coords: [number, number][], pt: [number, number]): number {
  let total = 0;
  const lens = [0];
  for (let i = 1; i < coords.length; i++) {
    total += Math.hypot(coords[i][0] - coords[i - 1][0], (coords[i][1] - coords[i - 1][1]) * 1.42);
    lens.push(total);
  }
  if (!total) return 0;
  let best = Infinity;
  let at = 0;
  for (let i = 1; i < coords.length; i++) {
    const [ax, ay] = coords[i - 1];
    const dx = coords[i][0] - ax;
    const dy = (coords[i][1] - ay) * 1.42;
    const len2 = dx * dx + dy * dy;
    const u = len2 ? clamp01(((pt[0] - ax) * dx + (pt[1] - ay) * 1.42 * dy) / len2) : 0;
    const d = Math.hypot(ax + dx * u - pt[0], (ay - pt[1]) * 1.42 + dy * u);
    if (d < best) {
      best = d;
      at = lens[i - 1] + (lens[i] - lens[i - 1]) * u;
    }
  }
  return at / total;
}

/** Regia: camera per ogni progresso. */
export function cameraAt(p: number, d: StoryData): Cam {
  const mid: [number, number] = [(d.A[0] + d.B[0]) / 2, (d.A[1] + d.B[1]) / 2];
  const u45 = d.usual.coordinates[Math.floor(d.usual.coordinates.length * 0.45)];
  // Ogni chiave cade poco dopo l'inizio del suo capitolo, così il testo e la camera arrivano insieme.
  const at = (i: number, f = 0.45) => CHAPTERS[i] + (CHAPTERS[i + 1] - CHAPTERS[i]) * f;
  const keys: [number, Cam][] = [
    [0, { lng: 9.19, lat: 45.468, zoom: 12.4, pitch: 0, bearing: 0 }],
    [at(1), { lng: 9.195, lat: 45.477, zoom: 13.1, pitch: 18, bearing: -6 }],
    [at(2), { lng: mid[0], lat: mid[1], zoom: 14.8, pitch: 44, bearing: -18 }],
    [at(3), { lng: u45[0], lat: u45[1], zoom: 15.7, pitch: 58, bearing: 8 }],
    [at(4), { lng: d.lima[0], lat: d.lima[1], zoom: 17.3, pitch: 66, bearing: 34 }],
    [at(5), { lng: mid[0], lat: mid[1], zoom: 14.0, pitch: 36, bearing: 10 }],
    [CHAPTERS[6] + 0.01, { lng: mid[0], lat: mid[1], zoom: 14.4, pitch: 50, bearing: -10 }],
    [at(7, 0.3), { lng: mid[0], lat: mid[1], zoom: 15.0, pitch: 55, bearing: -24 }],
    [1, { lng: mid[0] + 0.002, lat: mid[1], zoom: 14.6, pitch: 48, bearing: -34 }],
  ];

  // Mentre un percorso si disegna, la camera accompagna la sua testa: entra e esce piano nel primo
  // e nell'ultimo 15% del capitolo e in mezzo resta agganciata, così la testa non esce dallo schermo.
  const base = interp(p, keys);
  const follow = (line: [number, number][], f: number, from: number, to: number, pull: number, zoomIn: number): Cam => {
    const head = along(line, f);
    const r = range(p, from, to);
    const smooth = (x: number) => x * x * (3 - 2 * x);
    const w = r < 0.15 ? smooth(r / 0.15) : r > 0.85 ? smooth((1 - r) / 0.15) : 1;
    return { ...base, lng: base.lng + (head[0] - base.lng) * w * pull, lat: base.lat + (head[1] - base.lat) * w * pull, zoom: base.zoom + w * zoomIn };
  };
  if (p > CHAPTERS[2] + 0.01 && p < CHAPTERS[3]) return follow(d.usual.coordinates, drawUsual(p), CHAPTERS[2] + 0.01, CHAPTERS[3], 0.8, 0.6);
  if (p > CHAPTERS[6] + 0.01 && p < CHAPTERS[7]) return follow(d.access.coordinates, drawAccess(p), CHAPTERS[6] + 0.01, CHAPTERS[7], 0.85, 1.1);
  return base;
}

const CAM_KEYS = ["lng", "lat", "zoom", "pitch", "bearing"] as const;

/**
 * Interpolazione di Hermite con tangenti alla Catmull-Rom (non uniformi nel tempo): la camera
 * passa per ogni chiave senza fermarsi, mentre con un'interpolazione "ease" per tratto rallentava
 * fino a zero su ogni chiave e poi ripartiva (il movimento a scatti durante lo scroll).
 */
function interp(p: number, keys: [number, Cam][]): Cam {
  const last = keys.length - 1;
  if (p <= keys[0][0]) return keys[0][1];
  if (p >= keys[last][0]) return keys[last][1];
  let i = 1;
  while (i < last && p > keys[i][0]) i++;
  const [t0, a] = keys[i - 1];
  const [t1, b] = keys[i];
  const h = t1 - t0 || 1;
  const s = clamp01((p - t0) / h);
  const s2 = s * s;
  const s3 = s2 * s;
  const tangent = (k: number, c: (typeof CAM_KEYS)[number]) =>
    k <= 0 || k >= last ? 0 : (keys[k + 1][1][c] - keys[k - 1][1][c]) / (keys[k + 1][0] - keys[k - 1][0]);
  const out = {} as Cam;
  for (const c of CAM_KEYS) {
    out[c] = (2 * s3 - 3 * s2 + 1) * a[c] + (s3 - 2 * s2 + s) * h * tangent(i - 1, c) + (-2 * s3 + 3 * s2) * b[c] + (s3 - s2) * h * tangent(i, c);
  }
  out.pitch = Math.min(75, Math.max(0, out.pitch));
  return out;
}

// Stato dei livelli per progresso.
export const drawUsual = (p: number) => range(p, CHAPTERS[2] + 0.01, CHAPTERS[3] - 0.015);
export const stationOff = (p: number) => range(p, CHAPTERS[4] + 0.02, CHAPTERS[4] + 0.07);
export const barriersShown = (p: number) => range(p, CHAPTERS[5], CHAPTERS[5] + 0.08) * (1 - range(p, CHAPTERS[7] - 0.02, CHAPTERS[7] + 0.03) * 0.4);
export const drawAccess = (p: number) => range(p, CHAPTERS[6] + 0.01, CHAPTERS[7] - 0.015);
export const usualFade = (p: number) => 1 - 0.55 * range(p, CHAPTERS[6], CHAPTERS[6] + 0.05);
