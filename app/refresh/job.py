"""Contratto di un lavoro di aggiornamento dei dati.

Un lavoro sa solo *come* procurarsi i dati nuovi, controllarli e installarli. *Quando* farlo,
cosa fare se fallisce e come ricordarselo dopo un riavvio lo decide lo Scheduler.

Aggiungere una fonte di dati = una sottoclasse di Job + una riga in `refresh.jobs()`.
"""
from __future__ import annotations

import hashlib
import os
from abc import ABC, abstractmethod
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class ValidationError(ValueError):
    """I dati nuovi non superano i controlli: si tengono quelli vecchi."""


class Job(ABC):
    #: nome stabile (chiave nello store e nell'API)
    name: str = ""
    #: ogni quanto rifare il lavoro dopo un successo, in secondi
    interval_s: int = 3600
    #: primo nuovo tentativo dopo un errore; poi raddoppia fino a interval_s
    retry_s: int = 900
    #: oltre questa età (s) dall'ultimo successo i dati sono "vecchi" in /api/v2/health
    stale_after_s: int = 0
    #: file che il lavoro produce: vengono salvati nello store e rimessi a posto dopo un riavvio
    #: (su Render il disco si azzera a ogni riavvio). Vuoto = nessun salvataggio.
    files: tuple[Path, ...] = ()

    @abstractmethod
    def run(self) -> dict:
        """Procura, controlla e installa i dati. Restituisce i metadati da mostrare
        (conteggi, versione). Solleva un'eccezione se qualcosa va storto: in quel caso i file
        installati non devono essere cambiati."""

    def fingerprint(self) -> str:
        """Impronta della *definizione* dei dati (query, regole). Se cambia, i file salvati
        nello store non valgono più: non si ripristinano e il lavoro riparte subito."""
        return ""

    def stale_limit(self) -> int:
        return self.stale_after_s or 3 * self.interval_s


def atomic_write(path: Path, data: bytes) -> None:
    """Scrive tutto in un file temporaneo accanto e poi lo sostituisce in un colpo:
    chi legge vede il file vecchio o quello nuovo, mai uno a metà."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def hash_files(paths) -> str:
    h = hashlib.sha256()
    for p in sorted(paths):
        h.update(p.name.encode())
        h.update(p.read_bytes())
    return h.hexdigest()[:16]
