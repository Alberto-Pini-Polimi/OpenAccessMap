import * as maplibregl from "maplibre-gl";
import type { Map as MLMap, GeoJSONSource } from "maplibre-gl";
import { subscribeLive, type LiveState } from "../navigation/liveLocation";

/**
 * "Tu sei qui" sulla mappa: pallino, cerchio di precisione in metri veri e cono della direzione.
 * Il pallino scorre in modo fluido da un punto del GPS al successivo invece di saltare.
 * Il navigatore può agganciarlo al percorso (setSnap) quando si è vicini al tracciato.
 */

export type Snap = (p: [number, number], acc: number) => [number, number];

interface Handle {
  users: number;
  snap: Snap | null;
  marker: maplibregl.Marker;
  el: HTMLDivElement;
  shown: [number, number] | null;
  anim: number;
  unsub: () => void;
  last: LiveState | null;
}

const SRC = "me-accuracy";
const handles = new WeakMap<MLMap, Handle>();

function circle([lon, lat]: [number, number], r: number): GeoJSON.Feature<GeoJSON.Polygon> {
  const pts: [number, number][] = [];
  const dLat = r / 111_320;
  const dLon = r / (111_320 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * 2 * Math.PI;
    pts.push([lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [pts] } };
}

function ensureLayers(map: MLMap) {
  if (map.getSource(SRC)) return;
  map.addSource(SRC, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer({ id: "me-acc-fill", type: "fill", source: SRC, paint: { "fill-color": "#1a73e8", "fill-opacity": 0.14 } });
  map.addLayer({ id: "me-acc-line", type: "line", source: SRC, paint: { "line-color": "#1a73e8", "line-opacity": 0.5, "line-width": 1.5 } });
}

function draw(map: MLMap, h: Handle, p: [number, number], acc: number) {
  h.shown = p;
  h.marker.setLngLat(p);
  (map.getSource(SRC) as GeoJSONSource | undefined)?.setData(circle(p, Math.max(acc, 1)));
}

function render(map: MLMap, h: Handle, s: LiveState) {
  h.last = s;
  if (s.status !== "on" || s.lat == null || s.lon == null) {
    h.marker.remove();
    h.shown = null;
    (map.getSource(SRC) as GeoJSONSource | undefined)?.setData({ type: "FeatureCollection", features: [] });
    return;
  }
  ensureLayers(map);
  const acc = s.acc ?? 20;
  const raw: [number, number] = [s.lon, s.lat];
  const target = h.snap ? h.snap(raw, acc) : raw;
  h.el.classList.toggle("has-heading", s.heading != null);
  if (s.heading != null) h.marker.setRotation(s.heading);
  h.el.classList.toggle("is-rough", acc > 30);

  if (!h.shown) {
    h.marker.setLngLat(target).addTo(map);
    draw(map, h, target, acc);
    return;
  }
  // Scorrimento fluido verso il nuovo punto in ~0,8 s.
  cancelAnimationFrame(h.anim);
  const from = h.shown;
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / 800);
    const e = 1 - (1 - k) * (1 - k);
    draw(map, h, [from[0] + (target[0] - from[0]) * e, from[1] + (target[1] - from[1]) * e], acc);
    if (k < 1) h.anim = requestAnimationFrame(step);
  };
  h.anim = requestAnimationFrame(step);
}

/** Mostra la posizione dal vivo su questa mappa; restituisce la funzione per smettere. */
export function showUser(map: MLMap): () => void {
  let h = handles.get(map);
  if (!h) {
    const el = document.createElement("div");
    el.className = "me";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<span class="me__cone"></span><span class="me__dot"></span>';
    const marker = new maplibregl.Marker({ element: el, rotationAlignment: "map", pitchAlignment: "viewport" });
    const hh: Handle = { users: 0, snap: null, marker, el, shown: null, anim: 0, unsub: () => {}, last: null };
    hh.unsub = subscribeLive((s) => render(map, hh, s));
    handles.set(map, hh);
    h = hh;
  }
  h.users++;
  const handle = h;
  return () => {
    if (--handle.users > 0) return;
    handle.unsub();
    cancelAnimationFrame(handle.anim);
    handle.marker.remove();
    if (map.getStyle()) {
      for (const id of ["me-acc-line", "me-acc-fill"]) if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource(SRC)) map.removeSource(SRC);
    }
    handles.delete(map);
  };
}

/** Il navigatore aggancia il pallino al percorso; null per toglierlo. */
export function setSnap(map: MLMap, snap: Snap | null) {
  const h = handles.get(map);
  if (!h) return;
  h.snap = snap;
  if (h.last) render(map, h, h.last);
}
