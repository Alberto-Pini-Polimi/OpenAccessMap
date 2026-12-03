import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, type Place, type Stats, type User } from "../api/client";
import { setProfileStepMode } from "../features/navigation/liveLocation";

// ------------------------------------------------------------------ sessione

interface SessionCtx {
  user: User | null;
  ready: boolean;
  setUser: (u: User | null) => void;
  places: Place[];
  setPlaces: React.Dispatch<React.SetStateAction<Place[]>>;
  stats: Stats | null;
}
const Session = createContext<SessionCtx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    api
      .session()
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setReady(true));
    api.stats().then(setStats).catch(() => setStats(null));
  }, []);

  useEffect(() => {
    if (!user) {
      setPlaces([]);
      return;
    }
    api
      .places()
      .then((r) => setPlaces(r.places))
      .catch(() => setPlaces([]));
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Posizione dal vivo anche fuori dal navigatore: in carrozzina non si contano i passi.
  const wheel = !!user?.prefs.wheelchair;
  useEffect(() => setProfileStepMode(!wheel), [wheel]);

  const value = useMemo(() => ({ user, ready, setUser, places, setPlaces, stats }), [user, ready, places, stats]);
  return <Session.Provider value={value}>{children}</Session.Provider>;
}

export function useSession(): SessionCtx {
  const v = useContext(Session);
  if (!v) throw new Error("useSession fuori da SessionProvider");
  return v;
}

// ------------------------------------------------------------------ avvisi (toast)

export type ToastTone = "ok" | "error" | "info";
interface Toast {
  id: number;
  tone: ToastTone;
  text: string;
}
const Toasts = createContext<((text: string, tone?: ToastTone) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);
  const push = useCallback((text: string, tone: ToastTone = "ok") => {
    const id = ++seq.current;
    setItems((xs) => [...xs.slice(-2), { id, tone, text }]);
    window.setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), tone === "error" ? 9000 : 5000);
  }, []);
  return (
    <Toasts.Provider value={push}>
      {children}
      <ol className="toasts" aria-live="polite" aria-relevant="additions">
        {items.map((t) => (
          <li key={t.id} className={`toast toast--${t.tone}`} role={t.tone === "error" ? "alert" : "status"}>
            <ToastIcon tone={t.tone} />
            <span>{t.text}</span>
            <button
              type="button"
              className="toast__close"
              aria-label="×"
              onClick={() => setItems((xs) => xs.filter((x) => x.id !== t.id))}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </li>
        ))}
      </ol>
    </Toasts.Provider>
  );
}

function ToastIcon({ tone }: { tone: ToastTone }) {
  const d =
    tone === "ok" ? "M5 12.5l4.5 4.5L19 7.5" : tone === "error" ? "M12 7v6m0 4v.5" : "M12 11v6m0-10v.5";
  return (
    <svg className="toast__icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="currentColor" />
      <path d={d} stroke="var(--lastra)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export function useToast() {
  const v = useContext(Toasts);
  if (!v) throw new Error("useToast fuori da ToastProvider");
  return v;
}
