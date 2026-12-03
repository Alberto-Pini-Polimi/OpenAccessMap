import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router";
import { Icon, type IconName } from "./Icon";
import { Lockup, Mark } from "./Brand";
import { CommandSearch } from "./CommandSearch";
import { BottomTabs } from "./BottomTabs";
import { useI18n } from "../i18n";
import { useSession, useToast } from "../app/state";
import { api } from "../api/client";

/** La finestra del sito: margine a tratteggio, filo d'asfalto, barra di celle con icone. */
export function Frame({ children, footer = true }: { children: ReactNode; footer?: boolean }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="frame-edge" aria-hidden="true">
        <i className="frame-edge__t" />
        <i className="frame-edge__r" />
        <i className="frame-edge__b" />
        <i className="frame-edge__l" />
        <i className="frame-edge__line" />
      </div>
      <div className="window">
        <TopBar onSearch={() => setSearchOpen(true)} />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        {footer && <Footer />}
      </div>
      <BottomTabs />
      <CommandSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}

function TopBar({ onSearch }: { onSearch: () => void }) {
  const { t, lang, setLang } = useI18n();
  const { user } = useSession();
  return (
    <header className="bar">
      <Link to={user ? "/home" : "/"} className="bar__cell bar__brand" aria-label={t("bar_home")}>
        <span className="bar__lockup">
          <Lockup height={26} short />
        </span>
        <span className="bar__mark">
          <Mark size={30} />
        </span>
      </Link>
      <button type="button" className="bar__cell bar__search" onClick={onSearch} aria-label={t("bar_search_hint")}>
        <Icon name="search" />
        <span className="bar__search-text bar__search-text--long">{t("pal_ph")}</span>
        <span className="bar__search-text bar__search-text--short">{t("bar_search_short")}</span>
        <kbd className="bar__kbd">Ctrl K</kbd>
      </button>
      <nav className="bar__nav" aria-label={t("nav_main")}>
        <NavLink to="/plan" className="bar__cell bar__link">
          <Icon name="route" />
          <span className="bar__label">{t("nav_plan")}</span>
        </NavLink>
        {user && (
          <NavLink to="/places" className="bar__cell bar__link">
            <Icon name="places" />
            <span className="bar__label">{t("nav_places")}</span>
          </NavLink>
        )}
        <NavLink to="/how-it-works" className="bar__cell bar__link bar__link--wide">
          <Icon name="book" />
          <span className="bar__label">{t("nav_how")}</span>
        </NavLink>
      </nav>
      <button type="button" className="bar__cell bar__lang" onClick={() => setLang(lang === "en" ? "it" : "en")} aria-label={t("bar_lang")}>
        <Icon name="globe" />
        <span className="bar__lang-code" aria-hidden="true">{lang === "en" ? "IT" : "EN"}</span>
      </button>
      <AccountCell />
    </header>
  );
}

function AccountCell() {
  const { t } = useI18n();
  const { user, setUser } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!user)
    return (
      <Link to="/login" className="bar__cell bar__account bar__account--in">
        <Icon name="login" />
        <span className="bar__label">{t("nav_login")}</span>
      </Link>
    );

  return (
    <div className="bar__cell bar__account" ref={ref}>
      <button type="button" className="bar__account-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <span className="avatar" aria-hidden="true">
          {user.username.slice(0, 1).toUpperCase()}
        </span>
        <span className="bar__label">{user.username}</span>
        <Icon name="down" size={18} />
      </button>
      {open && (
        <div className="menu" role="menu">
          {(
            [
              ["/home", "home", t("nav_home")],
              ["/plan", "route", t("nav_plan")],
              ["/places", "places", t("nav_places")],
              ["/profile", "user", t("nav_profile")],
            ] as const
          ).map(([to, icon, label]) => (
            <Link key={to} to={to} role="menuitem" className="menu__item" onClick={() => setOpen(false)}>
              <Icon name={icon} />
              {label}
            </Link>
          ))}
          <button
            type="button"
            role="menuitem"
            className="menu__item menu__item--danger"
            onClick={async () => {
              setOpen(false);
              await api.logout().catch(() => null);
              setUser(null);
              toast(t("logout_done"), "info");
              nav("/");
            }}
          >
            <Icon name="logout" />
            {t("nav_logout")}
          </button>
        </div>
      )}
    </div>
  );
}

function Footer() {
  const { t } = useI18n();
  const links: [string, IconName, string, boolean][] = [
    ["/how-it-works", "book", t("nav_how"), false],
    ["/accessibility", "shield", t("nav_a11y"), false],
    ["/privacy", "lock", t("nav_privacy"), false],
    ["https://github.com/mchartt/OpenAccessMap", "external", t("footer_code"), true],
  ];
  return (
    <footer className="foot">
      <nav className="foot__links" aria-label={t("footer_nav")}>
        {links.map(([to, icon, label, ext]) =>
          ext ? (
            <a key={to} className="foot__link" href={to} rel="noopener" title={label}>
              <Icon name={icon} size={18} />
              <span className="foot__label">{label}</span>
            </a>
          ) : (
            <Link key={to} className="foot__link" to={to} title={label}>
              <Icon name={icon} size={18} />
              <span className="foot__label">{label}</span>
            </Link>
          ),
        )}
      </nav>
      <div className="foot__meta">
        <Mark size={18} />
        <p className="foot__long">
          {t("footer_osm")} {t("footer_engines")}
        </p>
        <a className="foot__short" href="https://www.openstreetmap.org/copyright" rel="noopener" title={t("footer_osm")}>
          © OpenStreetMap
        </a>
      </div>
    </footer>
  );
}
