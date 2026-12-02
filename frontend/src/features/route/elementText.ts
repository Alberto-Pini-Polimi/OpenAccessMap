import type { RouteElement } from "../../api/client";
import type { TFn } from "../../i18n";

/**
 * Nome e descrizione di un ostacolo, aiuto o servizio nella lingua dell'interfaccia.
 *
 * Il backend manda il testo dei dati (data/ORS_data), in italiano e con le maiuscole dei dati
 * ("Bordo Marciapiede", "Marciapiede con bordo alto, difficile da superare."). I casi sono pochi e
 * fissi: si riconoscono qui e si traducono. Un elemento sconosciuto (dati aggiunti in futuro)
 * resta com'è, così non sparisce mai nulla.
 */
export interface ElementText {
  name: string;
  description: string;
}

type Rule = { kind: RouteElement["kind"]; name: string; test?: (d: string) => boolean; key: string };

const has = (...words: string[]) => (d: string) => words.some((w) => d.includes(w));

// in ordine: vince la prima regola che corrisponde
const RULES: Rule[] = [
  { kind: "obstacle", name: "bordo marciapiede", key: "el_kerb_high" },
  { kind: "obstacle", name: "attraversamento pedonale", key: "el_crossing_plain" },
  { kind: "facilitator", name: "bordo marciapiede", key: "el_kerb_low" },
  { kind: "facilitator", name: "ascensore", key: "el_lift" },
  { kind: "facilitator", name: "attraversamento pedonale", key: "el_crossing_aids" },
  { kind: "service", name: "bagno", test: has("accessibile", "disabilit"), key: "el_toilet_access" },
  { kind: "service", name: "bagno", key: "el_toilet" },
  { kind: "service", name: "bar", test: has("accessibile", "rotelle"), key: "el_bar_access" },
  { kind: "service", name: "bar", key: "el_bar" },
  { kind: "service", name: "fontana", key: "el_fountain" },
  { kind: "service", name: "panchina", key: "el_bench" },
];

export function elementText(el: Pick<RouteElement, "kind" | "name" | "description">, t: TFn): ElementText {
  const name = (el.name || "").trim().toLowerCase();
  const desc = (el.description || "").toLowerCase();
  const rule = RULES.find((r) => r.kind === el.kind && r.name === name && (!r.test || r.test(desc)));
  if (!rule) return { name: el.name, description: el.description };
  const tactile = desc.includes("pavimentazione tattile") ? ` ${t("el_tactile")}` : "";
  return { name: t(rule.key), description: t(`${rule.key}_d`) + tactile };
}
