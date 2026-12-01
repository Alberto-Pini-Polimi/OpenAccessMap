// overlays.js: gli elementi che stanno SOPRA il film e reagiscono al progresso.
// Ognuno è un osservatore (pattern Observer) di ScrollProgressTracker: riceve il progresso e si
// aggiorna. Nessuno conosce gli altri. Per aggiungere un nuovo elemento reattivo si scrive una
// nuova classe con un metodo update(progress) e la si iscrive: il resto non cambia.
//
//   StoryBeats        i testi sovrapposti che compaiono e scompaiono (i "beat")
//   ChapterIndicator  etichetta del capitolo e barra di avanzamento
//   AdaptiveHeader    l'intestazione che cambia colore se il film sotto è chiaro o scuro
//   SeamFade          la dissolvenza finale verso il colore della sezione successiva

// ---------------------------------------------------------------------------------------------
// Beat: testi sovrapposti
// ---------------------------------------------------------------------------------------------

const HOLDS_UNTIL_END = 1.5;     // data-beat-out maggiore di questo: il testo resta fino alla fine

/**
 * Opacità di un beat a una certa posizione: sale da `fadeInStart` a `peak`, scende fino a `fadeOutEnd`.
 * @param {{ fadeInStart:number, peak:number, fadeOutEnd:number }} beat
 * @param {number} progress
 */
export function beatOpacity({ fadeInStart, peak, fadeOutEnd }, progress) {
  if (progress < fadeInStart || progress > fadeOutEnd) return 0;
  if (progress < peak) return (progress - fadeInStart) / Math.max(1e-4, peak - fadeInStart);
  if (fadeOutEnd > HOLDS_UNTIL_END) return 1;
  return 1 - (progress - peak) / Math.max(1e-4, fadeOutEnd - peak);
}

export class StoryBeats {
  #beats;
  #liftPixels;

