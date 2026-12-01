import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Dialog } from "./Dialog";
import { Icon, type IconName } from "./Icon";
import { useI18n } from "../i18n";
import { useSession } from "../app/state";
import { useGeocode } from "../lib/useGeocode";
import { encodePoint, shortLabel } from "../lib/points";
import type { GeoPoint } from "../api/client";

interface Item {
  id: string;
  group: "places" | "examples" | "pages" | "addresses";
  icon: IconName;
  title: string;
  detail?: string;
  point?: GeoPoint;
  href?: string;
}

/** Ricerca unica (Ctrl K): indirizzi a Milano, luoghi salvati, percorsi d'esempio, pagine. */
export function CommandSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const { user, places, stats } = useSession();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const geo = useGeocode(open ? q : "", lang);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      // Con mouse e tastiera si scrive subito; su telefono la tastiera si apre solo toccando il campo.
      if (!window.matchMedia("(pointer: coarse)").matches) window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const needle = q.trim().toLowerCase();
    const match = (s: string) => !needle || s.toLowerCase().includes(needle);
    const out: Item[] = [];
    for (const p of places)
      if (match(p.label)) out.push({ id: `p${p.id}`, group: "places", icon: "places", title: p.label, point: { lat: p.lat, lon: p.lon, label: p.label } });
    for (const e of stats?.examples ?? []) {
      const title = t(`${e.key}_t`);
      if (match(title)) out.push({ id: `e${e.id}`, group: "examples", icon: "route", title, detail: t(`${e.key}_d`), href: `/example/${e.id}` });
    }
    const pages: [string, IconName, string][] = [
      [t("bar_plan"), "route", "/plan"],
      [t("how_page_h1"), "book", "/how-it-works"],
      [t("a11y_h1"), "shield", "/accessibility"],
      ...(user ? ([[t("prof_h1"), "user", "/profile"], [t("places_h1"), "places", "/places"]] as [string, IconName, string][]) : []),
    ];
    for (const [title, icon, href] of pages) if (needle && match(title)) out.push({ id: href, group: "pages", icon, title, href });
    for (const [i, r] of geo.results.entries())
      out.push({ id: `a${i}`, group: "addresses", icon: "pin", title: shortLabel(r.label), detail: r.label, point: { ...r, label: shortLabel(r.label) } });
    // al massimo 6 per gruppo, così l'elenco non scorre all'infinito
    const per: Record<string, number> = {};
    return out.filter((i) => (per[i.group] = (per[i.group] ?? 0) + 1) <= 6);
  }, [q, places, stats, geo.results, user, t]);

  useEffect(() => setActive((a) => Math.min(a, Math.max(items.length - 1, 0))), [items.length]);

  const go = (item: Item, role: "to" | "from" = "to") => {
    onClose();
    if (item.href) nav(item.href);
    else if (item.point) nav(`/plan?${role}=${encodeURIComponent(encodePoint(item.point))}`);
  };

  const groups: Item["group"][] = ["places", "examples", "pages", "addresses"];
  const groupTitle = { places: t("pal_places"), examples: t("pal_examples"), pages: t("pal_pages"), addresses: t("pal_addresses") };

  return (
    <Dialog open={open} onClose={onClose} title={t("bar_search")} icon="search" size="lg">
      <div className="palette">
        <label className="palette__field">
          <Icon name="search" />
          <span className="sr-only">{t("pal_ph")}</span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            placeholder={t("pal_ph")}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items[active] ? `${listId}-${items[active].id}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && items[active]) {
                e.preventDefault();
                go(items[active], e.shiftKey ? "from" : "to");
              }
            }}
          />
          {geo.status === "loading" && <span className="spinner" aria-hidden="true" />}
        </label>
        <div id={listId} role="listbox" aria-label={t("bar_search")} className="palette__list">
          {groups.map((g) => {
            const rows = items.filter((i) => i.group === g).slice(0, 6);
            if (!rows.length) return null;
            return (
              <div key={g} role="group" aria-label={groupTitle[g]} className="palette__group">
                <div className="palette__gtitle" aria-hidden="true">
                  {groupTitle[g]}
                </div>
                {rows.map((item) => {
                  const i = items.indexOf(item);
                  return (
                    <div
                      key={item.id}
                      id={`${listId}-${item.id}`}
                      role="option"
                      aria-selected={i === active}
                      className={`palette__row${i === active ? " is-active" : ""}`}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(item)}
                    >
                      <span className="palette__icon">
                        <Icon name={item.icon} />
                      </span>
                      <span className="palette__text">
                        <span className="palette__title">{item.title}</span>
                        {item.detail && <span className="palette__detail">{item.detail}</span>}
                      </span>
                      {item.point && (
                        <span className="palette__acts">
                          <button
                            type="button"
                            className="chip"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.stopPropagation();
                              go(item, "from");
                            }}
                          >
                            <Icon name="locate" size={16} />
                            {t("pal_from")}
                          </button>
                          <button
                            type="button"
                            className="chip chip--solid"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.stopPropagation();
                              go(item, "to");
                            }}
                          >
                            <Icon name="arrow" size={16} />
                            {t("pal_to")}
                          </button>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div role="status" className="palette__status">
          {q.trim().length < 3 && <p className="palette__note">{t("pal_empty")}</p>}
          {geo.status === "done" && !geo.results.length && <p className="palette__note">{t("geo_none")}</p>}
          {geo.status === "error" && <p className="palette__note palette__note--err">{t("geo_error")}</p>}
        </div>
        <p className="palette__hint">
          <Icon name="info" size={16} /> {t("pal_hint")}. {t("pal_from_key")}.
        </p>
      </div>
    </Dialog>
  );
}
