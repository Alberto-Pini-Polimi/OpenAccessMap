// Kit del marchio OpenAccessMap "Pin a rampa": il pin sta sul marciapiede, che a destra scende in rampa.
// Uscita: public/brand/*.svg (marchio, orizzontale, impilato, negativi, favicon) e src/brand/paths.ts.
import opentype from 'opentype.js';
import { readFileSync, writeFileSync } from 'node:fs';
const [,, fontDir] = process.argv;
const cond = opentype.parse(readFileSync(`${fontDir}/brico-cond-800.ttf`).buffer);
const INK = '#15181C', BLUE = '#0B4EA2', WHITE = '#FFFFFF';
// Marchio su griglia 64: pin (foro = la O di Open) e piano con rampa a destra; 2 unità d'aria tra punta e piano.
export const PIN = 'M30 2c10.5 0 18 7.6 18 17.4 0 8.2-5 13.8-10.2 18.9L30 46l-7.8-7.7C17 33.2 12 27.6 12 19.4 12 9.6 19.5 2 30 2Zm0 10a7.4 7.4 0 1 0 0 14.8A7.4 7.4 0 0 0 30 12Z';
export const RAMP = 'M2 48h38.5L62 60H2Z';
const mark = (fill) => `<path d="${PIN}" fill="${fill}" fill-rule="evenodd"/><path d="${RAMP}" fill="${fill}"/>`;
const word = (s, x, y, size, ls = 0) => {
  // Un glifo alla volta da una copia nuova del font: opentype.js 2 restituisce NaN se lo stesso
  // glifo si disegna due volte in un tracciato.
  let d = '', cx = x;
  for (const ch of s) {
    const g = opentype.parse(readFileSync(`${fontDir}/brico-cond-800.ttf`).buffer).charToGlyph(ch);
    d += g.getPath(cx, y, size).toPathData(2); cx += g.advanceWidth * size / cond.unitsPerEm + ls;
  }
  return { d, w: cx - x };
};
const W = word('OpenAccessMap', 76, 52, 56, -0.4);
const lockW = Math.ceil(76 + W.w + 2);
const svg = (vb, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;
writeFileSync('public/brand/mark.svg', svg('0 0 64 64', mark(BLUE), 'OpenAccessMap'));
writeFileSync('public/brand/mark-white.svg', svg('0 0 64 64', mark(WHITE), 'OpenAccessMap'));
writeFileSync('public/brand/lockup.svg', svg(`0 0 ${lockW} 64`, mark(BLUE) + `<path d="${W.d}" fill="${INK}"/>`, 'OpenAccessMap'));
writeFileSync('public/brand/lockup-white.svg', svg(`0 0 ${lockW} 64`, mark(WHITE) + `<path d="${W.d}" fill="${WHITE}"/>`, 'OpenAccessMap'));
// Favicon: tessera blu, marchio bianco centrato.
writeFileSync('public/favicon.svg', svg('0 0 64 64', `<rect width="64" height="64" rx="14" fill="${BLUE}"/><g transform="translate(9 8) scale(.72)">${mark(WHITE)}</g>`, 'OpenAccessMap'));
writeFileSync('src/brand/paths.ts', `// Generato da scripts/brand.mjs: non modificare a mano.\nexport const PIN = ${JSON.stringify(PIN)};\nexport const RAMP = ${JSON.stringify(RAMP)};\nexport const WORDMARK = ${JSON.stringify(W.d)};\nexport const LOCKUP_WIDTH = ${lockW};\n`);
console.log('lockup', lockW);
