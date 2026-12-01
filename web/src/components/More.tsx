import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { useI18n } from "../i18n";

/** Mostra i primi `limit` elementi e un pulsante per vedere gli altri: niente elenchi infiniti. */
export function More<T>({ items, limit, render }: { items: T[]; limit: number; render: (shown: T[]) => ReactNode }) {
  const { t } = useI18n();
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, limit);
  return (
    <>
      {render(shown)}
      {items.length > limit && (
        <button type="button" className="btn btn--ghost btn--sm more" onClick={() => setAll((a) => !a)} aria-expanded={all}>
          <Icon name={all ? "minus" : "plus"} size={18} />
          {all ? t("show_less") : t("show_all", { n: items.length })}
        </button>
      )}
    </>
  );
}
