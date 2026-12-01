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
export const CHAPTERS = [0, 0.1, 0.24, 0.38, 0.52, 0.65, 0.8, 0.93, 1] as const;
export const CHAPTER_COUNT = CHAPTERS.length - 1;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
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

  // Capitolo 7: la camera segue la testa del percorso accessibile mentre si disegna.
  if (p > CHAPTERS[6] + 0.02 && p < CHAPTERS[7]) {
    const f = drawAccess(p);
    const head = along(d.access.coordinates, f);
    const base = interp(p, keys);
    const w = Math.sin(Math.PI * range(p, CHAPTERS[6] + 0.02, CHAPTERS[7]));
    return { ...base, lng: base.lng + (head[0] - base.lng) * w * 0.85, lat: base.lat + (head[1] - base.lat) * w * 0.85, zoom: base.zoom + w * 1.1 };
  }
  return interp(p, keys);
}

function interp(p: number, keys: [number, Cam][]): Cam {
  for (let i = 1; i < keys.length; i++) {
    if (p <= keys[i][0]) {
      const [t0, a] = keys[i - 1];
      const [t1, b] = keys[i];
      const u = ease(range(p, t0, t1));
      return {
        lng: a.lng + (b.lng - a.lng) * u,
        lat: a.lat + (b.lat - a.lat) * u,
        zoom: a.zoom + (b.zoom - a.zoom) * u,
        pitch: a.pitch + (b.pitch - a.pitch) * u,
        bearing: a.bearing + (b.bearing - a.bearing) * u,
      };
    }
  }
  return keys[keys.length - 1][1];
}

// Stato dei livelli per progresso.
export const drawUsual = (p: number) => range(p, CHAPTERS[2] + 0.01, CHAPTERS[3] - 0.02);
export const kerbsShown = (p: number) => range(p, CHAPTERS[3], CHAPTERS[4] - 0.03);
export const stationOff = (p: number) => range(p, CHAPTERS[4] + 0.02, CHAPTERS[4] + 0.07);
export const barriersShown = (p: number) => range(p, CHAPTERS[5], CHAPTERS[5] + 0.08) * (1 - range(p, CHAPTERS[7] - 0.02, CHAPTERS[7] + 0.03) * 0.4);
export const drawAccess = (p: number) => range(p, CHAPTERS[6] + 0.02, CHAPTERS[7] - 0.01);
export const usualFade = (p: number) => 1 - 0.55 * range(p, CHAPTERS[6], CHAPTERS[6] + 0.05);
