import { describe, expect, it } from "vitest";
import { evaluate, meanLower, wilsonLower, type KindStats, type Summary } from "./fusionSim";

/**
 * Valutazione statistica della posizione dal vivo su percorsi simulati (camminata, carrozzina,
 * tram; GPS di città con errore lento, riflessi, buchi sotto i portici, primo punto dal Wi-Fi).
 * Ogni criterio deve valere con limite inferiore di confidenza al 95% >= 90%, per ogni tipo
 * di percorso. Semi diversi da quelli usati per tarare CIRCLE_K (tarato sul seme 1).
 */

const N = 500;

function check(s: Summary) {
  const rows = [["tutti", s.all] as [string, KindStats], ...Object.entries(s.byKind)];
  const report: string[] = [];
  for (const [name, k] of rows) {
    const lb = {
      migliora: wilsonLower(k.improved, k.n),
      coda: wilsonLower(k.tail, k.n),
      fermo: wilsonLower(k.steadier, k.n),
      cerchio: meanLower(k.coverage),
    };
    report.push(`${name}: ` + Object.entries(lb).map(([m, v]) => `${m} ${(100 * v).toFixed(1)}%`).join(", "));
    for (const [m, v] of Object.entries(lb)) expect(v, `${name} ${m}`).toBeGreaterThanOrEqual(0.9);
  }
  console.log(report.join("\n"));
}

describe("posizione dal vivo: valutazione statistica", () => {
  it(`GPS di città, ${N} percorsi`, () => {
    const s = evaluate(N, 7);
    check(s);
    expect(s.p90).toBeLessThan(s.rawP90);
    expect(s.stillJitter).toBeLessThan(s.rawStillJitter / 5);
  }, 120_000);

  it(`GPS pessimo (errore fino a 16 m, 8% di riflessi), ${N} percorsi`, () => {
    check(evaluate(N, 8, true));
  }, 120_000);
});
