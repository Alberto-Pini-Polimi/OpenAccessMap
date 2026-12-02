"""Cache con un lucchetto per chiave: un solo calcolo per chiave, chiavi diverse in parallelo.

Il lucchetto globale protegge solo i dizionari e si tiene per pochi istanti; il calcolo
(che può durare minuti, per esempio mentre OTP si sveglia) avviene sotto il lucchetto della
sua chiave. Un calcolo che solleva un'eccezione non viene salvato: la richiesta successiva
riprova. Il lucchetto di una chiave sparisce quando nessuno lo usa più.
"""
from __future__ import annotations

import threading
from typing import Callable, Hashable


class KeyedCache:
    def __init__(self, max_entries: int = 24):
        self._max = max_entries
        self._data: dict = {}
        self._locks: dict = {}  # chiave -> [Lock, numero di richieste che lo usano]
        self._lock = threading.Lock()

    def get(self, key: Hashable, compute: Callable[[], object]):
        with self._lock:
            if key in self._data:
                return self._data[key]
            entry = self._locks.setdefault(key, [threading.Lock(), 0])
            entry[1] += 1
        try:
            with entry[0]:
                with self._lock:
                    if key in self._data:  # calcolato da chi teneva il lucchetto prima di noi
                        return self._data[key]
                value = compute()
                with self._lock:
                    if len(self._data) > self._max:
                        self._data.clear()
                    self._data[key] = value
                return value
        finally:
            with self._lock:
                entry[1] -= 1
                if entry[1] == 0:
                    del self._locks[key]
