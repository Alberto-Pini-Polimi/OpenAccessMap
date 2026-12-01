import { useEffect, useRef, useState } from "react";
import type { Map as MLMap } from "maplibre-gl";
import { Icon } from "../../components/Icon";
import { useI18n } from "../../i18n";
import { setStopsVisible, stopsPref, saveStopsPref } from "./stopLayers";
import { showUser } from "./userLayer";
import { liveState, startLive, stopLive, subscribeLive, type LiveState } from "../navigation/liveLocation";

/**
 * Comandi della mappa, ridotti all'essenziale.
 * Sempre visibili: avvicina, allontana, dove sono, nord (solo se la mappa è ruotata), Vista.
 * "Vista" apre un pannello con testo per esteso: piana o 3D, ruota, edifici trasparenti,
 * tutto il percorso.
 */
export function MapTools({ map, onFit }: { map: MLMap; onFit?: () => void }) {
  const { t } = useI18n();
  const [bearing, setBearing] = useState(map.getBearing());
  const [pitched, setPitched] = useState(map.getPitch() > 5);
  const [ghost, setGhost] = useState(false);
  const hasStops = !!map.getLayer("stops-metro");
  const [showStops, setShowStops] = useState(stopsPref);
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState<LiveState>(liveState);
  // segui: la mappa resta centrata su di te finché non la sposti a mano
  const [follow, setFollow] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = () => {
      setBearing(map.getBearing());
      setPitched(map.getPitch() > 5);
    };
    map.on("rotate", on);
    map.on("pitch", on);
    return () => {
      map.off("rotate", on);
      map.off("pitch", on);
    };
  }, [map]);

  useEffect(() => {
    if (map.getLayer("building-3d")) map.setPaintProperty("building-3d", "fill-extrusion-opacity", ghost ? 0.3 : 0.92);
  }, [map, ghost]);

  useEffect(() => {
    if (!hasStops) return;
    setStopsVisible(map, showStops);
    saveStopsPref(showStops);
  }, [map, hasStops, showStops]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  useEffect(() => subscribeLive(setLive), []);
  useEffect(() => showUser(map), [map]);

  // Centra la mappa a ogni nuova posizione quando "segui" è attivo.
  const firstFix = useRef(true);
  useEffect(() => {
    if (!follow || live.status !== "on" || live.lat == null || live.lon == null) return;
    const center: [number, number] = [live.lon, live.lat];
    if (firstFix.current) {
      firstFix.current = false;
      map.flyTo({ center, zoom: Math.max(map.getZoom(), 17.5), duration: 1200 });
    } else map.easeTo({ center, duration: 800 });
  }, [follow, live.lat, live.lon, live.status, map]);

  // Trascinare la mappa smette di seguire (la posizione resta visibile).
  useEffect(() => {
    if (!follow) return;
    const off = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) setFollow(false);
    };
    map.on("dragstart", off);
    return () => {
      map.off("dragstart", off);
    };
  }, [follow, map]);

  const tracking = live.status === "on" || live.status === "searching";
  const locate = () => {
    if (follow) {
      // secondo tocco: spegne GPS e bussola
      setFollow(false);
      stopLive();
      return;
    }
    firstFix.current = true;
    setFollow(true);
    startLive();
  };
  const locateLabel =
    live.status === "denied" ? t("map_locate_denied")
    : live.status === "searching" ? t("map_locate_searching")
    : follow ? t("map_locate_follow")
    : tracking ? t("map_locate_recenter")
    : t("map_locate");
  const acc = live.status === "on" && live.acc != null ? Math.max(1, Math.round(live.acc)) : null;

  return (
    <div className="maptools" ref={box}>
      <div className="maptools__group" role="group" aria-label={t("map_zoom")}>
        <button type="button" className="maptools__btn" onClick={() => map.zoomIn()} aria-label={t("map_zoom_in")} title={t("map_zoom_in")}>
          <Icon name="plus" />
        </button>
        <button type="button" className="maptools__btn" onClick={() => map.zoomOut()} aria-label={t("map_zoom_out")} title={t("map_zoom_out")}>
          <Icon name="minus" />
        </button>
      </div>
      <button
        type="button"
        className={`maptools__single maptools__locate${follow ? " is-follow" : tracking ? " is-on" : ""}`}
        onClick={locate}
        aria-label={locateLabel}
        title={locateLabel}
        aria-pressed={follow}
        aria-busy={live.status === "searching"}
      >
        {live.status === "searching" ? <span className="spinner" aria-hidden="true" /> : <Icon name="locate" />}
        {acc != null && (
          <span className="maptools__acc" aria-live="polite">
            {t("map_locate_acc", { m: acc })}
          </span>
        )}
      </button>
      <Compass map={map} bearing={bearing} />
      <button type="button" className={`maptools__single maptools__view${open ? " is-open" : ""}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="map-view-panel">
        <Icon name="layers" />
        <span>{t("map_view")}</span>
      </button>

      {open && (
        <div id="map-view-panel" className="mapview-panel" role="group" aria-label={t("map_view")}>
          <p className="mapview-panel__label">{t("map_view_kind")}</p>
          <div className="seg" role="radiogroup" aria-label={t("map_view_kind")}>
            <button type="button" role="radio" aria-checked={!pitched} className="seg__opt" onClick={() => map.easeTo({ pitch: 0, duration: 700 })}>
              {t("map_flat")}
            </button>
            <button type="button" role="radio" aria-checked={pitched} className="seg__opt" onClick={() => map.easeTo({ pitch: 55, duration: 700 })}>
              {t("map_3d")}
            </button>
          </div>
          <button type="button" className="mapview-panel__row" onClick={() => map.easeTo({ bearing: map.getBearing() + 90, duration: 700 })}>
            <Icon name="rotR" />
            <span>
              <strong>{t("map_rotate")}</strong>
              <small>{t("map_rotate_hint")}</small>
            </span>
          </button>
          <button type="button" className="mapview-panel__row" role="switch" aria-checked={ghost} onClick={() => setGhost((g) => !g)}>
            <Icon name="building" />
            <span>
              <strong>{t("map_ghost")}</strong>
              <small>{t("map_ghost_hint")}</small>
            </span>
            <i className="mini-switch" aria-hidden="true" />
          </button>
          {hasStops && (
            <button type="button" className="mapview-panel__row" role="switch" aria-checked={showStops} onClick={() => setShowStops((v) => !v)}>
              <Icon name="station" />
              <span>
                <strong>{t("map_stops")}</strong>
                <small>{t("map_stops_hint")}</small>
              </span>
              <i className="mini-switch" aria-hidden="true" />
            </button>
          )}
          {onFit && (
            <button
              type="button"
              className="mapview-panel__row"
              onClick={() => {
                onFit();
                setOpen(false);
              }}
            >
              <Icon name="fit" />
              <span>
                <strong>{t("res_fit")}</strong>
                <small>{t("map_fit_hint")}</small>
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Bussola: l'ago indica il nord. Si trascina in cerchio per ruotare la mappa (anche con un dito),
 * un tocco la riporta a nord; con la tastiera le frecce ruotano di 15°.
 */
function Compass({ map, bearing }: { map: MLMap; bearing: number }) {
  const { t } = useI18n();
  const ref = useRef<HTMLButtonElement>(null);
  const drag = useRef<{ start: number; bearing: number; moved: boolean } | null>(null);
  const angle = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI;
  };
  return (
    <button
      ref={ref}
      type="button"
      className={`maptools__single maptools__compass${Math.abs(bearing) > 2 ? " is-rotated" : ""}`}
      aria-label={t("map_compass")}
      title={t("map_compass")}
      onPointerDown={(e) => {
        drag.current = { start: angle(e), bearing: map.getBearing(), moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const diff = angle(e) - d.start;
        if (Math.abs(diff) > 4) d.moved = true;
        if (d.moved) map.setBearing(d.bearing - diff);
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        if (d && !d.moved) map.easeTo({ bearing: 0, pitch: map.getPitch(), duration: 600 });
      }}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          map.easeTo({ bearing: map.getBearing() + (e.key === "ArrowLeft" ? 15 : -15), duration: 250 });
        }
      }}
    >
      <span className="maptools__needle" style={{ transform: `rotate(${-bearing}deg)` }} aria-hidden="true">
        <svg viewBox="0 0 32 32" width="30" height="30">
          <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeOpacity=".22" strokeWidth="1.5" />
          <path d="M16 3.5 20 16h-8L16 3.5Z" fill="var(--rosso)" />
          <path d="M16 28.5 12 16h8l-4 12.5Z" fill="currentColor" opacity=".4" />
          <text x="16" y="11.2" textAnchor="middle" fontSize="6.5" fontWeight="800" fill="#fff">N</text>
        </svg>
      </span>
    </button>
  );
}
