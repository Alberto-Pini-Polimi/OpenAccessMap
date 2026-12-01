import { useEffect, useState } from "react";
import { api, type GeoPoint } from "../api/client";

export type GeoState = { status: "idle" | "loading" | "done" | "error"; results: GeoPoint[] };

/** Ricerca indirizzi con attesa di 350 ms e annullamento delle richieste superate. */
export function useGeocode(query: string, lang: string, min = 3): GeoState {
  const [state, setState] = useState<GeoState>({ status: "idle", results: [] });
  useEffect(() => {
    const q = query.trim();
    if (q.length < min) {
      setState({ status: "idle", results: [] });
      return;
    }
    const ctl = new AbortController();
    setState((s) => ({ status: "loading", results: s.results }));
    const timer = window.setTimeout(() => {
      api
        .geocode(q, lang, ctl.signal)
        .then((results) => setState({ status: "done", results }))
        .catch((e) => {
          if (!ctl.signal.aborted) setState({ status: "error", results: [] });
          void e;
        });
    }, 350);
    return () => {
      ctl.abort();
      window.clearTimeout(timer);
    };
  }, [query, lang, min]);
  return state;
}
