import type { RouteResult } from "../api/client";

/**
 * Stati della pagina Risultato e transizioni ammesse.
 *
 *   loading ──waking──> loading(waking)          (OTP si sta svegliando, si riprova da soli)
 *   loading ──loaded──> done ──navStart──> done(nav) ──navStop──> done
 *   loading ──failed──> error
 *   qualsiasi ──start──> loading                  (nuova richiesta o "Riprova")
 *
 * Un evento fuori posto (una risposta arrivata tardi, il navigatore senza percorso) non cambia
 * nulla. Così "attesa del risveglio" e "navigatore acceso" esistono solo dove hanno senso.
 */
export type ResultState =
  | { status: "loading"; waking: boolean }
  | { status: "error"; key: string }
  | { status: "done"; r: RouteResult; nav: boolean };

export type ResultAction =
  | { type: "start" }
  | { type: "waking" }
  | { type: "loaded"; r: RouteResult }
  | { type: "failed"; key: string }
  | { type: "navStart" }
  | { type: "navStop" };

export const initialResult: ResultState = { status: "loading", waking: false };

export function resultReducer(s: ResultState, a: ResultAction): ResultState {
  switch (a.type) {
    case "start":
      return initialResult;
    case "waking":
      return s.status === "loading" && !s.waking ? { status: "loading", waking: true } : s;
    case "loaded":
      return s.status === "loading" ? { status: "done", r: a.r, nav: false } : s;
    case "failed":
      return s.status === "loading" ? { status: "error", key: a.key } : s;
    case "navStart":
      return s.status === "done" && !s.nav ? { ...s, nav: true } : s;
    case "navStop":
      return s.status === "done" && s.nav ? { ...s, nav: false } : s;
  }
}
