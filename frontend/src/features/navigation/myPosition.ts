import type { GeoPoint } from "../../api/client";

/** Stessa area del motore (s, w, n, e): fuori da qui il percorso non si può calcolare. */
const MILAN_BOX = [45.39, 9.04, 45.54, 9.28] as const;

export type PositionError = "geo_unsupported" | "geo_denied" | "geo_unavailable" | "geo_outside";

export const inMilan = (lat: number, lon: number) =>
  lat >= MILAN_BOX[0] && lat <= MILAN_BOX[2] && lon >= MILAN_BOX[1] && lon <= MILAN_BOX[3];

/** Posizione attuale come punto di partenza; l'errore è una chiave dei testi. */
export function myPosition(label: string): Promise<GeoPoint> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject("geo_unsupported" satisfies PositionError);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const { latitude: lat, longitude: lon } = p.coords;
        if (!inMilan(lat, lon)) return reject("geo_outside" satisfies PositionError);
        resolve({ lat, lon, label });
      },
      (e) => reject((e.code === e.PERMISSION_DENIED ? "geo_denied" : "geo_unavailable") satisfies PositionError),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  });
}

/** Permesso già dato? (senza chiedere). "unknown" dove il browser non lo dice. */
export async function geoPermission(): Promise<"granted" | "denied" | "prompt" | "unknown"> {
  try {
    const s = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    return (s?.state as "granted" | "denied" | "prompt") ?? "unknown";
  } catch {
    return "unknown";
  }
}
