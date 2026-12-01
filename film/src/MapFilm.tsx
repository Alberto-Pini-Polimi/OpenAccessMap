import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig, Easing, interpolate} from 'remotion';

export const FPS = 24;
export const FILM_FRAMES = 28 * FPS;

// Chapter boundaries in frames (also written to film.json for the site overlays)
export const CHAPTERS = [
  {id: 'city', from: 0, to: 5 * FPS},
  {id: 'usual', from: 5 * FPS, to: 11 * FPS},
  {id: 'station', from: 11 * FPS, to: 15 * FPS},
  {id: 'barriers', from: 15 * FPS, to: 19 * FPS},
  {id: 'access', from: 19 * FPS, to: 26 * FPS},
  {id: 'arrive', from: 26 * FPS, to: 28 * FPS},
];

type Pt = [number, number];
type MapData = {
  A: Pt; B: Pt; lima: Pt; centrale: Pt;
  roads: [number, Pt[]][]; focusRoads: [number, Pt[]][]; rail: Pt[][];
  buildings: Pt[][]; parks: Pt[][]; water: Pt[][];
  kerbs: Pt[]; otherBarriers: Pt[]; lifts: Pt[];
  usual: Pt[]; usualKerbs: Pt[]; access: Pt[];
};

const C = {
  land: '#ecece8', park: '#d3e3cb', water: '#bfd7e6', building: '#dedbd4', buildingEdge: '#d0ccc4',
  road: '#ffffff', casing: '#d3d4d2', footway: '#f8f8f6', rail: '#b9bdc1',
  usual: '#4a525b', access: '#0b4ea2', obstacle: '#c2470a', off: '#6b7178', m1: '#e3231b', white: '#ffffff', ink: '#15181c',
};

// Road widths in metres by class (0 motorway/trunk ... 5 steps)
const ROAD_W = [24, 17, 13, 9, 3.2, 3.2];

const ease = Easing.bezier(0.45, 0, 0.2, 1);
const kf = (f: number, frames: number[], values: number[]) =>
  interpolate(f, frames, values, {easing: ease, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

function camera(f: number, d: MapData) {
  const mid: Pt = [(d.A[0] + d.B[0]) / 2, (d.A[1] + d.B[1]) / 2];
  // span = metres visible across the shorter side of the frame
  const span = kf(f, [0, 5 * FPS, 10 * FPS, 15 * FPS, 19 * FPS, 26 * FPS, 28 * FPS], [9500, 2500, 2050, 1500, 2300, 2050, 2000]);
  const tilt = kf(f, [0, 3 * FPS, 9 * FPS, 19 * FPS, 26 * FPS], [0, 0, 40, 32, 36]);
  const rot = kf(f, [0, 1 * FPS, 9 * FPS, 28 * FPS], [0, 0, 160, 172]);
  // station chapter: move towards Lima
  const cx = kf(f, [0, 5 * FPS, 11 * FPS, 13 * FPS, 15 * FPS, 19 * FPS, 26 * FPS], [mid[0] - 300, mid[0], mid[0], d.lima[0] - 60, d.lima[0] - 60, mid[0], mid[0]]);
  const cy = kf(f, [0, 5 * FPS, 11 * FPS, 13 * FPS, 15 * FPS, 19 * FPS, 26 * FPS], [mid[1] + 400, mid[1], mid[1], d.lima[1] - 200, d.lima[1] - 200, mid[1] - 60, mid[1] - 40]);
  return {span, tilt: (tilt * Math.PI) / 180, rot: (rot * Math.PI) / 180, cx, cy};
}

function partialPath(pts: Pt[], t: number): Pt[] {
  if (t >= 1) return pts;
  if (t <= 0) return [];
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    seg.push(l); total += l;
  }
  let target = total * t; const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (target >= seg[i - 1]) { out.push(pts[i]); target -= seg[i - 1]; continue; }
    const r = target / seg[i - 1];
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * r, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * r]);
    break;
  }
  return out;
}

