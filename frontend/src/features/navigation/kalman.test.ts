import { describe, expect, it } from "vitest";
import { PositionFilter, metersBetween } from "./kalman";

const BASE = { lat: 45.4642, lon: 9.19 };
/** punto spostato di dx metri a est e dy a nord */
const at = (dx: number, dy: number) => ({
  lat: BASE.lat + dy / 111_320,
  lon: BASE.lon + dx / (111_320 * Math.cos((BASE.lat * Math.PI) / 180)),
});

describe("PositionFilter", () => {
  it("il primo punto diventa la stima", () => {
    const f = new PositionFilter();
    const e = f.update({ ...BASE, acc: 10, t: 0 })!;
    expect(e.lat).toBe(BASE.lat);
    expect(e.acc).toBeCloseTo(10);
  });

  it("da fermi riduce il rumore e la precisione migliora", () => {
    const f = new PositionFilter();
    // rumore ±6 m attorno allo stesso punto, un punto al secondo
    const noise = [[6, -4], [-5, 3], [4, 5], [-6, -2], [3, -6], [-4, 4], [5, 1], [-3, -5], [2, 6], [-6, 0]];
    let e = f.update({ ...at(0, 0), acc: 8, t: 0 })!;
    noise.forEach(([x, y], i) => {
      e = f.update({ ...at(x, y), acc: 8, t: (i + 1) * 1000 }) ?? e;
    });
    expect(metersBetween(e.lat, e.lon, BASE.lat, BASE.lon)).toBeLessThan(3);
    expect(e.acc).toBeLessThan(8);
  });

  it("scarta un salto impossibile", () => {
    const f = new PositionFilter();
    f.update({ ...at(0, 0), acc: 5, t: 0 });
    expect(f.update({ ...at(400, 0), acc: 5, t: 1000 })).toBeNull();
  });

  it("accetta il salto se si ripete (la stima vecchia era sbagliata)", () => {
    const f = new PositionFilter();
    f.update({ ...at(0, 0), acc: 5, t: 0 });
    f.update({ ...at(400, 0), acc: 5, t: 1000 });
    f.update({ ...at(401, 0), acc: 5, t: 2000 });
    const e = f.update({ ...at(402, 0), acc: 5, t: 3000 })!;
    expect(metersBetween(e.lat, e.lon, at(402, 0).lat, at(402, 0).lon)).toBeLessThan(1);
  });

  it("segue chi cammina senza restare indietro di molto", () => {
    const f = new PositionFilter();
    let e = f.update({ ...at(0, 0), acc: 5, t: 0 })!;
    for (let s = 1; s <= 20; s++) e = f.update({ ...at(s * 1.4, 0), acc: 5, t: s * 1000 }) ?? e;
    const truth = at(28, 0);
    expect(metersBetween(e.lat, e.lon, truth.lat, truth.lon)).toBeLessThan(4);
  });

  it("ignora un punto dal Wi-Fi molto impreciso dopo un buon GPS", () => {
    const f = new PositionFilter();
    f.update({ ...at(0, 0), acc: 4, t: 0 });
    expect(f.update({ ...at(60, 0), acc: 150, t: 1000 })).toBeNull();
  });
});
