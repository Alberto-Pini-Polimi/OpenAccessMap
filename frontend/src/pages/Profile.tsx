import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useI18n } from "../i18n";
import { useSession, useToast } from "../app/state";
import { api, ApiError, errorKey } from "../api/client";
import { Field, SpeedField, Toggle } from "../components/Form";
import { Icon } from "../components/Icon";
import { Dialog } from "../components/Dialog";

export default function Profile() {
  const { t } = useI18n();
  const { user, setUser } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [acc, setAcc] = useState({ username: user?.username ?? "", email: user?.email ?? "", mobility: user?.mobilityProblem ?? "" });
  const [prefs, setPrefs] = useState(user?.prefs ?? { wheelchair: true, onFoot: false, speed: 4 });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [confirm, setConfirm] = useState("");
  if (!user) return null;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setErr({});
    try {
      await fn();
    } catch (e) {
      setErr({ [e instanceof ApiError && e.field ? e.field : key]: t(errorKey(e)) });
    } finally {
      setBusy(null);
    }
  };

  const saveAccount = (e: FormEvent) => {
    e.preventDefault();
    run("account", async () => {
      const r = await api.updateMe({ username: acc.username.trim(), email: acc.email.trim(), mobilityProblem: acc.mobility, prefs });
      setUser(r.user);
      toast(t("ok_saved"));
    });
  };
  const savePw = (e: FormEvent) => {
    e.preventDefault();
    if (pw.next !== pw.confirm) return setErr({ confirm: t("err_password_mismatch") });
    run("password", async () => {
      await api.changePassword(pw.current, pw.next);
      setPw({ current: "", next: "", confirm: "" });
      toast(t("ok_password"));
    });
  };
  const remove = () =>
    run("confirmUsername", async () => {
      await api.deleteMe(confirm);
      setUser(null);
      setDel(false);
      toast(t("ok_deleted"), "info");
      nav("/");
    });

  return (
    <div className="page page--profile">
      <header className="page__head">
        <span className="avatar avatar--xl" aria-hidden="true">
          {user.username.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <h1 className="page__title">{t("prof_h1")}</h1>
          <p className="page__lead">{user.email}</p>
        </div>
      </header>
      <div className="cells">
        <form className="cellform" onSubmit={saveAccount} noValidate>
          <h2 className="cellform__h">
            <Icon name="user" />
            {t("prof_account")}
          </h2>
          {err.account && <p className="alert" role="alert"><Icon name="alert" />{err.account}</p>}
          <Field label={t("f_username")} icon="user" placeholder={t("ph_username")} value={acc.username} onChange={(e) => setAcc({ ...acc, username: e.target.value })} error={err.username} autoComplete="username" />
          <Field label={t("f_email")} icon="mail" type="email" placeholder={t("ph_email")} value={acc.email} onChange={(e) => setAcc({ ...acc, email: e.target.value })} error={err.email} autoComplete="email" />
          <div className="field">
            <label htmlFor="pmob" className="field__label">{t("f_mobility")}</label>
            <textarea id="pmob" className="textarea" value={acc.mobility} maxLength={300} placeholder={t("ph_mobility")} onChange={(e) => setAcc({ ...acc, mobility: e.target.value })} />
          </div>
          <h2 className="cellform__h">
            <Icon name="speed" />
            {t("prof_prefs")}
          </h2>
          <Toggle checked={prefs.wheelchair} onChange={(v) => setPrefs({ ...prefs, wheelchair: v })} label={t("opt_wheel")} hint={t("opt_wheel_hint")} pict="p-wheelchair" />
          <Toggle checked={prefs.onFoot} onChange={(v) => setPrefs({ ...prefs, onFoot: v })} label={t("opt_foot")} hint={t("opt_foot_hint")} pict="p-walk" />
          <SpeedField value={prefs.speed} onChange={(v) => setPrefs({ ...prefs, speed: v })} />
          {err.speed && <p className="field__error"><Icon name="alert" size={16} />{err.speed}</p>}
          <button type="submit" className="btn btn--primary" disabled={busy === "account"}>
            <Icon name="check" />
            {t("save_changes")}
          </button>
        </form>

        <div className="cells__col">
          <form className="cellform" onSubmit={savePw} noValidate>
            <h2 className="cellform__h">
              <Icon name="key" />
              {t("prof_password")}
            </h2>
            {err.password && <p className="alert" role="alert"><Icon name="alert" />{err.password}</p>}
            <Field label={t("f_current_password")} type="password" icon="key" placeholder={t("ph_current")} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} error={err.current} autoComplete="current-password" />
            <Field label={t("f_new_password")} type="password" icon="key" placeholder={t("ph_password_new")} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} error={err.new} hint={t("f_password_hint")} autoComplete="new-password" />
            <Field label={t("f_confirm_password")} type="password" icon="key" placeholder={t("ph_password_repeat")} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} error={err.confirm} autoComplete="new-password" />
            <button type="submit" className="btn btn--ink" disabled={busy === "password"}>
              <Icon name="check" />
              {t("change_password")}
            </button>
          </form>
          <section className="cellform cellform--danger">
            <h2 className="cellform__h">
              <Icon name="trash" />
              {t("prof_delete")}
            </h2>
            <p>{t("prof_delete_p")}</p>
            <button type="button" className="btn btn--danger" onClick={() => setDel(true)}>
              <Icon name="trash" />
              {t("delete_btn")}
            </button>
          </section>
        </div>
      </div>

      <Dialog
        open={del}
        onClose={() => setDel(false)}
        title={t("delete_account_h")}
        icon="alert"
        size="sm"
        actions={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDel(false)}>
              {t("cancel")}
            </button>
            <button type="button" className="btn btn--danger" onClick={remove} disabled={confirm.trim() !== user.username || busy === "confirmUsername"}>
              <Icon name="trash" />
              {t("delete_btn")}
            </button>
          </>
        }
      >
        <p className="dialog__lead">{t("prof_delete_p")}</p>
        <Field label={t("f_confirm_username")} placeholder={t("ph_confirm_username")} value={confirm} onChange={(e) => setConfirm(e.target.value)} error={err.confirmUsername} autoComplete="off" />
      </Dialog>
    </div>
  );
}
