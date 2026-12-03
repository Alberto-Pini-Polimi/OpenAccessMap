import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import type { Map as MLMap, LngLatBounds } from "maplibre-gl";
import { useI18n } from "../i18n";
import { api, ApiError, errorKey, type RouteElement, type RouteResult } from "../api/client";
import { Icon } from "../components/Icon";
import { MapView } from "../features/map/MapView";
import { useNoPageZoom } from "../lib/useNoPageZoom";
import { drawRoute } from "../features/map/routeLayers";
import { decodePoint, encodePoint } from "../lib/points";
import { ElementCard } from "../features/route/RouteParts";
import { Summary } from "../features/route/RouteSummary";
import { Sheet, type SheetState } from "../components/Sheet";
import { NavMode, fmtDist } from "../features/navigation/NavMode";
import { buildGuide } from "../features/navigation/steps";
import { elementText } from "../features/route/elementText";
import { Dialog } from "../components/Dialog";
import { Sign } from "../components/Sign";
import { signFor } from "../features/signs/registry";
import { initialResult, resultReducer, type WaitReason } from "./resultState";

const WAKE_MAX_MS = 9 * 60_000;
const WAKE_RETRY_MS = 10_000;
/** Errori del backend che vogliono dire "aspetta e riprova", e cosa mostrare intanto. */
const WAIT_REASON: Record<string, WaitReason | undefined> = { otp_unavailable: "waking", otp_busy: "busy" };

