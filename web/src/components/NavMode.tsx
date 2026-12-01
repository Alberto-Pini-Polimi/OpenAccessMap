import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Map as MLMap } from "maplibre-gl";
import type { RouteResult } from "../api/client";
import { useI18n } from "../i18n";
import { Icon } from "./Icon";
import { Sign, Pict } from "./Sign";
import { buildSteps, bearing, stepForPosition, type Step } from "../lib/steps";
import { signFor, START_SIGN, END_SIGN } from "../signs/registry";
import { streetViewUrl } from "../lib/points";

/**
 * Navigatore passo-passo: la camera segue il percorso a 60° dietro la direzione di marcia.
 * Con la posizione attiva il passo si aggiorna da solo; senza, si avanza con i pulsanti.
 */
export function NavMode({ map, r, onExit }: { map: MLMap; r: RouteResult; onExit: () => void }) {
  const { t, n } = useI18n();
  const steps = useMemo(() => buildSteps(r), [r]);
  const [i, setI] = useState(0);
  const [follow, setFollow] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const [off, setOff] = useState(0);
  const marker = useRef<maplibregl.Marker | null>(null);
  const step = steps[i];
  const total = steps[steps.length - 1].distFromStart;

  useEffect(() => {
    const next = steps[Math.min(i + 1, steps.length - 1)];
    map.easeTo({ center: step.at, zoom: 18.2, pitch: 62, bearing: bearing(step.at, i < steps.length - 1 ? next.at : step.toward), duration: 1300 });
  }, [i, map, step, steps]);

  useEffect(() => {
    if (!follow) return;
    if (!navigator.geolocation) {
      setGeoErr(t("nav_geo_none"));
      setFollow(false);
      return;
    }
    const el = document.createElement("div");
    el.className = "nav-me";
    marker.current = new maplibregl.Marker({ element: el }).setLngLat(step.at).addTo(map);
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const p: [number, number] = [pos.coords.longitude, pos.coords.latitude];
        marker.current?.setLngLat(p);
        const s = stepForPosition(steps, p);
        setOff(s.offRouteM);
        setI(s.index);
      },
      () => {
        setGeoErr(t("nav_geo_denied"));
        setFollow(false);
      },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 15000 },
    );
    return () => {
      navigator.geolocation.clearWatch(id);
      marker.current?.remove();
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, map, steps]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setI((x) => Math.min(x + 1, steps.length - 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(x - 1, 0));
      if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steps.length, onExit]);

  const vars = Object.fromEntries(
    Object.entries(step.vars).map(([k, v]) => [k, v === "Origin" ? r.query.from.label || t("res_start") : v === "Destination" ? r.query.to.label || t("res_arrival") : v]),
  );
  const left = Math.max(0, total - step.distFromStart);

  return (
    <div className="nav" role="region" aria-label={t("nav_title")}>
      <div className="nav__card" aria-live="polite">
        <StepIcon s={step} />
        <div className="nav__text">
          <p className="nav__count">{t("nav_count", { i: i + 1, n: steps.length })}</p>
          <p className="nav__instr">{t(step.key, vars)}</p>
          {step.element && (
            <a className="nav__sv" href={streetViewUrl(step.element.lat, step.element.lon)} target="_blank" rel="noopener noreferrer">
              <Icon name="eye" size={18} />
              {t("res_streetview")}
            </a>
          )}
          {follow && off > 80 && (
            <p className="nav__warn">
              <Icon name="alert" size={16} />
              {t("nav_off_route", { m: n(Math.round(off)) })}
            </p>
          )}
          {geoErr && <p className="nav__warn">{geoErr}</p>}
        </div>
      </div>
      <div className="nav__bar">
        <button type="button" className="btn btn--paper nav__exit" onClick={onExit}>
          <Icon name="close" />
          {t("nav_exit")}
        </button>
        <span className="nav__left">
          <strong>{n(Math.round(left))}</strong> m
        </span>
        <button
          type="button"
          className={`btn ${follow ? "btn--ink" : "btn--paper"} nav__follow`}
          aria-pressed={follow}
          onClick={() => {
            setGeoErr(null);
            setFollow((f) => !f);
          }}
        >
          <Icon name="locate" />
          <span className="nav__follow-txt">{t("nav_follow")}</span>
        </button>
        <div className="nav__step">
          <button type="button" className="btn btn--paper" onClick={() => setI((x) => Math.max(x - 1, 0))} disabled={i === 0} aria-label={t("nav_prev")}>
            <Icon name="back" />
          </button>
          <button type="button" className="btn btn--primary" onClick={() => setI((x) => Math.min(x + 1, steps.length - 1))} disabled={i === steps.length - 1} aria-label={t("nav_next")}>
            <Icon name="arrow" />
          </button>
        </div>
      </div>
    </div>
  );
}

function StepIcon({ s }: { s: Step }) {
  if (s.kind === "start") return <Sign sign={START_SIGN} size={52} />;
  if (s.kind === "arrive") return <Sign sign={END_SIGN} size={52} />;
  if (s.element) return <Sign sign={signFor(s.element.kind, s.element.name)} size={52} />;
  const p = s.kind === "board" || s.kind === "alight" ? "p-metro" : s.key === "nav_roll" ? "p-wheelchair" : "p-walk";
  return (
    <span className="nav__pict">
      <Pict id={p} size={30} />
    </span>
  );
}
