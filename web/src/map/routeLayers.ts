import * as maplibregl from "maplibre-gl";
import { type Map as MLMap, type GeoJSONSource } from "maplibre-gl";
import type { RouteElement, RouteResult } from "../api/client";
import { ensureSign, signKey } from "./signImages";
import { signFor, START_SIGN, END_SIGN, transitMode } from "../signs/registry";

const MODE_COLOR: Record<string, string> = { METRO: "#7e4c8f", SUBWAY: "#7e4c8f", TRAM: "#1e7a4e", BUS: "#3d434a", RAIL: "#15181c" };

type FC = GeoJSON.FeatureCollection;
/** Elementi e callback dell'ultimo disegno per ogni mappa: il gestore del clic li legge da qui. */
const current = new WeakMap<MLMap, { els: RouteElement[]; on?: (el: RouteElement) => void }>();
const fc = (features: GeoJSON.Feature[]): FC => ({ type: "FeatureCollection", features });

/** Disegna (o aggiorna) il percorso sulla mappa; restituisce i limiti per inquadrarlo. */
export async function drawRoute(map: MLMap, r: RouteResult, onElement?: (el: RouteElement) => void): Promise<maplibregl.LngLatBounds> {
  const bounds = new maplibregl.LngLatBounds();
  const walk = fc(
    r.walk.map((w) => {
      w.coordinates.forEach((c) => bounds.extend(c));
      return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: w.coordinates } };
    }),
  );
  const transit = fc(
    r.transit.map((t) => {
      t.coordinates.forEach((c) => bounds.extend(c));
      return { type: "Feature", properties: { color: MODE_COLOR[t.mode] ?? "#3d434a" }, geometry: { type: "LineString", coordinates: t.coordinates } };
    }),
  );
  const elFeatures: GeoJSON.Feature[] = [];
  for (const el of r.elements) {
    const sign = signFor(el.kind, el.name);
    await ensureSign(map, sign, el.kind === "obstacle" ? 40 : 32);
    elFeatures.push({
      type: "Feature",
      id: elFeatures.length,
      properties: { icon: signKey(sign), prio: sign.priority, idx: r.elements.indexOf(el) },
      geometry: { type: "Point", coordinates: [el.lon, el.lat] },
    });
  }
  const stopFeatures: GeoJSON.Feature[] = [];
  for (const t of r.transit) {
    const s = { container: "c-transit" as const, pictogram: transitMode(t.mode).pictogram, priority: 3, kindLabel: "" };
    await ensureSign(map, s, 36);
    for (const st of [t.board, t.alight])
      stopFeatures.push({ type: "Feature", properties: { icon: signKey(s), off: st.accessible === false }, geometry: { type: "Point", coordinates: [st.lon, st.lat] } });
  }
  const ends = fc([
    { type: "Feature", properties: { icon: signKey(START_SIGN) }, geometry: { type: "Point", coordinates: [r.query.from.lon, r.query.from.lat] } },
    { type: "Feature", properties: { icon: signKey(END_SIGN) }, geometry: { type: "Point", coordinates: [r.query.to.lon, r.query.to.lat] } },
  ]);
  bounds.extend([r.query.from.lon, r.query.from.lat]).extend([r.query.to.lon, r.query.to.lat]);

  const set = (id: string, data: FC) => {
    const src = map.getSource(id) as GeoJSONSource | undefined;
    if (src) src.setData(data);
    else map.addSource(id, { type: "geojson", data });
  };
  set("r-walk", walk);
  set("r-transit", transit);
  set("r-elements", fc(elFeatures));
  set("r-stops", fc(stopFeatures));
  set("r-ends", ends);

  current.set(map, { els: r.elements, on: onElement });
  if (!map.getLayer("r-walk-case")) {
    map.addLayer({ id: "r-transit-line", type: "line", source: "r-transit", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": ["interpolate", ["linear"], ["zoom"], 12, 3, 17, 8], "line-dasharray": [1.2, 1.4] } });
    map.addLayer({ id: "r-walk-case", type: "line", source: "r-walk", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#15181c", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 8, 17, 17] } });
    map.addLayer({ id: "r-walk", type: "line", source: "r-walk", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#f2b705", "line-width": ["interpolate", ["linear"], ["zoom"], 12, 4.5, 17, 11] } });
    map.addLayer({ id: "r-stops", type: "symbol", source: "r-stops", layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true, "icon-size": 0.9 }, paint: { "icon-opacity": ["case", ["get", "off"], 0.45, 1] } });
    map.addLayer({ id: "r-elements", type: "symbol", source: "r-elements", layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": false, "icon-padding": 1, "symbol-sort-key": ["-", 10, ["get", "prio"]], "icon-anchor": "bottom", "icon-pitch-alignment": "viewport" } });
    map.addLayer({ id: "r-ends", type: "symbol", source: "r-ends", layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true } });
    {
      map.on("click", "r-elements", (e) => {
        const idx = e.features?.[0]?.properties?.idx;
        const cur = current.get(map);
        const el = typeof idx === "number" ? cur?.els[idx] : undefined;
        if (el) cur?.on?.(el);
      });
      map.on("mouseenter", "r-elements", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "r-elements", () => (map.getCanvas().style.cursor = ""));
    }
  }
  return bounds;
}
