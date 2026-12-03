import { describe, expect, it } from "vitest";
import { phrase, placeOf, type RawStep } from "./guidance";
import { buildGuide } from "./steps";
import type { RouteResult } from "../../api/client";

const S = (dir: string, name: string | null, extra: Partial<RawStep> = {}): RawStep => ({ dir, name, area: false, exit: null, distance: 80, lat: 45.46, lon: 9.19, ...extra });

describe("luoghi", () => {
  it("riconosce piazze, ponti, sottopassi e tratti senza nome", () => {
    expect(placeOf(S("left", "Piazza Borromeo"))).toBe("square");
    expect(placeOf(S("left", "Largo Cairoli"))).toBe("square");
    expect(placeOf(S("left", "Ponte delle Gabelle"))).toBe("bridge");
    expect(placeOf(S("left", "Sottopasso Mortirolo"))).toBe("tunnel");
    expect(placeOf(S("left", "Via Moneta"))).toBe("street");
    expect(placeOf(S("left", null, { generic: "sidewalk" }))).toBe("sidewalk");
    expect(placeOf(S("left", null, { generic: "crosswalk" }))).toBe("crossing");
    expect(placeOf(S("left", null))).toBe("none");
  });
});

describe("frasi", () => {
  it("svolta + luogo", () => {
    expect(phrase(S("right", "Via Moneta"), null, null)).toEqual({ key: "nav_p_on", vars: { a: "@nav_turn_right", name: "Via Moneta" } });
    expect(phrase(S("left", "Piazza Edison"), null, null).key).toBe("nav_p_cross");
    expect(phrase(S("keepRight", "Ponte Z"), null, null)).toEqual({ key: "nav_p_bridge", vars: { a: "@nav_turn_keep_right", name: "Ponte Z" } });
    expect(phrase(S("left", null, { generic: "steps" }), null, null).key).toBe("nav_p_steps");
  });
  it("prosegui: attraversamento breve, piazza, via nuova, stessa via", () => {
    const a = S("continue", "Via A");
    expect(phrase(S("continue", "Corso Magenta", { distance: 12 }), a, S("continue", "Via A")).key).toBe("nav_g_cross_street");
    expect(phrase(S("continue", "Piazza Cordusio"), a, null)).toEqual({ key: "nav_g_cross_place", vars: { name: "Piazza Cordusio" } });
    expect(phrase(S("continue", "Via B"), a, null)).toEqual({ key: "nav_g_continue_on", vars: { name: "Via B" } });
    expect(phrase(S("continue", "Via A"), a, null).key).toBe("nav_turn_straight");
  });
  it("rotonda con uscita, ascensore, arrivo nascosto", () => {
    expect(phrase(S("roundabout", "Via C", { exit: "2" }), null, null)).toEqual({ key: "nav_p_on", vars: { a: "@nav_g_round_exit", exit: "2", name: "Via C" } });
    expect(phrase(S("elevator", null), null, null).key).toBe("nav_g_elevator");
    expect(phrase(S("arrive", null), null, null).skip).toBe(true);
  });
});

describe("guida con le indicazioni del backend", () => {
  const M = 1 / 111000;
  const L = 1 / 78000;
  const P = (x: number, y: number): [number, number] => [9.19 + x * L, 45.46 + y * M];
  const coords = [P(0, 0), P(0, 50), P(0, 100), P(50, 100), P(100, 100)];
  const r: RouteResult = {
    query: { from: { lat: 45.46, lon: 9.19 }, to: { lat: coords[4][1], lon: coords[4][0] }, wheelchair: false, publicTransport: false, speed: 4, computedAt: "" },
    legs: [{ mode: "FOOT", line: null, from: "Origin", to: "Destination", start: "", end: "", durationS: 100, distanceM: 200 }],
    walk: [
      {
        coordinates: coords,
        distanceM: 200,
        durationS: 100,
        steps: [
          S("depart", "Via Moneta", { lat: coords[0][1], lon: coords[0][0], distance: 100 }),
          S("right", "Piazza Edison", { lat: coords[2][1], lon: coords[2][0], distance: 100 }),
          S("arrive", null, { lat: coords[4][1], lon: coords[4][0], distance: 0 }),
        ],
      },
    ],
    transit: [],
    elements: [],
  };
  it("nome della via alla partenza, piazza alla svolta, fino a ...", () => {
    const g = buildGuide(r);
    expect(g.steps.map((s) => s.key)).toEqual(["nav_start_named", "nav_p_cross", "nav_arrive"]);
    expect(g.steps[0].vars.name).toBe("Via Moneta");
    expect(g.steps[0].thenKey).toBe("nav_then_until");
    expect(g.steps[0].vars.until).toBe("Piazza Edison");
    expect(Math.round(Number(g.steps[0].vars.m))).toBeGreaterThan(95);
    expect(g.steps[1].thenKey).toBe("nav_then_arrive");
  });
});
