// live-map.js: the cover map, drawn live in the browser and driven by scroll progress (0-1).
//
// Speed comes from doing the expensive part once:
//   1. at load, the whole map (roads, buildings, parks) is drawn into two cached bitmaps:
//      a detailed one for the area of the story and a light one for the whole city;
//   2. on each frame the page only places those bitmaps with an affine transform (zoom, rotation),
//      draws the story layers (two routes, a few hundred markers) and lets the GPU tilt the plane
//      with a CSS 3D transform. No geometry is re-drawn while scrolling.
// The camera and the timing are the same as the Remotion film in film/src/MapFilm.tsx.

const DURATION = 28; // seconds of the original film; progress * DURATION = story time

export const CHAPTER_STARTS = [0, 5 / 28, 11 / 28, 15 / 28, 19 / 28, 26 / 28];

const C = {
  land: '#ecece8', park: '#d3e3cb', water: '#bfd7e6', building: '#dedbd4', buildingEdge: '#d0ccc4',
  road: '#ffffff', casing: '#d3d4d2', footway: '#f8f8f6', rail: '#b9bdc1', cityInk: '#8f969c',
  usual: '#4a525b', access: '#0b4ea2', obstacle: '#c2470a', off: '#6b7178', m1: '#e3231b', white: '#ffffff', ink: '#15181c',
};
const ROAD_W = [24, 17, 13, 9, 3.2, 3.2];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function kf(time, times, values) {
  if (time <= times[0]) return values[0];
  for (let i = 1; i < times.length; i++) {
    if (time <= times[i]) {
      const u = easeInOut((time - times[i - 1]) / (times[i] - times[i - 1]));
      return values[i - 1] + (values[i] - values[i - 1]) * u;
    }
  }
  return values[values.length - 1];
}
const lerpRange = (v, a, b) => clamp01((v - a) / (b - a));

function bounds(paths) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of paths) for (const q of p) {
    if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0];
    if (q[1] < minY) minY = q[1]; if (q[1] > maxY) maxY = q[1];
  }
  return { minX, minY, w: maxX - minX, h: maxY - minY };
}

function cumulative(pts) {
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return acc;
}

function makeBitmap(box, maxPx, draw) {
  const scale = maxPx / Math.max(box.w, box.h);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.w * scale);
  canvas.height = Math.ceil(box.h * scale);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, -box.minX * scale, -box.minY * scale);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  draw(ctx, scale);
  // Smaller copies (mipmaps): each frame draws the one closest to the needed size,
  // so the browser never has to shrink a huge image while scrolling.
  const levels = [{ canvas, scale }];
  let src = canvas;
  while (src.width > 900) {
    const half = document.createElement('canvas');
    half.width = Math.ceil(src.width / 2); half.height = Math.ceil(src.height / 2);
    const hctx = half.getContext('2d'); hctx.imageSmoothingQuality = 'high';
    hctx.drawImage(src, 0, 0, half.width, half.height);
    levels.push({ canvas: half, scale: levels[levels.length - 1].scale / 2 });
    src = half;
  }
  return { box, levels };
}

/** The smallest level that still has at least `pxPerMetre` pixels per metre. */
function pickLevel(bitmap, pxPerMetre) {
  let pick = bitmap.levels[0];
  for (const lv of bitmap.levels) if (lv.scale >= pxPerMetre * 0.9) pick = lv;
  return pick;
}

function strokePaths(ctx, paths, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
  for (const p of paths) { ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); }
  ctx.stroke();
}
function fillPolys(ctx, polys, color, edge, edgeW) {
  ctx.fillStyle = color; ctx.beginPath();
  for (const p of polys) { ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); }
  ctx.fill();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = edgeW; ctx.stroke(); }
}

export class LiveMap {
  #canvas; #ctx; #plane; #data; #focus; #city; #dpr = 1; #w = 0; #h = 0;
  #usualAcc; #accessAcc; #kerbAt;

