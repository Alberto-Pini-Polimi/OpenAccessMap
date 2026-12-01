import type { StyleSpecification } from "maplibre-gl";

// Stile della mappa di OpenAccessMap: tile vettoriali OpenFreeMap (dati OpenStreetMap, schema
// OpenMapTiles) con i colori della "carta mappa" di giorno ed edifici estrusi in 3D.
// Nessuna chiave, nessun costo. Testi delle vie in grigio d'asfalto, mai sopra i segnali.

const C = {
  land: "#e7e8e3",
  landSoft: "#dfe1da",
  park: "#d3e3cb",
  water: "#bfd7e6",
  road: "#fbfbf9",
  roadCase: "#cfd1cb",
  major: "#ffffff",
  rail: "#b4b8bc",
  building: "#d6d6cf",
  label: "#4a525b",
};

export function baseStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: {
      omt: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: "© OpenStreetMap contributors · OpenFreeMap" },
    },
    light: { anchor: "viewport", color: "#ffffff", intensity: 0.32, position: [1.3, 200, 40] },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": C.land } },
      {
        id: "landuse",
        type: "fill",
        source: "omt",
        "source-layer": "landuse",
        filter: ["in", ["get", "class"], ["literal", ["residential", "commercial", "industrial", "retail"]]],
        paint: { "fill-color": C.landSoft, "fill-opacity": 0.6 },
      },
      {
        id: "park",
        type: "fill",
        source: "omt",
        "source-layer": "park",
        paint: { "fill-color": C.park },
      },
      {
        id: "landcover",
        type: "fill",
        source: "omt",
        "source-layer": "landcover",
        filter: ["in", ["get", "class"], ["literal", ["grass", "wood"]]],
        paint: { "fill-color": C.park, "fill-opacity": 0.8 },
      },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": C.water } },
      {
        id: "road-case",
        type: "line",
        source: "omt",
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "trunk", "motorway"]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.roadCase, "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 11, 2, 16, 18, 18, 40] },
      },
      {
        id: "road-minor",
        type: "line",
        source: "omt",
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["minor", "service", "track", "path", "pedestrian"]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.road, "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 13, 0.6, 16, 5, 18, 16] },
      },
      {
        id: "road-major",
        type: "line",
        source: "omt",
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "trunk", "motorway"]]],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": C.major, "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 11, 1, 16, 14, 18, 34] },
      },
      {
        id: "rail",
        type: "line",
        source: "omt",
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["rail", "transit"]]],
        paint: { "line-color": C.rail, "line-width": 1.2, "line-dasharray": [3, 2] },
      },
      {
        id: "building-flat",
        type: "fill",
        source: "omt",
        "source-layer": "building",
        maxzoom: 14.5,
        paint: { "fill-color": C.building },
      },
      {
        id: "building-3d",
        type: "fill-extrusion",
        source: "omt",
        "source-layer": "building",
        minzoom: 14,
        filter: ["!", ["has", "hide_3d"]],
        paint: {
          "fill-extrusion-color": ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 10], 0, "#dcdcd5", 40, "#cdcdc5", 120, "#c2c3bb"],
          "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 14, 0, 15, ["coalesce", ["get", "render_height"], 10]],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.92,
          "fill-extrusion-vertical-gradient": true,
        },
      },
      {
        id: "street-names",
        type: "symbol",
        source: "omt",
        "source-layer": "transportation_name",
        minzoom: 14,
        layout: {
          "symbol-placement": "line",
          "text-field": ["coalesce", ["get", "name:it"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 14, 10, 18, 13],
          "text-letter-spacing": 0.02,
        },
        paint: { "text-color": C.label, "text-halo-color": "#f3f4f1", "text-halo-width": 1.4 },
      },
      {
        id: "place-names",
        type: "symbol",
        source: "omt",
        "source-layer": "place",
        filter: ["in", ["get", "class"], ["literal", ["suburb", "quarter", "neighbourhood"]]],
        maxzoom: 15,
        layout: {
          "text-field": ["coalesce", ["get", "name:it"], ["get", "name"]],
          "text-font": ["Noto Sans Bold"],
          "text-size": 12,
          "text-transform": "uppercase",
          "text-letter-spacing": 0.08,
        },
        paint: { "text-color": "#6b7178", "text-halo-color": "#f3f4f1", "text-halo-width": 1.2 },
      },
    ],
  };
}

export const MILAN_CENTER: [number, number] = [9.19, 45.4642];
export const MILAN_BOUNDS: [[number, number], [number, number]] = [
  [9.04, 45.39],
  [9.28, 45.54],
];
