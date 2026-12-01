import type { Map as MLMap } from "maplibre-gl";
import sprite from "../../assets/signs/pictograms.svg?raw";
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
  const box = ob ? [8, 12, 32, 24] : [10, 10, 28, 28];
  const pict = p
    ? `<svg x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" viewBox="${p.viewBox}" color="${color}">${p.body.replace(/currentColor/g, color)}</svg>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 48 48">${c?.body ?? ""}${pict}</svg>`;
}

const keyOf = (s: Sign) => `sign:${s.container}/${s.pictogram ?? ""}`;

function load(svg: string, px: number, h = px): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(px, h);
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

/** Distintivo di una linea (M1 rossa, M2 verde...) come immagine della mappa. */
export async function ensureLineBadge(map: MLMap, l: { code: string; bg: string; fg: string; kind: string }): Promise<string> {
  const key = `line:${l.code}/${l.bg}`;
  if (map.hasImage(key)) return key;
  const w = Math.max(36, 16 + l.code.length * 11);
  const h = 32;
  const r = l.kind === "tram" || l.kind === "bus" ? h / 2 : 8;
  const esc = l.code.replace(/[&<>"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${r}" fill="${l.bg}" stroke="#FFFFFF" stroke-width="2"/><text x="${w / 2}" y="${h / 2 + 5.5}" text-anchor="middle" font-family="Overpass, Arial, sans-serif" font-weight="900" font-size="16" fill="${l.fg}">${esc}</text></svg>`;
  const img = await load(svg, w * 2, h * 2);
  if (!map.hasImage(key)) map.addImage(key, img, { pixelRatio: 2 });
  return key;
}
