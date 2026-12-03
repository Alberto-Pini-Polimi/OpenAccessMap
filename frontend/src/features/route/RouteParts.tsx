import { useI18n } from "../../i18n";
import type { RouteElement } from "../../api/client";
import { Icon } from "../../components/Icon";
import { Sign } from "../../components/Sign";
import { streetViewUrl } from "../../lib/points";
import { signFor } from "../signs/registry";
import { elementText } from "./elementText";

/** Elenco di ostacoli o aiuti: clic = mostra sulla mappa; occhio = Street View. */
export function ElementList({ items, onFocus }: { items: RouteElement[]; onFocus: (e: RouteElement) => void }) {
  const { t } = useI18n();
  return (
    <ul className="elist">
      {items.map((e) => {
        const tx = elementText(e, t);
        return (
        <li key={e.id} className="elist__item">
          <button type="button" className="elist__btn" onClick={() => onFocus(e)}>
            <Sign sign={signFor(e.kind, e.name)} size={32} />
            <span>
              <span className="elist__name">{tx.name}</span>
              {tx.description && <span className="elist__desc">{tx.description}</span>}
            </span>
            <Icon name="locate" size={20} />
          </button>
          <a className="elist__sv" href={streetViewUrl(e.lat, e.lon)} target="_blank" rel="noopener noreferrer" aria-label={`${t("res_streetview")}: ${tx.name}`}>
            <Icon name="eye" size={20} />
          </a>
        </li>
        );
      })}
    </ul>
  );
}

export function ElementCard({ el, onClose, inNav = false }: { el: RouteElement; onClose: () => void; inNav?: boolean }) {
  const { t } = useI18n();
  const sign = signFor(el.kind, el.name);
  const tx = elementText(el, t);
  return (
    <div className={`mapcard${inNav ? " mapcard--nav" : ""}`} role="dialog" aria-label={tx.name}>
      <header className="mapcard__bar">
        <Sign sign={sign} size={28} />
        <span className="mapcard__kind">{t(sign.kindLabel)}</span>
        <button type="button" className="iconbtn" onClick={onClose} aria-label={t("close_dialog")}>
          <Icon name="close" />
        </button>
      </header>
      <div className="mapcard__body">
        <h3>{tx.name}</h3>
        {tx.description && <p>{tx.description}</p>}
        <a className="btn btn--ink btn--sm" href={streetViewUrl(el.lat, el.lon)} target="_blank" rel="noopener noreferrer">
          <Icon name="eye" size={18} />
          {t("res_streetview")}
          <Icon name="external" size={16} />
        </a>
      </div>
    </div>
  );
}
