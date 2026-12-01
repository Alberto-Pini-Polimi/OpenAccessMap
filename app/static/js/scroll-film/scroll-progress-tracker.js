// scroll-progress-tracker.js: misura quanto della sezione del film è stato percorso (da 0 a 1).
//
// Pattern Observer: è il "soggetto". Chi deve reagire allo scroll (testi sovrapposti, header,
// indicatore dei capitoli, dissolvenza finale) si iscrive con subscribe() invece di ascoltare lo
// scroll per conto suo. Un solo calcolo per disegno, tanti ascoltatori, nessuno che si conosce.
//
// Non ascolta l'evento "scroll": viene interrogato dal ciclo di disegno (update()), così funziona
// uguale con lo scroll nativo e con Lenis (lo scroll morbido), che muove la pagina vera.
//
// La sezione del film è alta (es. 850vh) e contiene uno "stage" incollato in cima allo schermo
// (position: sticky). Il progresso è 0 quando la sezione arriva in cima, 1 quando sta per uscire.

export class ScrollProgressTracker {
  #section;
  #listeners = new Set();
  #progress = 0;

  /** @param {HTMLElement} section la sezione alta che contiene il film */
  constructor(section) {
    this.#section = section;
  }

  get progress() { return this.#progress; }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Ricalcola il progresso e avvisa gli iscritti se è cambiato. Restituisce il progresso. */
  update() {
    const sectionBox = this.#section.getBoundingClientRect();
    const scrollableDistance = sectionBox.height - window.innerHeight;
    const travelled = -sectionBox.top;
    const progress = scrollableDistance > 0 ? Math.min(1, Math.max(0, travelled / scrollableDistance)) : 0;
    if (progress !== this.#progress) {
      this.#progress = progress;
      for (const listener of this.#listeners) listener(progress);
    }
    return progress;
  }

  /** Avvisa tutti anche se il progresso non è cambiato (dopo un cambio di variante o al primo disegno). */
  notifyAll() {
    for (const listener of this.#listeners) listener(this.#progress);
  }
}
