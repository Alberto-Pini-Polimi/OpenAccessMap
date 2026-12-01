import { Link } from "react-router";
import { useI18n } from "../i18n";
import { Icon } from "../components/Icon";
import { Sign } from "../components/Sign";
import { signFor } from "../features/signs/registry";
import { MapBand } from "../components/MapBand";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <section className="nf">
      <Sign sign={signFor("obstacle", "")} size={120} />
      <h1 className="nf__title">404</h1>
      <p className="nf__h">{t("nf_h1")}</p>
      <p className="nf__p">{t("nf_p")}</p>
      <Link to="/" className="btn btn--primary btn--lg">
        <Icon name="home" />
        {t("nf_back")}
      </Link>
      <MapBand center={[9.2107, 45.4803]} bearing={30} />
    </section>
  );
}
