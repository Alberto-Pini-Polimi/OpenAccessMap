import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useI18n } from "../i18n";
import { useSession, useToast } from "../app/state";
import { api, errorKey, type GeoPoint } from "../api/client";
import { Field, PlaceField } from "../components/Form";
import { Icon } from "../components/Icon";

/** Terzo passo della registrazione: due luoghi (casa e uno frequente), entrambi facoltativi. */
export default function Welcome() {
  const { t } = useI18n();
  const { user, setPlaces } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const raw = params.get("next");
  const next = raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/plan";
  const [rows, setRows] = useState([
    { name: t("wel_home"), point: null as GeoPoint | null },
    { name: t("wel_other"), point: null as GeoPoint | null },
  ]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!user) return null;

  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      for (const r of rows) if (r.point && r.name.trim()) setPlaces((await api.addPlace(r.name.trim().slice(0, 60), r.point.lat, r.point.lon)).places);
      toast(t("saved_ok"));
      nav(next);
    } catch (e) {
      setErr(t(errorKey(e)));
    } finally {
      setBusy(false);
    }
  };
  const any = rows.some((r) => r.point);

  return (
    <div className="page welcome">
      <ol className="steps" aria-label={t("signup_steps")}>
        <li className="is-done"><span><Icon name="check" size={16} /></span>{t("signup_step1")}</li>
        <li className="is-done"><span><Icon name="check" size={16} /></span>{t("signup_step2")}</li>
        <li className="is-now" aria-current="step"><span>3</span>{t("signup_step3")}</li>
      </ol>
      <h1 className="page__title">{t("home_greet", { name: user.username })}</h1>
      <p className="page__lead">{t("wel_p")}</p>
      {err && <p className="alert" role="alert"><Icon name="alert" />{err}</p>}
      <div className="welcome__rows">
        {rows.map((r, i) => (
          <div key={i} className="cellform">
            <Field label={t("f_place_name")} icon="places" placeholder={t("ph_place_name")} value={r.name} maxLength={60} onChange={(e) => setRows((rs) => rs.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} />
            <PlaceField
              label={t("place_pick_map")}
              placeholder={t("f_address_ph")}
              value={r.point}
              onChange={(p) => setRows((rs) => rs.map((x, k) => (k === i ? { ...x, point: p } : x)))}
              places={[]}
              icon={<Icon name="pin" />}
            />
          </div>
        ))}
      </div>
      <div className="welcome__acts">
        <button type="button" className="btn btn--primary btn--lg" onClick={save} disabled={busy || !any}>
          <Icon name="check" />
          {t("wel_save")}
        </button>
        <Link to={next} className="btn btn--ghost btn--lg">
          {t("wel_skip")}
          <Icon name="arrow" />
        </Link>
      </div>
    </div>
  );
}
