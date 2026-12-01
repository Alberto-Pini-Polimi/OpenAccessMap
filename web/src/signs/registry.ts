/**
 * Registro dei segnali (Factory Method, `docs/componenti/element-marker.md`): tipo del backend +
 * categoria → forma e pittogramma. I renderer (mappa, linea, elenchi) chiedono qui e non conoscono
 * colori né forme. Nuovo tipo o categoria = una riga qui.
 */
import type { ElementKind } from "@/domain/route";

export type Container = "c-obstacle" | "c-facilitator" | "c-service" | "c-terminal" | "c-transit";
export type Pictogram =
  | "p-curb"
  | "p-ramp"
  | "p-crossing-sound"
  | "p-crossing-silent"
  | "p-elevator"
  | "p-bench"
  | "p-water"
  | "p-wc"
  | "p-cafe"
  | "p-tram"
  | "p-bus"
  | "p-metro"
  | "p-walk"
  | "p-cane"
  | "p-wheelchair"
  | "p-start"
  | "p-arrive";

export interface Sign {
  readonly container: Container;
  readonly pictogram: Pictogram | null;
  /** Priorità sulla mappa: chi vince nelle sovrapposizioni. */
  readonly priority: number;
  /** Nome del tipo nell'interfaccia. */
  readonly kindLabel: string;
}

const CONTAINER: Record<ElementKind, Container> = {
  obstacle: "c-obstacle",
  facilitator: "c-facilitator",
  service: "c-service",
};
const PRIORITY: Record<ElementKind, number> = { obstacle: 4, facilitator: 3, service: 2 };
const KIND_LABEL: Record<ElementKind, string> = {
  obstacle: "Ostacolo",
  facilitator: "Facilitatore",
  service: "Servizio",
};

type Rule = readonly [RegExp, Partial<Record<ElementKind, Pictogram>>];
const RULES: readonly Rule[] = [
  [/marciapiede/i, { obstacle: "p-curb", facilitator: "p-ramp" }],
  [/attraversamento/i, { obstacle: "p-crossing-silent", facilitator: "p-crossing-sound" }],
  [/ascensore/i, { facilitator: "p-elevator", obstacle: "p-elevator" }],
  [/panchina/i, { service: "p-bench" }],
  [/fontan/i, { service: "p-water" }],
  [/bagno|wc|toilet/i, { service: "p-wc" }],
  [/bar|caff/i, { service: "p-cafe" }],
];

export function signFor(kind: ElementKind, category: string): Sign {
  const rule = RULES.find(([rx]) => rx.test(category));
  return {
    container: CONTAINER[kind],
    pictogram: rule?.[1][kind] ?? null,
    priority: PRIORITY[kind],
    kindLabel: KIND_LABEL[kind],
  };
}

export const START_SIGN: Sign = {
  container: "c-terminal",
  pictogram: "p-start",
  priority: 5,
  kindLabel: "Partenza",
};
export const END_SIGN: Sign = {
  container: "c-terminal",
  pictogram: "p-arrive",
  priority: 5,
  kindLabel: "Arrivo",
};

const MODE: Record<string, { label: string; pictogram: Pictogram }> = {
  TRAM: { label: "Tram", pictogram: "p-tram" },
  BUS: { label: "Bus", pictogram: "p-bus" },
  TROLLEYBUS: { label: "Filobus", pictogram: "p-bus" },
  METRO: { label: "Metro", pictogram: "p-metro" },
  SUBWAY: { label: "Metro", pictogram: "p-metro" },
  RAIL: { label: "Treno", pictogram: "p-tram" },
};
export function transitMode(mode: string): { label: string; pictogram: Pictogram } {
  return MODE[mode.toUpperCase()] ?? { label: "Mezzo", pictogram: "p-bus" };
}
