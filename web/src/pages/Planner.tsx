import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { Map as MLMap, GeoJSONSource } from "maplibre-gl";
import { useI18n } from "../i18n";
import { useSession } from "../state";
import type { GeoPoint } from "../api/client";
import { PlaceField, SpeedField, Toggle } from "../components/Form";
import { Icon } from "../components/Icon";
import { Sign } from "../components/Sign";
import { ExampleCards } from "../components/ExampleCards";
import { TimetableNotice } from "../components/TimetableNotice";
import { Sheet, type SheetState } from "../components/Sheet";
import { MapView } from "../map/MapView";
import { useNoPageZoom } from "../lib/useNoPageZoom";
import { signKey } from "../map/signImages";
import { START_SIGN, END_SIGN } from "../signs/registry";
import { decodePoint, encodePoint } from "../lib/points";

export default function Planner() {
  const { t } = useI18n();
  const { user, places } = useSession();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [from, setFrom] = useState<GeoPoint | null>(() => decodePoint(params.get("from")));
  const [to, setTo] = useState<GeoPoint | null>(() => decodePoint(params.get("to")));
  const [wheel, setWheel] = useState(user?.prefs.wheelchair ?? true);
  const [foot, setFoot] = useState(user?.prefs.onFoot ?? false);
  const [speed, setSpeed] = useState(user?.prefs.speed ?? 4);
  const [errors, setErrors] = useState<{ from?: string; to?: string }>({});
  const mapRef = useRef<MLMap | null>(null);
  useNoPageZoom();
  const [sheet, setSheet] = useState<SheetState>("half");

  useEffect(() => {
    if (!user) return;
    setWheel(user.prefs.wheelchair);
    setFoot(user.prefs.onFoot);
    setSpeed(user.prefs.speed);
  }, [user]);

  // Punti sulla mappa e inquadratura.
  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource("pts") as GeoJSONSource | undefined;
    if (!map || !src) return;
    const feats: GeoJSON.Feature[] = [];
    if (from) feats.push({ type: "Feature", properties: { icon: signKey(START_SIGN) }, geometry: { type: "Point", coordinates: [from.lon, from.lat] } });
    if (to) feats.push({ type: "Feature", properties: { icon: signKey(END_SIGN) }, geometry: { type: "Point", coordinates: [to.lon, to.lat] } });
    src.setData({ type: "FeatureCollection", features: feats });
    if (from && to) {
      map.fitBounds(
        [
          [Math.min(from.lon, to.lon), Math.min(from.lat, to.lat)],
          [Math.max(from.lon, to.lon), Math.max(from.lat, to.lat)],
        ],
        { padding: 120, maxZoom: 16, pitch: 50, duration: 1200 },
      );
    } else if (from || to) {
      const p = (from ?? to)!;
      map.flyTo({ center: [p.lon, p.lat], zoom: 16, pitch: 55, duration: 1200 });
    }
  }, [from, to]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const errs = { from: from ? undefined : t("e_pick_from"), to: to ? undefined : t("e_pick_to") };
    setErrors(errs);
    if (!from || !to) return;
    const q = new URLSearchParams({ from: encodePoint(from), to: encodePoint(to), wheel: wheel ? "1" : "0", foot: foot ? "1" : "0", speed: String(speed) });
    if (!user) {
      nav(`/signup?next=${encodeURIComponent(`/route?${q}`)}`);
      return;
    }
    nav(`/route?${q}`);
  };

  return (
    <div className="split">
      <Sheet state={sheet} onState={setSheet} label={t("plan_h1")}>
        <form className="planner" onSubmit={submit} noValidate>
          <header className="planner__head">
            <h1 className="planner__title"><span className="hicon" aria-hidden="true"><Icon name="route" /></span>{t("plan_h1")}</h1>
            <p className="planner__sub">{t("plan_sub")}</p>
          </header>
          <TimetableNotice />
          {!user && (
            <p className="notice">
              <Icon name="info" />
              <span>
                {t("plan_login")} <Link to="/login?next=/plan">{t("nav_login")}</Link>
              </span>
            </p>
          )}
          <div className="planner__points">
            <PlaceField label={t("f_from")} placeholder={t("plan_from_ph")} value={from} onChange={setFrom} places={places} icon={<Sign sign={START_SIGN} size={30} />} error={errors.from} />
            <button
              type="button"
              className="planner__swap iconbtn"
              onClick={() => {
                setFrom(to);
                setTo(from);
              }}
              aria-label={t("swap")}
            >
              <Icon name="swap" />
            </button>
            <PlaceField label={t("f_to")} placeholder={t("plan_to_ph")} value={to} onChange={setTo} places={places} icon={<Sign sign={END_SIGN} size={30} />} error={errors.to} />
          </div>
          <fieldset className="fieldset">
            <legend className="fieldset__legend"><span className="hicon" aria-hidden="true"><Icon name="speed" /></span>{t("opts_h")}</legend>
            <Toggle checked={wheel} onChange={setWheel} label={t("opt_wheel")} hint={t("opt_wheel_hint")} pict="p-wheelchair" />
            <Toggle checked={foot} onChange={setFoot} label={t("opt_foot")} hint={t("opt_foot_hint")} pict="p-walk" />
            <SpeedField value={speed} onChange={setSpeed} />
          </fieldset>
          <button type="submit" className="btn btn--primary btn--lg btn--block">
            <Icon name="route" />
            {t("find_route")}
          </button>
          {!user && <p className="field__hint">{t("plan_need_account")}</p>}
          {!user && (
            <div className="planner__examples">
              <h2 className="planner__h2">{t("home_examples")}</h2>
              <ExampleCards limit={3} />
            </div>
          )}
        </form>
      </Sheet>
      <section className="split__map" aria-label={t("map_preview")}>
        <MapView
          camera={{ center: [9.19, 45.4642], zoom: 13.2, pitch: 45, bearing: -12 }}
          label={t("map_preview")}
          onReady={(map) => {
            map.addSource("pts", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
            map.addLayer({ id: "pts", type: "symbol", source: "pts", layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true, "icon-anchor": "bottom" } });
            mapRef.current = map;
            setFrom((f) => (f ? { ...f } : f));
          }}
          fallback={<div className="map-missing">{t("no_webgl")}</div>}
        />
      </section>
    </div>
  );
}
