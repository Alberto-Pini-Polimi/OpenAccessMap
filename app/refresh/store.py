"""Memoria dei lavori di aggiornamento: stato, prenotazioni e copia dei file prodotti.

Usa lo stesso database degli account (`DB.database.get_connection`): Supabase/PostgreSQL con
`DATABASE_URL`, altrimenti SQLite in data/. Così lo stato sopravvive ai riavvii dove sopravvivono
gli account, senza un servizio in più.

Una riga per lavoro nella tabella `refresh_jobs`. Tempi in secondi Unix (interi).
"""
from __future__ import annotations

import io
import json
import time
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Optional

from DB import database as db

_DDL = {
    "sqlite": """CREATE TABLE IF NOT EXISTS refresh_jobs (
        name TEXT PRIMARY KEY, fingerprint TEXT, updated_at INTEGER, checked_at INTEGER,
        next_at INTEGER NOT NULL DEFAULT 0, lease_until INTEGER NOT NULL DEFAULT 0,
        failures INTEGER NOT NULL DEFAULT 0, error TEXT, meta TEXT, payload BLOB)""",
    "pg": """CREATE TABLE IF NOT EXISTS refresh_jobs (
        name TEXT PRIMARY KEY, fingerprint TEXT, updated_at BIGINT, checked_at BIGINT,
        next_at BIGINT NOT NULL DEFAULT 0, lease_until BIGINT NOT NULL DEFAULT 0,
        failures INTEGER NOT NULL DEFAULT 0, error TEXT, meta TEXT, payload BYTEA)""",
}
_PG_RLS = "ALTER TABLE refresh_jobs ENABLE ROW LEVEL SECURITY"  # nessun accesso dalle API pubbliche di Supabase


@dataclass
class JobState:
    name: str
    fingerprint: str = ""
    updated_at: int = 0     # ultimo successo
    checked_at: int = 0     # ultimo tentativo
    next_at: int = 0        # prossimo tentativo
    failures: int = 0       # errori di fila
    error: Optional[str] = None
    meta: dict = field(default_factory=dict)


def pack(files: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for name, data in sorted(files.items()):
            z.writestr(name, data)
    return buf.getvalue()


def unpack(blob: bytes) -> dict[str, bytes]:
    with zipfile.ZipFile(io.BytesIO(blob)) as z:
        return {n: z.read(n) for n in z.namelist()}


class Store:
    def __init__(self, connect: Callable = None):
        self._connect = connect or db.get_connection
        self._ready = False

    def _conn(self):
        conn = self._connect()
        if not self._ready:
            pg = isinstance(conn, db.PgConnection)
            conn.execute(_DDL["pg" if pg else "sqlite"])
            if pg:
                conn.execute(_PG_RLS)
            conn.commit()
            self._ready = True
        return conn

    def _run(self, fn):
        conn = self._conn()
        try:
            out = fn(conn)
            conn.commit()
            return out
        finally:
            conn.close()

    # ------------------------------------------------------------------ lettura

    def get(self, name: str) -> Optional[JobState]:
        row = self._run(lambda c: c.execute(
            "SELECT name, fingerprint, updated_at, checked_at, next_at, failures, error, meta "
            "FROM refresh_jobs WHERE name = ?", (name,)).fetchone())
        if not row:
            return None
        r = dict(row)
        return JobState(name=r["name"], fingerprint=r["fingerprint"] or "", updated_at=r["updated_at"] or 0,
                        checked_at=r["checked_at"] or 0, next_at=r["next_at"] or 0, failures=r["failures"] or 0,
                        error=r["error"], meta=json.loads(r["meta"] or "{}"))

    def payload(self, name: str) -> Optional[bytes]:
        row = self._run(lambda c: c.execute("SELECT payload FROM refresh_jobs WHERE name = ?", (name,)).fetchone())
        blob = row and dict(row)["payload"]
        return bytes(blob) if blob else None

    # ------------------------------------------------------------------ scrittura

    def ensure(self, name: str, next_at: int) -> None:
        def f(c):
            if not c.execute("SELECT 1 FROM refresh_jobs WHERE name = ?", (name,)).fetchone():
                try:
                    c.execute("INSERT INTO refresh_jobs (name, next_at) VALUES (?, ?)", (name, next_at))
                except db.IntegrityError:
                    pass  # un altro processo l'ha appena creata
        self._run(f)

    def claim(self, name: str, now: int, lease_s: int) -> bool:
        """Prenota il lavoro se è il momento e nessuno lo sta già facendo.
        Un solo UPDATE condizionato: vale anche con più processi o più server."""
        return self._run(lambda c: c.execute(
            "UPDATE refresh_jobs SET lease_until = ? WHERE name = ? AND next_at <= ? AND lease_until <= ?",
            (now + lease_s, name, now, now)).rowcount == 1)

    def succeed(self, name: str, now: int, next_at: int, fingerprint: str, meta: dict,
                payload: Optional[bytes]) -> None:
        self._run(lambda c: c.execute(
            "UPDATE refresh_jobs SET updated_at = ?, checked_at = ?, next_at = ?, lease_until = 0, failures = 0, "
            "error = NULL, fingerprint = ?, meta = ?, payload = COALESCE(?, payload) WHERE name = ?",
            (now, now, next_at, fingerprint, json.dumps(meta), payload, name)))

    def fail(self, name: str, now: int, next_at: int, error: str) -> None:
        self._run(lambda c: c.execute(
            "UPDATE refresh_jobs SET checked_at = ?, next_at = ?, lease_until = 0, failures = failures + 1, "
            "error = ? WHERE name = ?", (now, next_at, error[:500], name)))



def now() -> int:
    return int(time.time())


def read_files(paths: tuple[Path, ...], root: Path) -> dict[str, bytes]:
    """File prodotti da un lavoro, con il percorso relativo a data/ come nome."""
    return {p.relative_to(root).as_posix(): p.read_bytes() for p in paths if p.is_file()}
