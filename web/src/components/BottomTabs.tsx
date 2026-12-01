import { NavLink } from "react-router";
import { Icon, type IconName } from "./Icon";
import { useI18n } from "../i18n";
import { useSession } from "../state";

/** Schede in basso su telefono (come le app di mappe): esplora, percorso, cerca, luoghi, tu. */
export function BottomTabs({ onSearch }: { onSearch: () => void }) {
  const { t } = useI18n();
  const { user } = useSession();
  const tabs: [string, IconName, string][] = [
    [user ? "/home" : "/", "home", t("tab_explore")],
    ["/plan", "route", t("tab_route")],
    [user ? "/places" : "/login?next=/places", "places", t("tab_places")],
    [user ? "/profile" : "/login", "user", t("tab_me")],
  ];
  return (
    <nav className="tabs" aria-label={t("nav_main")}>
      {tabs.slice(0, 2).map(([to, icon, label]) => (
        <NavLink key={to} to={to} end className="tabs__tab">
          <Icon name={icon} />
          <span>{label}</span>
        </NavLink>
      ))}
      <button type="button" className="tabs__tab tabs__tab--search" onClick={onSearch}>
        <Icon name="search" />
        <span>{t("bar_search")}</span>
      </button>
      {tabs.slice(2).map(([to, icon, label]) => (
        <NavLink key={to} to={to} className="tabs__tab">
          <Icon name={icon} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
