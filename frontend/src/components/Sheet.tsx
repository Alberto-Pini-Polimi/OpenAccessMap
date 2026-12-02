import { useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "../i18n";

export type SheetState = "min" | "peek" | "half" | "full";
const ORDER: SheetState[] = ["min", "peek", "half", "full"];

/** Altezza visibile del foglio per ogni stato, in pixel, dato lo spazio del contenitore. */
const visibleFor = (s: SheetState, parent: number) =>
  s === "min" ? 44 : s === "peek" ? 132 : s === "half" ? parent * 0.52 : parent - 8;

/** Velocità (px/ms) oltre la quale un gesto conta come spinta: decide la direzione da solo. */
const FLICK = 0.45;

/**
 * Pannello dell'app. Su computer è la colonna a sinistra; su telefono diventa un foglio sopra la
 * mappa, come nelle app di mappe. Si trascina dalla maniglia e, quando lo lasci, va sempre fino in
 * fondo a una delle sue posizioni (`snaps`, di solito chiuso e aperto): mai fermo a metà corsa.
 * Il movimento usa transform (niente ricalcolo della pagina a ogni passo del dito) e una spinta
 * veloce basta ad aprirlo o chiuderlo. Un tocco sulla maniglia alterna le due posizioni estreme.
 */
export function Sheet({
  children,
  state,
  onState,
  label,
  snaps = ["min", "full"],
}: {
  children: ReactNode;
  state: SheetState;
  onState: (s: SheetState) => void;
  label: string;
  snaps?: SheetState[];
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);
  // La tendina esiste solo su telefono: su computer è il pannello laterale, sempre visibile,
  // e non deve mai diventare inerte (prima il planner, che parte "min", non accettava clic).
  const phone = usePhone();
  const drag = useRef<{ y: number; start: number; moved: boolean; samples: { y: number; t: number }[] } | null>(null);
  const raf = useRef(0);
  const settle = useRef(0);
  const pending = useRef<SheetState | null>(null);

  const sizes = () => {
    const el = ref.current;
    const parent = el?.parentElement?.getBoundingClientRect().height ?? 800;
    const own = el?.getBoundingClientRect().height ?? parent - 8;
    return { parent, own };
  };
  const setOffset = (px: number | null) => {
    const el = ref.current;
    if (el) el.style.transform = px === null ? "" : `translateY(${px}px)`;
  };

  // Quando lo stato cambia da fuori (un campo che prende il fuoco, il navigatore) il foglio scorre
  // con la transizione CSS: basta togliere l'eventuale posizione lasciata da un trascinamento.
  useEffect(() => {
    if (drag.current) return;
    window.clearTimeout(settle.current);
    if (pending.current === state) {
      // arrivato dove l'ha lasciato il dito: la posizione scritta a mano non serve più
      settle.current = window.setTimeout(() => setOffset(null), 480);
    } else {
      setOffset(null);
    }
    pending.current = null;
  }, [state]);
  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    window.clearTimeout(settle.current);
  }, []);

  const onDown = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const { own } = sizes();
    const visible = own - (new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 || 0);
    drag.current = { y: e.clientY, start: visible, moved: false, samples: [{ y: e.clientY, t: e.timeStamp }] };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (!d.moved && Math.abs(dy) > 6) {
      d.moved = true;
      ref.current?.classList.add("is-dragging");
    }
    d.samples.push({ y: e.clientY, t: e.timeStamp });
    if (d.samples.length > 6) d.samples.shift();
    if (!d.moved) return;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const { own } = sizes();
      const lo = visibleFor(snaps[0], own + 8);
      const hi = own;
      let v = d.start + dy;
      // oltre i limiti il foglio resiste invece di fermarsi di colpo
      if (v > hi) v = hi + (v - hi) * 0.25;
      if (v < lo) v = lo - (lo - v) * 0.25;
      setOffset(own - v);
    });
  };

  const finish = (target: SheetState) => {
    const el = ref.current;
    cancelAnimationFrame(raf.current);
    if (el) {
      el.classList.remove("is-dragging");
      const { own } = sizes();
      // la transizione parte dalla posizione del dito e arriva esattamente dove andrà lo stato
      setOffset(Math.max(0, own - visibleFor(target, own + 8)));
    }
    pending.current = target;
    if (target === state) {
      window.clearTimeout(settle.current);
      settle.current = window.setTimeout(() => setOffset(null), 480);
    }
    onState(target);
  };

  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const first = snaps[0];
    const last = snaps[snaps.length - 1];
    if (!d.moved) {
      finish(state === last ? first : last);
      return;
    }
    const { own } = sizes();
    const parent = own + 8;
    const visible = d.start + (d.y - e.clientY);
    const s0 = d.samples[0];
    const s1 = d.samples[d.samples.length - 1];
    const velocity = s1.t > s0.t ? (s0.y - s1.y) / (s1.t - s0.t) : 0; // px/ms, positiva verso l'alto
    const ordered = [...snaps].sort((a, b) => visibleFor(a, parent) - visibleFor(b, parent));
    let target: SheetState;
    if (Math.abs(velocity) > FLICK) {
      // spinta: la posizione successiva nella direzione del gesto
      target =
        velocity > 0
          ? (ordered.find((s) => visibleFor(s, parent) > visible + 8) ?? ordered[ordered.length - 1])
          : ([...ordered].reverse().find((s) => visibleFor(s, parent) < visible - 8) ?? ordered[0]);
    } else {
      // rilascio lento: la posizione più vicina a dove il foglio arriverebbe per inerzia
      const projected = visible + velocity * 180;
      target = ordered.reduce((best, s) =>
        Math.abs(visibleFor(s, parent) - projected) < Math.abs(visibleFor(best, parent) - projected) ? s : best,
      );
    }
    finish(target);
  };

  return (
    <section ref={ref} className={`split__panel sheet sheet--${state}`} aria-label={label}>
      <button
        type="button"
        className="sheet__handle"
        aria-label={t("sheet_toggle")}
        aria-expanded={state !== "min"}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          const d = drag.current;
          drag.current = null;
          if (d?.moved) finish(state);
        }}
        onKeyDown={(e) => {
          const order = ORDER.filter((s) => snaps.includes(s));
          if (e.key === "ArrowUp") onState(order[Math.min(order.indexOf(state) + 1, order.length - 1)] ?? state);
          if (e.key === "ArrowDown") onState(order[Math.max(order.indexOf(state) - 1, 0)] ?? state);
        }}
      >
        <i />
      </button>
      <div className="sheet__body" inert={phone && state === "min" ? true : undefined}>{children}</div>
    </section>
  );
}

/** true con il layout da telefono (stessa soglia dei CSS: max-width 900px). */
function usePhone(): boolean {
  const q = "(max-width: 900px)";
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setOn(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return on;
}
