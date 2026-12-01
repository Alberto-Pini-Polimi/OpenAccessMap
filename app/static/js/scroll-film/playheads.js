// playheads.js: decide quale fotogramma mostrare in funzione della posizione di scroll.
//
// Pattern Strategy: due "testine di lettura" intercambiabili.
//
//   SmoothedPlayhead  segue lo scroll con un leggero ritardo morbido (è la sensazione "di burro":
//                     la corrispondenza diretta scroll -> fotogramma sa di meccanico)
//   SteppedPlayhead   per chi ha chiesto meno movimento al sistema operativo (prefers-reduced-motion):
//                     niente scorrimento continuo, il film passa da una scena ferma alla successiva
//                     ai confini dei capitoli
//
// Entrambe lavorano in "posizione del film" da 0 a 1, non in fotogrammi: così la stessa posizione
// vale per il film desktop e per quello verticale del telefono anche se hanno lunghezze diverse.

const DEFAULT_SMOOTHING_FACTOR = 0.14;     // quota della distanza recuperata a ogni disegno
const SETTLED_DISTANCE = 0.0005;          // sotto questa distanza la testina è "arrivata"

export class SmoothedPlayhead {
  #position = 0;
  #target = 0;
  #smoothingFactor;

  constructor({ smoothingFactor = DEFAULT_SMOOTHING_FACTOR } = {}) {
    this.#smoothingFactor = smoothingFactor;
  }

  get position() { return this.#position; }
  get isSettled() { return Math.abs(this.#target - this.#position) < SETTLED_DISTANCE; }

  setTarget(filmPosition) { this.#target = filmPosition; }

  /** Salta subito alla posizione (usato con ?jump e al primo disegno). */
  jumpTo(filmPosition) { this.#target = filmPosition; this.#position = filmPosition; }

  /** Avanza di un passo verso l'obiettivo; da chiamare una volta per disegno. */
  step() {
    if (this.isSettled) { this.#position = this.#target; return; }
    this.#position += (this.#target - this.#position) * this.#smoothingFactor;
  }
}

export class SteppedPlayhead {
  #position = 0;
  #stopPositions;

  /** @param {{ stopPositions: number[] }} options posizioni (0-1) delle scene ferme, es. inizio di ogni capitolo */
  constructor({ stopPositions }) {
    this.#stopPositions = [...stopPositions].sort((first, second) => first - second);
    if (this.#stopPositions.length === 0) this.#stopPositions = [0];
  }

  get position() { return this.#position; }
  get isSettled() { return true; }

  setTarget(filmPosition) {
    // L'ultima scena ferma già raggiunta dallo scroll.
    let chosen = this.#stopPositions[0];
    for (const stop of this.#stopPositions) if (stop <= filmPosition + 1e-6) chosen = stop;
    this.#position = chosen;
  }

  jumpTo(filmPosition) { this.setTarget(filmPosition); }

  step() {}
}

/** Posizioni ferme distribuite in modo uniforme, se non ci sono capitoli dichiarati. */
export function evenlySpacedStops(count) {
  if (count <= 1) return [0];
  return Array.from({ length: count }, (_, index) => index / (count - 1));
}
