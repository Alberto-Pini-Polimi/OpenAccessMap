import { Link } from "react-router";
import { useI18n } from "../i18n";
import { useSession } from "../app/state";
import { Icon } from "./Icon";
import { Pict } from "./Sign";

/** I sei percorsi d'esempio (senza account): celle a filo con i loro parametri come tag. */
export function ExampleCards({ limit }: { limit?: number }) {
  const { t, n } = useI18n();
  const { stats } = useSession();
  const list = (stats?.examples ?? []).slice(0, limit);
  return (
    <ul className="examples">
      {list.map((e) => (
        <li key={e.id} className="example">
          <Link to={`/example/${e.id}`} className="example__link">
            <span className="example__route" aria-hidden="true">
              <Pict id="p-start" size={18} />
              <i />
              <Pict id="p-arrive" size={18} />
            </span>
            <h3 className="example__h">{t(`${e.key}_t`)}</h3>
            <p className="example__p">{t(`${e.key}_d`)}</p>
            <span className="example__tags">
              <span className="tag">
                <Pict id="p-wheelchair" size={16} />
                {t("mode_wheel")}
              </span>
              <span className="tag">
                <Pict id={e.transit ? "p-metro" : "p-walk"} size={16} />
                {e.transit ? t("mode_transit") : t("mode_nontransit")}
              </span>
              <span className="tag">
                <Icon name="speed" size={16} />
                {t("plan_speed_value", { v: n(e.speed) })}
              </span>
            </span>
            <span className="example__go">
              {t("ex_open")}
              <Icon name="arrow" size={20} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
