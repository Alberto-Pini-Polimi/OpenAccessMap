import { useEffect, useRef, useState, type ReactNode } from "react";
import * as maplibregl from "maplibre-gl";
import { type Map as MLMap, type LngLatLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// Il worker di MapLibre 6 è un modulo ES caricato a runtime: Vite lo impacchetta a parte.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

maplibregl.setWorkerUrl(workerUrl);
import { baseStyle, MILAN_BOUNDS } from "./style";
import { ensureCommonSigns } from "./signImages";
import { MapTools } from "./MapTools";
import { addStops, setStopsVisible, stopsPref } from "./stopLayers";
import { useI18n } from "../../i18n";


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
  tools = interactive,
  onFit,
  stops = interactive,
}: {
  camera: Camera;
  interactive?: boolean;
  onReady?: (map: MLMap) => void | (() => void) | Promise<void>;
  label: string;
  fallback?: ReactNode;
  className?: string;
  children?: ReactNode;
  /** barra dei comandi (zoom, rotazione, 3D, edifici, posizione) */
  tools?: boolean;
  onFit?: () => void;
  /** fermate di metro, tram, bus e treno, aggiornate da sole */
  stops?: boolean;
}) {
  const { t } = useI18n();
  const labels = useRef(() => ({ yes: t("stop_acc_yes"), no: t("stop_acc_no"), unknown: t("stop_acc_unknown"), lines: t("stop_lines") }));
  labels.current = () => ({ yes: t("stop_acc_yes"), no: t("stop_acc_no"), unknown: t("stop_acc_unknown"), lines: t("stop_lines") });
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(() => typeof window !== "undefined" && !webglOk());
  const [shown, setShown] = useState(false);
  const [mapObj, setMapObj] = useState<MLMap | null>(null);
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
        minZoom: 10.5,
        maxZoom: 19.5,
        interactive,
        attributionControl: interactive ? { compact: true } : false,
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
    // Mappa decorativa: fuori dall'ordine di tabulazione (il contenitore è aria-hidden).
    if (!interactive) map.getCanvas().tabIndex = -1;
    let cleanup: unknown;
    let stopCleanup: (() => void) | undefined;
    let alive = true;
    map.on("load", async () => {
      await ensureCommonSigns(map).catch(() => null);
      if (!alive) return;
      if (stops) {
        stopCleanup = addStops(map, () => labels.current());
        setStopsVisible(map, stopsPref());
      }
      setMapObj(map);
      try {
        cleanup = await ready.current?.(map);
      } catch (e) {
        if (alive) console.error(e);
      }
    });
    // si mostra quando i riquadri visibili della mappa di base sono pronti (non aspetta
    // edifici, icone e il resto); fino ad allora sotto c'è la foto della prima vista
    const onData = (e: { sourceId?: string; isSourceLoaded?: boolean }) => {
      if (e.sourceId === "omt" && e.isSourceLoaded) {
        setShown(true);
        map.off("sourcedata", onData);
      }
    };
    map.on("sourcedata", onData);
    map.once("idle", () => setShown(true));
    window.setTimeout(() => setShown(true), 10000);
    map.on("error", (e) => {
      if (String(e.error?.message ?? "").includes("WebGL")) setFailed(true);
    });
    return () => {
      alive = false;
      if (typeof cleanup === "function") (cleanup as () => void)();
      stopCleanup?.();
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed]);

  if (failed) return <div className={`mapview mapview--fallback ${className}`}>{fallback}</div>;
  return (
    <div className={`mapview ${className}${shown ? " is-shown" : ""}`}>
      {interactive ? (
        <div ref={host} className="mapview__canvas" role="region" aria-label={label} />
      ) : (
        <>
          <div ref={host} className="mapview__canvas" aria-hidden="true" />
          {label && <p className="sr-only">{label}</p>}
          <p className="mapview__credit">© OpenStreetMap contributors · OpenFreeMap</p>
        </>
      )}
      {tools && mapObj && <MapTools map={mapObj} onFit={onFit} />}
      {children}
    </div>
  );
}
