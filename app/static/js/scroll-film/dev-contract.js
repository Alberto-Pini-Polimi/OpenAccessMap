// dev-contract.js: il "contratto di sviluppo" che permette ai controlli automatici
// (shared/scripts/verifica-pagina.mjs) di fotografare e misurare la pagina senza ingannarsi.
//
//   ?jump=<pixel>        la pagina atterra già scrollata a quel punto, con tutto assestato
//   window.__ready       false finché la pagina non è davvero pronta, poi true.
//                        Con ?jump significa: film interamente caricato e fotogramma di
//                        destinazione disegnato (altrimenti la foto mostrerebbe un ripiego).
//
// Non cambia nulla per i visitatori normali.

/** Dichiara subito che la pagina segue il contratto: i controlli aspetteranno __ready. */
export function announceDevContract() {
  window.__ready = false;
}

/** La posizione richiesta con ?jump, oppure null se assente. */
export function readJumpTarget() {
  const jumpValue = new URLSearchParams(window.location.search).get('jump');
  if (jumpValue === null) return null;
  history.scrollRestoration = 'manual';   // il browser non deve rimettere la posizione precedente
  return Math.max(0, Number(jumpValue) || 0);
}

export function markReady() {
  window.__ready = true;
}

/** Con ?jump lo scroll morbido (Lenis) non va avviato: la pagina deve restare dove l'abbiamo messa. */
export function shouldSkipSmoothScroll() {
  return new URLSearchParams(window.location.search).has('jump');
}
