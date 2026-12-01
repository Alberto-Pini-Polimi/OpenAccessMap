import { useEffect } from "react";

/**
 * Sulle schermate con la mappa la pagina non si ingrandisce: pizzico, Ctrl+rotella e Ctrl +/-
 * restano alla mappa, come nelle app di mappe. Le pagine di testo mantengono lo zoom del browser
 * (scelta della persona, per chi vede poco: WCAG 1.4.4).
 */
export function useNoPageZoom() {
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const before = meta?.content;
    if (meta) meta.content = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";
    document.documentElement.classList.add("no-page-zoom");
    const wheel = (e: WheelEvent) => {
      // la mappa gestisce da sola Ctrl+rotella come zoom della mappa; altrove si blocca e basta
      if (e.ctrlKey) e.preventDefault();
    };
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["+", "-", "=", "0"].includes(e.key)) e.preventDefault();
    };
    const gesture = (e: Event) => e.preventDefault(); // Safari
    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", keys);
    document.addEventListener("gesturestart", gesture);
    return () => {
      if (meta && before) meta.content = before;
      document.documentElement.classList.remove("no-page-zoom");
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", keys);
      document.removeEventListener("gesturestart", gesture);
    };
  }, []);
}
