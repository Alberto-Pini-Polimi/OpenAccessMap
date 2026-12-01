import { useState } from "react";
import { Link } from "react-router";
import { useI18n } from "../../i18n";
import { useSession } from "../../app/state";
import { Icon } from "../../components/Icon";
import { Sign, Pict } from "../../components/Sign";
import { Dialog } from "../../components/Dialog";
import { signFor, type Pictogram } from "../signs/registry";

/** Collage dei numeri veri del progetto (celle a filo, segnali, tag). */
export function Collage({ closed }: { closed: number }) {
  const { t, n } = useI18n();
  const { stats } = useSession();
  const [open, setOpen] = useState(false);
  const o = stats?.osm;
  return (
    <section className="sect sect--collage" aria-labelledby="col-h">
      <div className="sect__head">
        <h2 id="col-h" className="sect__title">
          <span className="hicon" aria-hidden="true"><Icon name="pin" /></span>
          {t("col_h2")}
        </h2>
        <p className="sect__lead">{t("data_note")}</p>
      </div>
      <div className="collage">
        <figure className="cell cell--barriers">
          <span className="cell__row">
            <Sign sign={signFor("obstacle", "")} size={64} />
            <strong className="cell__num">{o ? n(o.barriers) : "…"}</strong>
          </span>
          <figcaption className="cell__cap">{o ? t("data_barriers", { motor: o.motor, visual: o.visual }) : ""}</figcaption>
          <span className="tag tag--red">{t("tag_osm")}</span>
        </figure>
        <figure className="cell cell--kerbs">
          <span className="cell__row">
            <Sign sign={signFor("obstacle", "Bordo Marciapiede")} size={52} />
            <strong className="cell__num">{o ? n(o.kerbs) : "…"}</strong>
          </span>
          <figcaption className="cell__cap">{t("col_kerbs")}</figcaption>
        </figure>
        <figure className="cell cell--lifts">
          <span className="cell__row">
            <Sign sign={signFor("facilitator", "Ascensore")} size={52} />
            <strong className="cell__num">{o ? n(o.lifts) : "…"}</strong>
          </span>
          <figcaption className="cell__cap">{t("col_lifts")}</figcaption>
        </figure>
        <figure className="cell cell--stations">
          <span className="cell__row">
            <Sign sign={{ container: "c-transit", pictogram: "p-metro", priority: 3, kindLabel: "" }} size={52} />
            <strong className="cell__num">{stats ? n(stats.stations.total) : "…"}</strong>
          </span>
          <figcaption className="cell__cap">{t("col_stations")}</figcaption>
          <span className="tag tag--yellow">
            <Icon name="clock" size={16} />
            {t("tag_live")}
          </span>
        </figure>
        <figure className="cell cell--closed">
          <strong className="cell__num">{stats ? n(closed) : "…"}</strong>
          <figcaption className="cell__cap">{t("col_closed")}</figcaption>
          <button type="button" className="btn btn--ink btn--sm" onClick={() => setOpen(true)} disabled={!closed}>
            <Icon name="station" size={18} />
            {t("see_all_stations")}
          </button>
        </figure>
        <figure className="cell cell--crossings">
          <span className="cell__row">
            <Sign sign={signFor("facilitator", "Attraversamento")} size={52} />
            <strong className="cell__num">{o ? n(o.crossings) : "…"}</strong>
          </span>
          <figcaption className="cell__cap">{t("col_crossings")}</figcaption>
        </figure>
        <figure className="cell cell--points">
          <strong className="cell__num">{o ? n(o.points) : "…"}</strong>
          <figcaption className="cell__cap">{t("col_points")}</figcaption>
          <span className="cell__dots" aria-hidden="true" />
        </figure>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("stations_dialog_h")} icon="station">
        <p className="dialog__lead">{t("st_p", { n: closed, total: stats?.stations.total ?? 0 })}</p>
        <ul className="stations">
          {stats?.stations.closed.map((s) => (
            <li key={s}>
              <Pict id="p-metro" size={18} />
              {s}
            </li>
          ))}
        </ul>
      </Dialog>
    </section>
  );
}

export function HowLine() {
  const { t } = useI18n();
  const steps: { icon: Pictogram; h: string; p: string }[] = [
    { icon: "p-start", h: t("how_1_h"), p: t("how_1_p") },
    { icon: "p-wheelchair", h: t("how_2_h"), p: t("how_2_p") },
    { icon: "p-arrive", h: t("how_3_h"), p: t("how_3_p") },
  ];
  return (
    <section className="sect sect--how" aria-labelledby="how-h">
      <div className="sect__head">
        <h2 id="how-h" className="sect__title">
          <span className="hicon" aria-hidden="true"><Icon name="book" /></span>
          {t("how_h2")}
        </h2>
        <Link to="/how-it-works" className="btn btn--ghost">
          <Icon name="book" />
          {t("how_link")}
        </Link>
      </div>
      <ol className="howline">
        {steps.map((s) => (
          <li key={s.h} className="howline__step">
            <span className="howline__node">
              <Pict id={s.icon} size={28} />
            </span>
            <h3 className="howline__h">{s.h}</h3>
            <p className="howline__p">{s.p}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
