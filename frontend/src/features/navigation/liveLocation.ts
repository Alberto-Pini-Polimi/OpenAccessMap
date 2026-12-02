import type { Motion } from "./kalman";
import { PositionFusion } from "./fusion";

/**
 * Posizione dal vivo, condivisa da tutta l'app (mappa e navigatore usano lo stesso GPS).
 *
 * Per la massima precisione:
 * - GPS ad alta precisione e nessun punto vecchio (maximumAge 0);
 * - ogni punto passa dal filtro di Kalman (kalman.ts), che toglie il tremolio e scarta i salti;
 * - la direzione viene dal movimento quando si cammina, dalla bussola del telefono da fermi;
 * - sensori di movimento: da fermi il pallino non trema; camminando ogni passo lo sposta
 *   nella direzione della bussola anche tra un punto GPS e l'altro (o sotto i portici,
 *   dove il GPS si perde). In carrozzina i passi non si usano.
 */

export type LiveStatus = "off" | "searching" | "on" | "denied" | "unavailable";

export interface LiveState {
  status: LiveStatus;
  lat?: number;
  lon?: number;
  /** raggio del cerchio da mostrare, in metri: la posizione vera vi cade ~95% delle volte
   *  (tarato in simulazione, vedi sim/fusion.eval.test.ts) */
  acc?: number;
  /** precisione dichiarata dall'ultimo punto del GPS, in metri */
  rawAcc?: number;
  /** direzione in gradi da nord (0-360), se nota */
  heading?: number | null;
  /** velocità in m/s */
  speed?: number | null;
  t?: number;
  /** stato dai sensori di movimento */
  motion?: Motion;
  /** passi contati da quando è acceso */
  steps?: number;
}

type Listener = (s: LiveState) => void;

const listeners = new Set<Listener>();
const fusion = new PositionFusion();
let state: LiveState = { status: "off" };
let watchId: number | null = null;
let compassOn = false;
let motionOn = false;

function emit(patch: Partial<LiveState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l(state));
}

function heading(): number | null {
  return fusion.heading(Date.now());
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
/**
 * In carrozzina i passi non esistono: si usano i sensori solo per capire se si è fermi.
 * Due livelli: il profilo dell'utente (vale ovunque, anche sulla mappa fuori dal navigatore) e
 * la scelta del navigatore per il percorso aperto, che vince finché non la si toglie con null.
 */
let profileSteps = true;
let navSteps: boolean | null = null;

function applySteps() {
  fusion.setStepsEnabled(navSteps ?? profileSteps);
}

/** Dal profilo: false se l'utente si muove in carrozzina. */
export function setProfileStepMode(enabled: boolean) {
  profileSteps = enabled;
  applySteps();
}

/** Dal navigatore, per il percorso aperto; null torna al profilo. */
export function setStepMode(enabled: boolean | null) {
  navSteps = enabled;
  applySteps();
}

/** Se i passi spostano la posizione in questo momento (per i test). */
export function stepsEnabled(): boolean {
  return navSteps ?? profileSteps;
}

export function startLive() {
  void startCompass();
  void startMotion();
  if (watchId != null) return;
  if (!("geolocation" in navigator)) {
    emit({ status: "unavailable" });
    return;
  }
  fusion.reset();
  emit({ status: "searching" });
  watchId = navigator.geolocation.watchPosition(
    (p) => {
      const c = p.coords;
      // Orologio unico per GPS e sensori: Date.now() (p.timestamp può differire di qualche ms).
      const est = fusion.onFix({ lat: c.latitude, lon: c.longitude, acc: c.accuracy, t: Date.now(), speed: c.speed, heading: c.heading });
      if (!est) return;
      emit({ status: "on", lat: est.lat, lon: est.lon, acc: fusion.shownAcc(), rawAcc: c.accuracy, speed: c.speed, heading: heading(), t: est.t });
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
  stopMotion();
  fusion.reset();
  emit({ status: "off", lat: undefined, lon: undefined, acc: undefined, heading: null });
}

// ---------- passi ----------

function onMotion(e: DeviceMotionEvent) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null || a.y == null || a.z == null) return;
  const before = fusion.getMotion();
  const est = fusion.onAccel(a.x, a.y, a.z, Date.now());
  if (state.status !== "on") return;
  if (est) emit({ lat: est.lat, lon: est.lon, acc: fusion.shownAcc(), steps: fusion.steps, t: est.t, motion: fusion.getMotion() });
  else if (fusion.getMotion() !== before) emit({ motion: fusion.getMotion() });
}

async function startMotion() {
  if (motionOn || typeof window === "undefined" || !("DeviceMotionEvent" in window)) return;
  const DME = window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
  try {
    if (typeof DME.requestPermission === "function" && (await DME.requestPermission()) !== "granted") return;
  } catch {
    return;
  }
  motionOn = true;
  window.addEventListener("devicemotion", onMotion);
}

function stopMotion() {
  if (!motionOn) return;
  motionOn = false;
  window.removeEventListener("devicemotion", onMotion);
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
  // la fusione ammorbidisce il tremolio dell'ago
  fusion.onCompass(h);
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

  window.removeEventListener("deviceorientationabsolute", onOrient as EventListener);
  window.removeEventListener("deviceorientation", onOrient as EventListener);
}
