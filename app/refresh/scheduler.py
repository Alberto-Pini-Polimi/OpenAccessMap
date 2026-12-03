"""Lo Scheduler: un solo thread nel processo web che fa girare i lavori quando tocca.

Ciclo di vita di un lavoro:

    avvio app ──► restore(): rimette a posto i file salvati nello store (se l'impronta coincide)
        │
        ▼
    ogni TICK_S: per ogni lavoro con next_at <= adesso
        claim() ──no──► qualcun altro lo sta facendo (o non è il momento)
          │sì
          ▼
        job.run() ──ok──► succeed(): next_at = adesso + interval_s, file salvati nello store
          │errore
          ▼
        fail(): next_at = adesso + retry_s · 2^(errori-1), al massimo interval_s;
                i file installati restano quelli vecchi

Il thread è un daemon: su Render gratuito il servizio dorme dopo 15 minuti e il thread con lui;
al risveglio lo stato nello store dice cosa è scaduto e il ciclo riprende da lì.
"""
from __future__ import annotations

import os
import threading
import time
import traceback
from typing import Iterable

from .job import DATA_DIR, Job, atomic_write
from .store import Store, now, pack, read_files, unpack

TICK_S = 60
LEASE_S = 3600  # un lavoro bloccato più di un'ora si considera morto e si può riprendere


class Scheduler:
    def __init__(self, jobs: Iterable[Job], store: Store, data_dir=DATA_DIR, log=print):
        self.jobs = {j.name: j for j in jobs}
        self.store = store
        self.data_dir = data_dir
        self.log = log
        self._running: set[str] = set()
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    # ------------------------------------------------------------------ avvio

    def restore(self) -> None:
        """Rimette su disco l'ultima versione buona di ogni lavoro (Render azzera il disco)."""
        for job in self.jobs.values():
            try:
                self.store.ensure(job.name, next_at=0)
                if not job.files:
                    continue
                st = self.store.get(job.name)
                if not st or not st.updated_at:
                    continue
                if st.fingerprint != job.fingerprint():
                    self.log(f"[refresh] {job.name}: definizione cambiata, i dati salvati non valgono")
                    continue
                blob = self.store.payload(job.name)
                if not blob:
                    continue
                for rel, data in unpack(blob).items():
                    target = (self.data_dir / rel).resolve()
                    if self.data_dir.resolve() not in target.parents:
                        continue  # mai fuori da data/
                    if not target.is_file() or target.read_bytes() != data:
                        atomic_write(target, data)
                self.log(f"[refresh] {job.name}: ripristinati i dati del {time.strftime('%Y-%m-%d %H:%M', time.gmtime(st.updated_at))} UTC")
            except Exception as e:  # lo store non risponde: si parte con i file del repository
                self.log(f"[refresh] {job.name}: ripristino non riuscito: {type(e).__name__}: {e}")

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._thread = threading.Thread(target=self._loop, name="refresh", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        self.restore()
        while not self._stop.is_set():
            self.tick()
            self._stop.wait(TICK_S)

    # ------------------------------------------------------------------ un giro

    def tick(self, block: bool = False) -> None:
        for job in self.jobs.values():
            with self._lock:
                if job.name in self._running:
                    continue
            try:
                if not self.store.claim(job.name, now(), LEASE_S):
                    continue
            except Exception as e:
                self.log(f"[refresh] store non disponibile: {type(e).__name__}: {e}")
                return
            with self._lock:
                self._running.add(job.name)
            t = threading.Thread(target=self._execute, args=(job,), name=f"refresh-{job.name}", daemon=True)
            t.start()
            if block:
                t.join()

    def _execute(self, job: Job) -> None:
        started = time.monotonic()
        try:
            try:
                meta = job.run() or {}
            except Exception as e:
                st = self.store.get(job.name)
                failures = (st.failures if st else 0) + 1
                delay = min(job.interval_s, job.retry_s * 2 ** (failures - 1))
                self.store.fail(job.name, now(), now() + delay, f"{type(e).__name__}: {e}")
                self.log(f"[refresh] {job.name}: non riuscito ({e}); nuovo tentativo tra {delay // 60} min")
                if not isinstance(e, (OSError, ValueError)):
                    traceback.print_exc()
                return
            payload = pack(read_files(job.files, self.data_dir)) if job.files else None
            meta["seconds"] = round(time.monotonic() - started, 1)
            self.store.succeed(job.name, now(), now() + job.interval_s, job.fingerprint(), meta, payload)
            self.log(f"[refresh] {job.name}: aggiornato in {meta['seconds']} s {meta}")
        except Exception as e:  # lo store stesso non risponde: la prenotazione scade da sola
            self.log(f"[refresh] {job.name}: stato non salvato: {type(e).__name__}: {e}")
        finally:
            with self._lock:
                self._running.discard(job.name)

    # ------------------------------------------------------------------ stato pubblico

    def status(self) -> dict:
        out, t = {}, now()
        for job in self.jobs.values():
            try:
                st = self.store.get(job.name)
            except Exception:
                st = None
            if st is None:
                out[job.name] = {"ok": None, "running": job.name in self._running}
                continue
            age = t - st.updated_at if st.updated_at else None
            out[job.name] = {
                "updatedAt": _iso(st.updated_at), "checkedAt": _iso(st.checked_at), "nextAt": _iso(st.next_at),
                "ok": st.error is None and age is not None and age <= job.stale_limit(),
                "error": st.error, "failures": st.failures, "running": job.name in self._running,
                "meta": {k: v for k, v in st.meta.items() if k != "perQuery"},
            }
        return out


def _iso(ts: int) -> str | None:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(ts)) if ts else None


def enabled_names(all_names: Iterable[str]) -> set[str]:
    """OAM_REFRESH_JOBS: elenco separato da virgole, "all" (predefinito) o "off"."""
    raw = os.getenv("OAM_REFRESH_JOBS", "all").strip().lower()
    if raw in ("", "all"):
        return set(all_names)
    if raw in ("off", "none", "0"):
        return set()
    return {n.strip() for n in raw.split(",") if n.strip()}
