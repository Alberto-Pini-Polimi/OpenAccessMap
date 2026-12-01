import type { RouteElement, RouteResult } from "../api/client";

// Passi del navigatore ricavati dal risultato: partenza, tratti a piedi con gli ostacoli nell'ordine
// in cui si incontrano, salita e discesa dai mezzi, arrivo. Funzioni pure, nessuna dipendenza dalla UI.

export type StepKind = "start" | "walk" | "obstacle" | "help" | "board" | "alight" | "arrive";
export interface Step {
  kind: StepKind;
  at: [number, number];
  /** punto successivo lungo il percorso, per orientare la camera */
  toward: [number, number];
  /** testi già pronti: la UI li traduce con t() */
  key: string;
  vars: Record<string, string | number>;
  element?: RouteElement;
  /** metri dalla partenza lungo il percorso */
  distFromStart: number;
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

export function buildSteps(r: RouteResult): Step[] {
  const steps: Step[] = [];
  const from: [number, number] = [r.query.from.lon, r.query.from.lat];
  const to: [number, number] = [r.query.to.lon, r.query.to.lat];
  let offset = 0;
  let wi = 0;
  let ti = 0;
  const firstWalk = r.walk[0]?.coordinates;
  steps.push({ kind: "start", at: from, toward: firstWalk?.[1] ?? to, key: "nav_start", vars: {}, distFromStart: 0 });

  // Ogni elemento appartiene al tratto a piedi più vicino.
  const owner = r.elements.map((el) => {
    let best = { w: -1, i: 0, d: Infinity };
    r.walk.forEach((w, k) => {
      const n = nearest(w.coordinates, [el.lon, el.lat]);
      if (n.d < best.d) best = { w: k, i: n.i, d: n.d };
    });
    return best;
  });

  for (const leg of r.legs) {
    if (leg.mode === "FOOT") {
      const w = r.walk[wi];
      if (w && w.coordinates.length > 1) {
        const acc = cumulative(w.coordinates);
        steps.push({
          kind: "walk",
          at: w.coordinates[0],
          toward: w.coordinates[Math.min(3, w.coordinates.length - 1)],
          key: r.query.wheelchair ? "nav_roll" : "nav_walk",
          vars: { m: Math.round(leg.distanceM ?? acc[acc.length - 1]), to: leg.to },
          distFromStart: offset,
        });
        r.elements
          .map((el, k) => ({ el, o: owner[k] }))
          .filter((x) => x.o.w === wi && x.o.d < 60)
          .sort((a, b) => a.o.i - b.o.i)
          .forEach(({ el, o }) =>
            steps.push({
              kind: el.kind === "obstacle" ? "obstacle" : "help",
              at: [el.lon, el.lat],
              toward: w.coordinates[Math.min(o.i + 2, w.coordinates.length - 1)],
              key: el.kind === "obstacle" ? "nav_obstacle" : "nav_help",
              vars: { name: el.name },
              element: el,
              distFromStart: offset + acc[o.i],
            }),
          );
        offset += acc[acc.length - 1];
      }
      wi++;
    } else {
      const tr = r.transit[ti];
      if (tr) {
        steps.push({
          kind: "board",
          at: [tr.board.lon, tr.board.lat],
          toward: tr.coordinates[Math.min(3, tr.coordinates.length - 1)] ?? [tr.alight.lon, tr.alight.lat],
          key: "nav_board",
          vars: { line: leg.line ?? tr.line, stop: tr.board.name },
          distFromStart: offset,
        });
        offset += leg.distanceM ?? 0;
        steps.push({ kind: "alight", at: [tr.alight.lon, tr.alight.lat], toward: to, key: "nav_alight", vars: { stop: tr.alight.name }, distFromStart: offset });
      }
      ti++;
    }
  }
  steps.push({ kind: "arrive", at: to, toward: to, key: "nav_arrive", vars: {}, distFromStart: offset });
  return steps;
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

/** Passo corrente data una posizione: l'ultimo passo già raggiunto lungo il percorso. */
export function stepForPosition(steps: Step[], p: [number, number]): { index: number; offRouteM: number } {
  let best = { index: 0, d: Infinity };
  steps.forEach((s, i) => {
    const d = meters(s.at, p);
    if (d < best.d) best = { index: i, d };
  });
  return { index: best.index, offRouteM: best.d };
}
