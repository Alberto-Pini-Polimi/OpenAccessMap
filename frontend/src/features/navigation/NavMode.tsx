import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { encodePoint } from "../../lib/points";
import type { Map as MLMap } from "maplibre-gl";
import type { RouteElement, RouteResult } from "../../api/client";
import { useI18n } from "../../i18n";
import { Icon } from "../../components/Icon";
import { Sign, Pict } from "../../components/Sign";
import { buildGuide, bearing, snapToTrack, stepAt, type Step, type TurnDir } from "./steps";
import { setStepMode, startLive, subscribeLive } from "./liveLocation";
import { setSnap, showUser } from "../map/userLayer";
import { signFor, START_SIGN, END_SIGN } from "../signs/registry";
import { LineBadge } from "../route/LineBadge";
import { elementText } from "../route/elementText";
import { lineInfo } from "../../lib/lines";

/**
 * Navigatore passo-passo, come un navigatore stradale: "Gira a destra", "Alla rotonda esci a
 * sinistra", "Sali sul tram 9". La camera segue il percorso a 60° nella direzione di marcia.
 * Con la posizione attiva il passo si aggiorna da solo; senza, si avanza con le frecce.
 * Ostacoli e aiuti restano cartelli sulla mappa (si toccano per i dettagli); in basso un
 * pulsante alterna la distanza all'arrivo e quella dal prossimo ostacolo.
 */
