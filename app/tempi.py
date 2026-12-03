"""
Registro dei tempi per fase di un calcolo del percorso (OTP, ORS, ostacoli).

Uso:
    with registro() as r:          # una volta per richiesta, in router.route
        with fase("otp"): ...      # ovunque nel codice chiamato da lì
    r.riga()                       # "tempi percorso: totale=812ms otp=640ms(1) ors=150ms(1) ..."

Non cambia il comportamento: senza registro attivo `fase` non fa nulla. Il registro sta in una
ContextVar, quindi richieste servite in thread diversi non si mescolano.
"""
from contextlib import contextmanager
from contextvars import ContextVar
import time

_corrente: ContextVar = ContextVar("registro_tempi", default=None)


class Registro:
    def __init__(self):
        self.inizio = time.perf_counter()
        self.ms = {}
        self.volte = {}

    def aggiungi(self, nome, ms):
        self.ms[nome] = self.ms.get(nome, 0.0) + ms
        self.volte[nome] = self.volte.get(nome, 0) + 1

    def totale_ms(self):
        return (time.perf_counter() - self.inizio) * 1000

    def riga(self, **extra):
        parti = [f"totale={self.totale_ms():.0f}ms"]
        parti += [f"{k}={v:.0f}ms({self.volte[k]})" for k, v in self.ms.items()]
        parti += [f"{k}={v}" for k, v in extra.items()]
        return "tempi percorso: " + " ".join(parti)


@contextmanager
def registro():
    r = Registro()
    token = _corrente.set(r)
    try:
        yield r
    finally:
        _corrente.reset(token)


@contextmanager
def fase(nome):
    r = _corrente.get()
    if r is None:
        yield
        return
    t0 = time.perf_counter()
    try:
        yield
    finally:
        r.aggiungi(nome, (time.perf_counter() - t0) * 1000)
