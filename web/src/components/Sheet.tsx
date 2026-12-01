import { useRef, useState, type ReactNode } from "react";
import { useI18n } from "../i18n";

export type SheetState = "min" | "peek" | "half" | "full";
const ORDER: SheetState[] = ["min", "peek", "half", "full"];
const MIN_H = 44;

/**
 * Pannello dell'app. Su computer è la colonna a sinistra; su telefono diventa un foglio sopra la
 * mappa, come nelle app di mappe: quattro altezze (solo maniglia, sbirciata, metà, tutto), si
 * trascina dalla maniglia; un tocco sulla maniglia alterna metà e chiuso.
 */
export function Sheet({ children, state, onState, label }: { children: ReactNode; state: SheetState; onState: (s: SheetState) => void; label: string }) {
  const { t } = useI18n();
  const ref = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const [dragH, setDragH] = useState<number | null>(null);

  const onDown = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    drag.current = { y: e.clientY, h: el.getBoundingClientRect().height, moved: false };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = d.y - e.clientY;
    if (Math.abs(dy) > 6) d.moved = true;
    if (d.moved) setDragH(Math.max(MIN_H, d.h + dy));
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      onState(state === "min" || state === "peek" ? "half" : "min");
      return;
    }
    const parent = ref.current?.parentElement?.getBoundingClientRect().height ?? 800;
    const h = dragH ?? d.h;
    const f = h / parent;
    setDragH(null);
    onState(h < 110 ? "min" : f < 0.3 ? "peek" : f < 0.72 ? "half" : "full");
  };

  return (
    <section ref={ref} className={`split__panel sheet sheet--${state}${dragH ? " is-dragging" : ""}`} style={dragH ? { height: dragH } : undefined} aria-label={label}>
      <button
        type="button"
        className="sheet__handle"
        aria-label={t("sheet_toggle")}
        aria-expanded={state !== "min"}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          drag.current = null;
          setDragH(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") onState(ORDER[Math.min(ORDER.indexOf(state) + 1, ORDER.length - 1)]);
          if (e.key === "ArrowDown") onState(ORDER[Math.max(ORDER.indexOf(state) - 1, 0)]);
        }}
      >
        <i />
      </button>
      <div className="sheet__body" inert={state === "min" ? true : undefined}>{children}</div>
    </section>
  );
}
