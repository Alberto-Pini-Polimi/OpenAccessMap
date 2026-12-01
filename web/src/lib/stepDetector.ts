/**
 * Contapassi dall'accelerometro del telefono.
 *
 * Camminando l'accelerazione verticale sale e scende a ogni passo (circa 1,5-2,5 passi al
 * secondo). Si ammorbidisce il segnale, si cerca un picco sopra la soglia seguito da una valle,
 * e si accetta un passo solo se è passato abbastanza tempo dal precedente.
 * La lunghezza del passo viene dall'ampiezza del picco (modello di Weinberg).
 *
 * Serve anche a capire se si è fermi: senza passi da qualche secondo il GPS che "trema"
 * non sposta il pallino.
 */

export interface StepEvent {
  t: number;
  /** lunghezza stimata del passo, in metri */
  length: number;
}

const G = 9.81;

export class StepDetector {
  private smooth = 0;
  private hasSmooth = false;
  private max = -Infinity;
  private min = Infinity;
  private rising = false;
  private lastStep = -Infinity;
  private lastActivity = -Infinity;

  /**
   * @param threshold picco minimo sopra la gravità, in m/s²
   * @param minGap tempo minimo tra due passi, in ms (oltre 3,3 passi al secondo non si cammina)
   * @param k coefficiente del modello di Weinberg
   */
  constructor(private threshold = 1.0, private minGap = 300, private k = 0.48) {}

  /**
   * Aggiunge un campione (accelerazione con gravità, m/s²). Restituisce il passo se appena
   * completato.
   */
  push(ax: number, ay: number, az: number, t: number): StepEvent | null {
    const mag = Math.sqrt(ax * ax + ay * ay + az * az) - G;
    if (!this.hasSmooth) {
      this.smooth = mag;
      this.hasSmooth = true;
    } else this.smooth += 0.3 * (mag - this.smooth);
    const a = this.smooth;
    if (Math.abs(a) > 0.4) this.lastActivity = t;

    if (a > this.max) this.max = a;
    if (a < this.min) this.min = a;

    let step: StepEvent | null = null;
    if (a > this.threshold) this.rising = true;
    // il passo si conta quando, dopo il picco, il segnale torna sotto lo zero
    if (this.rising && a < 0) {
      this.rising = false;
      if (t - this.lastStep >= this.minGap && this.max - this.min > this.threshold * 1.5) {
        const len = this.k * Math.pow(this.max - this.min, 0.25);
        step = { t, length: Math.min(0.95, Math.max(0.35, len)) };
        this.lastStep = t;
      }
      this.max = -Infinity;
      this.min = a;
    }
    return step;
  }

  /** Fermi: nessun passo e telefono quasi immobile da almeno `ms` millisecondi. */
  still(t: number, ms = 2500): boolean {
    return t - this.lastStep > ms && t - this.lastActivity > 1200;
  }

  /** Passi recenti: si sta camminando. */
  walking(t: number, ms = 1500): boolean {
    return t - this.lastStep < ms;
  }
}
