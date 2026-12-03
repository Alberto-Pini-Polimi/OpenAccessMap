import { useI18n, type TFn } from "../i18n";
import type { Stats } from "../api/client";
import { useSession } from "../app/state";
import { Icon, type IconName } from "../components/Icon";
import { Pict } from "../components/Sign";
import type { Pictogram } from "../features/signs/registry";
import { MapBand } from "../components/MapBand";

type Page = "how" | "a11y" | "privacy";

export default function Info({ page }: { page: Page }) {
  if (page === "how") return <How />;
  return <Doc page={page} />;
}

/** "Si aggiorna da solo. OpenStreetMap: 3 dic · ascensori: 09:24 · orari fino al 4 gen". */
function freshness(stats: Stats | null, t: TFn, lang: string): string | null {
  const d = stats?.data;
  if (!d) return null;
  const loc = lang === "it" ? "it-IT" : "en-GB";
  const day = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: "numeric", month: "short" });
  const time = (iso: string) => {
    const v = new Date(iso);
    return v.toDateString() === new Date().toDateString()
      ? v.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" })
      : day(iso);
  };
  const parts = [
    d.osm?.updatedAt && t("data_osm", { d: day(d.osm.updatedAt) }),
    d.lifts?.updatedAt && t("data_lifts", { d: time(d.lifts.updatedAt) }),
    d.gtfs?.meta?.coverageEnd && t("data_gtfs", { d: day(d.gtfs.meta.coverageEnd) }),
  ].filter(Boolean);
  if (!parts.length) return null;
  const list = parts.join(" · ");
  return t("data_note", { list: list.charAt(0).toUpperCase() + list.slice(1) });
}

