import { useI18n } from "../i18n";
import { useSession } from "../state";
import { Icon } from "./Icon";

/** Avviso quando gli orari dei mezzi sono stimati (il Comune non ha ancora pubblicato i nuovi). */
export function TimetableNotice() {
  const { t, lang } = useI18n();
  const { stats } = useSession();
  const tt = stats?.timetable;
  if (!tt?.estimated) return null;
  const d = new Date(tt.officialUntil + "T12:00:00").toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "long" });
  return (
    <p className="notice notice--warn" role="note">
      <Icon name="clock" />
      <span>{t("tt_estimated", { date: d })}</span>
    </p>
  );
}
