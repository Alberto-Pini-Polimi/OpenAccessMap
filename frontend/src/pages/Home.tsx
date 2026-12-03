import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useI18n } from "../i18n";
import { useSession } from "../app/state";
import type { GeoPoint } from "../api/client";
import { PlaceField } from "../components/Form";
import { Icon } from "../components/Icon";
import { Pict, Sign } from "../components/Sign";
import { ExampleCards } from "../components/ExampleCards";
import { More } from "../components/More";
import { MapView } from "../features/map/MapView";
import { END_SIGN } from "../features/signs/registry";
import { encodePoint } from "../lib/points";
import { useRecent } from "../lib/useRecent";
import { RecentRoutes } from "../features/route/RecentRoutes";

export default function Home() {
  const { t, n } = useI18n();
  const { user, places, stats } = useSession();
  const nav = useNavigate();
  const [to, setTo] = useState<GeoPoint | null>(null);
  const recent = useRecent();
  if (!user) return null;
  const closed = stats?.stations.closed ?? [];
  const go = (role: "from" | "to", p: GeoPoint) => nav(`/plan?${role}=${encodeURIComponent(encodePoint(p))}`);

  return (
    <div className="home">
      <section className="home__hero">
        <MapView camera={{ center: [9.1895, 45.4645], zoom: 15.2, pitch: 60, bearing: 20 }} interactive={false} label="" className="home__map" fallback={<div />} />
        <div className="home__ask">
          <h1 className="home__title">{t("home_greet", { name: user.username })}</h1>
          <p className="home__sub">{t("home_sub")}</p>
          <form
            className="home__where"
            onSubmit={(e) => {
              e.preventDefault();
              if (to) go("to", to);
            }}
          >
            <PlaceField label={t("home_where")} placeholder={t("plan_to_ph")} value={to} onChange={(p) => (p ? go("to", p) : setTo(null))} places={places} icon={<Sign sign={END_SIGN} size={30} />} />
          </form>
        </div>
      </section>

      {recent.routes.length > 0 && (
        <section className="hcell home__recent" aria-labelledby="hr">
          <header className="hcell__head">
            <h2 id="hr" className="hcell__title">
              <Icon name="clock" />
              {t("recent_h")}
            </h2>
          </header>
          <RecentRoutes routes={recent.routes} onRemove={recent.remove} limit={4} />
        </section>
      )}

      <div className="home__grid">
        <section className="hcell hcell--places" aria-labelledby="hp">
          <header className="hcell__head">
            <h2 id="hp" className="hcell__title">
              <Icon name="places" />
              {t("home_saved")}
            </h2>
            <Link to="/places" className="btn btn--ghost btn--sm">
              <Icon name="edit" size={18} />
              {t("home_manage")}
            </Link>
          </header>
          {places.length === 0 ? (
            <div className="hcell__empty">
              <p>{t("home_no_saved")}</p>
              <Link to="/places" className="btn btn--primary btn--sm">
                <Icon name="plus" size={18} />
                {t("home_first_place")}
              </Link>
            </div>
          ) : (
            <More items={places} limit={6} render={(xs) => (
            <ul className="saved">
              {xs.map((p) => (
                <li key={p.id} className="saved__item">
                  <span className="saved__pin">
                    <Icon name="pin" />
                  </span>
                  <span className="saved__name">{p.label}</span>
                  <button type="button" className="chip" onClick={() => go("from", p)}>
                    <Icon name="locate" size={16} />
                    {t("home_go_from")}
                  </button>
                  <button type="button" className="chip chip--solid" onClick={() => go("to", p)}>
                    <Icon name="arrow" size={16} />
                    {t("home_go_to")}
                  </button>
                </li>
              ))}
            </ul>
            )} />
          )}
        </section>

        <section className="hcell hcell--prefs" aria-labelledby="hm">
          <header className="hcell__head">
            <h2 id="hm" className="hcell__title">
              <Icon name="speed" />
              {t("home_prefs")}
            </h2>
            <Link to="/profile" className="btn btn--ghost btn--sm">
              <Icon name="edit" size={18} />
              {t("home_edit")}
            </Link>
          </header>
          <ul className="prefs">
            <li>
              <Pict id={user.prefs.wheelchair ? "p-wheelchair" : "p-walk"} size={28} />
              {user.prefs.wheelchair ? t("mode_wheel") : t("m_FOOT")}
            </li>
            <li>
              <Pict id={user.prefs.onFoot ? "p-walk" : "p-metro"} size={28} />
              {user.prefs.onFoot ? t("mode_nontransit") : t("mode_transit")}
            </li>
            <li className="prefs__speed">
              <strong>{n(user.prefs.speed)}</strong> km/h
            </li>
          </ul>
        </section>

        <section className="hcell hcell--stations" aria-labelledby="hs">
          <header className="hcell__head">
            <h2 id="hs" className="hcell__title">
              <Icon name="station" />
              {t("home_stations")}
            </h2>
            <span className="tag tag--yellow">
              <Icon name="clock" size={16} />
              {t("tag_live")}
            </span>
          </header>
          {closed.length ? (
            <More items={closed} limit={10} render={(xs) => (
            <ul className="stations stations--compact">
              {xs.map((s) => (
                <li key={s}>
                  <Pict id="p-metro" size={18} />
                  {s}
                </li>
              ))}
            </ul>
            )} />
          ) : (
            <p className="hcell__empty">{t("st_empty")}</p>
          )}
        </section>
      </div>

      {recent.ready && !recent.routes.length && (
        <section className="sect sect--examples" aria-labelledby="he">
          <div className="sect__head">
            <h2 id="he" className="sect__title">
              <span className="hicon" aria-hidden="true"><Icon name="route" /></span>
              {t("home_examples")}
            </h2>
          </div>
          <ExampleCards limit={3} />
        </section>
      )}
    </div>
  );
}
