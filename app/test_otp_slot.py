"""Una ricerca OTP alla volta (api.create_api), senza OTP: python -m unittest test_otp_slot"""
import threading
import time
import types
import unittest

from flask import Flask

from api import create_api

SLEEP = 0.4
A, B = (45.48, 9.19), (45.47, 9.20)


class FakeRouter:
    """Finto router: dorme, conta le chiamate, a richiesta solleva un errore."""

    def __init__(self):
        self.calls = 0
        self.fail = False
        self._lock = threading.Lock()

    def route(self, **_):
        with self._lock:
            self.calls += 1
        time.sleep(SLEEP)
        if self.fail:
            raise ValueError("OTP ha risposto male")
        geo = types.SimpleNamespace(getGeoData=lambda: {"walk": [], "transit": [], "elements": []})
        return geo, []


def make_client(otp_up=True):
    router = FakeRouter()
    M = types.SimpleNamespace(
        DEBUG_INPUTS={1: (A, B, False, 5), 2: (B, A, False, 5)},
        EXAMPLES=[{"id": 1}, {"id": 2}],
        OTP_URL="http://otp.invalid/otp/transmodel/v3",
        attendi_otp=lambda url, timeout_minuti=0: otp_up,
        router=router,
        OTP_routing=types.SimpleNamespace(get_now_local_iso=lambda: "2026-12-03T08:00:00+01:00"),
    )
    app = Flask(__name__)
    app.secret_key = "test"
    app.register_blueprint(create_api(M))
    return app.test_client(), router


def parallel(client, paths):
    out = [None] * len(paths)

    def work(i, p):
        r = client.get(p)
        out[i] = (r.status_code, (r.get_json() or {}).get("error", {}).get("code"))

    threads = [threading.Thread(target=work, args=(i, p)) for i, p in enumerate(paths)]
    for i, t in enumerate(threads):
        t.start()
        if i == 0:
            time.sleep(SLEEP / 4)  # la prima prende il posto prima delle altre
    for t in threads:
        t.join()
    return out


class OtpSlot(unittest.TestCase):
    def test_seconda_ricerca_insieme_riceve_otp_busy_subito(self):
        client, router = make_client()
        t0 = time.monotonic()
        out = parallel(client, ["/api/v2/examples/1", "/api/v2/examples/2"])
        self.assertEqual(out[0], (200, None))
        self.assertEqual(out[1], (503, "otp_busy"))
        self.assertEqual(router.calls, 1)
        self.assertLess(time.monotonic() - t0, SLEEP * 2)

    def test_posto_libero_dopo_la_ricerca(self):
        client, router = make_client()
        self.assertEqual(client.get("/api/v2/examples/1").status_code, 200)
        self.assertEqual(client.get("/api/v2/examples/2").status_code, 200)
        self.assertEqual(router.calls, 2)

    def test_posto_libero_dopo_un_errore(self):
        client, router = make_client()
        router.fail = True
        r = client.get("/api/v2/examples/1")
        self.assertEqual((r.status_code, r.get_json()["error"]["code"]), (500, "route_failed"))
        router.fail = False
        self.assertEqual(client.get("/api/v2/examples/1").status_code, 200)

    def test_otp_spento_e_otp_unavailable_e_libera_il_posto(self):
        client, router = make_client(otp_up=False)
        for _ in range(2):  # la seconda non trova il posto occupato dalla prima
            r = client.get("/api/v2/examples/1")
            self.assertEqual((r.status_code, r.get_json()["error"]["code"]), (503, "otp_unavailable"))
        self.assertEqual(router.calls, 0)

    def test_stesso_esempio_insieme_aspetta_la_cache_non_otp_busy(self):
        client, router = make_client()
        out = parallel(client, ["/api/v2/examples/1"] * 3)
        self.assertEqual(out, [(200, None)] * 3)
        self.assertEqual(router.calls, 1)


if __name__ == "__main__":
    unittest.main()
