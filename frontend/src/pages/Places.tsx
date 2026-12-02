import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import type { Map as MLMap, GeoJSONSource } from "maplibre-gl";
import * as maplibregl from "maplibre-gl";
import { useI18n } from "../i18n";
import { useSession, useToast } from "../app/state";
import { api, ApiError, errorKey, type GeoPoint, type Place } from "../api/client";
import { Field, PlaceField } from "../components/Form";
import { Icon } from "../components/Icon";
import { Dialog } from "../components/Dialog";
import { MapView } from "../features/map/MapView";
import { useNoPageZoom } from "../lib/useNoPageZoom";
import { Sheet, type SheetState } from "../components/Sheet";
import { ensureSign, signKey } from "../features/map/signImages";
import { encodePoint } from "../lib/points";

const PIN = { container: "c-terminal" as const, pictogram: "p-arrive" as const, priority: 4, kindLabel: "" };

export default function Places() {
  const { t, n } = useI18n();
  const { places, setPlaces } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [point, setPoint] = useState<GeoPoint | null>(null);
  const [label, setLabel] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [toDelete, setToDelete] = useState<Place | null>(null);
  const mapRef = useRef<MLMap | null>(null);
  useNoPageZoom();
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState<SheetState>("half");

  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource("places") as GeoJSONSource | undefined;
    if (!ready || !map || !src) return;
    src.setData({
      type: "FeatureCollection",
      features: places.map((p) => ({ type: "Feature", properties: { label: p.label }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })),
    });
    if (places.length) {
      const b = new maplibregl.LngLatBounds();
      places.forEach((p) => b.extend([p.lon, p.lat]));
      map.fitBounds(b, { padding: 90, maxZoom: 15.5, pitch: 45, duration: 900 });
    }
  }, [places, ready]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!point) return setErr({ place: t("err_pick_place") });
    if (!label.trim()) return setErr({ label: t("err_place_name") });
    try {
      const r = await api.addPlace(label.trim(), point.lat, point.lon);
      setPlaces(r.places);
      setPoint(null);
      setLabel("");
      setErr({});
      toast(t("ok_place_added"));
    } catch (x) {
      setErr({ [x instanceof ApiError && x.field ? x.field : "label"]: t(errorKey(x)) });
    }
  };
  const rename = async (p: Place) => {
    try {
      const r = await api.renamePlace(p.id, draft.trim());
      setPlaces(r.places);
      setEditing(null);
      toast(t("ok_place_renamed"));
    } catch (x) {
      toast(t(errorKey(x)), "error");
    }
  };
  const remove = async () => {
    if (!toDelete) return;
    try {
      const r = await api.deletePlace(toDelete.id);
      setPlaces(r.places);
      toast(t("ok_place_deleted"));
    } catch (x) {
      toast(t(errorKey(x)), "error");
    } finally {
      setToDelete(null);
    }
  };

  return (
    <div className="split">
      <Sheet state={sheet} onState={setSheet} label={t("places_h1")}>
        <div className="placespage">
          <header className="planner__head">
            <h1 className="planner__title"><span className="hicon" aria-hidden="true"><Icon name="places" /></span>{t("places_h1")}</h1>
            <p className="planner__sub">
              {t("places_p")} <span className="tag">{t("places_count", { n: places.length })}</span>
            </p>
          </header>
          <form className="cellform" onSubmit={add} noValidate>
            <h2 className="cellform__h">
              <Icon name="plus" />
              {t("places_add")}
            </h2>
            <PlaceField
              label={t("place_pick_map")}
              placeholder={t("f_address_ph")}
              value={point}
              onChange={(p) => {
                setPoint(p);
                if (p && !label) setLabel(p.label ?? "");
              }}
              places={[]}
              icon={<Icon name="pin" />}
              error={err.place}
            />
            <Field label={t("f_place_name")} icon="edit" placeholder={t("ph_place_name")} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} error={err.label} />
            <button type="submit" className="btn btn--primary">
              <Icon name="check" />
              {t("places_add_btn")}
            </button>
          </form>
          {places.length === 0 ? (
            <p className="hcell__empty">{t("places_empty")}</p>
          ) : (
            <ul className="placelist">
              {places.map((p) => (
                <li key={p.id} className="placelist__item">
                  <span className="saved__pin">
                    <Icon name="pin" />
                  </span>
                  {editing === p.id ? (
                    <form
                      className="placelist__edit"
                      onSubmit={(e) => {
                        e.preventDefault();
                        rename(p);
                      }}
                    >
                      <input aria-label={t("f_place_name")} placeholder={t("ph_place_name")} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={60} autoFocus />
                      <button type="submit" className="iconbtn" aria-label={t("rename")}>
                        <Icon name="check" />
                      </button>
                      <button type="button" className="iconbtn" onClick={() => setEditing(null)} aria-label={t("cancel")}>
                        <Icon name="close" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className="placelist__name">
                        <span className="placelist__label">{p.label}</span>
                        <small>
                          {n(Number(p.lat.toFixed(4)))}, {n(Number(p.lon.toFixed(4)))}
                        </small>
                      </span>
                      <button type="button" className="iconbtn" onClick={() => nav(`/plan?to=${encodeURIComponent(encodePoint(p))}`)} aria-label={`${t("home_go_to")}: ${p.label}`}>
                        <Icon name="route" />
                      </button>
                      <button
                        type="button"
                        className="iconbtn"
                        onClick={() => {
                          setEditing(p.id);
                          setDraft(p.label);
                        }}
                        aria-label={`${t("rename")}: ${p.label}`}
                      >
                        <Icon name="edit" />
                      </button>
                      <button type="button" className="iconbtn iconbtn--danger" onClick={() => setToDelete(p)} aria-label={`${t("delete")}: ${p.label}`}>
                        <Icon name="trash" />
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Sheet>
      <section className="split__map" aria-label={t("places_h1")}>
        <MapView
          camera={{ center: [9.19, 45.4642], zoom: 12.8, pitch: 40 }}
          label={t("places_h1")}
          onReady={async (map) => {
            await ensureSign(map, PIN, 40);
            map.addSource("places", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
            map.addLayer({
              id: "places",
              type: "symbol",
              source: "places",
              layout: {
                "icon-image": signKey(PIN),
                "icon-anchor": "bottom",
                "icon-allow-overlap": true,
                "text-field": ["get", "label"],
                "text-font": ["Noto Sans Bold"],
                "text-size": 13,
                "text-offset": [0, 0.6],
                "text-anchor": "top",
              },
              paint: { "text-color": "#15181c", "text-halo-color": "#f3f4f1", "text-halo-width": 2 },
            });
            mapRef.current = map;
            setReady(true);
          }}
          fallback={<div className="map-missing">{t("no_webgl")}</div>}
        />
      </section>
      <Dialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={t("delete_confirm_h")}
        icon="trash"
        size="sm"
        actions={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setToDelete(null)}>
              {t("cancel")}
            </button>
            <button type="button" className="btn btn--danger" onClick={remove}>
              <Icon name="trash" />
              {t("delete")}
            </button>
          </>
        }
      >
        <p className="dialog__lead">{toDelete?.label}</p>
      </Dialog>
    </div>
  );
}
