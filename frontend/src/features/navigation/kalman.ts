/**
 * Filtro della posizione: rende stabile e più precisa la posizione del GPS del telefono.
 *
 * Il GPS restituisce punti che saltano di qualche metro anche da fermi, e a volte un punto
 * lontano (riflessi sui palazzi, posizione dal Wi-Fi). Il filtro di Kalman unisce ogni nuovo
 * punto alla stima precedente pesandoli con la loro incertezza: un punto preciso conta molto,
 * uno impreciso poco. Tra un punto e l'altro l'incertezza cresce con la velocità massima di
 * chi cammina o va in carrozzina. I punti impossibili (salti troppo veloci) vengono scartati.
 */

export interface Fix {
  lat: number;
  lon: number;
  /** raggio di precisione dichiarato dal dispositivo, in metri */
  acc: number;
  /** istante in millisecondi */
  t: number;
  /** velocità in m/s, se il dispositivo la conosce */
  speed?: number | null;
}

export interface Estimate {
  lat: number;
  lon: number;
  /** raggio di precisione della stima, in metri */
  acc: number;
  t: number;
}

const M_PER_DEG = 111_320;

/** Movimento dai sensori: fermo, cammina (i passi spostano già la stima) o non noto. */
export type Motion = "still" | "walking" | "unknown";

export class PositionFilter {
  private motion: Motion = "unknown";
  private lat = 0;
  private lon = 0;
  /** varianza della stima in m² (negativa = nessuna stima) */
  private v = -1;
  private t = 0;
  private rejected = 0;

  /**
   * @param q velocità tipica massima in m/s (a piedi o in carrozzina, ~3 m/s)
   * @param maxSpeed oltre questa velocità apparente un salto è considerato un errore
   */
  constructor(private q = 3, private maxSpeed = 15) {}

  /** Stato di movimento dai sensori: cambia quanto ci si fida del nuovo punto GPS. */
  setMotion(m: Motion) {
    this.motion = m;
  }

  /**
   * Sposta la stima di (east, north) metri, per esempio di un passo nella direzione della bussola.
   * `sigma` è l'incertezza dello spostamento in metri. Restituisce la nuova stima.
   */
  predict(east: number, north: number, sigma: number, t: number): Estimate | null {
    if (this.v < 0) return null;
    this.lat += north / M_PER_DEG;
    this.lon += east / (M_PER_DEG * Math.cos((this.lat * Math.PI) / 180));
    this.v += sigma * sigma;
    // `t` resta quello dell'ultimo punto GPS: serve a giudicare se il prossimo punto è un salto
    // impossibile. Spostarlo qui faceva scartare il GPS che torna dopo un buco.
    void t;
    return this.estimate();
  }

  reset() {
    this.v = -1;
    this.rejected = 0;
  }

  /** Aggiunge un punto del GPS; restituisce la stima aggiornata o null se il punto è scartato. */
  update(f: Fix): Estimate | null {
    const acc = Math.max(1, f.acc);
    if (this.v < 0) return this.start(f, acc);

    const dt = Math.max(0, (f.t - this.t) / 1000);
    // Fuori uso a lungo: si riparte dal nuovo punto.
    if (dt > 60) return this.start(f, acc);

    const dist = metersBetween(this.lat, this.lon, f.lat, f.lon);
    const sigma = Math.sqrt(this.v) + acc;
    const speed = dt > 0 ? (dist - sigma) / dt : 0;
    if (dist > sigma + 5 && speed > this.maxSpeed) {
      // Salto impossibile: scartato. Se si ripete, la stima vecchia era sbagliata.
      if (++this.rejected >= 3) return this.start(f, acc);
      return null;
    }
    // Un punto molto meno preciso della stima attuale, arrivato subito dopo, non aggiunge nulla.
    if (acc > 4 * Math.sqrt(this.v) + 20 && dt < 5) return null;
    this.rejected = 0;

    // Previsione: l'incertezza cresce con il tempo trascorso.
    // Fermi: il GPS che trema non deve spostare il pallino. Camminando i passi muovono
    // già la stima, il GPS corregge solo la deriva.
    // "Fermo" vale solo se anche il GPS è d'accordo: in tram o in carrozzina il telefono può
    // stare immobile mentre la persona si muove.
    const gpsMoving = (f.speed ?? 0) > 0.8 || dist > 2 * sigma;
    const motion = this.motion === "still" && gpsMoving ? "unknown" : this.motion;
    const q = motion === "still" ? 0.15 : motion === "walking" ? 1.2 : Math.max(this.q, f.speed ?? 0);
    this.v += dt * q * q;
    // Correzione.
    const k = this.v / (this.v + acc * acc);
    this.lat += k * (f.lat - this.lat);
    this.lon += k * (f.lon - this.lon);
    this.v *= 1 - k;
    this.t = f.t;
    return this.estimate();
  }

  private start(f: Fix, acc: number): Estimate {
    this.lat = f.lat;
    this.lon = f.lon;
    this.v = acc * acc;
    this.t = f.t;
    this.rejected = 0;
    return this.estimate();
  }

  private estimate(): Estimate {
    return { lat: this.lat, lon: this.lon, acc: Math.sqrt(this.v), t: this.t };
  }
}

export function metersBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dy = (lat2 - lat1) * M_PER_DEG;
  const dx = (lon2 - lon1) * M_PER_DEG * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.hypot(dx, dy);
}
