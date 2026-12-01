import type { Map as MLMap } from "maplibre-gl";
import sprite from "../signs/pittogrammi.svg?raw";
import { signFor, START_SIGN, END_SIGN, transitMode, type Sign, type ElementKind } from "../signs/registry";

// Trasforma i segnali dello sprite in immagini della mappa (MapLibre vuole bitmap).
// Le variabili CSS dello sprite (var(--x, #hex)) prendono il loro valore di riserva.

const symbols = new Map<string, { viewBox: string; body: string }>();
for (const m of sprite.matchAll(/<symbol id="([^"]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)) {
  symbols.set(m[1], { viewBox: m[2], body: m[3].replace(/var\(--[\w-]+,\s*(#[0-9A-Fa-f]{3,6})\)/g, "$1") });
}

function svgFor(sign: Sign, px: number): string {
  const c = symbols.get(sign.container);
  const p = sign.pictogram ? symbols.get(sign.pictogram) : null;
  const ob = sign.container === "c-obstacle";
  const color = ob ? "#15181C" : "#FFFFFF";
  const pict = p
    ? `<svg x="${ob ? 13 : 10}" y="${ob ? 19.5 : 10}" width="${ob ? 22 : 28}" height="${ob ? 22 : 28}" viewBox="${p.viewBox}" color="${color}">${p.body.replace(/currentColor/g, color)}</svg>`
    : "";
  const strike = ob && p ? (symbols.get("x-blocked")?.body ?? "") : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 48 48">${c?.body ?? ""}${pict}${strike}</svg>`;
}

const keyOf = (s: Sign) => `sign:${s.container}/${s.pictogram ?? ""}`;

function load(svg: string, px: number): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(px, px);
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** Registra l'immagine del segnale nella mappa (una volta) e ne restituisce il nome. */
export async function ensureSign(map: MLMap, sign: Sign, size = 40): Promise<string> {
  const key = keyOf(sign);
  if (map.hasImage(key)) return key;
  const ratio = 2;
  const img = await load(svgFor(sign, size * ratio), size * ratio);
  if (!map.hasImage(key)) map.addImage(key, img, { pixelRatio: ratio });
  return key;
}

export function signForElement(kind: ElementKind, name: string): Sign {
  return signFor(kind, name);
}

/** Segnali usati in tutte le mappe: ostacolo cordolo, partenza, arrivo, metro. */
export async function ensureCommonSigns(map: MLMap) {
  await Promise.all([
    ensureSign(map, signFor("obstacle", "Bordo Marciapiede")),
    ensureSign(map, signFor("obstacle", "")),
    ensureSign(map, START_SIGN, 44),
    ensureSign(map, END_SIGN, 44),
    ensureSign(map, { container: "c-transit", pictogram: transitMode("METRO").pictogram, priority: 3, kindLabel: "" }, 40),
  ]);
}

export { keyOf as signKey };
