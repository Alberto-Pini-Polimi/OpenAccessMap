import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { Pict } from "./Sign";
import { useI18n } from "../i18n";
import { useGeocode } from "../lib/useGeocode";
import { shortLabel } from "../lib/points";
import { myPosition } from "../features/navigation/myPosition";
import type { GeoPoint, Place } from "../api/client";
import type { Pictogram } from "../features/signs/registry";

export function Field({
  label,
  icon,
  error,
  hint,
  type = "text",
  ...rest
}: { label: string; icon?: IconName; error?: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [show, setShow] = useState(false);
  const { t } = useI18n();
  const isPw = type === "password";
  return (
    <div className={`field${error ? " field--err" : ""}`}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <div className="field__box">
        {icon && <Icon name={icon} className="field__icon" />}
        <input
          id={id}
          type={isPw && show ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-d` : undefined}
          {...rest}
        />
        {isPw && (
          <button type="button" className="field__eye" onClick={() => setShow((s) => !s)} aria-pressed={show}>
            <Icon name={show ? "eyeOff" : "eye"} />
            <span className="sr-only">{show ? t("hide_password") : t("show_password")}</span>
          </button>
        )}
      </div>
      {(error || hint) && (
        <p id={`${id}-d`} className={error ? "field__error" : "field__hint"}>
          {error && <Icon name="alert" size={16} />}
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
  pict,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  pict?: Pictogram;
}) {
  const id = useId();
  return (
    <label className={`toggle${checked ? " is-on" : ""}`} htmlFor={id}>
      {pict && (
        <span className="toggle__pict">
          <Pict id={pict} size={26} />
        </span>
      )}
      <span className="toggle__text">
        <span className="toggle__label">{label}</span>
        {hint && <span className="toggle__hint">{hint}</span>}
      </span>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle__track" aria-hidden="true">
        <span className="toggle__knob" />
      </span>
    </label>
  );
}

export function SpeedField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { t, n } = useI18n();
  const id = useId();
  return (
    <div className="speed">
      <label htmlFor={id} className="speed__head">
        <Icon name="speed" />
        <span className="speed__label">{t("opt_speed")}</span>
        <output className="speed__value" htmlFor={id}>
          {t("plan_speed_value", { v: n(value) })}
        </output>
      </label>
      <input
        id={id}
        type="range"
        min={0.5}
        max={10}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ ["--p" as string]: `${((value - 0.5) / 9.5) * 100}%` }}
        aria-valuetext={t("plan_speed_value", { v: n(value) })}
      />
      <div className="speed__scale" aria-hidden="true">
        <span>{t("plan_speed_slow")}</span>
        <span>{t("plan_speed_fast")}</span>
      </div>
    </div>
  );
}

/** Campo luogo: luoghi salvati + indirizzi a Milano, combobox accessibile. */
export function PlaceField({
  label,
  placeholder,
  value,
  onChange,
  places,
  icon,
  error,
  trailing,
  withMyPosition = false,
  onFocus,
}: {
  label: string;
  placeholder: string;
  value: GeoPoint | null;
  onChange: (p: GeoPoint | null) => void;
  places: Place[];
  icon: ReactNode;
  error?: string;
  trailing?: ReactNode;
  /** prima voce dell'elenco: "La tua posizione" */
  withMyPosition?: boolean;
  onFocus?: () => void;
}) {
  const { t, lang } = useI18n();
  const [text, setText] = useState(value?.label ?? "");
  const [locating, setLocating] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const typed = open && text !== (value?.label ?? "") ? text : "";
  const geo = useGeocode(typed, lang);
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => setText(value?.label ?? ""), [value?.label, value?.lat, value?.lon]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const needle = text.trim().toLowerCase();
  type Opt = { lat: number; lon: number; label: string; full?: string; saved: boolean; me?: boolean };
  const me: Opt[] = withMyPosition && !typed ? [{ lat: 0, lon: 0, label: t("my_position"), saved: false, me: true }] : [];
  const saved: Opt[] = places.filter((p) => !typed || p.label.toLowerCase().includes(needle)).map((p) => ({ lat: p.lat, lon: p.lon, label: p.label, saved: true }));
  const found: Opt[] = geo.results.map((r) => ({ lat: r.lat, lon: r.lon, label: shortLabel(r.label), full: r.label, saved: false }));
  const options = [...me, ...saved, ...found];

  useEffect(() => setActive((a) => Math.min(a, Math.max(options.length - 1, 0))), [options.length]);

  const pick = (o: (typeof options)[number]) => {
    setOpen(false);
    setGeoErr(null);
    // la tastiera si chiude subito: toccare poi un altro comando non riapre il campo
    input.current?.blur();
    if (o.me) {
      setLocating(true);
      myPosition(t("my_position"))
        .then((p) => {
          onChange(p);
          setText(p.label ?? "");
        })
        .catch((k: string) => setGeoErr(t(k)))
        .finally(() => setLocating(false));
      return;
    }
    onChange({ lat: o.lat, lon: o.lon, label: o.label });
    setText(o.label);
  };
  const shownError = error || geoErr || undefined;

  return (
    <div className={`place${shownError ? " place--err" : ""}`} ref={wrap}>
      <label htmlFor={id} className="place__label">
        {label}
      </label>
      <div className="place__box">
        <span className="place__icon">{icon}</span>
        <input
          ref={input}
          id={id}
          value={text}
          placeholder={locating ? t("geo_locating") : placeholder}
          enterKeyHint="search"
          autoComplete="off"
          role="combobox"
          aria-expanded={open && options.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${id}-o${active}` : undefined}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError ? `${id}-e` : undefined}
          onFocus={(e) => {
            setOpen(true);
            onFocus?.();
            // un luogo già scelto si sostituisce scrivendo: il testo è già selezionato
            if (value) e.currentTarget.select();
          }}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(0);
            setGeoErr(null);
            if (value) onChange(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, options.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && open && options[active]) {
              e.preventDefault();
              pick(options[active]);
            } else if (e.key === "Escape") setOpen(false);
          }}
        />
        {(geo.status === "loading" || locating) && <span className="spinner" aria-hidden="true" />}
        {value && !locating && <Icon name="check" className="place__ok" />}
        {trailing}
      </div>
      {open && (options.length > 0 || geo.status !== "idle") && (
        <ul id={`${id}-list`} role="listbox" className="place__list" aria-label={label}>
          {options.map((o, i) => (
            <li
              key={`${o.me ? "m" : o.saved ? "s" : "a"}${i}`}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={i === active}
              className={`place__opt${i === active ? " is-active" : ""}${o.me ? " place__opt--me" : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
              onMouseEnter={() => setActive(i)}
            >
              <Icon name={o.me ? "locate" : o.saved ? "places" : "pin"} size={20} />
              <span>
                <span className="place__opt-title">{o.label}</span>
                {o.full && <span className="place__opt-detail">{o.full}</span>}
              </span>
            </li>
          ))}
          {geo.status === "loading" && !found.length && <li className="place__note">{t("geo_searching")}</li>}
          {geo.status === "done" && !found.length && <li className="place__note">{t("geo_none")}</li>}
          {geo.status === "error" && <li className="place__note">{t("geo_error")}</li>}
        </ul>
      )}
      {shownError && (
        <p id={`${id}-e`} className="field__error">
          <Icon name="alert" size={16} />
          {shownError}
        </p>
      )}
    </div>
  );
}
