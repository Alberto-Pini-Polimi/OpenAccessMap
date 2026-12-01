import { useEffect, useRef, useState } from "react";
import type { Map as MLMap, GeoJSONSource } from "maplibre-gl";
import { MapView } from "../map/MapView";
import { ensureSign, signKey } from "../map/signImages";
import { signFor, START_SIGN, END_SIGN } from "../signs/registry";
import { addStoryModels } from "../map/models";
import {
  type StoryData,
  cameraAt,
  sliceLine,
  drawUsual,
  drawAccess,
  kerbsShown,
  stationOff,
  barriersShown,
  usualFade,
} from "./story";
import { useI18n } from "../i18n";

const LINE = (coords: [number, number][]): GeoJSON.Feature => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } });

/**
 * Mappa 3D della copertina: ogni fotogramma legge il progresso (0-1) da `progress.current` e
 * applica camera e livelli. Nessun ridisegno se il progresso non cambia.
 */
export function StoryMap({ data, progress, still = false }: { data: StoryData; progress: React.RefObject<number>; still?: boolean }) {
  const { t } = useI18n();
  const [ready, setReady] = useState(false);
  const mapRef = useRef<MLMap | null>(null);

  const onReady = (map: MLMap) => {
    mapRef.current = map;
    (async () => {
      const kerb = signFor("obstacle", "Bordo Marciapiede");
      const metro = { container: "c-transit" as const, pictogram: "p-metro" as const, priority: 3, kindLabel: "" };
      await Promise.all([ensureSign(map, kerb, 40), ensureSign(map, signFor("obstacle", ""), 22), ensureSign(map, metro, 46)]);
      if (!map.style) return; // mappa rimossa durante l'attesa
      map.addSource("s-usual", { type: "geojson", data: LINE([data.usual.coordinates[0], data.usual.coordinates[0]]) });
      map.addSource("s-access", { type: "geojson", data: LINE([data.access.coordinates[0], data.access.coordinates[0]]) });
      map.addSource("s-kerbs", {
        type: "geojson",
        data: { type: "FeatureCollection", features: data.kerbs.features.map((f, i) => ({ ...f, properties: { i } })) },
      });
      map.addSource("s-barriers", { type: "geojson", data: data.barriers });
      map.addSource("s-points", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            { type: "Feature", properties: { icon: signKey(START_SIGN) }, geometry: { type: "Point", coordinates: data.A } },
            { type: "Feature", properties: { icon: signKey(END_SIGN) }, geometry: { type: "Point", coordinates: data.B } },
          ],
        },
      });
      map.addSource("s-lima", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: data.lima } } });

      map.addLayer({
        id: "barriers",
        type: "symbol",
        source: "s-barriers",
        layout: { "icon-image": signKey(signFor("obstacle", "")), "icon-allow-overlap": true, "icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.35, 15, 0.7] },
        paint: { "icon-opacity": 0 },
      });
      map.addLayer({ id: "usual-case", type: "line", source: "s-usual", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#f3f4f1", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 7, 17, 18] } });
      map.addLayer({ id: "usual", type: "line", source: "s-usual", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#3d434a", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 4, 17, 10] } });
      map.addLayer({ id: "access-case", type: "line", source: "s-access", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#15181c", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 10, 17, 23] } });
      map.addLayer({ id: "access", type: "line", source: "s-access", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#f2b705", "line-width": ["interpolate", ["linear"], ["zoom"], 13, 6, 17, 15] } });
      map.addLayer({
        id: "kerbs",
        type: "symbol",
        source: "s-kerbs",
        filter: ["<", ["get", "i"], 0],
        layout: { "icon-image": signKey(kerb), "icon-allow-overlap": true, "icon-anchor": "bottom", "icon-size": ["interpolate", ["linear"], ["zoom"], 14, 0.7, 17, 1.15] },
      });
      map.addLayer({ id: "lima", type: "symbol", source: "s-lima", layout: { "icon-image": signKey(metro), "icon-allow-overlap": true, "icon-anchor": "bottom", "icon-size": 1.1 } });
      map.addLayer({ id: "points", type: "symbol", source: "s-points", layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true, "icon-anchor": "bottom" } });
      await addStoryModels(map, data).catch(() => null);
      if (map.style) setReady(true);
    })();
  };

  useEffect(() => {
    if (!ready || !mapRef.current) return;
    const map = mapRef.current;
    let last = -1;
    let raf = 0;
    const usualSrc = map.getSource("s-usual") as GeoJSONSource;
    const accessSrc = map.getSource("s-access") as GeoJSONSource;
    let lastU = -1;
    let lastA = -1;
    let lastK = -1;
    const tick = () => {
      const p = still ? 1 : (progress.current ?? 0);
      if (Math.abs(p - last) > 0.0004) {
        last = p;
        const cam = cameraAt(p, data);
        map.jumpTo({ center: [cam.lng, cam.lat], zoom: cam.zoom, pitch: cam.pitch, bearing: cam.bearing });
        const u = Math.round(drawUsual(p) * 400) / 400;
        if (u !== lastU) {
          lastU = u;
          usualSrc.setData(LINE(sliceLine(data.usual.coordinates, u)));
        }
        const a = Math.round(drawAccess(p) * 400) / 400;
        if (a !== lastA) {
          lastA = a;
          accessSrc.setData(LINE(sliceLine(data.access.coordinates, a)));
        }
        const k = Math.round(kerbsShown(p) * data.kerbs.features.length);
        if (k !== lastK) {
          lastK = k;
          map.setFilter("kerbs", ["<", ["get", "i"], k]);
        }
        map.setPaintProperty("usual", "line-opacity", usualFade(p));
        map.setPaintProperty("usual-case", "line-opacity", usualFade(p));
        map.setPaintProperty("kerbs", "icon-opacity", 0.35 + 0.65 * usualFade(p));
        map.setPaintProperty("barriers", "icon-opacity", barriersShown(p) * 0.9);
        map.setPaintProperty("lima", "icon-opacity", 1 - 0.6 * stationOff(p));
        window.dispatchEvent(new CustomEvent("oam:story", { detail: p }));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, data, progress, still]);

  return (
    <MapView
      camera={{ center: [9.19, 45.468], zoom: 12.4 }}
      interactive={false}
      onReady={onReady}
      label={t("map_3d_alt")}
      className="story-map"
      fallback={<img src="/data/poster.jpg" alt={t("map_3d_alt")} className="story-map__poster" />}
    />
  );
}
