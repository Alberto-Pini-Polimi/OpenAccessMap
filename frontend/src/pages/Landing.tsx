import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { StoryMap } from "../features/landing/StoryMap";
import { CHAPTER_COUNT, chapterAt, type StoryData } from "../features/landing/story";
import { useI18n } from "../i18n";
import { useSession } from "../app/state";
import { Icon } from "../components/Icon";
import { Sign, Pict } from "../components/Sign";
import { signFor, START_SIGN } from "../features/signs/registry";
import type { Pictogram } from "../features/signs/registry";
import { ExampleCards } from "../components/ExampleCards";
import { Collage, HowLine } from "../features/landing/Sections";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Landing() {
  const { t } = useI18n();
  const { stats } = useSession();
  const [data, setData] = useState<StoryData | null>(null);
  const [chapter, setChapter] = useState(0);
  const [still] = useState(reduced);
  const progress = useRef(0);
  const story = useRef<HTMLElement>(null);

  useEffect(() => {
    fetch("/data/story.json")
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData(null));
  }, []);

  // Scroll morbido (Lenis) + ScrollTrigger: il progresso della storia segue lo scroll nativo.
  useEffect(() => {
    if (still || !story.current) return;
    let alive = true;
    let cleanup = () => {};
    (async () => {
      const [{ gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger"), import("lenis")]);
      if (!alive || !story.current) return;
      gsap.registerPlugin(ScrollTrigger);
      // Ctrl+rotella e pizzico restano al browser: lo zoom della pagina non si blocca mai.
      const lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.9, virtualScroll: (d) => !(d.event as WheelEvent).ctrlKey });
      lenis.on("scroll", ScrollTrigger.update);
      const raf = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);
      const st = ScrollTrigger.create({
        trigger: story.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          progress.current = self.progress;
          const c = chapterAt(self.progress);
          setChapter((old) => (old === c ? old : c));
        },
      });
      cleanup = () => {
        st.kill();
        gsap.ticker.remove(raf);
        lenis.destroy();
      };
    })();
    return () => {
      alive = false;
      cleanup();
    };
  }, [still, data]);

  const s = data?.stats;
  const closed = stats?.stations.closed.length ?? 0;
  const chapters: { h: string; p: string; sign?: Pictogram | "obstacle" }[] = [
    { h: "", p: "" },
    { h: t("ch1_h"), p: t("ch1_p"), sign: "p-start" },
    { h: t("ch2_h"), p: s ? t("ch2_p", { m: s.usualM }) : "", sign: "p-walk" },
    { h: s ? t("ch3_h", { k: s.usualKerbs }) : "", p: s ? t("ch3_p", { k: s.usualKerbs }) : "", sign: "obstacle" },
    { h: t("ch4_h"), p: t("ch4_p", { n: stats?.stations.total ?? 126 }), sign: "p-metro" },
    { h: t("ch5_h", { n: stats?.osm.barriers ?? 3738 }), p: t("ch5_p"), sign: "obstacle" },
    { h: t("ch6_h"), p: s ? t("ch6_p", { m: s.accessM, d: s.accessM - s.usualM }) : "", sign: "p-wheelchair" },
    { h: t("ch7_h"), p: t("ch7_p"), sign: "p-arrive" },
  ];

  return (
    <div className="landing">
      <section ref={story} className={`story${still ? " story--still" : ""}`} aria-label={t("story_label")} style={{ ["--chapters" as string]: CHAPTER_COUNT }}>
        <div className="story__stage">
          {data && <StoryMap data={data} progress={progress} still={still} />}
          <div className="story__veil" aria-hidden="true" />

          <div className="hero-dock">
          <div className={`hero${chapter === 0 || still ? " is-on" : ""}`}>
            <h1 className="hero__title">
              <span className="hero__line">{t("hero_h1_a")}</span>
              <span className="hero__line">{t("hero_h1_b")}</span>
            </h1>
            <p className="hero__lead">{t("hero_p")}</p>
            <div className="hero__acts">
              <Link to="/plan" className="btn btn--primary btn--lg">
                <Icon name="route" />
                {t("start_now")}
              </Link>
              <a href="#examples" className="btn btn--paper btn--lg">
                <Icon name="eye" />
                {t("hero_try")}
              </a>
            </div>
          </div>

          {!still && (
            <button
              type="button"
              className={`scroll-cue${chapter === 0 ? " is-on" : ""}`}
              onClick={() => window.scrollBy({ top: Math.round(window.innerHeight * 0.8), behavior: "smooth" })}
            >
              {t("hero_scroll")}
              <span className="scroll-cue__arrow" aria-hidden="true">
                <Icon name="down" size={18} />
              </span>
            </button>
          )}
          </div>

          {!still && (
            <ol className="rail" aria-label={t("chapters")}>
              {chapters.slice(1).map((c, i) => (
                <li key={i} className={`rail__stop${chapter === i + 1 ? " is-now" : ""}${chapter > i + 1 ? " is-past" : ""}`}>
                  <span className="rail__dot" aria-hidden="true" />
                  <span className="rail__name">{c.h}</span>
                </li>
              ))}
            </ol>
          )}

          {!still &&
            chapters.map((c, i) =>
              i === 0 ? null : (
                <article key={i} className={`beat${chapter === i ? " is-on" : ""}${i === CHAPTER_COUNT - 1 ? " beat--end" : ""}`} aria-hidden={chapter !== i}>
                  <header className="beat__bar">
                    <BeatSign sign={c.sign} />
                    <span>{t("story_progress", { i, n: CHAPTER_COUNT - 1 })}</span>
                  </header>
                  <h2 className="beat__h">{c.h}</h2>
                  <p className="beat__p">{c.p}</p>
                  {i === CHAPTER_COUNT - 1 && (
                    <div className="beat__acts">
                      <Link to="/plan" className="btn btn--primary" tabIndex={chapter === i ? 0 : -1}>
                        <Icon name="route" />
                        {t("start_now")}
                      </Link>
                      <Link to="/signup" className="btn btn--ghost" tabIndex={chapter === i ? 0 : -1}>
                        <Icon name="user" />
                        {t("create_account")}
                      </Link>
                    </div>
                  )}
                </article>
              ),
            )}
          <p className="story__credit">{t("film_note")}</p>
        </div>

        {still && (
          <ol className="beats-still">
            {chapters.slice(1).map((c, i) => (
              <li key={i} className="beat is-on">
                <header className="beat__bar">
                  <BeatSign sign={c.sign} />
                  <span>{t("story_progress", { i: i + 1, n: CHAPTER_COUNT - 1 })}</span>
                </header>
                <h2 className="beat__h">{c.h}</h2>
                <p className="beat__p">{c.p}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <Collage closed={closed} />
      <HowLine />
      <section id="examples" className="sect sect--examples" aria-labelledby="ex-h">
        <div className="sect__head">
          <h2 id="ex-h" className="sect__title">
            <span className="hicon" aria-hidden="true"><Icon name="route" /></span>
            {t("ex_h2")}
          </h2>
          <p className="sect__lead">{t("ex_p")}</p>
        </div>
        <ExampleCards />
      </section>
      <section className="band" aria-labelledby="band-h">
        <div className="band__poster">
          <h2 id="band-h" className="band__title">
            {t("cta_h2")}
          </h2>
          <p className="band__p">{t("cta_p")}</p>
        </div>
        <div className="band__acts">
          <Link to="/signup" className="btn btn--paper btn--lg">
            <Icon name="user" />
            {t("create_account")}
          </Link>
          <Link to="/login" className="btn btn--ghost btn--lg">
            <Icon name="login" />
            {t("nav_login")}
          </Link>
        </div>
        <p className="band__note">
          <Icon name="pin" size={18} />
          {t("cov_h2")}. {t("cov_p")}
        </p>
      </section>
    </div>
  );
}

function BeatSign({ sign }: { sign?: Pictogram | "obstacle" }) {
  if (!sign) return null;
  if (sign === "obstacle") return <Sign sign={signFor("obstacle", "Bordo Marciapiede")} size={26} />;
  if (sign === "p-start" || sign === "p-arrive") return <Sign sign={{ ...START_SIGN, pictogram: sign }} size={26} />;
  return (
    <span className="beat__pict">
      <Pict id={sign} size={20} />
    </span>
  );
}

