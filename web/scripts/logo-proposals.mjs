// Tre proposte di marchio per OpenAccessMap. Scritta convertita in tracciati (opentype.js).
import opentype from 'opentype.js';
import { readFileSync, writeFileSync } from 'node:fs';
const [,, fontDir, out] = process.argv;
const font = (f) => opentype.parse(readFileSync(`${fontDir}/${f}`).buffer);
const cond = font('brico-cond-800.ttf');
const wide = font('brico-700.ttf');
const INK = '#15181C', BLUE = '#0B4EA2', RED = '#B8312F', PAPER = '#E7E8E3', WHITE = '#FFFFFF';
const txt = (f, s, x, y, size, fill, ls = 0) => {
  let path = ''; let cx = x;
  for (const ch of s) { const g = f.charToGlyph(ch); path += g.getPath(cx, y, size).toPathData(2); cx += g.advanceWidth * size / f.unitsPerEm + ls; }
  return { d: `<path d="${path}" fill="${fill}"/>`, w: cx - x };
};

// 1. DEVIAZIONE: il percorso si alza sopra l'ostacolo; arco + triangolo leggono "A" di Access.
const mark1 = (c = BLUE, o = RED) => `
  <path d="M8 52 C14 52 16 14 32 14 C48 14 50 52 56 52" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/>
  <path d="M32 33 L40 47 L24 47 Z" fill="${o}" stroke="${o}" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="8" cy="52" r="5" fill="${c}"/><circle cx="56" cy="52" r="5" fill="${c}"/>`;
// 2. SCIVOLO: la "O" di Open si apre in una rampa che scende a terra (il bordo ribassato).
const mark2 = (c = BLUE, hole = PAPER) => `
  <path d="M26 4 C38 4 46 13 46 24 C46 34 38 42 32 50 L58 58 L8 58 C14 58 20 50 20 46 C11 41 6 33 6 24 C6 13 14 4 26 4 Z" fill="${c}"/>
  <circle cx="26" cy="23" r="8" fill="${hole}"/>`;
// 3. FERMATA: cartello quadrato (segnaletica) con linea e tre fermate; la terza è un ascensore attivo.
const mark3 = (bg = BLUE, fg = WHITE) => `
  <rect x="2" y="2" width="60" height="60" rx="14" fill="${bg}"/>
  <path d="M12 44 L26 44 L38 22 L52 22" fill="none" stroke="${fg}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="12" cy="44" r="5" fill="${bg}" stroke="${fg}" stroke-width="4"/>
  <circle cx="32" cy="33" r="0" />
  <rect x="45" y="14" width="14" height="16" rx="3" fill="${fg}"/>
  <path d="M49 21 l3 -3 l3 3 M49 23 l3 3 l3 -3" fill="none" stroke="${bg}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;

const lockup = (mark, ink, wordFont, size = 46) => {
  const t = txt(wordFont, 'OpenAccessMap', 84, 48, size, ink, -0.5);
  return { svg: `<g>${mark}</g>${t.d}`, w: 84 + t.w + 4 };
};
const stacked = (mark, ink) => {
  const a = txt(cond, 'Open', 0, 0, 1, ink); // misura
  const l1 = txt(cond, 'OPEN', 80, 30, 38, ink, 0), l2 = txt(cond, 'ACCESS', 80, 64, 38, ink, 0), l3 = txt(cond, 'MAP', 80, 98, 38, ink, 0);
  return `<g transform="translate(0,18)">${mark}</g>${l1.d}${l2.d}${l3.d}`;
};
const props = [
  { id: 'deviazione', name: '1 · Deviazione', m: mark1(), mDark: mark1(WHITE, '#FF8A73'), fav: mark1() },
  { id: 'scivolo', name: '2 · Pin a rampa', m: mark2(), mDark: mark2(WHITE, BLUE), fav: mark2() },
  { id: 'fermata', name: '3 · Fermata', m: mark3(), mDark: mark3(WHITE, BLUE), fav: mark3() },
];
let y = 0; const rows = [];
for (const p of props) {
  const h = lockup(p.m, INK, cond, 52);
  const hd = lockup(p.mDark, WHITE, cond, 52);
  rows.push(`<g transform="translate(0,${y})">
    <rect width="1600" height="260" fill="${PAPER}"/>
    <text x="24" y="34" font-family="sans-serif" font-size="18" fill="${INK}">${p.name}</text>
    <g transform="translate(40,70) scale(2.4)">${p.m}</g>
    <g transform="translate(260,92) scale(1.3)">${h.svg}</g>
    <rect x="900" y="40" width="460" height="200" fill="${BLUE}"/>
    <g transform="translate(930,108) scale(0.75)">${hd.svg}</g>
    <rect x="1380" y="40" width="200" height="200" fill="${WHITE}"/>
    <g transform="translate(1400,60)">${stacked(p.m, INK)}</g>
    <g transform="translate(270,180)"><g transform="scale(0.5)">${p.fav}</g><g transform="translate(48,8) scale(0.25)">${p.fav}</g><g transform="translate(70,10) scale(0.1875)">${p.fav}</g></g>
  </g>`);
  y += 270;
  writeFileSync(`${out}/mark-${p.id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${p.m}</svg>`);
  writeFileSync(`${out}/lockup-${p.id}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(h.w)} 64">${h.svg}</svg>`);
}
writeFileSync(`${out}/proposte.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="${y}" viewBox="0 0 1600 ${y}">${rows.join('')}</svg>`);
