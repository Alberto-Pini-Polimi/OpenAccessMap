import { describe, expect, it } from "vitest";
import { classify, maneuvers, buildGuide, progressAt, stepAt } from "./steps";
import type { RouteResult } from "../../api/client";

// ~1e-5 gradi = ~1,1 m di latitudine a Milano
const M = 1 / 111000;
const lonM = 1 / 78000;
const P = (x: number, y: number): [number, number] => [9.19 + x * lonM, 45.46 + y * M];
const line = (...pts: [number, number][]) => pts.map(([x, y]) => P(x, y));
const densify = (pts: [number, number][], step = 5) => {
  const out: [number, number][] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out.map(([x, y]) => P(x, y));
};

describe("svolte", () => {
  it("classifica gli angoli", () => {
    expect(classify(5)).toBe("straight");
    expect(classify(40)).toBe("slight_right");
    expect(classify(-90)).toBe("left");
    expect(classify(150)).toBe("sharp_right");
    expect(classify(178)).toBe("uturn");
  });
  it("nord poi est = a destra", () => {
    const m = maneuvers(line([0, 0], [0, 100], [100, 100]));
    expect(m).toHaveLength(1);
    expect(classify(m[0].turn)).toBe("right");
  });
  it("nord poi ovest = a sinistra, zig-zag ignorati", () => {
    const m = maneuvers(densify([[0, 0], [1.5, 40], [0, 80], [0, 100], [-100, 100]]));
    expect(m.map((x) => classify(x.turn))).toEqual(["left"]);
  });
  it("rotonda: giro di 3/4 e uscita", () => {
    // si arriva da sud, si gira attorno a un cerchio di 20 m in senso antiorario per 270°, si esce
    const pts: [number, number][] = [[0, -80]];
    for (let a = -90; a <= 180; a += 12) pts.push([20 * Math.cos((a * Math.PI) / 180), 20 * Math.sin((a * Math.PI) / 180)]);
    pts.push([-80, 0]);
    const m = maneuvers(densify(pts, 3));
    expect(m.some((x) => x.roundabout)).toBe(true);
  });
});

describe("guida", () => {
  const walk = densify([[0, 0], [0, 100], [100, 100]]);
  const r: RouteResult = {
    query: { from: { lat: walk[0][1], lon: walk[0][0] }, to: { lat: walk.at(-1)![1], lon: walk.at(-1)![0] }, wheelchair: true, publicTransport: false, speed: 4, computedAt: "" },
    legs: [{ mode: "FOOT", line: null, from: "Origin", to: "Destination", start: "", end: "", durationS: 100, distanceM: 200 }],
    walk: [{ coordinates: walk, distanceM: 200, durationS: 100 }],
    transit: [],
    elements: [{ id: "a", kind: "obstacle", name: "Gradino", description: "", lat: 45.46 + 150 * M, lon: 9.19 + 50 * lonM }],
  };
  // l'ostacolo è a (50,150): 50 m dalla linea, ancora dentro i 60 m
  it("partenza, svolta, arrivo; distanze", () => {
    const g = buildGuide(r);
    expect(g.steps.map((s) => s.key)).toEqual(["nav_start_roll", "nav_turn_right", "nav_arrive"]);
    expect(g.steps[0].vars.dir).toBe("cp_n");
    expect(Math.round(g.total)).toBeGreaterThan(195);
    expect(g.steps[0].vars.m).toBeGreaterThan(95);
    expect(g.along).toHaveLength(1);
    const p = progressAt(g.track, P(1, 50));
    expect(p.d).toBeGreaterThan(45);
    expect(stepAt(g.steps, p.d)).toBe(1);
    expect(stepAt(g.steps, 150)).toBe(2);
  });
});

describe("snapToTrack", () => {
  it("proietta sul tratto, non solo sui vertici", async () => {
    const { snapToTrack } = await import("./steps");
    const track = [
      { c: [9.19, 45.464] as [number, number], d: 0 },
      { c: [9.192, 45.464] as [number, number], d: 156 },
    ];
    const s = snapToTrack(track, [9.191, 45.46405]);
    expect(s.d).toBeGreaterThan(70);
    expect(s.d).toBeLessThan(86);
    expect(s.off).toBeLessThan(7);
    expect(s.c[1]).toBeCloseTo(45.464, 6);
  });
});