function How() {
  const { t, n, lang } = useI18n();
  const { stats } = useSession();
  const fresh = freshness(stats, t, lang);
  const steps: { p: Pictogram; h: string; d: string }[] = [
    { p: "p-metro", h: t("how_s1_h"), d: t("how_s1_p") },
    { p: "p-elevator", h: t("how_s2_h"), d: t("how_s2_p") },
    { p: "p-wheelchair", h: t("how_s3_h"), d: t("how_s3_p") },
    { p: "p-curb", h: t("how_s4_h"), d: t("how_s4_p") },
  ];
  return (
    <article className="doc doc--how">
      <header className="doc__head">
        <h1 className="doc__title"><span className="hicon" aria-hidden="true"><Icon name="book" /></span>{t("how_page_h1")}</h1>
        <p className="doc__lead">{t("how_page_p")}</p>
      </header>
      <ol className="howline howline--four">
        {steps.map((s) => (
          <li key={s.h} className="howline__step">
            <span className="howline__node">
              <Pict id={s.p} size={28} />
            </span>
            <h2 className="howline__h">{s.h}</h2>
            <p className="howline__p">{s.d}</p>
          </li>
        ))}
      </ol>
      {stats && (
        <dl className="facts">
          {(
            [
              [n(stats.osm.points), t("col_points")],
              [n(stats.osm.barriers), t("col_barriers")],
              [n(stats.stations.total), t("col_stations")],
            ] as const
          ).map(([v, l]) => (
            <div key={l} className="facts__row">
              <dt>{l}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {fresh && <p className="facts__note">{fresh}</p>}
    </article>
  );
}

const DOCS: Record<Exclude<Page, "how">, Record<"en" | "it", { h: string; icon: IconName; items: string[] }[]>> = {
  a11y: {
    en: [
      { h: "What we did", icon: "check", items: [
        "Aims for level AA of WCAG 2.2. Text contrast of at least 4.5:1; Atkinson Hyperlegible Next, a typeface designed for low vision.",
        "Every function works from the keyboard, with a visible focus. Ctrl K opens the search from any page.",
        "Buttons and fields are at least 44 px tall.",
        "Signs differ by more than colour: obstacles are a white panel with a red border and a picture of the problem, help is a round sign, services a square one, and each has its name written.",
        "When the system asks for less motion, the cover shows a still map and the story as a list.",
      ] },
      { h: "Known limits", icon: "alert", items: [
        "The 3D map is a picture for screen readers. Everything it shows is also written in the list of legs and obstacles next to it.",
        "Stop names come from the public transport data as they are.",
      ] },
      { h: "Reports", icon: "info", items: ["If you find an accessibility problem, open an issue in the project repository."] },
    ],
    it: [
      { h: "Cosa abbiamo fatto", icon: "check", items: [
        "Punta al livello AA delle WCAG 2.2. Testi con contrasto di almeno 4,5:1; carattere Atkinson Hyperlegible Next, pensato per chi vede poco.",
        "Tutte le funzioni si usano da tastiera, con il focus sempre visibile. Ctrl K apre la ricerca da ogni pagina.",
        "Pulsanti e campi alti almeno 44 px.",
        "I cartelli non si distinguono solo per colore: gli ostacoli sono un pannello bianco con bordo rosso e il disegno del problema, gli aiuti un cartello rotondo, i servizi uno quadrato, e ognuno ha il nome scritto.",
        "Se il sistema chiede meno movimento, la copertina mostra la mappa ferma e la storia come elenco.",
      ] },
      { h: "Limiti noti", icon: "alert", items: [
        "Per i lettori di schermo la mappa 3D è un'immagine. Tutto ciò che mostra è scritto anche nell'elenco dei tratti e degli ostacoli accanto.",
        "I nomi delle fermate arrivano dai dati del trasporto pubblico così come sono.",
      ] },
      { h: "Segnalazioni", icon: "info", items: ["Se trovi un problema di accessibilità apri una segnalazione nel repository del progetto."] },
    ],
  },
  privacy: {
    en: [
      { h: "What we store", icon: "key", items: [
        "Username, email and password (stored only as a bcrypt hash).",
        "The optional text about your mobility needs and your default settings.",
        "The places you save, with name and coordinates.",
        "We do not store your route history. The site uses one session cookie to keep you logged in; your language choice stays in your browser. No analytics, no tracking.",
      ] },
      { h: "External services", icon: "external", items: [
        "The addresses you search are sent to Nominatim (OpenStreetMap) to find their coordinates.",
        "Start and arrival coordinates are sent to openrouteservice to calculate the walking legs.",
        "Map tiles and fonts load from OpenFreeMap, which sees your IP address.",
      ] },
      { h: "Deleting your data", icon: "trash", items: ["From your profile you can delete the account: all saved places are deleted with it."] },
    ],
    it: [
      { h: "Cosa salviamo", icon: "key", items: [
        "Nome utente, email e password (salvata solo come hash bcrypt).",
        "Il testo facoltativo sulle tue esigenze di mobilità e le impostazioni predefinite.",
        "I luoghi che salvi, con nome e coordinate.",
        "Non salviamo la cronologia dei percorsi. Il sito usa un solo cookie di sessione per tenerti connesso; la lingua scelta resta nel tuo browser. Nessuna statistica, nessun tracciamento.",
      ] },
      { h: "Servizi esterni", icon: "external", items: [
        "Gli indirizzi che cerchi vengono inviati a Nominatim (OpenStreetMap) per trovarne le coordinate.",
        "Le coordinate di partenza e arrivo vengono inviate a openrouteservice per calcolare i tratti a piedi.",
        "Le tile della mappa e i caratteri arrivano da OpenFreeMap, che vede il tuo indirizzo IP.",
      ] },
      { h: "Cancellare i dati", icon: "trash", items: ["Dal profilo puoi eliminare l'account: vengono cancellati anche tutti i luoghi salvati."] },
    ],
  },
};

function Doc({ page }: { page: Exclude<Page, "how"> }) {
  const { t, lang } = useI18n();
  return (
    <article className="doc">
      <header className="doc__head">
        <h1 className="doc__title"><span className="hicon" aria-hidden="true"><Icon name={page === "a11y" ? "shield" : "lock"} /></span>{t(page === "a11y" ? "a11y_h1" : "privacy_h1")}</h1>
      </header>
      <div className="doc__grid">
        {DOCS[page][lang].map((s) => (
          <section key={s.h} className="doc__cell">
            <h2 className="doc__h">
              <Icon name={s.icon} />
              {s.h}
            </h2>
            <ul className="doc__list">
              {s.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <MapBand center={page === "a11y" ? [9.1795, 45.4705] : [9.2046, 45.4848]} />
    </article>
  );
}
