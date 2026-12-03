"""Accesso ai dati degli account: utenti, luoghi salvati, percorsi recenti.

Due motori con le stesse funzioni:
- **Supabase (PostgreSQL)** quando è impostata `DATABASE_URL` (stringa di connessione del progetto
  Supabase: Project Settings → Database → Connection string, modalità "Transaction pooler").
  Gli account restano anche quando il server si riavvia o cambia macchina.
- **SQLite** in `DATABASE_PATH` (predefinito `data/database.db`) negli altri casi: sviluppo locale
  e installazione Docker con il disco persistente.

Le query sono scritte una volta sola con i segnaposto `?`; per PostgreSQL diventano `%s`.
Lo schema si crea da solo alla prima connessione.
"""
import os
import sqlite3
from pathlib import Path
from typing import Optional

try:  # PostgreSQL è facoltativo: senza psycopg si usa SQLite
    import psycopg
    from psycopg.rows import dict_row
except ImportError:  # pragma: no cover
    psycopg = None
    dict_row = None


DB_PATH = Path(os.getenv("DATABASE_PATH", "data/database.db"))  # salvato nella cartella persistente data/
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
MAX_RECENT = 12

# Errore di vincolo (username, email o nome del luogo già usati) per entrambi i motori.
IntegrityError: tuple = (sqlite3.IntegrityError,) + ((psycopg.errors.IntegrityError,) if psycopg else ())


def using_postgres() -> bool:
    return bool(DATABASE_URL)


# =========================
# CONNESSIONE
# =========================

class _PgCursor:
    def __init__(self, cur):
        self._cur = cur

    def fetchone(self):
        return self._cur.fetchone()

    def fetchall(self):
        return self._cur.fetchall()

    @property
    def rowcount(self):
        return self._cur.rowcount


class PgConnection:
    """Stessa interfaccia minima di sqlite3.Connection usata in questo modulo."""

    def __init__(self, url: str):
        if psycopg is None:
            raise RuntimeError("DATABASE_URL impostata ma il pacchetto psycopg non è installato.")
        # prepare_threshold=None: il pooler di Supabase (pgbouncer) non regge i prepared statement.
        self._c = psycopg.connect(url, row_factory=dict_row, prepare_threshold=None, connect_timeout=10)

    def execute(self, sql: str, params=()):
        try:
            cur = self._c.cursor()
            cur.execute(sql.replace("?", "%s"), params)
            return _PgCursor(cur)
        except Exception:
            self._c.rollback()
            raise

    def cursor(self):
        return self

    def commit(self):
        self._c.commit()

    def close(self):
        self._c.close()


_pg_schema_ready = False


def get_connection(db_path: Path | str = DB_PATH):
    """
    Apre una connessione (PostgreSQL se DATABASE_URL è impostata, altrimenti SQLite).
    Le righe si leggono per nome di colonna (row["username"]) con entrambi i motori.
    Inizializza automaticamente le tabelle se il database è nuovo.
    """
    global _pg_schema_ready
    if using_postgres():
        conn = PgConnection(DATABASE_URL)
        if not _pg_schema_ready:
            from DB.init_db import create_tables_pg
            create_tables_pg(conn)
            _pg_schema_ready = True
        return conn

    path_obj = Path(db_path)
    path_obj.parent.mkdir(parents=True, exist_ok=True)
    is_new = not path_obj.exists()

    conn = sqlite3.connect(path_obj)
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.row_factory = sqlite3.Row  # permette di accedere alle colonne per nome, e di convertire facilmente in dict

    if is_new:
        try:
            from DB.init_db import create_tables, create_triggers
        except ImportError:
            from app.DB.init_db import create_tables, create_triggers
        try:
            create_tables(conn)
            create_triggers(conn)
        except Exception as e:
            print(f"⚠️ Inizializzazione automatica schema DB fallita: {e}")
    ensure_sqlite_migrations(conn)
    return conn


# =========================
# MIGRAZIONI LEGGERE (SQLite)
# =========================

_PREF_COLUMNS = {
    "pref_wheelchair": "INTEGER NOT NULL DEFAULT 1",
    "pref_on_foot": "INTEGER NOT NULL DEFAULT 0",
    "pref_speed": "REAL NOT NULL DEFAULT 4.0",
}


def ensure_sqlite_migrations(conn: sqlite3.Connection) -> None:
    """Colonne delle preferenze e tabella dei percorsi recenti, se mancano (idempotente)."""
    try:
        cols = {r[1] for r in conn.execute("PRAGMA table_info(users)").fetchall()}
    except sqlite3.Error:
        return
    if not cols:
        return  # tabella non ancora creata
    for name, ddl in _PREF_COLUMNS.items():
        if name not in cols:
            try:
                conn.execute(f"ALTER TABLE users ADD COLUMN {name} {ddl}")
            except sqlite3.OperationalError as e:
                if "duplicate column" not in str(e):  # un'altra connessione l'ha appena aggiunta
                    raise
    try:
        from DB.init_db import create_recent_routes_sqlite
    except ImportError:
        from app.DB.init_db import create_recent_routes_sqlite
    create_recent_routes_sqlite(conn)
    # Indice mai usato da nessuna query (i luoghi si leggono per user_id): solo costo in scrittura.
    conn.execute("DROP INDEX IF EXISTS idx_favourites_coordinates")
    conn.commit()


# compatibilità con il nome precedente
ensure_user_prefs = ensure_sqlite_migrations


# =========================
# USERS
# =========================

