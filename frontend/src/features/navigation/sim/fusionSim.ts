import { PositionFusion } from "../fusion";

/**
 * Simulatore per valutare la fusione dei sensori (solo test, non entra nell'app).
 *
 * Genera un percorso vero (camminata a tratti con svolte e soste ai semafori, a volte un tratto
 * in tram o in carrozzina) e i dati che un telefono vedrebbe:
 * - GPS a 1 Hz: errore lento e correlato (Gauss-Markov, tipico in città tra i palazzi),
 *   rumore bianco, salti da riflessi (multipath), tratti senza segnale (portici), un primo punto
 *   dal Wi-Fi molto impreciso; la precisione dichiarata è a sua volta approssimativa;
 * - accelerometro a 50 Hz: passi con cadenza e ampiezza variabili, tremolio da fermi,
 *   vibrazioni senza ritmo in tram, spinte lente in carrozzina;
 * - bussola con errore fisso (metallo, taratura) e rumore; direzione dal GPS quando ci si muove.
 */

export interface ScenarioOpts {
  kind: "walk" | "wheelchair" | "tram";
  /** deviazione standard dell'errore lento del GPS, metri */
  gpsSigma: number;
  durationS: number;
  /** quota di punti con un riflesso (salto di 20-60 m) */
  outlier?: number;
}

export interface EpochResult {
  t: number;
  errFused: number;
  errRaw: number | null;
  shownAcc: number;
  still: boolean;
}

type Rng = () => number;
export function rng(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: Rng) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

const LAT0 = 45.4642;
const LON0 = 9.19;
const M_LAT = 111_320;
const M_LON = 111_320 * Math.cos((LAT0 * Math.PI) / 180);
const toLL = (x: number, y: number) => ({ lat: LAT0 + y / M_LAT, lon: LON0 + x / M_LON });
const fromLL = (lat: number, lon: number) => ({ x: (lon - LON0) * M_LON, y: (lat - LAT0) * M_LAT });

interface Seg {
  /** direzione in gradi da nord */
  dir: number;
  speed: number;
  dur: number;
  mode: "walk" | "still" | "wheel" | "tram";
}

function plan(r: Rng, o: ScenarioOpts): Seg[] {
  const segs: Seg[] = [];
  let t = 0;
  let dir = r() * 360;
  const base = o.kind === "wheelchair" ? "wheel" : "walk";
  const v = o.kind === "wheelchair" ? 0.8 + r() * 0.3 : 1.1 + r() * 0.4;
  while (t < o.durationS) {
    const roll = r();
    let s: Seg;
    if (roll < 0.18) s = { dir, speed: 0, dur: 5 + r() * 25, mode: "still" };
    else if (o.kind === "tram" && roll < 0.4) s = { dir, speed: 6 + r() * 4, dur: 40 + r() * 60, mode: "tram" };
    else s = { dir, speed: v, dur: 15 + r() * 50, mode: base };
    segs.push(s);
    t += s.dur;
    if (s.mode !== "still") dir = (dir + (r() < 0.5 ? 90 : -90) + gauss(r) * 8 + 360) % 360;
  }
  return segs;
}

export function runScenario(seed: number, o: ScenarioOpts): EpochResult[] {
  const r = rng(seed);
  const segs = plan(r, o);
  const f = new PositionFusion();
  f.setStepsEnabled(o.kind !== "wheelchair");

  // errori del GPS
  const tau = 20 + r() * 40; // secondi di correlazione
  let bx = gauss(r) * o.gpsSigma;
  let by = gauss(r) * o.gpsSigma;
  const compassBias = gauss(r) * 8;
  const cadence = 1.6 + r() * 0.4;
  const stepAmp = 1.6 + r() * 1.6;
  // un tratto senza GPS (portici) nel 40% dei percorsi
  const gapStart = r() < 0.4 ? 60 + r() * (o.durationS - 120) : -1;
  const gapLen = 10 + r() * 25;

  let x = 0;
  let y = 0;
  let t = 0;
  let si = 0;
  let segT = 0;
  let phase = 0;
  let wheelPhase = 0;
  const out: EpochResult[] = [];
  const DT = 0.02;
  let nextFix = 0;
  let nextCompass = 0;
  let firstFix = true;
  let lastRaw: number | null = null;

  while (t < o.durationS && si < segs.length) {
    const s = segs[si];
    const rad = (s.dir * Math.PI) / 180;
    x += Math.sin(rad) * s.speed * DT;
    y += Math.cos(rad) * s.speed * DT;
    const ms = t * 1000;

    // accelerometro
    let az = 9.81;
    if (s.mode === "walk") {
      phase += 2 * Math.PI * cadence * DT;
      az += stepAmp * Math.sin(phase) + gauss(r) * 0.35;
    } else if (s.mode === "wheel") {
      wheelPhase += 2 * Math.PI * (0.8 + r() * 0.2) * DT;
      az += 1.1 * Math.max(0, Math.sin(wheelPhase)) + gauss(r) * 0.3;
    } else if (s.mode === "tram") az += gauss(r) * 0.45;
    else az += gauss(r) * 0.08;
    f.onAccel(gauss(r) * 0.05, gauss(r) * 0.05, az, ms);

    // bussola a 10 Hz (il telefono punta più o meno verso la marcia)
    if (t >= nextCompass) {
      nextCompass += 0.1;
      f.onCompass((s.dir + compassBias + gauss(r) * 5 + 360) % 360);
    }

    // GPS a 1 Hz
    if (t >= nextFix) {
      nextFix += 1;
      const a = Math.exp(-1 / tau);
      bx = a * bx + Math.sqrt(1 - a * a) * gauss(r) * o.gpsSigma;
      by = a * by + Math.sqrt(1 - a * a) * gauss(r) * o.gpsSigma;
      const inGap = gapStart >= 0 && t >= gapStart && t < gapStart + gapLen;
      lastRaw = null;
      if (!inGap) {
        let ex = bx + gauss(r) * 1.5;
        let ey = by + gauss(r) * 1.5;
        let acc = Math.max(3, Math.hypot(o.gpsSigma, 1.5) * (0.9 + r() * 0.8));
        if (firstFix) {
          // primo punto dal Wi-Fi
          const ang = r() * 2 * Math.PI;
          ex = Math.cos(ang) * (25 + r() * 40);
          ey = Math.sin(ang) * (25 + r() * 40);
          acc = 40 + r() * 60;
          firstFix = false;
        } else if (r() < (o.outlier ?? 0.03)) {
          // riflesso: salto di 20-60 m con precisione dichiarata ottimista
          const ang = r() * 2 * Math.PI;
          const d = 20 + r() * 40;
          ex += Math.cos(ang) * d;
          ey += Math.sin(ang) * d;
        }
        const ll = toLL(x + ex, y + ey);
        lastRaw = Math.hypot(ex, ey);
        const course = s.speed > 0.7 ? (s.dir + gauss(r) * 10 + 360) % 360 : null;
        f.onFix({ lat: ll.lat, lon: ll.lon, acc, t: ms, speed: s.speed > 0 ? s.speed + gauss(r) * 0.3 : Math.abs(gauss(r) * 0.2), heading: course });
      }
      // valutazione dopo 10 s di assestamento
      if (t >= 10 && f.last) {
        const p = fromLL(f.last.lat, f.last.lon);
        out.push({ t, errFused: Math.hypot(p.x - x, p.y - y), errRaw: lastRaw, shownAcc: f.shownAcc(), still: s.mode === "still" });
      }
    }

    t += DT;
    segT += DT;
    if (segT >= s.dur) {
      segT = 0;
      si++;
    }
  }
  return out;
}

