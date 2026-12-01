import { Link, useLocation } from "react-router";
import { Icon, type IconName } from "./Icon";
import { useI18n } from "../i18n";
import { useSession } from "../app/state";

/**
 * Schede in basso su telefono (come le app di mappe): home, percorso, luoghi, profilo.
 * Su telefono non c'è la ricerca in alto: si cerca dalla tendina del percorso.
 * La scheda attiva si decide dal percorso della pagina (non dal link), così "Luoghi" e "Profilo"
 * non si accendono insieme sulla pagina di accesso.
 */
export function BottomTabs() {
  const { t } = useI18n();
  const { user } = useSession();
  const { pathname } = useLocation();
  const tabs: { to: string; icon: IconName; label: string; on: (p: string) => boolean }[] = [
    { to: user ? "/home" : "/", icon: "home", label: t("tab_explore"), on: (p) => p === "/" || p === "/home" },
    { to: "/plan", icon: "route", label: t("tab_route"), on: (p) => p === "/plan" || p === "/route" || p.startsWith("/example") },
    { to: user ? "/places" : "/login?next=/places", icon: "places", label: t("tab_places"), on: (p) => p === "/places" },
    {
      to: user ? "/profile" : "/login",
      icon: "user",
      label: user ? t("tab_me") : t("nav_login"),
      on: (p) => p === "/profile" || p === "/login" || p === "/signup" || p === "/welcome",
    },
  ];
  return (
    <nav className="tabs" aria-label={t("nav_main")}>
      {tabs.map((tab) => {
        const on = tab.on(pathname);
        return (
          <Link key={tab.label} to={tab.to} className={`tabs__tab${on ? " is-on" : ""}`} aria-current={on ? "page" : undefined}>
            <span className="tabs__icon">
              <Icon name={tab.icon} />
            </span>
            <span className="tabs__label">{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
