import * as maplibregl from "maplibre-gl";
import type { Map as MLMap, GeoJSONSource, MapLayerMouseEvent } from "maplibre-gl";
import { api, type TransitStop } from "../../api/client";
import { lineInfo } from "../../lib/lines";

// Fermate di metro, treno, tram e bus sulla mappa, con l'accessibilità attuale (ascensori della
// metro controllati ogni ora dal server). La mappa le rilegge da sola ogni REFRESH_MS: il server
// risponde 304 se non è cambiato niente, quindi il costo è minimo.

export const REFRESH_MS = 2 * 60 * 1000;
const SRC = "transit-stops";
export const STOP_LAYERS = ["stops-ring", "stops-dot", "stops-metro-ring", "stops-metro", "stops-label", "stops-label-minor"] as const;

type Labels = { yes: string; no: string; unknown: string; lines: string };

function toFeatures(stops: TransitStop[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: stops.map((s, i) => {
      const info = lineInfo(s.mode, s.lines[0]);
      return {
        type: "Feature",
        id: i,
        properties: {
          name: s.name,
          mode: s.mode,
          lines: s.lines.join(" · "),
          code: s.mode === "metro" ? s.lines.join(" ") : "",
          color: info.bg,
          text: info.fg,
          // 1 accessibile, 0 no, -1 non si sa
          acc: s.wheelchair === true ? 1 : s.wheelchair === false ? 0 : -1,
          rank: s.mode === "metro" ? 0 : s.mode === "rail" ? 1 : s.mode === "tram" ? 2 : 3,
        },
        geometry: { type: "Point", coordinates: [s.lon, s.lat] },
      };
    }),
  };
}

const ACC_RING: maplibregl.ExpressionSpecification = ["match", ["get", "acc"], 1, "#1E8E3E", 0, "#C5221F", "#8A9097"];

