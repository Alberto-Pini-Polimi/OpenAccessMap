"""Aggiornamento automatico dei dati, dentro l'app (nessun servizio o CI esterno).

    refresh.start()   avvia il thread (una volta per processo; lo chiama main.py)
    refresh.status()  stato di ogni fonte per /api/v2/stats e /api/v2/health

Fonti registrate (vedi docs/manutenzione.md):
    osm    ostacoli e servizi da OpenStreetMap      ogni 7 giorni
    lifts  ascensori della metro fuori servizio      ogni ora
    gtfs   orari dei mezzi del Comune                ogni 12 ore

Nuova fonte: una sottoclasse di `Job` (job.py) e una riga in `jobs()`.
"""
from __future__ import annotations

import threading

from .gtfs_job import GtfsJob
from .job import Job, ValidationError, atomic_write
from .lifts_job import LiftsJob
from .osm_job import OsmJob
from .scheduler import Scheduler, enabled_names
from .store import Store

__all__ = ["Job", "ValidationError", "atomic_write", "jobs", "start", "status", "scheduler"]


def jobs() -> list[Job]:
    """Registro delle fonti di dati."""
    every = [OsmJob(), LiftsJob(), GtfsJob()]
    on = enabled_names(j.name for j in every)
    return [j for j in every if j.name in on]


_lock = threading.Lock()
_scheduler: Scheduler | None = None


def scheduler() -> Scheduler:
    global _scheduler
    with _lock:
        if _scheduler is None:
            _scheduler = Scheduler(jobs(), Store())
        return _scheduler


def start() -> None:
    scheduler().start()


def status() -> dict:
    return scheduler().status()
