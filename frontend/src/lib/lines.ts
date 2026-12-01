// Linee dei mezzi di Milano: codice breve e colore riconoscibile (come sulle mappe di ATM).
// Il GTFS del Comune chiama le metro "1".."5" con colori poco leggibili: qui si usano quelli
// che le persone vedono in stazione. Contrasto del testo calcolato sullo sfondo della linea.

export interface LineInfo {
  /** testo del distintivo: "M1", "9", "90" */
  code: string;
  /** nome da leggere: "M1", "Tram 9", "Bus 90" */
  label: string;
  bg: string;
  fg: string;
  kind: "metro" | "tram" | "bus" | "rail" | "other";
}

const METRO: Record<string, [string, string]> = {
  "1": ["#E1251B", "#FFFFFF"], // rossa
  "2": ["#00904A", "#FFFFFF"], // verde
  "3": ["#F7B500", "#15181C"], // gialla
  "4": ["#003E8F", "#FFFFFF"], // blu
  "5": ["#A07CC0", "#15181C"], // lilla
};

export function lineInfo(mode: string, line: string | null | undefined): LineInfo {
  const m = (mode || "").toUpperCase();
  const raw = (line ?? "").trim();
  const first = raw.split(/\s+/)[0] ?? "";
  if (m === "METRO" || m === "SUBWAY") {
    const n = first.replace(/^M/i, "");
    const [bg, fg] = METRO[n] ?? ["#545B63", "#FFFFFF"];
    const code = METRO[n] ? `M${n}` : first || "M";
    return { code, label: code, bg, fg, kind: "metro" };
  }
  if (m === "TRAM") return { code: first || "T", label: `Tram ${first}`.trim(), bg: "#E87722", fg: "#15181C", kind: "tram" };
  if (m === "BUS" || m === "TROLLEYBUS" || m === "COACH") return { code: first || "Bus", label: `Bus ${first}`.trim(), bg: "#3D434A", fg: "#FFFFFF", kind: "bus" };
  if (m === "RAIL") return { code: first || "S", label: first || "Treno", bg: "#15181C", fg: "#FFFFFF", kind: "rail" };
  return { code: first || "?", label: first || raw, bg: "#545B63", fg: "#FFFFFF", kind: "other" };
}
