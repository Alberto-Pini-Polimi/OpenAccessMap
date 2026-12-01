// Frasi del navigatore dalle indicazioni del backend (OTP o openrouteservice, formato comune in
// app/ORS_utility.py): azione (gira, prosegui, tieni, rotonda, ascensore...) + luogo (via,
// piazza, ponte, sottopasso, marciapiede, attraversamento). Funzioni pure.
//
// I valori delle variabili che iniziano con "@" sono chiavi dei testi: i18n li traduce prima di
// inserirli (per esempio {a: "@nav_turn_right", name: "Via Moneta"} -> "Gira a destra in Via Moneta").

export interface RawStep {
  dir: string;
  name: string | null;
  area: boolean;
  exit: string | null;
  distance: number;
  lat: number;
  lon: number;
  generic?: string | null;
}

export type Place = "street" | "square" | "bridge" | "tunnel" | "park" | "sidewalk" | "path" | "crossing" | "steps" | "none";

const TURN: Record<string, string> = {
  left: "left",
  right: "right",
  slightlyLeft: "slight_left",
  slightlyRight: "slight_right",
  hardLeft: "sharp_left",
  hardRight: "sharp_right",
  keepLeft: "keep_left",
  keepRight: "keep_right",
  uturn: "uturn",
};

/** Che tipo di luogo è il tratto che inizia con questo passo. */
export function placeOf(s: Pick<RawStep, "name" | "area" | "generic">): Place {
  const n = (s.name ?? "").toLowerCase();
  if (n) {
    if (/^(piazza|piazzale|piazzetta|largo|corte|cortile|slargo|campo)\b/.test(n)) return "square";
    if (/^(ponte|cavalcavia|passerella|viadotto)\b/.test(n)) return "bridge";
    if (/^(sottopasso|sottopassaggio|tunnel|galleria)\b/.test(n)) return "tunnel";
    if (/^(parco|giardin[oi]|giardinetti)\b/.test(n)) return "park";
    return s.area ? "square" : "street";
  }
  const g = (s.generic ?? "").toLowerCase();
  if (/cross/.test(g)) return "crossing";
  if (/step|stair/.test(g)) return "steps";
  if (/sidewalk|pavement/.test(g)) return "sidewalk";
  if (/path|footway|pedestrian|corridor|platform/.test(g)) return "path";
  if (s.area || /area|square/.test(g)) return "square";
  return "none";
}

export interface Phrase {
  key: string;
  vars: Record<string, string | number>;
  /** passo da non mostrare (doppione o senza informazione) */
  skip?: boolean;
}

/** Frase per un passo (non la partenza, che usa startPhrase). */
export function phrase(s: RawStep, prev: RawStep | null, next: RawStep | null): Phrase {
  const place = placeOf(s);
  const name = s.name ?? "";
  switch (s.dir) {
    case "arrive":
      return { key: "", vars: {}, skip: true };
    case "elevator":
      return { key: "nav_g_elevator", vars: {} };
    case "enterStation":
      return { key: "nav_g_station_in", vars: {} };
    case "exitStation":
      return { key: "nav_g_station_out", vars: {} };
    case "followSigns":
      return name ? { key: "nav_g_signs_to", vars: { name } } : { key: "nav_g_signs", vars: {} };
    case "roundabout":
      return withPlace(s.exit ? { key: "nav_g_round_exit", vars: { exit: s.exit } } : { key: "nav_round_straight", vars: {} }, place, name);
    case "exitRoundabout":
      return withPlace({ key: "nav_g_round_out", vars: {} }, place, name);
    case "depart":
      // dopo un mezzo pubblico: si riparte a piedi da qui
      return name ? { key: "nav_g_depart_on", vars: { name } } : { key: "nav_g_depart", vars: {} };
    case "continue": {
      // tratto breve su una via diversa da prima e dopo: è l'attraversamento di quella via
      const crossing = !!name && s.distance < 30 && prev?.name !== s.name && next?.name !== s.name && place === "street";
      if (crossing || place === "crossing") return name ? { key: "nav_g_cross_street", vars: { name } } : { key: "nav_g_cross_road", vars: {} };
      if (place === "square" || place === "park") return name ? { key: "nav_g_cross_place", vars: { name } } : { key: "nav_g_cross_square", vars: {} };
      if (place === "bridge") return { key: "nav_g_bridge", vars: { name } };
      if (place === "tunnel") return { key: "nav_g_tunnel", vars: { name } };
      if (name && name !== prev?.name) return { key: "nav_g_continue_on", vars: { name } };
      return { key: "nav_turn_straight", vars: {} };
    }
    default: {
      const d = TURN[s.dir];
      if (!d) return { key: "nav_turn_straight", vars: {} };
      return withPlace({ key: `nav_turn_${d}`, vars: {} }, place, name);
    }
  }
}

/** Azione + luogo: "Gira a destra in Via X", "Gira a sinistra e attraversa Piazza Y"... */
function withPlace(action: Phrase, place: Place, name: string): Phrase {
  // l'azione resta una chiave ("@...") tradotta con le stesse variabili (es. l'uscita della rotonda)
  const vars = (extra: Record<string, string>) => ({ a: `@${action.key}`, ...action.vars, ...extra });
  switch (place) {
    case "street":
      return { key: "nav_p_on", vars: vars({ name }) };
    case "square":
    case "park":
      return name ? { key: "nav_p_cross", vars: vars({ name }) } : { key: "nav_p_square", vars: vars({}) };
    case "bridge":
      return { key: "nav_p_bridge", vars: vars({ name }) };
    case "tunnel":
      return { key: "nav_p_tunnel", vars: vars({ name }) };
    case "sidewalk":
      return { key: "nav_p_sidewalk", vars: vars({}) };
    case "path":
      return { key: "nav_p_path", vars: vars({}) };
    case "crossing":
      return { key: "nav_p_crossing", vars: vars({}) };
    case "steps":
      return { key: "nav_p_steps", vars: vars({}) };
    default:
      return action;
  }
}

/** Nome da usare in "fino a ...": il luogo del passo successivo, se ha un nome. */
export function untilName(next: RawStep | null): string | null {
  return next?.name ?? null;
}
