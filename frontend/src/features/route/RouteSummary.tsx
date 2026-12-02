import { Link, useLocation } from "react-router";
import { useI18n } from "../../i18n";
import { useSession, useToast } from "../../app/state";
import { api, errorKey, type RouteElement, type RouteResult } from "../../api/client";
import { Icon } from "../../components/Icon";
import { Sign, Pict } from "../../components/Sign";
import { ElementList } from "./RouteParts";
import { More } from "../../components/More";
import { signFor, transitMode, START_SIGN, END_SIGN } from "../signs/registry";
import { LineBadge } from "./LineBadge";
import { lineInfo } from "../../lib/lines";

/** Riepilogo del percorso: numeri, impostazioni, tratti collegati da una linea, ostacoli. */
export function Summary({ r, onFocus, exampleId, actions }: { r: RouteResult; onFocus: (e: RouteElement) => void; exampleId: number | null; actions?: React.ReactNode }) {
  const { t, n, lang } = useI18n();
  const { user, setPlaces } = useSession();
  const toast = useToast();
  const here = useLocation();
  const total = r.legs.reduce((s, l) => s + (l.durationS ?? 0), 0);
  const dist = r.legs.reduce((s, l) => s + (l.distanceM ?? 0), 0);
  const obstacles = r.elements.filter((e) => e.kind === "obstacle");
  const helpers = r.elements.filter((e) => e.kind !== "obstacle");
  // OTP chiama "Origin" e "Destination" i due capi: mostriamo i nomi scelti dalla persona.
  const place = (n: string) => (n === "Origin" ? r.query.from.label || t("res_start") : n === "Destination" ? r.query.to.label || t("res_arrival") : n);
  const title = exampleId && r.example ? t(`${r.example.key}_t`) : r.query.to.label || t("res_h1");

  const save = async () => {
    try {
      const res = await api.addPlace((r.query.to.label || t("res_arrival")).slice(0, 60), r.query.to.lat, r.query.to.lon);
      setPlaces(res.places);
      toast(t("ok_place_added"));
    } catch (e) {
      toast(t(errorKey(e)), "error");
    }
  };

  return (
    <>
      <h1 className="result__title">{title}</h1>
      <div className="stats3">
        <div className="stats3__cell">
          <span className="stats3__num">
            <Icon name="clock" />
            <strong>{n(Math.max(1, Math.round(total / 60)))}</strong>
          </span>
          <span>{t("res_stat_min")}</span>
        </div>
        <div className="stats3__cell">
          <span className="stats3__num">
            <Icon name="ruler" />
            <strong>{n(Math.round(dist / 100) / 10)}</strong>
          </span>
          <span>{t("res_stat_km")}</span>
        </div>
        <div className={`stats3__cell${obstacles.length ? " stats3__cell--warn" : " stats3__cell--ok"}`}>
          <span className="stats3__num">
            <Sign sign={signFor("obstacle", "")} size={26} />
            <strong>{n(obstacles.length)}</strong>
          </span>
          <span>{t("res_stat_obs")}</span>
        </div>
      </div>
      {actions}
      <div className="chips">
        <span className="chips__label">{t("res_settings")}:</span>
        {r.query.wheelchair && (
          <span className="tag">
            <Pict id="p-wheelchair" size={16} />
            {t("mode_wheel")}
          </span>
        )}
        <span className="tag">
          <Pict id={r.query.publicTransport ? "p-metro" : "p-walk"} size={16} />
          {r.query.publicTransport ? t("mode_transit") : t("mode_nontransit")}
        </span>
        <span className="tag">
          <Icon name="speed" size={16} />
          {t("plan_speed_value", { v: n(r.query.speed) })}
        </span>
      </div>

      <h2 className="result__h2"><span className="hicon" aria-hidden="true"><Icon name="route" /></span>{t("res_legs")}</h2>
      <ol className="legs">
        <li className="legs__end">
          <Sign sign={START_SIGN} size={30} />
          <span>{r.query.from.label || t("res_start")}</span>
        </li>
        {r.legs.map((l, i) => {
          const walk = l.mode === "FOOT";
          const tm = transitMode(l.mode);
          const tr = walk ? null : r.transit.find((x) => x.board.name === l.from);
          return (
            <li
              key={i}
              className={`legs__leg legs__leg--${walk ? "walk" : "transit"}`}
              style={walk ? undefined : ({ "--leg-color": lineInfo(l.mode, l.line ?? tr?.line).bg } as React.CSSProperties)}
            >
              {walk ? (
                <span className="legs__icon">
                  <Pict id={r.query.wheelchair ? "p-wheelchair" : "p-walk"} size={20} />
                </span>
              ) : (
                <span className="legs__line">
                  <LineBadge mode={l.mode} line={l.line ?? tr?.line} />
                </span>
              )}
              <div className="legs__body">
                <p className="legs__what">
                  {walk ? t("res_walk", { mode: r.query.wheelchair ? t("m_FOOT_wheel") : t("m_FOOT"), m: n(l.distanceM ?? 0) }) : t("res_board", { line: l.line || tr?.line ? lineInfo(l.mode, l.line ?? tr?.line).label : t(tm.label), stop: place(l.from) })}
                </p>
                {!walk && <p className="legs__stop">{t("res_alight", { stop: place(l.to) })}</p>}
                {tr && r.query.wheelchair && (
                  <p className={`legs__st ${tr.board.accessible === false || tr.alight.accessible === false ? "is-ko" : "is-ok"}`}>
                    <Icon name={tr.board.accessible === false || tr.alight.accessible === false ? "alert" : "check"} size={16} />
                    {tr.board.accessible === false || tr.alight.accessible === false ? t("res_station_ko") : t("res_station_ok")}
                  </p>
                )}
              </div>
              <span className="legs__time">
                {l.estimated ? t("res_about", { time: l.start }) : l.start}
                <small>{l.durationS ? `${n(Math.round(l.durationS / 60))} min` : ""}</small>
              </span>
            </li>
          );
        })}
        <li className="legs__end">
          <Sign sign={END_SIGN} size={30} />
          <span>{r.query.to.label || t("res_arrival")}</span>
        </li>
      </ol>

      <h2 className="result__h2"><span className="hicon" aria-hidden="true"><Icon name="alert" /></span>{t("res_obstacles")}</h2>
      {obstacles.length === 0 ? (
        <p className="empty-ok">
          <Icon name="check" />
          {t("res_no_obstacles")}
        </p>
      ) : (
        <>
          <p className="result__note">
            <Icon name="eye" />
            {obstacles.length === 1 ? t("res_obs_unavoided_1") : t("res_obs_unavoided_n", { n: obstacles.length })}
          </p>
          <More items={obstacles} limit={8} render={(xs) => <ElementList items={xs} onFocus={onFocus} />} />
        </>
      )}
      {helpers.length > 0 && (
        <>
          <h2 className="result__h2"><span className="hicon" aria-hidden="true"><Icon name="check" /></span>{t("res_helpers")}</h2>
          <More items={helpers} limit={5} render={(xs) => <ElementList items={xs} onFocus={onFocus} />} />
        </>
      )}
      <p className="result__meta">
        <Icon name="info" size={16} />
        {t("res_requested")} {new Date(r.query.computedAt).toLocaleString(lang === "it" ? "it-IT" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}
      </p>
      {user && !exampleId && (
        <button type="button" className="btn btn--ghost" onClick={save}>
          <Icon name="places" />
          {t("res_save_place")}
        </button>
      )}
      {!user && !exampleId && (
        <p className="result__guest">
          <Icon name="places" size={18} />
          <span>
            {t("res_guest_save")} <Link to={`/login?next=${encodeURIComponent(here.pathname + here.search)}`}>{t("nav_login")}</Link>
          </span>
        </p>
      )}
    </>
  );
}

