import { PositionFilter, type Estimate, type Motion } from "./kalman";
import { StepDetector } from "./stepDetector";

/**
 * Fusione dei sensori, senza browser: GPS + accelerometro + bussola -> una posizione.
 * liveLocation.ts la collega agli eventi del telefono; la simulazione (fusion.eval.test.ts)
 * la prova su percorsi generati con errori realistici.
 */

export interface GpsFix {
  lat: number;
  lon: number;
  acc: number;
  t: number;
  speed?: number | null;
  /** direzione di marcia dal GPS, gradi da nord */
  heading?: number | null;
}

export class PositionFusion {
  readonly filter = new PositionFilter();
  private detector = new StepDetector();
  private motion: Motion = "unknown";
  private stepsEnabled = true;
  private streak = 0;
  private lastStepAt = -Infinity;
  private moveHeading: number | null = null;
  private lastMoveAt = -Infinity;
  private compass: number | null = null;
  steps = 0;
  last: Estimate | null = null;
  /** velocità dall'ultimo punto GPS (m/s verso est e nord) e istante */
  private vel: { e: number; n: number; t: number } | null = null;
  private stepMoved = false;
  /** precisione dichiarata dal GPS, ammorbidita */
  private rawAcc: number | null = null;
  /** quanto allargare la precisione del GPS per il cerchio mostrato (tarato in simulazione) */
  static CIRCLE_K = 1.7;
  /** incertezza della previsione con la velocità, come frazione dello spostamento */
  static VEL_SIGMA = 0.8;

  reset() {
    this.filter.reset();
    this.detector = new StepDetector();
    this.motion = "unknown";
    this.filter.setMotion("unknown");
    this.streak = 0;
    this.steps = 0;
    this.last = null;
    this.compass = null;
    this.moveHeading = null;
    this.vel = null;
    this.rawAcc = null;
  }

  /**
   * Raggio del cerchio da mostrare: il filtro toglie il tremolio ma non l'errore lento del GPS
   * (palazzi, riflessi), quindi il cerchio non può essere più piccolo di quello.
   */
  shownAcc(): number {
    if (!this.last) return Infinity;
    const gps = (this.rawAcc ?? this.last.acc) * PositionFusion.CIRCLE_K;
    return Math.sqrt(this.last.acc ** 2 + gps ** 2);
  }

  /** In carrozzina i passi non esistono: i sensori servono solo a capire se si è fermi. */
  setStepsEnabled(on: boolean) {
    this.stepsEnabled = on;
    this.applyMotion();
  }

  getMotion(): Motion {
    return this.motion;
  }

  /** Direzione: dal movimento se si cammina (più affidabile), altrimenti dalla bussola. */
  heading(t: number): number | null {
    if (this.moveHeading != null && t - this.lastMoveAt < 4000) return this.moveHeading;
    return this.compass;
  }

  onCompass(h: number) {
    if (this.compass == null) this.compass = h;
    else {
      const d = ((h - this.compass + 540) % 360) - 180;
      this.compass = (this.compass + d * 0.25 + 360) % 360;
    }
  }

  /** Punto del GPS; restituisce la nuova stima o null se scartato. */
  onFix(f: GpsFix): Estimate | null {
    if (f.speed != null && f.speed > 0.7 && f.heading != null && !Number.isNaN(f.heading)) {
      this.moveHeading = f.heading;
      this.lastMoveAt = f.t;
    }
    // Previsione con la velocità (tram, bici, carrozzina veloce): senza, la stima resta indietro.
    // Se i passi hanno già spostato la stima non si conta due volte.
    let predicted = false;
    if (this.vel && this.last && !this.stepMoved) {
      const dt = Math.min(5, (f.t - this.vel.t) / 1000);
      if (dt > 0) {
        this.filter.predict(this.vel.e * dt, this.vel.n * dt, PositionFusion.VEL_SIGMA * Math.hypot(this.vel.e, this.vel.n) * dt, f.t - 1);
        predicted = true;
      }
    }
    this.stepMoved = false;
    // Con la velocità già prevista l'incertezza rimasta è solo il cambio di velocità:
    // non serve gonfiarla con la velocità intera.
    const e = this.filter.update({ lat: f.lat, lon: f.lon, acc: f.acc, t: f.t, speed: predicted ? null : f.speed });
    if (e) {
      this.last = e;
      this.rawAcc = this.rawAcc == null ? f.acc : this.rawAcc + 0.2 * (f.acc - this.rawAcc);
    }
    if (f.speed != null && f.speed > 0.7 && f.heading != null && !Number.isNaN(f.heading)) {
      const r = (f.heading * Math.PI) / 180;
      this.vel = { e: f.speed * Math.sin(r), n: f.speed * Math.cos(r), t: f.t };
    } else this.vel = null;
    return e;
  }

  /** Campione dell'accelerometro (con gravità). Restituisce la stima se un passo l'ha spostata. */
  onAccel(x: number, y: number, z: number, t: number): Estimate | null {
    const step = this.detector.push(x, y, z, t);
    const m: Motion = this.detector.still(t) ? "still" : this.detector.walking(t) ? "walking" : "unknown";
    if (m !== this.motion) {
      this.motion = m;
      this.applyMotion();
    }
    if (!step) return null;
    const gap = t - this.lastStepAt;
    // Cadenza da camminata per almeno 3 passi di fila: spinte della carrozzina o scossoni no.
    this.streak = gap > 350 && gap < 850 ? this.streak + 1 : 1;
    this.lastStepAt = t;
    this.steps++;
    const h = this.heading(t);
    if (!this.stepsEnabled || this.streak < 3 || h == null || !this.last) return null;
    const r = (h * Math.PI) / 180;
    const e = this.filter.predict(step.length * Math.sin(r), step.length * Math.cos(r), 0.2 + 0.15 * step.length, t);
    if (e) {
      this.last = e;
      this.stepMoved = true;
    }
    return e;
  }

  private applyMotion() {
    const m = this.motion;
    this.filter.setMotion(this.stepsEnabled ? m : m === "walking" ? "unknown" : m);
  }
}