export const MapFilm: React.FC = () => {
  const frame = useCurrentFrame();
  const {width: W, height: H} = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<MapData | null>(null);
  const [handle] = useState(() => delayRender('map data'));

  useEffect(() => {
    fetch(staticFile('map.json')).then((r) => r.json()).then((j) => { setData(j); continueRender(handle); });
  }, [handle]);

  useLayoutEffect(() => {
    if (!data || !ref.current) return;
    const ctx = ref.current.getContext('2d')!;
    const cam = camera(frame, data);
    const s = Math.min(W, H) / cam.span; // px per metre
    const f = 1.45 * Math.max(W, H);
    const sinT = Math.sin(cam.tilt), cosT = Math.cos(cam.tilt);
    const cosR = Math.cos(cam.rot), sinR = Math.sin(cam.rot);
    const horizonY = H * (W > H ? 0.56 : 0.6);

    const P = (p: Pt): [number, number, number] => {
      let x = (p[0] - cam.cx) * s, y = (p[1] - cam.cy) * s;
      const xr = x * cosR - y * sinR, yr = x * sinR + y * cosR;
      const z = -yr * sinT;
      const k = f / Math.max(f + z, f * 0.08);
      return [W / 2 + xr * k, horizonY + yr * cosT * k, k];
    };
    const margin = 200;
    const visible = (q: [number, number, number]) => q[0] > -margin && q[0] < W + margin && q[1] > -margin && q[1] < H + margin;

    ctx.fillStyle = C.land; ctx.fillRect(0, 0, W, H);

    const poly = (rings: Pt[][], fill: string, stroke?: string) => {
      ctx.fillStyle = fill; ctx.beginPath();
      for (const r of rings) {
        const q0 = P(r[0]); if (!visible(q0) && !visible(P(r[Math.floor(r.length / 2)]))) continue;
        ctx.moveTo(q0[0], q0[1]);
        for (let i = 1; i < r.length; i++) { const q = P(r[i]); ctx.lineTo(q[0], q[1]); }
        ctx.closePath();
      }
      ctx.fill();
      if (stroke && s > 0.6) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    };
    const lines = (paths: Pt[][], color: string, widthM: number, minPx: number, alpha = 1, dash?: number[]) => {
      ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.setLineDash(dash || []);
      // bucket by perspective scale for width
      ctx.lineWidth = Math.max(minPx, widthM * s);
      ctx.beginPath();
      for (const p of paths) {
        let started = false;
        for (let i = 0; i < p.length; i++) {
          const q = P(p[i]);
          if (!started) { ctx.moveTo(q[0], q[1]); started = true; } else ctx.lineTo(q[0], q[1]);
        }
      }
      ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]);
    };

    const detail = interpolate(cam.span, [2600, 6000], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    poly(data.water, C.water);
    poly(data.parks, C.park);
    if (detail > 0) { ctx.globalAlpha = detail; poly(data.buildings, C.building, C.buildingEdge); ctx.globalAlpha = 1; }
    lines(data.rail, C.rail, 3, 0.6, 0.9);
    // casings then fills, minor to major
    for (let cls = 3; cls >= 0; cls--) {
      const ps = data.roads.filter((r) => r[0] === cls).map((r) => r[1]);
      lines(ps, C.casing, ROAD_W[cls] + 3, cls < 2 ? 1.4 : 0.7);
    }
    if (detail > 0) lines(data.focusRoads.filter((r) => r[0] === 4).map((r) => r[1]), C.footway, ROAD_W[4], 0.4, detail);
    for (let cls = 3; cls >= 0; cls--) {
      const ps = data.roads.filter((r) => r[0] === cls).map((r) => r[1]);
      lines(ps, C.road, ROAD_W[cls], cls < 2 ? 0.9 : 0.4);
    }
    const city = interpolate(cam.span, [2600, 6000], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    if (city > 0) for (let cls = 3; cls >= 0; cls--) {
      lines(data.roads.filter((r) => r[0] === cls).map((r) => r[1]), '#8f969c', ROAD_W[cls] * 0.6, cls < 2 ? 1.3 : 0.55, city * (cls < 2 ? 0.95 : 0.6));
    }
    if (detail > 0) lines(data.focusRoads.filter((r) => r[0] === 5).map((r) => r[1]), C.obstacle, 2.6, 1, detail * 0.55, [3, 3]);

    // --- story layers ---
    const usualT = kf(frame, [5.5 * FPS, 10.5 * FPS], [0, 1]);
    const usualFade = kf(frame, [19 * FPS, 21 * FPS], [1, 0.25]);
    const accessT = kf(frame, [19.5 * FPS, 25.5 * FPS], [0, 1]);

    const route = (pts: Pt[], t: number, color: string, wPx: number, alpha: number) => {
      const part = partialPath(pts, t); if (part.length < 2) return null;
      ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [c, w] of [[C.white, wPx + 6], [color, wPx]] as [string, number][]) {
        ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath();
        part.forEach((p, i) => { const q = P(p); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return part[part.length - 1];
    };
    const unit = Math.min(W, H) / 1080; // marker scale

    // all mapped barriers light up
    const barT = kf(frame, [15 * FPS, 18.5 * FPS], [0, 1]);
    if (barT > 0) {
      const all = data.kerbs.concat(data.otherBarriers);
      const mid = data.B;
      const maxD = 1600;
      ctx.fillStyle = C.obstacle;
      for (const b of all) {
        const dd = Math.hypot(b[0] - mid[0], b[1] - mid[1]) / maxD;
        const a = Math.max(0, Math.min(1, (barT - dd * 0.8) * 4));
        if (a <= 0) continue;
        const q = P(b); if (!visible(q)) continue;
        ctx.globalAlpha = a * 0.9; ctx.beginPath(); ctx.arc(q[0], q[1], 3.2 * unit * q[2], 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    route(data.usual, usualT, C.usual, 8.5 * unit, usualFade);

    // kerbs on the usual route: triangles appear as the line passes
    const triangle = (q: [number, number, number], size: number, a: number) => {
      ctx.globalAlpha = a; const r = size * q[2];
      ctx.beginPath(); ctx.moveTo(q[0], q[1] - r); ctx.lineTo(q[0] + r * 0.92, q[1] + r * 0.62); ctx.lineTo(q[0] - r * 0.92, q[1] + r * 0.62); ctx.closePath();
      ctx.fillStyle = C.obstacle; ctx.strokeStyle = C.white; ctx.lineWidth = 3 * unit; ctx.fill(); ctx.stroke();
      ctx.fillStyle = C.white; ctx.fillRect(q[0] - 1.4 * unit, q[1] - r * 0.45, 2.8 * unit, r * 0.55); ctx.fillRect(q[0] - 1.4 * unit, q[1] + r * 0.22, 2.8 * unit, 2.8 * unit);
      ctx.globalAlpha = 1;
    };
    if (usualT > 0) {
      const part = partialPath(data.usual, usualT);
      const head = part[part.length - 1];
      data.usualKerbs.forEach((k) => {
        // visible once the head has passed close to it
        const passed = part.some((p) => Math.hypot(p[0] - k[0], p[1] - k[1]) < 8);
        if (!passed) return;
        const a = Math.min(1, usualFade * 1.6);
        triangle(P(k), 18 * unit, a);
      });
      if (usualT < 1 && head) { const q = P(head); ctx.fillStyle = C.usual; ctx.beginPath(); ctx.arc(q[0], q[1], 7 * unit * q[2], 0, 7); ctx.fill(); }
    }

    // Lima station: M1 marker, then switches off
    const stationIn = kf(frame, [10 * FPS, 11 * FPS], [0, 1]);
    const stationOff = kf(frame, [12 * FPS, 13.2 * FPS], [0, 1]);
    if (stationIn > 0) {
      const q = P(data.lima); const r = 20 * unit * q[2] * (0.6 + 0.4 * stationIn);
      ctx.globalAlpha = stationIn;
      ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(q[0], q[1], r + 4 * unit, 0, 7); ctx.fill();
      ctx.fillStyle = stationOff < 0.5 ? C.m1 : C.off; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fill();
      // "M" glyph drawn as strokes
      ctx.strokeStyle = C.white; ctx.lineWidth = 3.2 * unit * q[2]; ctx.lineJoin = 'miter';
      const g = r * 0.48; ctx.beginPath();
      ctx.moveTo(q[0] - g, q[1] + g * 0.8); ctx.lineTo(q[0] - g, q[1] - g * 0.8); ctx.lineTo(q[0], q[1] + g * 0.2); ctx.lineTo(q[0] + g, q[1] - g * 0.8); ctx.lineTo(q[0] + g, q[1] + g * 0.8); ctx.stroke();
      if (stationOff > 0) {
        ctx.strokeStyle = C.ink; ctx.lineWidth = 4.5 * unit * q[2]; ctx.lineCap = 'round';
        const e = (r + 6 * unit) * stationOff; ctx.beginPath(); ctx.moveTo(q[0] - e * 0.75, q[1] + e * 0.75); ctx.lineTo(q[0] + e * 0.75, q[1] - e * 0.75); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const head = route(data.access, accessT, C.access, 11 * unit, 1);
    if (head && accessT < 1) { const q = P(head); ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(q[0], q[1], 10 * unit * q[2], 0, 7); ctx.fill(); ctx.fillStyle = C.access; ctx.beginPath(); ctx.arc(q[0], q[1], 6.5 * unit * q[2], 0, 7); ctx.fill(); }

    // pins
    const pinIn = kf(frame, [3.5 * FPS, 5 * FPS], [0, 1]);
    if (pinIn > 0) {
      ctx.globalAlpha = pinIn;
      const a = P(data.A); ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(a[0], a[1], 13 * unit * a[2], 0, 7); ctx.fill();
      ctx.strokeStyle = C.access; ctx.lineWidth = 5 * unit * a[2]; ctx.beginPath(); ctx.arc(a[0], a[1], 8.5 * unit * a[2], 0, 7); ctx.stroke();
      const b = P(data.B); const h = 34 * unit * b[2], rr = 13 * unit * b[2];
      ctx.fillStyle = accessT >= 1 ? C.access : C.ink;
      ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.bezierCurveTo(b[0] - rr * 0.3, b[1] - h * 0.45, b[0] - rr * 1.25, b[1] - h * 0.55, b[0] - rr * 1.25, b[1] - h + rr);
      ctx.arc(b[0], b[1] - h + rr, rr * 1.25, Math.PI, 0); ctx.bezierCurveTo(b[0] + rr * 1.25, b[1] - h * 0.55, b[0] + rr * 0.3, b[1] - h * 0.45, b[0], b[1]); ctx.fill();
      ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(b[0], b[1] - h + rr, rr * 0.48, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }, [frame, data, W, H]);

  return (
    <AbsoluteFill style={{background: C.land}}>
      <canvas ref={ref} width={W} height={H} style={{width: W, height: H}} />
    </AbsoluteFill>
  );
};
