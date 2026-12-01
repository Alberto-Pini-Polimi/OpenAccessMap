import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useI18n } from "../i18n";
import { useSession, useToast } from "../state";
import { api, ApiError, errorKey } from "../api/client";
import { Field, SpeedField, Toggle } from "../components/Form";
import { Icon } from "../components/Icon";
import { MapView } from "../map/MapView";

/** Accesso e registrazione: a sinistra Milano in 3D con la frase del prodotto, a destra il modulo. */
export default function Auth({ mode }: { mode: "login" | "signup" }) {
  const { t } = useI18n();
  const { setUser } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ username: "", email: "", password: "", mobility: "" });
  const [prefs, setPrefs] = useState({ wheelchair: true, onFoot: false, speed: 4 });
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      if (mode === "login") {
        const r = await api.login(form.username.trim(), form.password);
        setUser(r.user);
        toast(t("ok_welcome", { name: r.user.username }));
        nav(next ?? "/home");
      } else {
        const r = await api.signup({ username: form.username.trim(), email: form.email.trim(), password: form.password, mobilityProblem: form.mobility.trim(), prefs });
        setUser(r.user);
        toast(t("signup_done", { name: r.user.username }));
        nav(next ?? "/home");
      }
    } catch (err) {
      const field = err instanceof ApiError && err.field ? err.field : "form";
      setErrors({ [field]: t(errorKey(err)) });
    } finally {
      setBusy(false);
    }
  };

  const login = mode === "login";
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
          <h1 className="auth__title">{login ? t("login_h1") : t("signup_h1")}</h1>
          <p className="auth__lead">{login ? t("login_p") : t("signup_p")}</p>
          {errors.form && (
            <p className="alert" role="alert">
              <Icon name="alert" />
              {errors.form}
            </p>
          )}
          <Field label={t("f_username")} icon="user" autoComplete="username" value={form.username} onChange={set("username")} error={errors.username} required />
          {!login && <Field label={t("f_email")} type="email" icon="mail" autoComplete="email" value={form.email} onChange={set("email")} error={errors.email} required />}
          <Field
            label={t("f_password")}
            type="password"
            icon="key"
            autoComplete={login ? "current-password" : "new-password"}
            value={form.password}
            onChange={set("password")}
            error={errors.password}
            hint={login ? undefined : t("f_password_hint")}
            required
          />
          {!login && (
            <>
              <fieldset className="fieldset">
                <legend className="fieldset__legend">{t("signup_prefs_h")}</legend>
                <Toggle checked={prefs.wheelchair} onChange={(v) => setPrefs((p) => ({ ...p, wheelchair: v }))} label={t("opt_wheel")} hint={t("opt_wheel_hint")} pict="p-wheelchair" />
                <Toggle checked={prefs.onFoot} onChange={(v) => setPrefs((p) => ({ ...p, onFoot: v }))} label={t("opt_foot")} hint={t("opt_foot_hint")} pict="p-walk" />
                <SpeedField value={prefs.speed} onChange={(v) => setPrefs((p) => ({ ...p, speed: v }))} />
              </fieldset>
              <div className="field">
                <label htmlFor="mob" className="field__label">
                  {t("f_mobility")}
                </label>
                <textarea id="mob" className="textarea" value={form.mobility} onChange={set("mobility")} maxLength={300} aria-describedby="mob-h" />
                <p id="mob-h" className="field__hint">
                  {t("f_mobility_hint")}
                </p>
              </div>
            </>
          )}
          <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name={login ? "login" : "user"} />}
            {login ? t("login_btn") : t("signup_btn")}
          </button>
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
