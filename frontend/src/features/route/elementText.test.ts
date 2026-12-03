import { describe, expect, it } from "vitest";
import { elementText } from "./elementText";

// t finto: restituisce la chiave, così si vede quale regola ha scelto
const t = (k: string) => k;
const el = (kind: "obstacle" | "facilitator" | "service", name: string, description = "") => ({ kind, name, description });

describe("elementText: dal testo dei dati OSM alle etichette dell'interfaccia", () => {
  it("ostacoli e aiuti con lo stesso nome nei dati si distinguono per tipo", () => {
    expect(elementText(el("obstacle", "Bordo Marciapiede", "Marciapiede con bordo alto, difficile da superare."), t).name).toBe("el_kerb_high");
    expect(elementText(el("facilitator", "Bordo Marciapiede", "Marciapiede con bordo basso/smussato, facile da superare."), t).name).toBe("el_kerb_low");
    expect(elementText(el("obstacle", "Attraversamento Pedonale"), t).name).toBe("el_crossing_plain");
    expect(elementText(el("facilitator", "Attraversamento Pedonale"), t).name).toBe("el_crossing_aids");
  });

  it("i servizi accessibili si riconoscono dalla descrizione", () => {
    expect(elementText(el("service", "Bagno", "Bagno accessibile per persone con disabilità motorie."), t).name).toBe("el_toilet_access");
    expect(elementText(el("service", "Bagno", "Bagno pubblico."), t).name).toBe("el_toilet");
    expect(elementText(el("service", "Bar", "Bar accessibile in sedia a rotelle"), t).name).toBe("el_bar_access");
    expect(elementText(el("service", "Bar"), t).name).toBe("el_bar");
    expect(elementText(el("service", "Panchina", "Panchina per sedersi e riposare."), t)).toEqual({ name: "el_bench", description: "el_bench_d" });
  });

  it("la pavimentazione tattile si aggiunge alla descrizione", () => {
    const x = elementText(el("obstacle", "Bordo Marciapiede", "Marciapiede con bordo alto, difficile da superare.  Presenza di pavimentazione tattile per non vedenti."), t);
    expect(x.description).toBe("el_kerb_high_d el_tactile");
  });

  it("un elemento sconosciuto resta com'è", () => {
    const raw = el("service", "Infrastruttura per la disabilità motoria", "testo libero");
    expect(elementText(raw, t)).toEqual({ name: raw.name, description: raw.description });
  });
});
