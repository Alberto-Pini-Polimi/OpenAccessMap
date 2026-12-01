import { useEffect, useRef, useState, type ReactNode } from "react";
import * as maplibregl from "maplibre-gl";
import { type Map as MLMap, type LngLatLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// Il worker di MapLibre 6 è un modulo ES caricato a runtime: Vite lo impacchetta a parte.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

maplibregl.setWorkerUrl(workerUrl);
import { baseStyle, MILAN_BOUNDS } from "./style";
import { ensureCommonSigns } from "./signImages";

export interface Camera {
  center: LngLatLike;
  zoom: number;
  pitch?: number;
  bearing?: number;
}

function webglOk(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/**
 * Mappa MapLibre di OpenAccessMap. Crea la mappa una volta, registra i segnali comuni e chiama
 * `onReady`. Senza WebGL mostra `fallback`.
 */
export function MapView({
  camera,
  interactive = true,
  onReady,
  label,
  fallback,
  className = "",
  children,
}: {
  camera: Camera;
  interactive?: boolean;
  onReady?: (map: MLMap) => void | (() => void);
  label: string;
  fallback?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(() => typeof window !== "undefined" && !webglOk());
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    if (failed || !host.current) return;
    let map: MLMap;
    try {
      map = new maplibregl.Map({
        container: host.current,
        style: baseStyle(),
        center: camera.center,
        zoom: camera.zoom,
        pitch: camera.pitch ?? 0,
        bearing: camera.bearing ?? 0,
        maxPitch: 72,
        interactive,
        attributionControl: { compact: true },
        maxBounds: [
          [MILAN_BOUNDS[0][0] - 0.25, MILAN_BOUNDS[0][1] - 0.18],
          [MILAN_BOUNDS[1][0] + 0.25, MILAN_BOUNDS[1][1] + 0.18],
        ],
        canvasContextAttributes: { antialias: true },
        cooperativeGestures: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    if (interactive) map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    let cleanup: void | (() => void);
    map.on("load", async () => {
      await ensureCommonSigns(map).catch(() => null);
      cleanup = ready.current?.(map);
    });
    map.on("error", (e) => {
      if (String(e.error?.message ?? "").includes("WebGL")) setFailed(true);
    });
    return () => {
      if (typeof cleanup === "function") cleanup();
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed]);

  if (failed) return <div className={`mapview mapview--fallback ${className}`}>{fallback}</div>;
  return (
    <div className={`mapview ${className}`}>
      <div ref={host} className="mapview__canvas" role="img" aria-label={label} />
      {children}
    </div>
  );
}
