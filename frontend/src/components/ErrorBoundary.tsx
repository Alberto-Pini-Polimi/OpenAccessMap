import { Component, type ReactNode } from "react";

/**
 * Rete di sicurezza: un errore in una pagina non lascia più lo schermo bianco.
 * - pezzo di codice non trovato (sito aggiornato mentre la pagina era aperta): si ricarica una volta;
 * - qualsiasi altro errore: messaggio con "Riprova" e "Torna alla home", senza ricaricare a mano.
 * Si azzera da sola quando cambia l'indirizzo (prop resetKey).
 */
const RELOAD_KEY = "oam.chunk-reload";

export function isChunkError(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e);
  return /dynamically imported module|Importing a module script failed|Failed to fetch|ChunkLoadError|error loading dynamically/i.test(m);
}

export class ErrorBoundary extends Component<
  { children: ReactNode; resetKey: string; render: (retry: () => void) => ReactNode },
  { error: unknown }
> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    if (isChunkError(error)) {
      let tried = false;
      try {
        tried = sessionStorage.getItem(RELOAD_KEY) === location.pathname;
        sessionStorage.setItem(RELOAD_KEY, location.pathname);
      } catch {
        /* nessuna memoria: si prova comunque una volta */
      }
      if (!tried) location.reload();
    }
  }

  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (this.state.error) return this.props.render(() => this.setState({ error: null }));
    return this.props.children;
  }
}