  /**
   * Ogni elemento dichiara la sua finestra con attributi data:
   *   <div class="beat" data-beat-in="0.16" data-beat-peak="0.23" data-beat-out="0.31">...</div>
   * Il beat d'apertura deve essere visibile a scroll 0: data-beat-in="-0.1" data-beat-peak="0".
   */
  constructor(elements, { liftPixels = 24, isReducedMotion = false } = {}) {
    this.#liftPixels = isReducedMotion ? 0 : liftPixels;
    this.#beats = [...elements].map((element) => ({
      element,
      fadeInStart: Number(element.dataset.beatIn),
      peak: Number(element.dataset.beatPeak),
      fadeOutEnd: Number(element.dataset.beatOut),
    }));
    for (const beat of this.#beats) {
      if ([beat.fadeInStart, beat.peak, beat.fadeOutEnd].some(Number.isNaN)) {
        console.warn('Beat senza data-beat-in/peak/out validi:', beat.element);
      }
    }
  }

  update(progress) {
    for (const beat of this.#beats) {
      const opacity = beatOpacity(beat, progress);
      beat.element.style.opacity = opacity.toFixed(3);
      beat.element.style.transform = `translateY(${((1 - opacity) * this.#liftPixels).toFixed(1)}px)`;
      beat.element.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      beat.element.toggleAttribute('aria-hidden', opacity === 0);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Indicatore dei capitoli
// ---------------------------------------------------------------------------------------------

export class ChapterIndicator {
  #labelElement;
  #barElement;
  #chapters;
  #currentChapterIndex = -1;

  /** @param {{ labelElement?: HTMLElement, barElement?: HTMLElement, chapters: {title:string, startsAt:number}[] }} options */
  constructor({ labelElement, barElement, chapters }) {
    this.#labelElement = labelElement;
    this.#barElement = barElement;
    this.#chapters = [...chapters].sort((first, second) => first.startsAt - second.startsAt);
  }

  update(progress) {
    let chapterIndex = 0;
    this.#chapters.forEach((chapter, index) => { if (progress >= chapter.startsAt) chapterIndex = index; });
    if (chapterIndex !== this.#currentChapterIndex && this.#labelElement) {
      this.#currentChapterIndex = chapterIndex;
      this.#labelElement.textContent = this.#chapters[chapterIndex]?.title ?? '';
    }
    if (this.#barElement) this.#barElement.style.transform = `scaleX(${progress.toFixed(4)})`;
  }
}

// ---------------------------------------------------------------------------------------------
// Header adattivo
// ---------------------------------------------------------------------------------------------

const DEFAULT_SAMPLE_INTERVAL_MS = 180;
const DEFAULT_LIGHT_LUMINANCE_THRESHOLD = 138;   // su 255: sopra, il film in alto è "chiaro"
const SAMPLE_STRIP_HEIGHT_RATIO = 0.12;
const SAMPLE_WIDTH = 16;
const SAMPLE_HEIGHT = 4;

export class AdaptiveHeader {
  #header;
  #canvas;
  #lightClassName;
  #luminanceThreshold;
  #sampleIntervalMs;
  #lastSampleTime = 0;
  #sampleContext;
  #isDisabled = false;

  constructor(header, canvas, {
    lightClassName = 'site-header--on-light',
    luminanceThreshold = DEFAULT_LIGHT_LUMINANCE_THRESHOLD,
    sampleIntervalMs = DEFAULT_SAMPLE_INTERVAL_MS,
  } = {}) {
    this.#header = header;
    this.#canvas = canvas;
    this.#lightClassName = lightClassName;
    this.#luminanceThreshold = luminanceThreshold;
    this.#sampleIntervalMs = sampleIntervalMs;
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = SAMPLE_WIDTH;
    sampleCanvas.height = SAMPLE_HEIGHT;
    this.#sampleContext = sampleCanvas.getContext('2d', { willReadFrequently: true });
  }

  /** Campiona la striscia alta del film (non a ogni disegno: ogni ~180 ms basta). */
  update(_progress, now = performance.now()) {
    if (this.#isDisabled || now - this.#lastSampleTime < this.#sampleIntervalMs) return;
    this.#lastSampleTime = now;
    try {
      const stripHeight = Math.max(1, Math.round(this.#canvas.height * SAMPLE_STRIP_HEIGHT_RATIO));
      this.#sampleContext.drawImage(this.#canvas, 0, 0, this.#canvas.width, stripHeight, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
      const pixels = this.#sampleContext.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data;
      let luminanceSum = 0;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        luminanceSum += 0.2126 * pixels[offset] + 0.7152 * pixels[offset + 1] + 0.0722 * pixels[offset + 2];
      }
      const averageLuminance = luminanceSum / (pixels.length / 4);
      this.#header.classList.toggle(this.#lightClassName, averageLuminance > this.#luminanceThreshold);
    } catch {
      // Fotogrammi da un altro dominio senza permesso CORS: il canvas non si può leggere.
      // L'header resta con il suo stile predefinito (che deve essere leggibile ovunque).
      this.#isDisabled = true;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Dissolvenza di cucitura verso il contenuto
// ---------------------------------------------------------------------------------------------

const DEFAULT_FADE_STARTS_AT = 0.92;

export class SeamFade {
  #section;
  #fadeStartsAt;

  /**
   * Scrive sulla sezione del film due variabili CSS che lo stile usa liberamente:
   *   --film-progress   da 0 a 1
   *   --film-seam-fade  da 0 a 1 negli ultimi istanti del film (per dissolvenze, grana, vignettatura)
   * e sulla RADICE della pagina --film-seam-color, il colore campionato da assembla-film.py.
   * Sulla radice perché la sezione dopo il film è una "sorella" della sezione del film, non una
   * "figlia": le variabili CSS si ereditano solo verso i figli (difetto trovato guardando gli screenshot).
   */
  constructor(section, { fadeStartsAt = DEFAULT_FADE_STARTS_AT, seamColor = null } = {}) {
    this.#section = section;
    this.#fadeStartsAt = fadeStartsAt;
    this.setSeamColor(seamColor);
  }

  setSeamColor(seamColor) {
    if (seamColor) document.documentElement.style.setProperty('--film-seam-color', seamColor);
  }

  update(progress) {
    const fade = Math.min(1, Math.max(0, (progress - this.#fadeStartsAt) / (1 - this.#fadeStartsAt)));
    this.#section.style.setProperty('--film-progress', progress.toFixed(4));
    this.#section.style.setProperty('--film-seam-fade', fade.toFixed(4));
  }
}