export function NavMode({ map, r, onExit, onElement }: { map: MLMap; r: RouteResult; onExit: () => void; onElement: (el: RouteElement) => void }) {
  const { t, n } = useI18n();
  const guide = useMemo(() => buildGuide(r), [r]);
  const { steps, total, along } = guide;
  const [i, setI] = useState(0);
  const [follow, setFollow] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const [off, setOff] = useState(0);
  const [gpsAt, setGpsAt] = useState<number | null>(null);
  const [metric, setMetric] = useState<"end" | "next">("end");
  const lastCam = useRef(0);
  const here = useRef<{ lat: number; lon: number } | null>(null);
  const go = useNavigate();
  // fuori percorso: nuovo calcolo dalla posizione attuale, stesse impostazioni
  const recalc = () => {
    const p = here.current;
    if (!p) return;
    const q = r.query;
    go(`/route?${new URLSearchParams({ from: encodePoint({ lat: p.lat, lon: p.lon, label: t("nav_here") }), to: encodePoint(q.to), wheel: q.wheelchair ? "1" : "0", foot: q.publicTransport ? "0" : "1", speed: String(q.speed) })}`);
  };
  const step = steps[i];
  // avanzamento: dalla posizione vera se c'è, altrimenti dal passo mostrato
  const progress = follow && gpsAt != null ? gpsAt : step.distFromStart;

  useEffect(() => {
    // Con la posizione attiva la camera segue te, non il passo.
    if (follow && gpsAt != null) return;
    const next = steps[Math.min(i + 1, steps.length - 1)];
    map.easeTo({ center: step.at, zoom: 18.2, pitch: 62, bearing: bearing(step.at, i < steps.length - 1 && step.kind !== "turn" && step.kind !== "roundabout" ? next.at : step.toward), duration: 1300 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, map, step, steps]);

  useEffect(() => showUser(map), [map]);

  useEffect(() => {
    if (!follow) return;
    if (!navigator.geolocation) {
      setGeoErr(t("nav_geo_none"));
      setFollow(false);
      return;
    }
    // Vicino al percorso il pallino si aggancia al tracciato: niente zig-zag sul marciapiede.
    const snapLimit = (acc: number) => Math.min(25, Math.max(10, acc));
    setSnap(map, (p, acc) => {
      const s = snapToTrack(guide.track, p);
      return s.off <= snapLimit(acc) ? s.c : p;
    });
    // in carrozzina i passi non esistono: i sensori servono solo a capire se si è fermi
    setStepMode(!r.query.wheelchair);
    startLive();
    const unsub = subscribeLive((st) => {
      if (st.status === "denied") {
        setGeoErr(t("nav_geo_denied"));
        setFollow(false);
        return;
      }
      if (st.status === "off") {
        setFollow(false);
        return;
      }
      if (st.status !== "on" || st.lat == null || st.lon == null) return;
      const p: [number, number] = [st.lon, st.lat];
      here.current = { lat: st.lat, lon: st.lon };
      const s = snapToTrack(guide.track, p);
      setOff(s.off);
      setGpsAt(s.d);
      setI(stepAt(steps, s.d) - (s.d < 8 ? 1 : 0));
      // camera: su di te, orientata lungo il percorso davanti a te
      const now = Date.now();
      if (now - lastCam.current > 700) {
        lastCam.current = now;
        const ahead = snapToTrackAhead(guide.track, s.d + 25);
        const onRoute = s.off <= snapLimit(st.acc ?? 20);
        map.easeTo({
          center: onRoute ? s.c : p,
          zoom: 18.2,
          pitch: 62,
          bearing: onRoute ? bearing(s.c, ahead) : (st.heading ?? map.getBearing()),
          duration: 900,
        });
      }
    });
    return () => {
      unsub();
      setStepMode(null); // torna al profilo
      setSnap(map, null);
      setGpsAt(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, map, guide]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setI((x) => Math.min(x + 1, steps.length - 1));
      if (e.key === "ArrowLeft") setI((x) => Math.max(x - 1, 0));
      if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steps.length, onExit]);

  const vars: Record<string, string | number> = Object.fromEntries(
    Object.entries(step.vars).map(([k, v]) => [k, k === "dir" ? t(String(v)) : k === "line" && step.mode ? lineInfo(step.mode, String(v)).label : v === "Origin" ? r.query.from.label || t("res_start") : v === "Destination" ? r.query.to.label || t("res_arrival") : v]),
  );
  const toStep = Math.max(0, Math.round(step.distFromStart - progress));
  const left = Math.max(0, total - progress);
  const nextEl = along.find((w) => w.d > progress + 3);
  const last = i === steps.length - 1;
  const then = !last && step.vars.m ? t(step.kind === "board" ? "nav_then_ride" : (step.thenKey ?? "nav_then"), { ...step.vars, m: fmtDist(Number(step.vars.m), n) }) : "";

  return (
    <div className="nav" role="region" aria-label={t("nav_title")}>
      {/* il lettore di schermo annuncia il passo quando cambia, non la distanza a ogni punto GPS */}
      <p className="sr-only" aria-live="polite">{t(step.key, vars)}</p>
      <div className="nav__card">
        <StepIcon s={step} />
        <div className="nav__text">
          {follow && gpsAt != null && toStep > 10 && step.kind !== "start" ? (
            <p className="nav__in">{t("nav_in", { m: fmtDist(toStep, n) })}</p>
          ) : (
            <p className="nav__count">{last ? t("nav_last") : t("nav_left", { n: steps.length - 1 - i })}</p>
          )}
          <p className="nav__instr">{t(step.key, vars)}</p>
          {then && <p className="nav__then">{then}</p>}
          {follow && off > 80 && (
            <div className="nav__off">
              <p className="nav__warn">
                <Icon name="alert" size={16} />
                {t("nav_off_route", { m: n(Math.round(off)) })}
              </p>
              <button type="button" className="btn btn--primary btn--sm" onClick={recalc}>
                <Icon name="route" size={18} />
                {t("nav_recalc")}
              </button>
            </div>
          )}
          {geoErr && <p className="nav__warn">{geoErr}</p>}
        </div>
      </div>
      <div className="nav__bar">
        <div className="nav__info">
        <button
          type="button"
          className="nav__metric"
          onClick={() => setMetric((m) => (m === "end" ? "next" : "end"))}
          aria-label={t("nav_metric_swap")}
          title={t("nav_metric_swap")}
        >
          {metric === "end" || !nextEl ? (
            <>
              <span className="nav__metric-icon nav__metric-icon--end">
                <Sign sign={END_SIGN} size={26} />
              </span>
              <span className="nav__metric-text">
                <strong>{fmtDist(left, n)}</strong>
                <small>{metric === "next" ? t("nav_no_more") : t("nav_to_end")}</small>
              </span>
            </>
          ) : (
            <>
              <span className="nav__metric-icon">
                <Sign sign={signFor(nextEl.el.kind, nextEl.el.name)} size={26} />
              </span>
              <span className="nav__metric-text">
                <strong>{fmtDist(nextEl.d - progress, n)}</strong>
                <small>{elementText(nextEl.el, t).name}</small>
              </span>
            </>
          )}
          <Icon name="swap" size={18} className="nav__metric-swap" />
        </button>
        {metric === "next" && nextEl && (
          <button type="button" className="nav__btn" onClick={() => onElement(nextEl.el)} aria-label={t("nav_show_next", { name: elementText(nextEl.el, t).name })}>
            <Icon name="eye" />
          </button>
        )}
        </div>
        <div className="nav__ctrl">
        <button type="button" className="nav__btn nav__exit" onClick={onExit} aria-label={t("nav_exit")}>
          <Icon name="close" />
          <span className="nav__btn-txt">{t("nav_exit")}</span>
        </button>
        <button
          type="button"
          className={`nav__btn nav__follow${follow ? " is-on" : ""}`}
          aria-pressed={follow}
          onClick={() => {
            setGeoErr(null);
            setFollow((f) => !f);
          }}
          aria-label={t("nav_follow")}
        >
          <Icon name="locate" />
          <span className="nav__btn-txt">{t("nav_follow")}</span>
        </button>
        <div className="nav__step">
          <button type="button" className="nav__btn" onClick={() => setI((x) => Math.max(x - 1, 0))} disabled={i === 0} aria-label={t("nav_prev")}>
            <Icon name="back" />
          </button>
          <button type="button" className="nav__btn nav__btn--primary" onClick={() => setI((x) => Math.min(x + 1, steps.length - 1))} disabled={last} aria-label={t("nav_next")}>
            <Icon name="arrow" />
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}

/** Punto del percorso a una certa distanza dalla partenza (per orientare la camera). */
function snapToTrackAhead(track: { c: [number, number]; d: number }[], d: number): [number, number] {
  for (let k = 1; k < track.length; k++) {
    if (track[k].d >= d) {
      const a = track[k - 1], b = track[k];
      const u = b.d > a.d ? (d - a.d) / (b.d - a.d) : 0;
      return [a.c[0] + (b.c[0] - a.c[0]) * u, a.c[1] + (b.c[1] - a.c[1]) * u];
    }
  }
  return track[track.length - 1]?.c ?? [0, 0];
}

export function fmtDist(m: number, n: (v: number) => string): string {
  if (m >= 1000) return `${n(Math.round(m / 100) / 10)} km`;
  if (m >= 100) return `${n(Math.round(m / 10) * 10)} m`;
  return `${n(Math.max(0, Math.round(m)))} m`;
}

function StepIcon({ s }: { s: Step }) {
  if (s.kind === "start") return <Sign sign={START_SIGN} size={56} />;
  if (s.kind === "arrive") return <Sign sign={END_SIGN} size={56} />;
  if (s.kind === "board" || s.kind === "alight") {
    if (s.mode) return <LineBadge mode={s.mode} line={s.lineRaw ?? String(s.vars.line ?? "")} size="lg" />;
    return (
      <span className="nav__pict">
        <Pict id="p-metro" size={32} />
      </span>
    );
  }
  return (
    <span className="nav__turn" aria-hidden="true">
      <TurnArrow dir={s.dir ?? "straight"} round={s.kind === "roundabout"} />
    </span>
  );
}

/** Freccia di svolta disegnata come sui cartelli: tratto spesso, punta piena. */
const ROT: Record<TurnDir, number> = { straight: 0, slight_right: 45, right: 90, sharp_right: 135, uturn: 180, slight_left: -45, left: -90, sharp_left: -135 };
export function TurnArrow({ dir, round = false }: { dir: TurnDir; round?: boolean }) {
  const a = ROT[dir];
  const rad = (a * Math.PI) / 180;
  if (round) {
    // rotonda: anello e uscita nella direzione indicata
    const ex = 24 + Math.sin(rad) * 18;
    const ey = 26 - Math.cos(rad) * 18;
    return (
      <svg viewBox="0 0 48 48" width="40" height="40">
        <circle cx="24" cy="26" r="8.5" fill="none" stroke="currentColor" strokeWidth="4" />
        <path d="M24 46v-11.5" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
        <path d={`M${24 + Math.sin(rad) * 8.5} ${26 - Math.cos(rad) * 8.5}L${ex} ${ey}`} stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx={ex} cy={ey} r="4.5" fill="currentColor" />
      </svg>
    );
  }
  if (dir === "uturn")
    return (
      <svg viewBox="0 0 48 48" width="40" height="40">
        <path d="M30 42V20a8 8 0 0 0-16 0v4" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M6 22l8 10 8-10Z" fill="currentColor" />
      </svg>
    );
  // tratto che sale dal basso e piega dell'angolo della svolta
  const bx = 24;
  const by = 26;
  const len = 16;
  const tx = bx + Math.sin(rad) * len;
  const ty = by - Math.cos(rad) * len;
  const head = (ang: number) => {
    const r2 = (ang * Math.PI) / 180;
    const ux = Math.sin(r2);
    const uy = -Math.cos(r2);
    const px = -uy;
    const py = ux;
    return `M${tx + ux * 6} ${ty + uy * 6}L${tx + px * 7} ${ty + py * 7}L${tx - px * 7} ${ty - py * 7}Z`;
  };
  return (
    <svg viewBox="0 0 48 48" width="40" height="40">
      <path d={`M${bx} 46V${by}${a === 0 ? "" : ` L${tx} ${ty}`}${a === 0 ? `V${ty}` : ""}`} fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d={head(a)} fill="currentColor" />
    </svg>
  );
}
