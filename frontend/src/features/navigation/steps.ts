import type { RouteElement, RouteResult } from "../../api/client";
import { phrase, type RawStep } from "./guidance";

// Passi del navigatore ricavati dal risultato, come in un navigatore stradale: partenza, svolte
// (destra, sinistra, leggermente, decisamente, inversione, rotonda), salita e discesa dai mezzi,
// arrivo. Ostacoli e aiuti non sono passi: restano sulla mappa come cartelli e si contano come
// "prossimo ostacolo". Le svolte si calcolano dalla geometria del percorso (le vie non hanno nomi
// nei dati). Funzioni pure, nessuna dipendenza dalla UI.

export type StepKind = "start" | "turn" | "roundabout" | "board" | "alight" | "arrive";
export type TurnDir = "straight" | "slight_left" | "slight_right" | "left" | "right" | "sharp_left" | "sharp_right" | "uturn";
export interface Step {
  kind: StepKind;
  at: [number, number];
  /** punto successivo lungo il percorso, per orientare la camera */
  toward: [number, number];
  /** testi già pronti: la UI li traduce con t() */
  key: string;
  vars: Record<string, string | number>;
  dir?: TurnDir;
  /** salita e discesa: modo del mezzo e linea, per il distintivo colorato */
  mode?: string;
  lineRaw?: string;
  /** metri dalla partenza lungo il percorso */
  distFromStart: number;
  /** nome del luogo del passo (via, piazza...), per "fino a ..." nel passo prima */
  name?: string;
  /** frase "poi prosegui..." già scelta (con "fino a" quando si conosce il punto d'arrivo) */
  thenKey?: string;
}
export interface TrackPoint {
  c: [number, number];
  d: number;
}
export interface Waypoint {
  el: RouteElement;
  d: number;
}
export interface Guide {
  steps: Step[];
  track: TrackPoint[];
  total: number;
  /** ostacoli e aiuti in ordine lungo il percorso */
  along: Waypoint[];
}

