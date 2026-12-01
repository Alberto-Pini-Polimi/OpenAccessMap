import { useEffect, useState } from "react";
import type { Map as MLMap } from "maplibre-gl";
import { Icon } from "../components/Icon";
import { useI18n } from "../i18n";

type Buildings = "solid" | "ghost" | "off";

/**
 * Barra dei comandi della mappa (una sola per tutte le mappe interattive): zoom, rotazione,
 * bussola, 3D/2D, edifici, posizione, inquadratura. Ogni pulsante ha icona e nome accessibile;
 * su schermi larghi mostra anche il testo dei comandi principali.
 */
export function MapTools({ map, onFit }: { map: MLMap; onFit?: () => void }) {
  const { t } = useI18n();
  const [bearing, setBearing] = useState(map.getBearing());
  const [pitched, setPitched] = useState(map.getPitch() > 5);
  const [buildings, setBuildings] = useState<Buildings>("solid");
  const [locating, setLocating] = useState(false);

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
    if (!map.getLayer("building-3d")) return;
    map.setLayoutProperty("building-3d", "visibility", buildings === "off" ? "none" : "visible");
    map.setPaintProperty("building-3d", "fill-extrusion-opacity", buildings === "ghost" ? 0.35 : 0.92);
  }, [map, buildings]);

  const rotate = (deg: number) => map.easeTo({ bearing: map.getBearing() + deg, duration: 600 });
  const locate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        map.flyTo({ center: [pos.coords.longitude, pos.coords.latitude], zoom: 17, duration: 1200 });
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  const nextBuildings: Record<Buildings, Buildings> = { solid: "ghost", ghost: "off", off: "solid" };

  return (
    <div className="maptools" role="toolbar" aria-label={t("map_tools")}>
      <div className="maptools__group">
        <button type="button" className="maptools__btn" onClick={() => map.zoomIn()} aria-label={t("map_zoom_in")}>
          <Icon name="plus" />
        </button>
        <button type="button" className="maptools__btn" onClick={() => map.zoomOut()} aria-label={t("map_zoom_out")}>
          <Icon name="minus" />
        </button>
      </div>
      <div className="maptools__group">
        <button type="button" className="maptools__btn" onClick={() => rotate(-45)} aria-label={t("map_rot_l")}>
          <Icon name="rotL" />
        </button>
        <button type="button" className="maptools__btn maptools__compass" onClick={() => map.easeTo({ bearing: 0, duration: 600 })} aria-label={t("map_north")}>
          <span style={{ transform: `rotate(${-bearing}deg)` }}>
            <Icon name="compass" />
          </span>
        </button>
        <button type="button" className="maptools__btn" onClick={() => rotate(45)} aria-label={t("map_rot_r")}>
          <Icon name="rotR" />
        </button>
      </div>
      <div className="maptools__group">
        <button
          type="button"
          className="maptools__btn maptools__btn--text"
          aria-pressed={pitched}
          onClick={() => map.easeTo({ pitch: pitched ? 0 : 55, duration: 700 })}
        >
          <Icon name="cube" />
          <span>{pitched ? "3D" : "2D"}</span>
        </button>
        <button
          type="button"
          className={`maptools__btn maptools__btn--text is-${buildings}`}
          onClick={() => setBuildings(nextBuildings[buildings])}
          aria-label={`${t("map_buildings")}: ${t(`map_b_${buildings}`)}`}
        >
          <Icon name="building" />
          <span aria-hidden="true">{t(`map_b_${buildings}`)}</span>
        </button>
      </div>
      <div className="maptools__group">
        <button type="button" className="maptools__btn" onClick={locate} aria-label={t("map_locate")} aria-busy={locating}>
          {locating ? <span className="spinner" aria-hidden="true" /> : <Icon name="locate" />}
        </button>
        {onFit && (
          <button type="button" className="maptools__btn" onClick={onFit} aria-label={t("res_fit")}>
            <Icon name="fit" />
          </button>
        )}
      </div>
    </div>
  );
}
