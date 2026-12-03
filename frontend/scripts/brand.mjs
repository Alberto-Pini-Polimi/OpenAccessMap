// Kit del marchio OpenAccessMap "Pin a rampa": il pin (asfalto) sta sul marciapiede, che a destra scende
// in rampa (giallo tattile).
// Uscita: public/brand/*.svg (marchio, orizzontale, impilato, negativi, favicon) e src/assets/brand/paths.ts.
import opentype from 'opentype.js';
import { readFileSync, writeFileSync } from 'node:fs';
const [,, fontDir] = process.argv;
const cond = opentype.parse(readFileSync(`${fontDir}/overpass-900.ttf`).buffer);
const INK = '#15181C', YELLOW = '#F2B705', WHITE = '#FFFFFF';
// Marchio su griglia 64: pin (foro = la O di Open) e piano con rampa a destra; 2 unità d'aria tra punta e piano.
export const PIN = 'M30 2c10.5 0 18 7.6 18 17.4 0 8.2-5 13.8-10.2 18.9L30 46l-7.8-7.7C17 33.2 12 27.6 12 19.4 12 9.6 19.5 2 30 2Zm0 10a7.4 7.4 0 1 0 0 14.8A7.4 7.4 0 0 0 30 12Z';
export const RAMP = 'M2 48h38.5L62 60H2Z';
const mark = (pin, ramp = pin) => `<path d="${PIN}" fill="${pin}" fill-rule="evenodd"/><path d="${RAMP}" fill="${ramp}"/>`;
const word = (s, x, y, size, ls = 0) => {
  // Un glifo alla volta da una copia nuova del font: opentype.js 2 restituisce NaN se lo stesso
  // glifo si disegna due volte in un tracciato.
  let d = '', cx = x;
  for (const ch of s) {
    const g = opentype.parse(readFileSync(`${fontDir}/overpass-900.ttf`).buffer).charToGlyph(ch);
    d += g.getPath(cx, y, size).toPathData(2); cx += g.advanceWidth * size / cond.unitsPerEm + ls;
  }
  return { d, w: cx - x };
};
const W = word('OpenAccessMap', 74, 50, 44, -0.6);
const lockW = Math.ceil(76 + W.w + 2);
// Nome corto per la barra in alto: OAMap.
const WS = word('OAMap', 74, 50, 44, -0.6);
const lockSW = Math.ceil(76 + WS.w + 2);
const svg = (vb, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;
writeFileSync('public/brand/mark.svg', svg('0 0 64 64', mark(INK, YELLOW), 'OpenAccessMap'));
writeFileSync('public/brand/mark-white.svg', svg('0 0 64 64', mark(WHITE, YELLOW), 'OpenAccessMap'));
writeFileSync('public/brand/lockup.svg', svg(`0 0 ${lockW} 64`, mark(INK, YELLOW) + `<path d="${W.d}" fill="${INK}"/>`, 'OpenAccessMap'));
writeFileSync('public/brand/lockup-short.svg', svg(`0 0 ${lockSW} 64`, mark(INK, YELLOW) + `<path d="${WS.d}" fill="${INK}"/>`, 'OAMap'));
writeFileSync('public/brand/lockup-white.svg', svg(`0 0 ${lockW} 64`, mark(WHITE, YELLOW) + `<path d="${W.d}" fill="${WHITE}"/>`, 'OpenAccessMap'));
// Favicon e icone app: lo stesso marchio della barra (pin asfalto, rampa gialla) su tessera lastra
// con bordo asfalto, così scheda del browser, schermata Home e barra mostrano lo stesso segno.
const tile = (rx) => `<rect x="1" y="1" width="62" height="62" rx="${rx}" fill="#F3F4F1" stroke="${INK}" stroke-width="2"/><g transform="translate(4.5 5.3) scale(.86)">${mark(INK, YELLOW)}</g>`;
writeFileSync('public/favicon.svg', svg('0 0 64 64', tile(14), 'OpenAccessMap'));
writeFileSync('src/assets/brand/paths.ts', `// Generato da scripts/brand.mjs: non modificare a mano.\nexport const PIN = ${JSON.stringify(PIN)};\nexport const RAMP = ${JSON.stringify(RAMP)};\nexport const WORDMARK = ${JSON.stringify(W.d)};\nexport const LOCKUP_WIDTH = ${lockW};\nexport const WORDMARK_SHORT = ${JSON.stringify(WS.d)};\nexport const LOCKUP_SHORT_WIDTH = ${lockSW};\n`);
console.log('lockup', lockW);
