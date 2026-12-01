/**
 * Registro dei segnali (Factory Method, `docs/componenti/element-marker.md`): tipo del backend +
 * categoria → forma e pittogramma. I renderer (mappa, linea, elenchi) chiedono qui e non conoscono
 * colori né forme. Nuovo tipo o categoria = una riga qui.
 */
export type ElementKind = "obstacle" | "facilitator" | "service";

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
  | "p-arrive"
  | "o-curb"
  | "o-steps"
  | "o-barrier"
  | "o-crossing"
  | "o-elevator";

export interface Sign {
  readonly container: Container;
  readonly pictogram: Pictogram | null;
  /** Priorità sulla mappa: chi vince nelle sovrapposizioni. */
  readonly priority: number;
  /** Chiave dei testi del tipo nell'interfaccia. */
  readonly kindLabel: string;
}

const CONTAINER: Record<ElementKind, Container> = {
  obstacle: "c-obstacle",
  facilitator: "c-facilitator",
  service: "c-service",
};
const PRIORITY: Record<ElementKind, number> = { obstacle: 4, facilitator: 3, service: 2 };
/** Chiave dei testi (i18n) del tipo. */
const KIND_LABEL: Record<ElementKind, string> = {
  obstacle: "el_obstacle",
  facilitator: "el_facilitator",
  service: "el_service",
};

type Rule = readonly [RegExp, Partial<Record<ElementKind, Pictogram>>];
const RULES: readonly Rule[] = [
  [/gradin|scalin|scal[ae]\b|stair|step/i, { obstacle: "o-steps" }],
  [/rampa|ramp|scivolo/i, { facilitator: "p-ramp", obstacle: "o-curb" }],
  [/marciapiede|cordol|kerb|curb/i, { obstacle: "o-curb", facilitator: "p-ramp" }],
  [/attraversamento/i, { obstacle: "o-crossing", facilitator: "p-crossing-sound" }],
  [/ascensore/i, { facilitator: "p-elevator", obstacle: "o-elevator" }],
  [/panchina/i, { service: "p-bench" }],
  [/fontan/i, { service: "p-water" }],
  [/bagno|wc|toilet/i, { service: "p-wc" }],
  [/bar|caff/i, { service: "p-cafe" }],
];

export function signFor(kind: ElementKind, category: string): Sign {
  const rule = RULES.find(([rx]) => rx.test(category));
  return {
    container: CONTAINER[kind],
    // ostacolo senza categoria nota: sedia a rotelle davanti a una barriera, mai un cartello vuoto
    pictogram: rule?.[1][kind] ?? (kind === "obstacle" ? "o-barrier" : null),
    priority: PRIORITY[kind],
    kindLabel: KIND_LABEL[kind],
  };
}

export const START_SIGN: Sign = {
  container: "c-terminal",
  pictogram: "p-start",
  priority: 5,
  kindLabel: "res_start",
};
export const END_SIGN: Sign = {
  container: "c-terminal",
  pictogram: "p-arrive",
  priority: 5,
  kindLabel: "res_arrival",
};

const MODE: Record<string, { label: string; pictogram: Pictogram }> = {
  TRAM: { label: "m_TRAM", pictogram: "p-tram" },
  BUS: { label: "m_BUS", pictogram: "p-bus" },
  TROLLEYBUS: { label: "m_BUS", pictogram: "p-bus" },
  METRO: { label: "m_METRO", pictogram: "p-metro" },
  SUBWAY: { label: "m_METRO", pictogram: "p-metro" },
  RAIL: { label: "m_RAIL", pictogram: "p-tram" },
};
export function transitMode(mode: string): { label: string; pictogram: Pictogram } {
  return MODE[mode.toUpperCase()] ?? { label: "m_OTHER", pictogram: "p-bus" };
}
