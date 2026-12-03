import type { RouteResult } from "../api/client";

/**
 * Stati della pagina Risultato e transizioni ammesse.
 *
 *   loading ──wait──> loading(wait)              (OTP spento o occupato: si riprova da soli)
 *   loading ──loaded──> done ──navStart──> done(nav) ──navStop──> done
 *   loading ──failed──> error
 *   qualsiasi ──start──> loading                  (nuova richiesta o "Riprova")
 *
 * Un evento fuori posto (una risposta arrivata tardi, il navigatore senza percorso) non cambia
 * nulla. Così "attesa" e "navigatore acceso" esistono solo dove hanno senso.
 */
/** Perché si sta aspettando OTP: spento e in avvio, oppure acceso ma occupato da un altro percorso. */
export type WaitReason = "waking" | "busy";

export type ResultState =
  | { status: "loading"; wait: WaitReason | null }
  | { status: "error"; key: string }
  | { status: "done"; r: RouteResult; nav: boolean };

export type ResultAction =
  | { type: "start" }
  | { type: "wait"; reason: WaitReason }
  | { type: "loaded"; r: RouteResult }
  | { type: "failed"; key: string }
  | { type: "navStart" }
  | { type: "navStop" };

export const initialResult: ResultState = { status: "loading", wait: null };

export function resultReducer(s: ResultState, a: ResultAction): ResultState {
  switch (a.type) {
    case "start":
      return initialResult;
    case "wait":
      return s.status === "loading" && s.wait !== a.reason ? { status: "loading", wait: a.reason } : s;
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