export default function Result() {
  const { t, n } = useI18n();
  const { id } = useParams();
  const [params] = useSearchParams();
  const [state, dispatch] = useReducer(resultReducer, initialResult);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<RouteElement | null>(null);
  const mapRef = useRef<MLMap | null>(null);
  useNoPageZoom();
  const bounds = useRef<LngLatBounds | null>(null);
  const exampleId = id ? Number(id) : null;
  const [sheet, setSheet] = useState<SheetState>("peek");
  const nav = state.status === "done" && state.nav;
  const route = state.status === "done" ? state.r : null;
  // ostacoli non evitati, in ordine lungo il percorso: si mostrano prima di partire
  const [briefing, setBriefing] = useState(false);
  const ahead = useMemo(() => (route ? buildGuide(route).along.filter((w) => w.el.kind === "obstacle") : []), [route]);
  const startNav = () => {
    setBriefing(false);
    setPicked(null);
    dispatch({ type: "navStart" });
  };

  const req = useMemo(() => {
    const from = decodePoint(params.get("from"));
    const to = decodePoint(params.get("to"));
    if (!from || !to) return null;
    return { from, to, wheelchair: params.get("wheel") !== "0", onFoot: params.get("foot") === "1", speed: Number(params.get("speed") ?? 4) || 4 };
  }, [params]);

  // Sul piano gratuito il server dei percorsi (OTP) si spegne dopo 15 minuti senza visite e per
  // ripartire impiega circa 6 minuti: finché risponde "otp_unavailable" si riprova da soli.
  // Calcola anche un percorso alla volta: "otp_busy" vuol dire acceso ma occupato, e si riprova uguale.
  const wait = state.status === "loading" ? state.wait : null;
  const editHref = exampleId ? "/#examples" : `/plan${req ? `?from=${encodeURIComponent(encodePoint(req.from))}&to=${encodeURIComponent(encodePoint(req.to))}` : ""}`;
  useEffect(() => {
    let alive = true;
    let timer = 0;
    const deadline = Date.now() + WAKE_MAX_MS;
    dispatch({ type: "start" });
    const run = () => {
      const call = exampleId ? api.example(exampleId) : req ? api.route(req) : Promise.reject(new Error("none"));
      call
        .then((r) => alive && dispatch({ type: "loaded", r }))
        .catch((e) => {
          if (!alive) return;
          const reason = e instanceof ApiError ? WAIT_REASON[e.code] : undefined;
          if (reason && Date.now() < deadline) {
            dispatch({ type: "wait", reason });
            timer = window.setTimeout(run, WAKE_RETRY_MS);
            return;
          }
          dispatch({ type: "failed", key: e instanceof Error && e.message === "none" ? "res_none" : errorKey(e) });
        });
    };
    run();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [exampleId, req, attempt]);

  // Disegno del percorso quando mappa e risultato sono pronti.
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !route) return;
    let alive = true;
    setPicked(null);
    drawRoute(map, route, setPicked)
      .then((b) => {
        if (!alive || !map.style) return;
        bounds.current = b;
        map.fitBounds(b, { padding: routePadding(map), pitch: 45, bearing: 0, duration: 1600, maxZoom: 17 });
      })
      .catch((e) => console.error(e));
    return () => {
      alive = false;
    };
    // dipende dal percorso, non dallo stato: aprire il navigatore non ridisegna nulla
  }, [mapReady, route]);

  const fit = () => bounds.current && mapRef.current && mapRef.current.fitBounds(bounds.current, { padding: routePadding(mapRef.current), pitch: mapRef.current?.getPitch() ?? 52, duration: 900, maxZoom: 17 });
  const focus = (el: RouteElement) => {
    setPicked(el);
    mapRef.current?.flyTo({ center: [el.lon, el.lat], zoom: 18, pitch: Math.max(mapRef.current?.getPitch() ?? 0, 45), duration: 1100 });
  };

  return (
    <div className={`split split--result${nav ? " is-nav" : ""}`}>
      <Sheet state={nav ? "peek" : sheet} onState={setSheet} label={t("res_h1")} snaps={["peek", "full"]}>
        <div className="result">
          <div className="result__top">
            <Link to={editHref} className="btn btn--ghost btn--sm">
              <Icon name="back" size={18} />
              {exampleId ? t("nav_examples") : t("res_edit")}
            </Link>
            {exampleId && <span className="tag tag--yellow">{t("tag_example")}</span>}
          </div>
          {state.status === "loading" && (
            <div className="result__state" role="status">
              <span className="spinner spinner--lg" aria-hidden="true" />
              <h1 className="result__title">{t(wait ? `res_${wait}_h` : "res_loading_h")}</h1>
              <p>{t(wait ? `res_${wait}_p` : "res_loading_p")}</p>
              <LoadingClock />
            </div>
          )}
          {state.status === "error" && (
            <div className="result__state result__state--err" role="alert">
              <Icon name="alert" size={40} />
              <h1 className="result__title">{t(state.key === "e_no_route" ? "err_noroute_h" : "err_title")}</h1>
              <p>{t(state.key)}</p>
              {state.key === "e_no_route" && !exampleId ? (
                // il calcolo è riuscito ma non c'è strada: ripetere non serve, servono altri punti
                <div className="result__acts">
                  <Link to={editHref} className="btn btn--primary">
                    <Icon name="pin" />
                    {t("res_change_points")}
                  </Link>
                  <button type="button" className="btn btn--ghost" onClick={() => setAttempt((a) => a + 1)}>
                    {t("res_retry")}
                  </button>
                </div>
              ) : (
                <button type="button" className="btn btn--primary" onClick={() => setAttempt((a) => a + 1)}>
                  <Icon name="route" />
                  {t("res_retry")}
                </button>
              )}
            </div>
          )}
          {state.status === "done" && (
            <>
              <Summary
                r={state.r}
                onFocus={focus}
                exampleId={exampleId}
                actions={
                  <>
                    <button
                      type="button"
                      className="btn btn--primary btn--lg btn--block result__go"
                      onClick={() => (ahead.length ? setBriefing(true) : startNav())}
                      disabled={!mapReady}
                    >
                      <Icon name="arrow" />
                      {t("nav_go")}
                    </button>
                    {exampleId && (
                      <Link className="btn btn--paper btn--block" to={`/plan?from=me&to=${encodeURIComponent(encodePoint(state.r.query.to))}`}>
                        <Icon name="locate" />
                        {t("ex_from_me")}
                      </Link>
                    )}
                    {state.r.schedule?.estimated && <ScheduleNotice s={state.r.schedule} />}
                  </>
                }
              />
            </>
          )}
        </div>
      </Sheet>
      <Dialog
        open={briefing}
        onClose={() => setBriefing(false)}
        title={ahead.length === 1 ? t("brief_h_1") : t("brief_h_n", { n: ahead.length })}
        icon="alert"
        actions={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setBriefing(false)}>
              {t("brief_back")}
            </button>
            <button type="button" className="btn btn--primary" onClick={startNav}>
              <Icon name="arrow" />
              {t("nav_go")}
            </button>
          </>
        }
      >
        <p className="dialog__lead">{t("brief_p")}</p>
        <ol className="brief">
          {ahead.map((w) => (
            <li key={w.el.id} className="brief__item">
              <Sign sign={signFor(w.el.kind, w.el.name)} size={32} />
              <span className="brief__name">{elementText(w.el, t).name}</span>
              <span className="brief__d">{t("brief_at", { m: fmtDist(w.d, n) })}</span>
            </li>
          ))}
        </ol>
      </Dialog>
      <section className="split__map" aria-label={t("res_map")}>
        <MapView
          camera={{ center: [9.19, 45.4642], zoom: 13, pitch: 40 }}
          label={t("res_map")}
          onFit={fit}
          onReady={(map) => {
            mapRef.current = map;
            setMapReady(true);
          }}
          fallback={<div className="map-missing">{t("no_webgl")}</div>}
        >
          {nav && state.status === "done" && mapRef.current && (
            <NavMode
              map={mapRef.current}
              r={state.r}
              onElement={focus}
              onExit={() => {
                dispatch({ type: "navStop" });
                setPicked(null);
                fit();
              }}
            />
          )}
          {picked && <ElementCard el={picked} onClose={() => setPicked(null)} inNav={nav} />}
          {state.status === "loading" && <div className="map-busy" aria-hidden="true" />}
        </MapView>
      </section>
    </div>
  );
}


/** Dopo 20 s di attesa dice che il calcolo continua, con i secondi trascorsi. */
function LoadingClock() {
  const { t } = useI18n();
  const [s, setS] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setS((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  if (s < 20) return null;
  return <p className="result__slow">{t("res_loading_slow", { s })}</p>;
}

function ScheduleNotice({ s }: { s: NonNullable<RouteResult["schedule"]> }) {
  const { t, lang } = useI18n();
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <p className="notice notice--schedule" role="note">
      <Icon name="clock" />
      <span>
        <strong>{t("sched_h")}</strong> {t("sched_p", { day: fmt(s.basedOn) })}
      </span>
    </p>
  );
}

/** Margini per inquadrare il percorso: su telefono si toglie lo spazio coperto dal foglio. */
function routePadding(map: MLMap) {
  const h = map.getContainer().clientHeight;
  const sheet = document.querySelector<HTMLElement>(".sheet");
  // il foglio ha sempre l'altezza piena e scorre con transform: conta solo la parte visibile sulla mappa
  const visible = sheet ? Math.max(0, map.getContainer().getBoundingClientRect().bottom - sheet.getBoundingClientRect().top) : 0;
  const covered = window.matchMedia("(max-width: 900px)").matches ? Math.min(visible, h * 0.6) : 0;
  return { top: 60, left: 50, right: 70, bottom: 50 + covered };
}