/** Aggiunge le fermate sotto il percorso (se c'è) e avvia l'aggiornamento automatico. */
export function addStops(map: MLMap, getLabels: () => Labels): () => void {
  let alive = true;
  let timer = 0;

  map.addSource(SRC, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  // anello esterno: verde accessibile, rosso no, grigio non si sa; bordo bianco tra anello e linea
  const R_BUS: maplibregl.ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 13.5, ["match", ["get", "mode"], "bus", 1.6, 2.6], 16, ["match", ["get", "mode"], "bus", 3.5, 5], 18, 7];
  const R_METRO: maplibregl.ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 10.5, 3, 14, 6, 17, 10];
  const fadeBus: maplibregl.ExpressionSpecification = ["interpolate", ["linear"], ["zoom"], 13.5, ["match", ["get", "mode"], "bus", 0, 1], 14.5, 1];
  map.addLayer({
    id: "stops-ring",
    type: "circle",
    source: SRC,
    filter: ["!=", ["get", "mode"], "metro"],
    minzoom: 13.5,
    paint: {
      "circle-color": ACC_RING,
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 13.5, ["match", ["get", "mode"], "bus", 2.6, 3.6], 16, ["match", ["get", "mode"], "bus", 6.5, 8], 18, 10.5],
      "circle-opacity": fadeBus,
      "circle-pitch-alignment": "map",
    },
  });
  map.addLayer(
    {
      id: "stops-dot",
      type: "circle",
      source: SRC,
      filter: ["!=", ["get", "mode"], "metro"],
      minzoom: 13.5,
      paint: {
        "circle-color": ["get", "color"],
        "circle-radius": R_BUS,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 13.5, 0.4, 16, 1.4],
        "circle-opacity": fadeBus,
        "circle-stroke-opacity": fadeBus,
        "circle-pitch-alignment": "map",
      },
    },
  );
  map.addLayer({
    id: "stops-metro-ring",
    type: "circle",
    source: SRC,
    filter: ["==", ["get", "mode"], "metro"],
    paint: {
      "circle-color": ACC_RING,
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10.5, 4.5, 14, 9, 17, 14],
      "circle-pitch-alignment": "map",
    },
  });
  map.addLayer(
    {
      id: "stops-metro",
      type: "circle",
      source: SRC,
      filter: ["==", ["get", "mode"], "metro"],
      paint: {
        "circle-color": ["get", "color"],
        "circle-radius": R_METRO,
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 10.5, 1, 15, 2],
        "circle-pitch-alignment": "map",
      },
    },
  );
  const labelLayout = (size: maplibregl.ExpressionSpecification): maplibregl.SymbolLayerSpecification["layout"] => ({
    "text-field": ["case", ["==", ["get", "mode"], "metro"], ["format", ["get", "name"], {}, "\n", {}, ["get", "code"], { "font-scale": 0.82 }], ["get", "name"]],
    "text-font": ["Noto Sans Bold"],
    "text-size": size,
    "text-offset": [0, 1.1],
    "text-anchor": "top",
    "text-max-width": 9,
    "symbol-sort-key": ["get", "rank"],
    "text-optional": true,
  });
  const labelPaint = { "text-color": "#1f252b", "text-halo-color": "rgba(255,255,255,0.95)", "text-halo-width": 1.8, "text-halo-blur": 0.3 };
  map.addLayer({
    id: "stops-label",
    type: "symbol",
    source: SRC,
    minzoom: 12.5,
    filter: ["==", ["get", "mode"], "metro"],
    layout: labelLayout(["interpolate", ["linear"], ["zoom"], 12.5, 10.5, 17, 13]),
    paint: labelPaint,
  });
  map.addLayer({
    id: "stops-label-minor",
    type: "symbol",
    source: SRC,
    minzoom: 16.5,
    filter: ["!=", ["get", "mode"], "metro"],
    layout: labelLayout(["interpolate", ["linear"], ["zoom"], 16.5, 11, 19, 13]),
    paint: labelPaint,
  });

  const popup = new maplibregl.Popup({ closeButton: true, closeOnClick: true, maxWidth: "260px", className: "stop-popup" });
  const onClick = (e: MapLayerMouseEvent) => {
    const f = e.features?.[0];
    if (!f) return;
    const p = f.properties as { name: string; lines: string; acc: number };
    const labels = getLabels();
    const acc = p.acc === 1 ? labels.yes : p.acc === 0 ? labels.no : labels.unknown;
    const el = document.createElement("div");
    const h = document.createElement("strong");
    h.textContent = p.name;
    const l = document.createElement("p");
    l.textContent = `${labels.lines}: ${p.lines}`;
    const a = document.createElement("p");
    a.textContent = acc;
    a.className = `stop-popup__acc stop-popup__acc--${p.acc === 1 ? "yes" : p.acc === 0 ? "no" : "unknown"}`;
    el.append(h, l, a);
    popup.setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number]).setDOMContent(el).addTo(map);
  };
  const enter = () => (map.getCanvas().style.cursor = "pointer");
  const leave = () => (map.getCanvas().style.cursor = "");
  for (const id of ["stops-ring", "stops-dot", "stops-metro-ring", "stops-metro"]) {
    map.on("click", id, onClick);
    map.on("mouseenter", id, enter);
    map.on("mouseleave", id, leave);
  }

  const load = async () => {
    try {
      const { stops } = await api.stops();
      if (!alive) return;
      (map.getSource(SRC) as GeoJSONSource | undefined)?.setData(toFeatures(stops));
    } catch {
      /* rete assente o server che dorme: si riprova al prossimo giro */
    }
  };
  const tick = () => {
    if (document.visibilityState === "visible") void load();
  };
  void load();
  timer = window.setInterval(tick, REFRESH_MS);
  document.addEventListener("visibilitychange", tick);

  return () => {
    alive = false;
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", tick);
    popup.remove();
  };
}

/** Mostra o nasconde le fermate. */
export function setStopsVisible(map: MLMap, visible: boolean) {
  for (const id of STOP_LAYERS) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
}

const STOPS_KEY = "oam.stops";
export function stopsPref(): boolean {
  try {
    return localStorage.getItem(STOPS_KEY) !== "0";
  } catch {
    return true;
  }
}
export function saveStopsPref(on: boolean) {
  try {
    localStorage.setItem(STOPS_KEY, on ? "1" : "0");
  } catch {
    /* niente memoria del browser: resta per questa visita */
  }
}
