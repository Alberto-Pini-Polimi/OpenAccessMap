import type { GeoPoint } from "../api/client";

/** Punto nell'indirizzo della pagina: "lat,lon,etichetta". */
export function encodePoint(p: GeoPoint): string {
  return `${p.lat.toFixed(6)},${p.lon.toFixed(6)}${p.label ? "," + p.label : ""}`;
}

export function decodePoint(s: string | null): GeoPoint | null {
  if (!s) return null;
  const [a, b, ...rest] = s.split(",");
  const lat = Number(a);
  const lon = Number(b);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, label: rest.join(",").trim() || undefined };
}

/** Prima parte leggibile di un indirizzo di Nominatim ("Via X 12, Quartiere, Milano, ..."). */
export function shortLabel(label: string | undefined): string {
  if (!label) return "";
  return label.split(",").slice(0, 2).join(",").trim();
}

export const streetViewUrl = (lat: number, lon: number) => `https://www.google.com/maps?layer=c&cbll=${lat},${lon}`;
