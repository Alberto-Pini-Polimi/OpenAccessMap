import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import base from "./base.json";
import { EXTRA } from "./extra";

export type Lang = "en" | "it";
const LANGS: readonly Lang[] = ["en", "it"];
const KEY = "oam.lang";
const DICT: Record<string, readonly [string, string]> = {
  ...(base as unknown as Record<string, [string, string]>),
  ...EXTRA,
};

export type TFn = (key: string, vars?: Record<string, string | number>) => string;

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TFn;
  n: (v: number) => string;
}

const Ctx = createContext<I18n | null>(null);

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && (LANGS as string[]).includes(saved)) return saved as Lang;
  } catch {
    /* archiviazione non disponibile: si usa la lingua del browser */
  }
  return navigator.language?.toLowerCase().startsWith("it") ? "it" : "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* nessuna persistenza: resta per questa visita */
    }
  }, []);
  const value = useMemo<I18n>(() => {
    const fmt = new Intl.NumberFormat(lang === "it" ? "it-IT" : "en-GB");
    const t: TFn = (key, vars) => {
      const pair = DICT[key];
      let s = pair ? pair[lang === "it" ? 1 : 0] : key;
      if (vars)
        for (const [k, v] of Object.entries(vars)) {
          // "@chiave": testo da tradurre a sua volta con le stesse variabili (frasi composte)
          const val = typeof v === "number" ? fmt.format(v) : v.startsWith("@") ? t(v.slice(1), { ...vars, [k]: "" }) : v;
          s = s.split(`{${k}}`).join(val);
        }
      return s;
    };
    return { lang, setLang, t, n: (v) => fmt.format(v) };
  }, [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n fuori da I18nProvider");
  return v;
}
