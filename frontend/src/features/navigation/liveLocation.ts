import { PositionFilter } from "./kalman";

/**
 * Posizione dal vivo, condivisa da tutta l'app (mappa e navigatore usano lo stesso GPS).
 *
 * Per la massima precisione:
 * - GPS ad alta precisione e nessun punto vecchio (maximumAge 0);
 * - ogni punto passa dal filtro di Kalman (kalman.ts), che toglie il tremolio e scarta i salti;
 * - la direzione viene dal movimento quando si cammina, dalla bussola del telefono da fermi.
 */

export type LiveStatus = "off" | "searching" | "on" | "denied" | "unavailable";

export interface LiveState {
  status: LiveStatus;
  lat?: number;
  lon?: number;
  /** raggio di precisione della stima, in metri */
  acc?: number;
  /** precisione dichiarata dall'ultimo punto del GPS, in metri */
  rawAcc?: number;
  /** direzione in gradi da nord (0-360), se nota */
  heading?: number | null;
  /** velocità in m/s */
  speed?: number | null;
  t?: number;
}

type Listener = (s: LiveState) => void;

const listeners = new Set<Listener>();
const filter = new PositionFilter();
let state: LiveState = { status: "off" };
let watchId: number | null = null;
let compassOn = false;
let compassHeading: number | null = null;
let moveHeading: number | null = null;
let lastMoveAt = 0;

function emit(patch: Partial<LiveState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l(state));
}

function heading(): number | null {
  // Camminando la direzione del movimento è più affidabile della bussola (disturbata dal metallo).
  if (moveHeading != null && Date.now() - lastMoveAt < 4000) return moveHeading;
  return compassHeading;
}

export function liveState(): LiveState {
  return state;
}

export function subscribeLive(l: Listener): () => void {
  listeners.add(l);
  l(state);
  return () => listeners.delete(l);
}

/**
 * Avvia GPS e bussola. Va chiamata da un tocco dell'utente: su iPhone la bussola chiede il
 * permesso solo in risposta a un gesto.
 */
export function startLive() {
  void startCompass();
  if (watchId != null) return;
  if (!("geolocation" in navigator)) {
    emit({ status: "unavailable" });
    return;
  }
  filter.reset();
  emit({ status: "searching" });
  watchId = navigator.geolocation.watchPosition(
    (p) => {
      const c = p.coords;
      const est = filter.update({ lat: c.latitude, lon: c.longitude, acc: c.accuracy, t: p.timestamp, speed: c.speed });
      if (c.speed != null && c.speed > 0.7 && c.heading != null && !Number.isNaN(c.heading)) {
        moveHeading = c.heading;
        lastMoveAt = Date.now();
      }
      if (!est) return;
      emit({ status: "on", lat: est.lat, lon: est.lon, acc: est.acc, rawAcc: c.accuracy, speed: c.speed, heading: heading(), t: est.t });
    },
    (e) => {
      if (e.code === e.PERMISSION_DENIED) {
        stopLive();
        emit({ status: "denied" });
      } else if (state.status !== "on") {
        // Timeout o segnale assente: il GPS continua a cercare.
        emit({ status: "searching" });
      }
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
  );
}

export function stopLive() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  stopCompass();
  filter.reset();
  emit({ status: "off", lat: undefined, lon: undefined, acc: undefined, heading: null });
}

// ---------- bussola ----------

type OrientEvent = DeviceOrientationEvent & { webkitCompassHeading?: number };

function onOrient(e: OrientEvent) {
  let h: number | null = null;
  if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading; // iPhone
  else if (e.absolute && e.alpha != null) h = (360 - e.alpha) % 360; // Android
  if (h == null) return;
  const screen = (window.screen?.orientation?.angle ?? 0) % 360;
  h = (h + screen + 360) % 360;
  // Ammorbidisce il tremolio dell'ago, gestendo il passaggio 359 -> 0.
  if (compassHeading == null) compassHeading = h;
  else {
    const d = ((h - compassHeading + 540) % 360) - 180;
    compassHeading = (compassHeading + d * 0.25 + 360) % 360;
  }
  if (state.status === "on") {
    const hh = heading();
    if (hh != null && (state.heading == null || Math.abs(((hh - state.heading + 540) % 360) - 180) > 2)) emit({ heading: hh });
  }
}

async function startCompass() {
  if (compassOn || typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return;
  const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
  try {
    if (typeof DOE.requestPermission === "function" && (await DOE.requestPermission()) !== "granted") return;
  } catch {
    return;
  }
  compassOn = true;
  // "deviceorientationabsolute" dà il nord vero su Android; su iPhone basta "deviceorientation".
  window.addEventListener("deviceorientationabsolute", onOrient as EventListener);
  window.addEventListener("deviceorientation", onOrient as EventListener);
}

function stopCompass() {
  if (!compassOn) return;
  compassOn = false;
  compassHeading = null;
  window.removeEventListener("deviceorientationabsolute", onOrient as EventListener);
  window.removeEventListener("deviceorientation", onOrient as EventListener);
}
