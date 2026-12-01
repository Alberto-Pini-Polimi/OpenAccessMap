import { Link } from "react-router";
import type { RecentRoute } from "../../api/client";
import { useI18n } from "../../i18n";
import { Icon } from "../../components/Icon";
import { Pict } from "../../components/Sign";
import { recentHref } from "../../lib/useRecent";
import { shortLabel } from "../../lib/points";

/** Ultimi percorsi della persona: un tocco li ricalcola con gli orari di adesso. */
export function RecentRoutes({ routes, onRemove, limit }: { routes: RecentRoute[]; onRemove: (id: number) => void; limit?: number }) {
  const { t, n } = useI18n();
  return (
    <ul className="recent">
      {routes.slice(0, limit).map((r) => (
        <li key={r.id} className="recent__item">
          <Link to={recentHref(r)} className="recent__link">
            <span className="recent__line" aria-hidden="true">
              <Pict id="p-start" size={16} />
              <i />
              <Pict id="p-arrive" size={16} />
            </span>
            <span className="recent__text">
              <span className="recent__to">{shortLabel(r.to.label) || t("res_arrival")}</span>
              <span className="recent__from">
                {t("recent_from", { from: shortLabel(r.from.label) || t("res_start") })}
              </span>
              <span className="recent__meta">
                <Pict id={r.wheelchair ? "p-wheelchair" : "p-walk"} size={14} />
                <Pict id={r.onFoot ? "p-walk" : "p-metro"} size={14} />
                {t("plan_speed_value", { v: n(r.speed) })}
              </span>
            </span>
            <Icon name="arrow" className="recent__go" />
          </Link>
          <button type="button" className="iconbtn recent__del" onClick={() => onRemove(r.id)} aria-label={t("recent_remove", { to: shortLabel(r.to.label) })}>
            <Icon name="close" size={18} />
          </button>
        </li>
      ))}
    </ul>
  );
}
