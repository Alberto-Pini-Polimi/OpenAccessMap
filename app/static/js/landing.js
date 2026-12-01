// landing.js: cover page. Smooth scroll (Lenis), live map driven by scroll, story overlays.
import { LiveMap, CHAPTER_STARTS } from './live-map.js';
import { ScrollProgressTracker } from './scroll-film/scroll-progress-tracker.js';
import { StoryBeats, SeamFade } from './scroll-film/overlays.js';
import { SmoothedPlayhead, SteppedPlayhead } from './scroll-film/playheads.js';
import { announceDevContract, readJumpTarget, markReady, shouldSkipSmoothScroll } from './scroll-film/dev-contract.js';

announceDevContract();

const section = document.getElementById('film');
const canvas = document.getElementById('film-canvas');
const plane = document.getElementById('film-plane');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 760px)');
const chapterItems = [...document.querySelectorAll('#chapters li')];
const chapterBar = document.getElementById('chapter-bar');

// Smooth scroll only when motion is welcome and no automated check is running.
let lenis = null;
if (!reduced && !shouldSkipSmoothScroll() && window.Lenis) {
  lenis = new window.Lenis({ lerp: 0.1, wheelMultiplier: 0.9 });
  // its own loop: wheel scrolling keeps working even if the map cannot start
  const tick = (t) => { lenis.raf(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (ev) => {
    const target = document.querySelector(a.getAttribute('href'));
    if (!target) return;
    ev.preventDefault();
    lenis.scrollTo(target, { offset: -72 });
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }));
}

const tracker = new ScrollProgressTracker(section);
const beats = new StoryBeats(document.querySelectorAll('.beat'), { isReducedMotion: reduced });
const seam = new SeamFade(section, { seamColor: '#f2f2ef' });
tracker.subscribe((p) => { beats.update(p); seam.update(p); });
const playhead = reduced ? new SteppedPlayhead({ stopPositions: CHAPTER_STARTS }) : new SmoothedPlayhead({ smoothingFactor: 0.16 });

function setChapter(p) {
  let current = 0;
  CHAPTER_STARTS.slice(0, chapterItems.length).forEach((start, i) => { if (p >= start - 1e-4) current = i; });
  chapterItems.forEach((li, i) => li.toggleAttribute('aria-current', i === current));
  if (chapterBar) chapterBar.style.transform = `scaleY(${p.toFixed(4)})`;
}

async function start() {
  let map;
  try {
    const res = await fetch(section.dataset.map);
    if (!res.ok) throw new Error(`map data ${res.status}`);
    const data = await res.json();
    map = new LiveMap({ canvas, plane, data, isSmallScreen: small.matches });
    map.prepare();
    map.resize();
  } catch (e) {
    // the poster image and the text stay; the page scrolls normally
    section.classList.add('is-static');
    tracker.update(); tracker.notifyAll();
    window.addEventListener('scroll', () => tracker.update(), { passive: true });
    markReady();
    return;
  }

  const jump = readJumpTarget();
  if (jump !== null) window.scrollTo(0, jump);
  const first = tracker.update();
  playhead.jumpTo(first);
  tracker.notifyAll();
  map.render(playhead.position);
  setChapter(playhead.position);
  section.classList.add('is-live');
  requestAnimationFrame(() => markReady());

  let last = -1;
  // ?perf records how long each map draw takes (used by the automated frame-rate check)
  const perf = new URLSearchParams(location.search).has('perf') ? (window.__renderTimes = []) : null;
  const frame = (time) => {
    const p = tracker.update();
    playhead.setTarget(p);
    playhead.step();
    const pos = playhead.position;
    if (Math.abs(pos - last) > 1e-5) {
      if (perf) { const t0 = performance.now(); map.render(pos); perf.push(performance.now() - t0); } else map.render(pos);
      setChapter(pos);
      last = pos;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { map.resize(); map.render(playhead.position); }, 120);
  });
}

start();