  constructor({ canvas, plane, data, isSmallScreen }) {
    this.#canvas = canvas;
    this.#plane = plane;
    this.#ctx = canvas.getContext('2d', { alpha: false });
    this.#data = data;
    this.isSmallScreen = isSmallScreen;
    this.#usualAcc = cumulative(data.usual);
    this.#accessAcc = cumulative(data.access);
    // distance along the usual route at which each kerb is reached
    this.#kerbAt = data.usualKerbs.map((k) => {
      let best = 0, bestD = Infinity;
      data.usual.forEach((p, i) => { const dd = Math.hypot(p[0] - k[0], p[1] - k[1]); if (dd < bestD) { bestD = dd; best = i; } });
      return this.#usualAcc[best];
    });
  }

  /** Draws the cached bitmaps. Call once; cost depends on the device (one-off). */
  prepare() {
    const d = this.#data;
    const focusPaths = d.buildings.concat(d.focusRoads.map((r) => r[1]));
    const focusBox = bounds(focusPaths);
    const focusPx = this.isSmallScreen ? 2600 : 4096;
    this.#focus = makeBitmap(focusBox, focusPx, (ctx, k) => {
      ctx.fillStyle = C.land; ctx.fillRect(focusBox.minX, focusBox.minY, focusBox.w, focusBox.h);
      fillPolys(ctx, d.water, C.water);
      fillPolys(ctx, d.parks, C.park);
      fillPolys(ctx, d.buildings, C.building, C.buildingEdge, 0.7 / k);
      strokePaths(ctx, d.rail, C.rail, 3);
      for (let cls = 3; cls >= 0; cls--) strokePaths(ctx, d.roads.filter((r) => r[0] === cls).map((r) => r[1]), C.casing, ROAD_W[cls] + 3);
      strokePaths(ctx, d.focusRoads.filter((r) => r[0] === 4).map((r) => r[1]), C.footway, ROAD_W[4]);
      for (let cls = 3; cls >= 0; cls--) strokePaths(ctx, d.roads.filter((r) => r[0] === cls).map((r) => r[1]), C.road, ROAD_W[cls]);
      ctx.setLineDash([3, 3]); ctx.globalAlpha = 0.55;
      strokePaths(ctx, d.focusRoads.filter((r) => r[0] === 5).map((r) => r[1]), C.obstacle, 2.6);
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    });
    const cityBox = bounds(d.roads.map((r) => r[1]));
    this.#city = makeBitmap(cityBox, this.isSmallScreen ? 1800 : 2600, (ctx, k) => {
      for (let cls = 3; cls >= 0; cls--) {
        ctx.globalAlpha = cls < 2 ? 0.95 : 0.6;
        strokePaths(ctx, d.roads.filter((r) => r[0] === cls).map((r) => r[1]), C.cityInk, Math.max(ROAD_W[cls] * 0.6, (cls < 2 ? 1.3 : 0.55) / k));
      }
      ctx.globalAlpha = 1;
    });
  }

  resize() {
    const box = this.#canvas.getBoundingClientRect();
    this.#dpr = Math.min(window.devicePixelRatio || 1, this.isSmallScreen ? 2 : 1.25);
    this.#w = box.width; this.#h = box.height;
    this.#canvas.width = Math.round(box.width * this.#dpr);
    this.#canvas.height = Math.round(box.height * this.#dpr);
  }

  camera(time) {
    const d = this.#data;
    const mid = [(d.A[0] + d.B[0]) / 2, (d.A[1] + d.B[1]) / 2];
    const F = (s) => s; // seconds
    return {
      span: kf(time, [0, F(5), F(10), F(15), F(19), F(26), F(28)], [9500, 2500, 2050, 1500, 2300, 2050, 2000]),
      tilt: kf(time, [0, F(3), F(9), F(19), F(26)], [0, 0, 40, 32, 36]) * (this.isSmallScreen ? 0.55 : 1),
      rot: (kf(time, [0, F(1), F(9), F(28)], [0, 0, 160, 172]) * Math.PI) / 180,
      cx: kf(time, [0, F(5), F(11), F(13), F(15), F(19), F(26)], [mid[0] - 300, mid[0], mid[0], d.lima[0] - 60, d.lima[0] - 60, mid[0], mid[0]]),
      cy: kf(time, [0, F(5), F(11), F(13), F(15), F(19), F(26)], [mid[1] + 400, mid[1], mid[1], d.lima[1] - 200, d.lima[1] - 200, mid[1] - 60, mid[1] - 40]),
    };
  }

  /** Draws the map at a story position (0-1). */
  render(progress) {
    const ctx = this.#ctx, d = this.#data, W = this.#w, H = this.#h, dpr = this.#dpr;
    const time = clamp01(progress) * DURATION;
    const cam = this.camera(time);
    // the plane is taller than the viewport; scale refers to the visible viewport size
    const viewMin = Math.min(window.innerWidth, window.innerHeight);
    const s = viewMin / cam.span;
    const ox = W / 2, oy = H * 0.62;
    this.#plane.style.transform = `rotateX(${cam.tilt.toFixed(2)}deg)`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.land; ctx.fillRect(0, 0, W, H);

    // world -> plane pixels
    const cosR = Math.cos(cam.rot), sinR = Math.sin(cam.rot);
    const a = cosR * s, b = sinR * s, c = -sinR * s, e = cosR * s;
    const tx = ox - (a * cam.cx + c * cam.cy), ty = oy - (b * cam.cx + e * cam.cy);
    const P = (p) => [a * p[0] + c * p[1] + tx, b * p[0] + e * p[1] + ty];
    const world = () => ctx.setTransform(a * dpr, b * dpr, c * dpr, e * dpr, tx * dpr, ty * dpr);
    const screen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const detail = 1 - lerpRange(cam.span, 2600, 6000);
    const city = lerpRange(cam.span, 2600, 6000);
    world();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium';
    const need = s * dpr;
    if (detail > 0) { ctx.globalAlpha = detail; const f = this.#focus; ctx.drawImage(pickLevel(f, need).canvas, f.box.minX, f.box.minY, f.box.w, f.box.h); }
    if (city > 0) { ctx.globalAlpha = city; const g = this.#city; ctx.drawImage(pickLevel(g, need).canvas, g.box.minX, g.box.minY, g.box.w, g.box.h); }
    ctx.globalAlpha = 1;

    const unit = viewMin / 1080 * (this.isSmallScreen ? 1.5 : 1);

    // all mapped barriers light up, outward from the arrival
    const barT = lerpRange(time, 15, 18.5);
    if (barT > 0) {
      screen(); ctx.fillStyle = C.obstacle;
      const r = 3.2 * unit;
      ctx.beginPath();
      for (const p of d.barriers) {
        const dd = Math.hypot(p[0] - d.B[0], p[1] - d.B[1]) / 1600;
        if (barT - dd * 0.8 <= 0) continue;
        const q = P(p);
        if (q[0] < -10 || q[1] < -10 || q[0] > W + 10 || q[1] > H + 10) continue;
        ctx.moveTo(q[0] + r, q[1]); ctx.arc(q[0], q[1], r, 0, 6.2832);
      }
      ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1;
    }

    const route = (pts, acc, t, color, wPx, alpha) => {
      if (t <= 0) return null;
      const target = acc[acc.length - 1] * Math.min(1, t);
      screen(); ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      let head = null;
      const trace = () => {
        ctx.beginPath(); let q = P(pts[0]); ctx.moveTo(q[0], q[1]);
        for (let i = 1; i < pts.length; i++) {
          if (acc[i] <= target) { q = P(pts[i]); ctx.lineTo(q[0], q[1]); head = q; continue; }
          const u = (target - acc[i - 1]) / (acc[i] - acc[i - 1]);
          q = P([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u]);
          ctx.lineTo(q[0], q[1]); head = q; break;
        }
      };
      trace(); ctx.strokeStyle = C.white; ctx.lineWidth = wPx + 6 * unit; ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = wPx; ctx.stroke();
      ctx.globalAlpha = 1;
      return head;
    };

    const usualT = lerpRange(time, 5.5, 10.5);
    const usualFade = 1 - 0.75 * lerpRange(time, 19, 21);
    const usualHead = route(d.usual, this.#usualAcc, usualT, C.usual, 8.5 * unit, usualFade);
    if (usualT > 0) {
      const reached = this.#usualAcc[this.#usualAcc.length - 1] * usualT;
      const r = 18 * unit;
      d.usualKerbs.forEach((k, i) => {
        if (this.#kerbAt[i] > reached + 4) return;
        const q = P(k);
        ctx.globalAlpha = Math.min(1, usualFade * 1.6);
        ctx.beginPath(); ctx.moveTo(q[0], q[1] - r); ctx.lineTo(q[0] + r * 0.92, q[1] + r * 0.62); ctx.lineTo(q[0] - r * 0.92, q[1] + r * 0.62); ctx.closePath();
        ctx.fillStyle = C.obstacle; ctx.strokeStyle = C.white; ctx.lineWidth = 3 * unit; ctx.fill(); ctx.stroke();
        ctx.fillStyle = C.white; ctx.fillRect(q[0] - 1.4 * unit, q[1] - r * 0.45, 2.8 * unit, r * 0.55); ctx.fillRect(q[0] - 1.4 * unit, q[1] + r * 0.22, 2.8 * unit, 2.8 * unit);
      });
      ctx.globalAlpha = 1;
      if (usualT < 1 && usualHead) { ctx.fillStyle = C.usual; ctx.beginPath(); ctx.arc(usualHead[0], usualHead[1], 7 * unit, 0, 6.2832); ctx.fill(); }
    }

    // Lima station: M1 marker, then off
    const stIn = lerpRange(time, 10, 11), stOff = lerpRange(time, 12, 13.2);
    if (stIn > 0) {
      const q = P(d.lima), r = 20 * unit * (0.6 + 0.4 * stIn);
      ctx.globalAlpha = stIn;
      ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(q[0], q[1], r + 4 * unit, 0, 6.2832); ctx.fill();
      ctx.fillStyle = stOff < 0.5 ? C.m1 : C.off; ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = C.white; ctx.lineWidth = 3.2 * unit; ctx.lineJoin = 'miter';
      const g = r * 0.48; ctx.beginPath();
      ctx.moveTo(q[0] - g, q[1] + g * 0.8); ctx.lineTo(q[0] - g, q[1] - g * 0.8); ctx.lineTo(q[0], q[1] + g * 0.2); ctx.lineTo(q[0] + g, q[1] - g * 0.8); ctx.lineTo(q[0] + g, q[1] + g * 0.8); ctx.stroke();
      if (stOff > 0) {
        ctx.strokeStyle = C.ink; ctx.lineWidth = 4.5 * unit; ctx.lineCap = 'round';
        const ex = (r + 6 * unit) * stOff * 0.75; ctx.beginPath(); ctx.moveTo(q[0] - ex, q[1] + ex); ctx.lineTo(q[0] + ex, q[1] - ex); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    const accessT = lerpRange(time, 19.5, 25.5);
    const accessHead = route(d.access, this.#accessAcc, accessT, C.access, 11 * unit, 1);
    if (accessHead && accessT < 1) {
      ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(accessHead[0], accessHead[1], 10 * unit, 0, 6.2832); ctx.fill();
      ctx.fillStyle = C.access; ctx.beginPath(); ctx.arc(accessHead[0], accessHead[1], 6.5 * unit, 0, 6.2832); ctx.fill();
    }

    // start and arrival pins
    const pinIn = lerpRange(time, 3.5, 5);
    if (pinIn > 0) {
      ctx.globalAlpha = pinIn;
      const pa = P(d.A);
      ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(pa[0], pa[1], 13 * unit, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = C.access; ctx.lineWidth = 5 * unit; ctx.beginPath(); ctx.arc(pa[0], pa[1], 8.5 * unit, 0, 6.2832); ctx.stroke();
      const pb = P(d.B), h = 34 * unit, rr = 13 * unit;
      ctx.fillStyle = accessT >= 1 ? C.access : C.ink;
      ctx.beginPath(); ctx.moveTo(pb[0], pb[1]);
      ctx.bezierCurveTo(pb[0] - rr * 0.3, pb[1] - h * 0.45, pb[0] - rr * 1.25, pb[1] - h * 0.55, pb[0] - rr * 1.25, pb[1] - h + rr);
      ctx.arc(pb[0], pb[1] - h + rr, rr * 1.25, Math.PI, 0);
      ctx.bezierCurveTo(pb[0] + rr * 1.25, pb[1] - h * 0.55, pb[0] + rr * 0.3, pb[1] - h * 0.45, pb[0], pb[1]); ctx.fill();
      ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(pb[0], pb[1] - h + rr, rr * 0.48, 0, 6.2832); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}
