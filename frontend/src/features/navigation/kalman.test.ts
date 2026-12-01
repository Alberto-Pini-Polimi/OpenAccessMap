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

describe("PositionFilter con i sensori", () => {
  it("da fermi il GPS che trema quasi non sposta la stima", () => {
    const f = new PositionFilter();
    f.setMotion("still");
    f.update({ ...at(0, 0), acc: 5, t: 0 });
    for (let i = 1; i < 20; i++) f.update({ ...at(i % 2 ? 6 : -6, i % 3 ? 5 : -5), acc: 8, t: i * 1000 });
    const e = f.update({ ...at(7, 6), acc: 8, t: 20000 })!;
    expect(metersBetween(e.lat, e.lon, BASE.lat, BASE.lon)).toBeLessThan(2);
  });

  it("i passi spostano la stima tra un punto GPS e l'altro", () => {
    const f = new PositionFilter();
    f.update({ ...at(0, 0), acc: 4, t: 0 });
    let e = f.predict(0, 0, 0, 0)!;
    for (let i = 1; i <= 10; i++) e = f.predict(0.7, 0, 0.3, i * 550)!; // 10 passi verso est
    const truth = at(7, 0);
    expect(metersBetween(e.lat, e.lon, truth.lat, truth.lon)).toBeLessThan(0.1);
    expect(e.acc).toBeGreaterThan(4);
  });

  it("camminando senza GPS per 15 s resta vicino al vero meglio del solo GPS vecchio", () => {
    const f = new PositionFilter();
    f.setMotion("walking");
    f.update({ ...at(0, 0), acc: 5, t: 0 });
    let e = f.predict(0, 0, 0, 0)!;
    // sotto i portici: 21 passi da 0,7 m a nord, direzione con 5° di errore
    const err = (5 * Math.PI) / 180;
    for (let i = 1; i <= 21; i++) e = f.predict(0.7 * Math.sin(err), 0.7 * Math.cos(err), 0.3, i * 700)!;
    const truth = at(0, 14.7);
    expect(metersBetween(e.lat, e.lon, truth.lat, truth.lon)).toBeLessThan(2);
  });
});

describe("PositionFilter in tram", () => {
  it("telefono fermo ma GPS in movimento: la stima segue", () => {
    const f = new PositionFilter();
    f.setMotion("still");
    let e = f.update({ ...at(0, 0), acc: 6, t: 0, speed: 8 })!;
    for (let i = 1; i <= 10; i++) e = f.update({ ...at(i * 8, 0), acc: 6, t: i * 1000, speed: 8 }) ?? e;
    const truth = at(80, 0);
    expect(metersBetween(e.lat, e.lon, truth.lat, truth.lon)).toBeLessThan(10);
  });
});

describe("PositionFilter dopo un buco del GPS", () => {
  it("una previsione appena prima del punto non lo fa scartare", () => {
    const f = new PositionFilter();
    f.update({ ...at(0, 0), acc: 5, t: 0 });
    // 30 s senza GPS in tram a 8 m/s, poi una previsione di 1 s e il punto che torna
    f.predict(8, 0, 2.4, 29_999);
    const e = f.update({ ...at(240, 0), acc: 5, t: 30_000, speed: 8 });
    expect(e).not.toBeNull();
    expect(metersBetween(e!.lat, e!.lon, at(240, 0).lat, at(240, 0).lon)).toBeLessThan(10);
  });
});