/** Limite inferiore di Wilson al 95% per una proporzione. */
export function wilsonLower(k: number, n: number, z = 1.96): number {
  if (n === 0) return 0;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return (c - m) / d;
}

export interface KindStats {
  n: number;
  /** errore RMS della stima <= GPS grezzo */
  improved: number;
  /** 95° percentile dell'errore della stima <= quello del GPS grezzo */
  tail: number;
  /** da fermi il pallino si muove meno del GPS grezzo */
  steadier: number;
  /** quota degli istanti con la posizione vera dentro il cerchio mostrato, per percorso */
  coverage: number[];
}

export interface Summary {
  n: number;
  all: KindStats;
  byKind: Record<string, KindStats>;
  p50: number;
  p90: number;
  rawP50: number;
  rawP90: number;
  stillJitter: number;
  rawStillJitter: number;
}

const pct = (a: number[], q: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? NaN;
};
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / Math.max(1, v.length);
const newStats = (): KindStats => ({ n: 0, improved: 0, tail: 0, steadier: 0, coverage: [] });

/** Limite inferiore al 95% della media (per percorso: gli istanti di uno stesso percorso sono correlati). */
export function meanLower(v: number[]): number {
  const m = mean(v);
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, v.length - 1));
  return m - (1.96 * sd) / Math.sqrt(Math.max(1, v.length));
}

/** `harsh`: GPS molto peggiore (errore fino a 16 m, 8% di riflessi) senza ritarare nulla. */
export function evaluate(n: number, seed0 = 1, harsh = false): Summary {
  const kinds: ScenarioOpts["kind"][] = ["walk", "walk", "walk", "wheelchair", "tram"];
  const all = newStats();
  const byKind: Record<string, KindStats> = {};
  const errs: number[] = [];
  const raws: number[] = [];
  const still: number[] = [];
  const rawStill: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = rng(seed0 * 7919 + i);
    const o: ScenarioOpts = harsh
      ? { kind: kinds[i % kinds.length], gpsSigma: 4 + r() * 12, durationS: 240 + r() * 240, outlier: 0.08 }
      : { kind: kinds[i % kinds.length], gpsSigma: 2 + r() * 7, durationS: 240 + r() * 240 };
    const ep = runScenario(seed0 * 104729 + i, o);
    const k = (byKind[o.kind] ??= newStats());
    const withRaw = ep.filter((e) => e.errRaw != null);
    const rms = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / Math.max(1, v.length));
    const fused = withRaw.map((e) => e.errFused);
    const raw = withRaw.map((e) => e.errRaw!);
    const sj: number[] = [];
    const rj: number[] = [];
    for (let j = 1; j < ep.length; j++)
      if (ep[j].still && ep[j - 1].still && ep[j].errRaw != null && ep[j - 1].errRaw != null) {
        sj.push(Math.abs(ep[j].errFused - ep[j - 1].errFused));
        rj.push(Math.abs(ep[j].errRaw! - ep[j - 1].errRaw!));
      }
    const cov = ep.filter((e) => e.errFused <= e.shownAcc).length / Math.max(1, ep.length);
    for (const st of [all, k]) {
      st.n++;
      if (rms(fused) <= rms(raw)) st.improved++;
      if (pct(fused, 0.95) <= pct(raw, 0.95)) st.tail++;
      if (!sj.length || mean(sj) < mean(rj)) st.steadier++;
      st.coverage.push(cov);
    }
    errs.push(...ep.map((e) => e.errFused));
    raws.push(...raw);
    still.push(...sj);
    rawStill.push(...rj);
  }
  return { n, all, byKind, p50: pct(errs, 0.5), p90: pct(errs, 0.9), rawP50: pct(raws, 0.5), rawP90: pct(raws, 0.9), stillJitter: mean(still), rawStillJitter: mean(rawStill) };
}
