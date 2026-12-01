import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import type { Map as MLMap, LngLatBounds } from "maplibre-gl";
import { useI18n } from "../i18n";
import { api, errorKey, type RouteElement, type RouteResult } from "../api/client";
import { Icon } from "../components/Icon";
import { MapView } from "../map/MapView";
import { drawRoute } from "../map/routeLayers";
import { decodePoint, encodePoint } from "../lib/points";
import { ElementCard } from "../components/RouteParts";
import { Summary } from "../components/RouteSummary";

type State = { status: "loading" } | { status: "error"; key: string } | { status: "done"; r: RouteResult };

export default function Result() {
  const { t } = useI18n();
  const { id } = useParams();
  const [params] = useSearchParams();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<RouteElement | null>(null);
  const [flat, setFlat] = useState(false);
  const mapRef = useRef<MLMap | null>(null);
  const bounds = useRef<LngLatBounds | null>(null);
  const exampleId = id ? Number(id) : null;

  const req = useMemo(() => {
    const from = decodePoint(params.get("from"));
    const to = decodePoint(params.get("to"));
    if (!from || !to) return null;
    return { from, to, wheelchair: params.get("wheel") !== "0", onFoot: params.get("foot") === "1", speed: Number(params.get("speed") ?? 4) || 4 };
  }, [params]);

  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    const call = exampleId ? api.example(exampleId) : req ? api.route(req) : Promise.reject(new Error("none"));
    call
      .then((r) => alive && setState({ status: "done", r }))
      .catch((e) => alive && setState({ status: "error", key: e instanceof Error && e.message === "none" ? "res_none" : errorKey(e) }));
    return () => {
      alive = false;
    };
  }, [exampleId, req, attempt]);

  // Disegno del percorso quando mappa e risultato sono pronti.
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || state.status !== "done") return;
    let alive = true;
    setPicked(null);
    drawRoute(map, state.r, setPicked)
      .then((b) => {
        if (!alive || !map.style) return;
        bounds.current = b;
        map.fitBounds(b, { padding: { top: 80, bottom: 80, left: 80, right: 80 }, pitch: 52, bearing: -14, duration: 1600, maxZoom: 17 });
      })
      .catch((e) => console.error(e));
    return () => {
      alive = false;
    };
  }, [mapReady, state]);

  const fit = () => bounds.current && mapRef.current?.fitBounds(bounds.current, { padding: 80, pitch: flat ? 0 : 52, duration: 900, maxZoom: 17 });
  const toggle3d = () => {
    setFlat((f) => {
      mapRef.current?.easeTo({ pitch: f ? 52 : 0, bearing: f ? -14 : 0, duration: 800 });
      return !f;
    });
  };
  const focus = (el: RouteElement) => {
    setPicked(el);
    mapRef.current?.flyTo({ center: [el.lon, el.lat], zoom: 18, pitch: flat ? 0 : 60, duration: 1100 });
  };

  return (
    <div className="split split--result">
      <section className="split__panel">
        <div className="result">
          <div className="result__top">
            <Link to={exampleId ? "/#examples" : `/plan${req ? `?from=${encodeURIComponent(encodePoint(req.from))}&to=${encodeURIComponent(encodePoint(req.to))}` : ""}`} className="btn btn--ghost btn--sm">
              <Icon name="back" size={18} />
              {exampleId ? t("nav_examples") : t("res_edit")}
            </Link>
            {exampleId && <span className="tag tag--yellow">{t("tag_example")}</span>}
          </div>
          {state.status === "loading" && (
            <div className="result__state" role="status">
              <span className="spinner spinner--lg" aria-hidden="true" />
              <h1 className="result__title">{t("res_loading_h")}</h1>
              <p>{t("res_loading_p")}</p>
            </div>
          )}
          {state.status === "error" && (
            <div className="result__state result__state--err" role="alert">
              <Icon name="alert" size={40} />
              <h1 className="result__title">{t("err_title")}</h1>
              <p>{t(state.key)}</p>
              <button type="button" className="btn btn--primary" onClick={() => setAttempt((a) => a + 1)}>
                <Icon name="route" />
                {t("res_retry")}
              </button>
            </div>
          )}
          {state.status === "done" && <Summary r={state.r} onFocus={focus} exampleId={exampleId} />}
        </div>
      </section>
      <section className="split__map" aria-label={t("res_map")}>
        <MapView
          camera={{ center: [9.19, 45.4642], zoom: 13, pitch: 40 }}
          label={t("res_map")}
          onReady={(map) => {
            mapRef.current = map;
            setMapReady(true);
          }}
          fallback={<div className="map-missing">{t("no_webgl")}</div>}
        >
          <div className="maptools">
            <button type="button" className="maptools__btn" onClick={toggle3d} aria-pressed={!flat}>
              <Icon name={flat ? "cube" : "layers"} />
              <span>{flat ? t("res_view_3d") : t("res_view_2d")}</span>
            </button>
            <button type="button" className="maptools__btn" onClick={fit}>
              <Icon name="fit" />
              <span>{t("res_fit")}</span>
            </button>
          </div>
          {picked && <ElementCard el={picked} onClose={() => setPicked(null)} />}
          {state.status === "loading" && <div className="map-busy" aria-hidden="true" />}
        </MapView>
      </section>
    </div>
  );
}

