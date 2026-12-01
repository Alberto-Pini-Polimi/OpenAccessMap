import { describe, expect, it } from "vitest";
import { StepDetector } from "./stepDetector";

/** Simula `secs` secondi di camminata a `hz` passi al secondo, campioni a 50 Hz. */
function walk(d: StepDetector, secs: number, hz = 1.8, amp = 2.5, t0 = 0, noise = 0.2) {
  let steps = 0;
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  for (let t = 0; t < secs * 1000; t += 20) {
    const a = 9.81 + amp * Math.sin((2 * Math.PI * hz * t) / 1000) + noise * rnd();
    if (d.push(0, 0, a, t0 + t)) steps++;
  }
  return steps;
}

describe("StepDetector", () => {
  it("conta i passi di una camminata normale", () => {
    const d = new StepDetector();
    const steps = walk(d, 10, 1.8);
    expect(steps).toBeGreaterThanOrEqual(16);
    expect(steps).toBeLessThanOrEqual(19);
  });

  it("da fermi non conta passi e riconosce l'immobilità", () => {
    const d = new StepDetector();
    const steps = walk(d, 5, 1.8, 0, 0, 0.15);
    expect(steps).toBe(0);
    expect(d.still(5000)).toBe(true);
  });

  it("dopo una camminata riconosce che si sta camminando", () => {
    const d = new StepDetector();
    walk(d, 3);
    expect(d.walking(3000)).toBe(true);
    expect(d.still(3000)).toBe(false);
  });

  it("la lunghezza del passo è plausibile", () => {
    const d = new StepDetector();
    let len = 0;
    for (let t = 0; t < 4000; t += 20) {
      const s = d.push(0, 0, 9.81 + 2.5 * Math.sin((2 * Math.PI * 1.8 * t) / 1000), t);
      if (s) len = s.length;
    }
    expect(len).toBeGreaterThan(0.5);
    expect(len).toBeLessThan(0.9);
  });
});
