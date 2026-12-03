import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useI18n } from "../i18n";
import { useSession, useToast } from "../app/state";
import { api, ApiError, errorKey } from "../api/client";
import { Field, SpeedField, Toggle } from "../components/Form";
import { Icon } from "../components/Icon";
import { MapView } from "../features/map/MapView";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const LIMITS = { username: 40, email: 120, password: 72, mobility: 300 };

/**
 * Accesso e registrazione. La registrazione ha due passi (account, poi come ti muovi) con
 * controlli subito, e porta alla pagina di benvenuto; `next` riporta dove si era (anche a un
 * percorso già impostato nel planner).
 */
export default function Auth({ mode }: { mode: "login" | "signup" }) {
  const { t } = useI18n();
  const { setUser } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ username: "", email: "", password: "", mobility: "" });
  const [prefs, setPrefs] = useState({ wheelchair: true, onFoot: false, speed: 4 });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value.slice(0, LIMITS[k]) }));
    setErrors((er) => ({ ...er, [k]: "" }));
  };
  const login = mode === "login";
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const checkStep1 = () => {
    const er: Record<string, string> = {};
    if (!form.username.trim()) er.username = t("e_required");
    if (!login && !EMAIL.test(form.email.trim())) er.email = form.email.trim() ? t("e_email_invalid") : t("e_required");
    if (!form.password) er.password = t("e_required");
    else if (!login && form.password.length < 8) er.password = t("e_password_short");
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!checkStep1()) return;
    if (!login && step === 1) {
      setStep(2);
      return;
    }
    setBusy(true);
    try {
      if (login) {
        const r = await api.login(form.username.trim(), form.password);
        setUser(r.user);
        toast(t("ok_welcome", { name: r.user.username }));
        nav(next ?? "/home");
      } else {
        const r = await api.signup({ username: form.username.trim(), email: form.email.trim(), password: form.password, mobilityProblem: form.mobility.trim(), prefs });
        setUser(r.user);
        toast(t("signup_done", { name: r.user.username }));
        nav(`/welcome${next ? `?next=${encodeURIComponent(next)}` : ""}`);
      }
    } catch (err) {
      const field = err instanceof ApiError && err.field ? err.field : "form";
      setErrors({ [field]: t(errorKey(err)) });
      if (!login && ["username", "email", "password"].includes(field)) setStep(1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <aside className="auth__side">
        <MapView camera={{ center: [9.1905, 45.4641], zoom: 15.6, pitch: 62, bearing: -28 }} interactive={false} label="" className="auth__map" fallback={<div />} />
        <div className="auth__poster">
          <h2 className="auth__claim">{t("auth_side_h")}</h2>
          <p className="auth__claim-p">{t("auth_side_p")}</p>
        </div>
      </aside>
      <section className="auth__panel">
        <form className="auth__form" onSubmit={submit} noValidate>
          {!login && (
            <ol className="steps" aria-label={t("signup_steps")}>
              <li className={step === 1 ? "is-now" : "is-done"} aria-current={step === 1 ? "step" : undefined}>
                <span>{step === 1 ? "1" : <Icon name="check" size={16} />}</span>
                {t("signup_step1")}
              </li>
              <li className={step === 2 ? "is-now" : ""} aria-current={step === 2 ? "step" : undefined}>
                <span>2</span>
                {t("signup_step2")}
              </li>
              <li>
                <span>3</span>
                {t("signup_step3")}
              </li>
            </ol>
          )}
          <h1 className="auth__title">{login ? t("login_h1") : step === 1 ? t("signup_h1") : t("signup_prefs_h")}</h1>
          <p className="auth__lead">{login ? t("login_p") : step === 1 ? t("signup_p") : t("signup_prefs_p")}</p>
          {errors.form && (
            <p className="alert" role="alert">
              <Icon name="alert" />
              {errors.form}
            </p>
          )}
          {(login || step === 1) && (
            <>
              <Field label={t("f_username")} icon="user" autoComplete="username" placeholder={t("ph_username")} value={form.username} onChange={set("username")} error={errors.username} maxLength={LIMITS.username} required />
              {!login && <Field label={t("f_email")} type="email" icon="mail" autoComplete="email" placeholder={t("ph_email")} value={form.email} onChange={set("email")} error={errors.email} maxLength={LIMITS.email} required />}
              <Field
                label={t("f_password")}
                type="password"
                icon="key"
                autoComplete={login ? "current-password" : "new-password"}
                placeholder={login ? t("ph_password_login") : t("ph_password")}
                value={form.password}
                onChange={set("password")}
                error={errors.password}
                hint={login ? undefined : form.password.length >= 8 ? t("pw_ok") : t("f_password_hint")}
                maxLength={LIMITS.password}
                required
              />
            </>
          )}
          {!login && step === 2 && (
            <>
              <fieldset className="fieldset">
                <legend className="sr-only">{t("signup_prefs_h")}</legend>
                <Toggle checked={prefs.wheelchair} onChange={(v) => setPrefs((p) => ({ ...p, wheelchair: v }))} label={t("opt_wheel")} hint={t("opt_wheel_hint")} pict="p-wheelchair" />
                <Toggle checked={prefs.onFoot} onChange={(v) => setPrefs((p) => ({ ...p, onFoot: v }))} label={t("opt_foot")} hint={t("opt_foot_hint")} pict="p-walk" />
                <SpeedField value={prefs.speed} onChange={(v) => setPrefs((p) => ({ ...p, speed: v }))} />
              </fieldset>
              <div className="field">
                <label htmlFor="mob" className="field__label">
                  {t("f_mobility")}
                </label>
                <textarea id="mob" className="textarea" value={form.mobility} onChange={set("mobility")} maxLength={LIMITS.mobility} aria-describedby="mob-h" placeholder={t("ph_mobility")} />
                <p id="mob-h" className="field__hint">
                  {t("f_mobility_hint")} {form.mobility.length}/{LIMITS.mobility}
                </p>
              </div>
            </>
          )}
          <div className="auth__acts">
            {!login && step === 2 && (
              <button type="button" className="btn btn--ghost btn--lg" onClick={() => setStep(1)}>
                <Icon name="back" />
                {t("back")}
              </button>
            )}
            <button type="submit" className="btn btn--primary btn--lg btn--grow" disabled={busy}>
              {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name={login ? "login" : step === 1 ? "arrow" : "check"} />}
              {login ? t("login_btn") : step === 1 ? t("continue") : t("signup_btn")}
            </button>
          </div>
          <p className="auth__switch">
            {login ? t("no_account") : t("have_account")}{" "}
            <Link to={(login ? "/signup" : "/login") + (next ? `?next=${encodeURIComponent(next)}` : "")}>{login ? t("nav_signup") : t("nav_login")}</Link>
          </p>
        </form>
      </section>
    </div>
  );
}

function safeNext(v: string | null): string | null {
  if (!v || !v.startsWith("/") || v.startsWith("//") || v.includes("\\")) return null;
  return v;
}