def create_user(conn, username: str, email: str, password_hash: str, mobility_problem: Optional[str] = None) -> int:
    """
    Crea un nuovo utente e ritorna l'id inserito.
    Lancia IntegrityError se username o email esistono già.
    """
    row = conn.execute(
        """
        INSERT INTO users (username, email, password_hash, mobility_problem)
        VALUES (?, ?, ?, ?)
        RETURNING id
        """,
        (username.strip(), email.strip().lower(), password_hash, mobility_problem),
    ).fetchone()
    conn.commit()
    return int(row["id"])


def get_user_by_username(conn, username: str):
    """Ritorna l'utente con questo username, oppure None."""
    return conn.execute("SELECT * FROM users WHERE username = ?", (username.strip(),)).fetchone()


def get_user_by_email(conn, email: str):
    """Ritorna l'utente con questa email, oppure None."""
    return conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()


def get_user_by_id(conn, user_id: int):
    """Ritorna l'utente con questo id, oppure None."""
    return conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def update_user_profile(conn, user_id, username, email, mobility_problem,
                        pref_wheelchair, pref_on_foot, pref_speed) -> None:
    """Aggiorna dati e preferenze. Lancia IntegrityError se username o email sono presi."""
    conn.execute(
        """
        UPDATE users
        SET username = ?, email = ?, mobility_problem = ?,
            pref_wheelchair = ?, pref_on_foot = ?, pref_speed = ?
        WHERE id = ?
        """,
        (username.strip(), email.strip().lower(), mobility_problem,
         1 if pref_wheelchair else 0, 1 if pref_on_foot else 0, float(pref_speed), user_id),
    )
    conn.commit()


def update_user_password(conn, user_id, password_hash) -> None:
    conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, user_id))
    conn.commit()


def delete_user(conn, user_id) -> None:
    """Elimina l'utente; luoghi e percorsi recenti spariscono con ON DELETE CASCADE."""
    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    conn.commit()


# =========================
# FAVOURITES (luoghi salvati)
# =========================

def add_favourite(conn, user_id: int, label: str, latitude: float, longitude: float) -> int:
    """
    Aggiunge un luogo preferito per l'utente.
    Lancia IntegrityError se lo stesso user ha già quel label.
    """
    row = conn.execute(
        """
        INSERT INTO favourites (user_id, label, latitude, longitude)
        VALUES (?, ?, ?, ?)
        RETURNING id
        """,
        (user_id, label.strip(), latitude, longitude),
    ).fetchone()
    conn.commit()
    return int(row["id"])


def get_user_favourites(conn, user_id: int) -> list:
    """Ritorna tutti i preferiti di un utente ordinati per label (senza distinguere maiuscole)."""
    return conn.execute(
        "SELECT * FROM favourites WHERE user_id = ? ORDER BY lower(label) ASC, id ASC",
        (user_id,),
    ).fetchall()


def get_favourite_by_id(conn, user_id, fav_id):
    return conn.execute("SELECT * FROM favourites WHERE id = ? AND user_id = ?", (fav_id, user_id)).fetchone()


def rename_favourite_by_id(conn, user_id, fav_id, new_label) -> bool:
    cur = conn.execute(
        "UPDATE favourites SET label = ? WHERE id = ? AND user_id = ?",
        (new_label.strip(), fav_id, user_id),
    )
    conn.commit()
    return cur.rowcount > 0


def delete_favourite_by_id(conn, user_id, fav_id) -> bool:
    cur = conn.execute("DELETE FROM favourites WHERE id = ? AND user_id = ?", (fav_id, user_id))
    conn.commit()
    return cur.rowcount > 0


# =========================
# PERCORSI RECENTI
# =========================

def add_recent_route(conn, user_id, a, b, wheelchair: bool, on_foot: bool, speed: float) -> None:
    """Registra un percorso calcolato; lo stesso tragitto sale in cima invece di ripetersi.
    `a` e `b` sono dict con lat, lon, label. Si tengono gli ultimi MAX_RECENT."""
    conn.execute(
        """
        DELETE FROM recent_routes
        WHERE user_id = ? AND abs(from_lat - ?) < 0.0001 AND abs(from_lon - ?) < 0.0001
          AND abs(to_lat - ?) < 0.0001 AND abs(to_lon - ?) < 0.0001
        """,
        (user_id, a["lat"], a["lon"], b["lat"], b["lon"]),
    )
    conn.execute(
        """
        INSERT INTO recent_routes
            (user_id, from_lat, from_lon, from_label, to_lat, to_lon, to_label, wheelchair, on_foot, speed)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (user_id, a["lat"], a["lon"], (a.get("label") or "")[:200], b["lat"], b["lon"], (b.get("label") or "")[:200],
         1 if wheelchair else 0, 1 if on_foot else 0, float(speed)),
    )
    conn.execute(
        """
        DELETE FROM recent_routes
        WHERE user_id = ? AND id NOT IN (
            SELECT id FROM recent_routes WHERE user_id = ? ORDER BY id DESC LIMIT ?
        )
        """,
        (user_id, user_id, MAX_RECENT),
    )
    conn.commit()


def get_recent_routes(conn, user_id, limit: int = MAX_RECENT) -> list:
    return conn.execute(
        "SELECT * FROM recent_routes WHERE user_id = ? ORDER BY id DESC LIMIT ?", (user_id, limit)
    ).fetchall()


def delete_recent_route(conn, user_id, route_id) -> bool:
    cur = conn.execute("DELETE FROM recent_routes WHERE id = ? AND user_id = ?", (route_id, user_id))
    conn.commit()
    return cur.rowcount > 0


# =========================
# HELPERS
# =========================

def row_to_dict(row) -> Optional[dict]:
    """Converte una singola riga in dict."""
    return None if row is None else dict(row)


def rows_to_dicts(rows: list) -> list[dict]:
    """Converte una lista di righe in lista di dict."""
    return [dict(r) for r in rows]