const R = 6371000;
export function meters(a: [number, number], b: [number, number]): number {
  const dLat = ((b[1] - a[1]) * Math.PI) / 180;
  const dLon = ((b[0] - a[0]) * Math.PI) / 180;
  const la = (a[1] * Math.PI) / 180;
  const lb = (b[1] * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Indice del vertice più vicino e distanza in metri. */
export function nearest(line: [number, number][], p: [number, number]): { i: number; d: number } {
  let best = { i: 0, d: Infinity };
  line.forEach((q, i) => {
    const d = meters(q, p);
    if (d < best.d) best = { i, d };
  });
  return best;
}

function cumulative(line: [number, number][]): number[] {
  const acc = [0];
  for (let i = 1; i < line.length; i++) acc.push(acc[i - 1] + meters(line[i - 1], line[i]));
  return acc;
}

/** Rotta in gradi da a verso b (0 = nord), per la camera. */
export function bearing(a: [number, number], b: [number, number]): number {
  const la = (a[1] * Math.PI) / 180;
  const lb = (b[1] * Math.PI) / 180;
  const dl = ((b[0] - a[0]) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(lb);
  const x = Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

const delta = (a: number, b: number) => ((b - a + 540) % 360) - 180;

/** Punto della linea a una certa distanza (interpolato), per guardare "un po' più avanti". */
function pointAt(line: [number, number][], acc: number[], d: number): [number, number] {
  const total = acc[acc.length - 1];
  const x = Math.max(0, Math.min(d, total));
  let i = 1;
  while (i < acc.length - 1 && acc[i] < x) i++;
  const seg = acc[i] - acc[i - 1] || 1;
  const f = (x - acc[i - 1]) / seg;
  const a = line[i - 1];
  const b = line[i];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

export function classify(turn: number): TurnDir {
  const a = Math.abs(turn);
  const side = turn < 0 ? "left" : "right";
  if (a < 28) return "straight";
  if (a < 60) return `slight_${side}`;
  if (a < 130) return side;
  if (a < 165) return `sharp_${side}`;
  return "uturn";
}

const COMPASS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"] as const;
export const compassPoint = (deg: number) => COMPASS[Math.round(deg / 45) % 8];

interface Maneuver {
  i: number;
  d: number;
  turn: number;
  roundabout: boolean;
}

/**
 * Svolte lungo una linea a piedi. La direzione si misura 12 m prima e 12 m dopo ogni vertice,
 * così i piccoli zig-zag dei marciapiedi non diventano svolte. Una curva continua nello stesso
 * verso, fatta di tante piccole curve, di almeno 150° in meno di 90 m è una rotonda.
 */
export function maneuvers(line: [number, number][]): Maneuver[] {
  if (line.length < 3) return [];
  const acc = cumulative(line);
  const total = acc[acc.length - 1];
  const LOOK = 12;
  const raw: { i: number; d: number; turn: number }[] = [];
  for (let i = 1; i < line.length - 1; i++) {
    const d = acc[i];
    if (d < 8 || total - d < 8) continue;
    const before = pointAt(line, acc, d - LOOK);
    const after = pointAt(line, acc, d + LOOK);
    const turn = delta(bearing(before, line[i]), bearing(line[i], after));
    raw.push({ i, d, turn });
  }
  // curvatura vera vertice per vertice (senza finestra): serve a riconoscere le rotonde
  const seg: number[] = [];
  for (let i = 1; i < line.length; i++) seg.push(bearing(line[i - 1], line[i]));
  const bend = (i: number) => (i >= 1 && i < seg.length ? delta(seg[i - 1], seg[i]) : 0);
  const out: Maneuver[] = [];
  let k = 0;
  while (k < raw.length) {
    const r = raw[k];
    // rotonda: tante curve dolci nello stesso verso, distribuite su almeno 20 m
    const b0 = bend(r.i);
    if (Math.abs(b0) >= 5 && Math.abs(b0) < 50) {
      let sum = 0;
      let j = r.i;
      let last = r.i;
      // i vertici allineati (curva quasi nulla) non interrompono la rotonda
      while (j < line.length - 1 && acc[j] - r.d <= 90 && Math.abs(bend(j)) < 50 && !(Math.abs(bend(j)) >= 3 && Math.sign(bend(j)) !== Math.sign(b0))) {
        if (Math.abs(bend(j)) >= 3) {
          sum += bend(j);
          last = j;
        }
        j++;
      }
      if (Math.abs(sum) >= 150 && acc[last] - r.d >= 20) {
        const inB = bearing(pointAt(line, acc, r.d - LOOK), line[r.i]);
        const outB = bearing(line[last], pointAt(line, acc, acc[last] + LOOK));
        out.push({ i: r.i, d: r.d, turn: delta(inB, outB), roundabout: true });
        while (k < raw.length && raw[k].i <= last + 2) k++;
        continue;
      }
    }
    if (classify(r.turn) !== "straight") {
      // una svolta sola per incrocio: si tiene la più netta nei 15 m successivi
      let best = r;
      let j = k + 1;
      while (j < raw.length && raw[j].d - r.d < 15) {
        if (Math.abs(raw[j].turn) > Math.abs(best.turn)) best = raw[j];
        j++;
      }
      out.push({ i: best.i, d: best.d, turn: best.turn, roundabout: false });
      k = j;
      continue;
    }
    k++;
  }
  return out;
}

const RAW_DIR: Record<string, TurnDir> = {
  left: "left",
  right: "right",
  slightlyLeft: "slight_left",
  slightlyRight: "slight_right",
  keepLeft: "slight_left",
  keepRight: "slight_right",
  hardLeft: "sharp_left",
  hardRight: "sharp_right",
  uturn: "uturn",
  continue: "straight",
};

export function buildGuide(r: RouteResult): Guide {
  const steps: Step[] = [];
  const track: TrackPoint[] = [];
  const from: [number, number] = [r.query.from.lon, r.query.from.lat];
  const to: [number, number] = [r.query.to.lon, r.query.to.lat];
  const verb = r.query.wheelchair ? "roll" : "walk";
  let offset = 0;
  let wi = 0;
  let ti = 0;

  const pushTrack = (line: [number, number][], acc: number[]) => {
    line.forEach((c, i) => track.push({ c, d: offset + acc[i] }));
  };

  // primo passo: verso dove si parte (punto cardinale)
  const firstLine = r.walk[0]?.coordinates ?? r.transit[0]?.coordinates;
  const startToward: [number, number] = firstLine && firstLine.length > 1 ? firstLine[Math.min(3, firstLine.length - 1)] : to;
  steps.push({ kind: "start", at: from, toward: startToward, key: `nav_start_${verb}`, vars: { dir: `cp_${compassPoint(bearing(from, startToward))}` }, distFromStart: 0 });

  for (const leg of r.legs) {
    if (leg.mode === "FOOT") {
      const w = r.walk[wi];
      if (w && w.coordinates.length > 1) {
        const line = w.coordinates;
        const acc = cumulative(line);
        pushTrack(line, acc);
        const raw: RawStep[] = w.steps ?? [];
        if (raw.length > 1) {
          raw.forEach((st, k) => {
            const prev = raw[k - 1] ?? null;
            const next = raw[k + 1] ?? null;
            const idx = nearest(line, [st.lon, st.lat]).i;
            if (k === 0 && st.dir === "depart" && wi === 0) {
              // la partenza esiste già: le si aggiunge il nome della via
              if (st.name) {
                steps[0].key = "nav_start_named";
                steps[0].vars.name = st.name;
                steps[0].name = st.name;
              }
              return;
            }
            const ph = phrase(st, prev, next);
            if (ph.skip) return;
            steps.push({
              kind: st.dir === "roundabout" || st.dir === "exitRoundabout" ? "roundabout" : "turn",
              at: [st.lon, st.lat],
              toward: pointAt(line, acc, acc[idx] + 25),
              key: ph.key,
              vars: ph.vars,
              dir: RAW_DIR[st.dir] ?? "straight",
              name: st.name ?? undefined,
              distFromStart: offset + acc[idx],
            });
          });
        } else {
          // senza indicazioni dal backend: svolte calcolate dalla geometria
          for (const m of maneuvers(line)) {
            const dir = classify(m.turn);
            steps.push({
              kind: m.roundabout ? "roundabout" : "turn",
              at: line[m.i],
              toward: pointAt(line, acc, m.d + 25),
              key: m.roundabout ? (dir === "straight" ? "nav_round_straight" : `nav_round_${dir.includes("left") ? "left" : dir === "uturn" ? "back" : "right"}`) : `nav_turn_${dir}`,
              vars: {},
              dir,
              distFromStart: offset + m.d,
            });
          }
        }
        offset += acc[acc.length - 1];
      }
      wi++;
    } else {
      const tr = r.transit[ti];
      if (tr) {
        const line = tr.coordinates.length > 1 ? tr.coordinates : [[tr.board.lon, tr.board.lat], [tr.alight.lon, tr.alight.lat]] as [number, number][];
        const acc = cumulative(line);
        steps.push({
          kind: "board",
          at: [tr.board.lon, tr.board.lat],
          toward: line[Math.min(3, line.length - 1)],
          key: "nav_board",
          vars: { line: leg.line ?? tr.line, stop: tr.board.name },
          mode: tr.mode || leg.mode,
          lineRaw: leg.line ?? tr.line,
          distFromStart: offset,
        });
        pushTrack(line, acc);
        offset += acc[acc.length - 1];
        steps.push({ kind: "alight", at: [tr.alight.lon, tr.alight.lat], toward: to, key: "nav_alight", vars: { stop: tr.alight.name }, mode: tr.mode || leg.mode, lineRaw: leg.line ?? tr.line, distFromStart: offset });
      }
      ti++;
    }
  }
  steps.push({ kind: "arrive", at: to, toward: to, key: "nav_arrive", vars: {}, distFromStart: offset });

  // distanza dal passo al successivo: "poi prosegui per 120 m (fino a ...)"
  // via in cui ci si trova: "fino a X" non serve se si è già in X
  let here: string | undefined;
  for (let i = 0; i < steps.length - 1; i++) {
    const nx = steps[i + 1];
    if (steps[i].kind === "board") here = undefined;
    else if (steps[i].name) here = steps[i].name;
    steps[i].vars.m = Math.max(0, Math.round(nx.distFromStart - steps[i].distFromStart));
    if (steps[i].kind === "board") continue;
    if (nx.kind === "arrive") steps[i].thenKey = "nav_then_arrive";
    else if (nx.kind === "board") {
      steps[i].thenKey = "nav_then_stop";
      steps[i].vars.until = String(nx.vars.stop ?? "");
    } else if (nx.name && nx.name !== here) {
      steps[i].thenKey = "nav_then_until";
      steps[i].vars.until = nx.name;
    }
  }

  // ostacoli e aiuti proiettati sul percorso
  const along: Waypoint[] = [];
  for (const el of r.elements) {
    const p: [number, number] = [el.lon, el.lat];
    let best = { d: Infinity, at: 0 };
    for (const tp of track) {
      const d = meters(tp.c, p);
      if (d < best.d) best = { d, at: tp.d };
    }
    if (best.d < 60) along.push({ el, d: best.at });
  }
  along.sort((a, b) => a.d - b.d);
  return { steps, track, total: offset, along };
}

/** Quanto si è avanzati lungo il percorso (metri) e quanto si è lontani dalla linea. */
export function progressAt(track: TrackPoint[], p: [number, number]): { d: number; offRouteM: number } {
  const s = snapToTrack(track, p);
  return { d: s.d, offRouteM: s.off };
}

/**
 * Punto del percorso più vicino a `p`, proiettato sul tratto (non solo sui vertici):
 * coordinate, distanza dalla partenza e distanza di `p` dal percorso, in metri.
 */
export function snapToTrack(track: TrackPoint[], p: [number, number]): { c: [number, number]; d: number; off: number } {
  if (track.length === 0) return { c: p, d: 0, off: Infinity };
  if (track.length === 1) return { c: track[0].c, d: track[0].d, off: meters(track[0].c, p) };
  const kx = Math.cos((p[1] * Math.PI) / 180);
  let best = { c: track[0].c, d: track[0].d, off: Infinity };
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1];
    const b = track[i];
    // piano locale: gradi di longitudine accorciati dal coseno della latitudine
    const ax = a.c[0] * kx, ay = a.c[1];
    const bx = b.c[0] * kx, by = b.c[1];
    const px = p[0] * kx, py = p[1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const u = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    const c: [number, number] = [a.c[0] + (b.c[0] - a.c[0]) * u, a.c[1] + (b.c[1] - a.c[1]) * u];
    const off = meters(c, p);
    if (off < best.off) best = { c, d: a.d + (b.d - a.d) * u, off };
  }
  return best;
}

/** Passo da mostrare a una certa distanza dalla partenza: il prossimo ancora da fare. */
export function stepAt(steps: Step[], d: number): number {
  for (let i = 1; i < steps.length; i++) if (steps[i].distFromStart > d + 8) return i;
  return steps.length - 1;
}
