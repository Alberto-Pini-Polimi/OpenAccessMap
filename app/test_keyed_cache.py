"""Test della cache degli esempi (keyed_cache.KeyedCache), senza OTP: python -m unittest test_keyed_cache"""
import threading
import time
import unittest

from keyed_cache import KeyedCache

SLEEP = 0.3


class FakeCompute:
    """Finto _compute: dorme, conta le chiamate e registra quante sono in corso insieme."""

    def __init__(self, fail_first=False):
        self.calls = 0
        self.running = 0
        self.max_running = 0
        self.fail_first = fail_first
        self._lock = threading.Lock()

    def __call__(self, key):
        with self._lock:
            self.calls += 1
            n = self.calls
            self.running += 1
            self.max_running = max(self.max_running, self.running)
        try:
            time.sleep(SLEEP)
            if self.fail_first and n == 1:
                raise RuntimeError("OTP non risponde")
            return {"key": key}
        finally:
            with self._lock:
                self.running -= 1


def run_parallel(cache, keys, fake):
    results, errors = [None] * len(keys), []

    def work(i, k):
        try:
            results[i] = cache.get(k, lambda: fake(k))
        except Exception as e:  # noqa: BLE001
            errors.append(e)

    threads = [threading.Thread(target=work, args=(i, k)) for i, k in enumerate(keys)]
    t0 = time.monotonic()
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return results, errors, time.monotonic() - t0


class KeyedCacheTest(unittest.TestCase):
    def test_esempi_diversi_in_parallelo(self):
        cache, fake = KeyedCache(), FakeCompute()
        results, errors, elapsed = run_parallel(cache, [1, 2, 3, 4], fake)
        self.assertEqual(errors, [])
        self.assertEqual(fake.calls, 4)
        self.assertEqual(fake.max_running, 4)
        self.assertLess(elapsed, SLEEP * 2)  # in serie sarebbero 4 * SLEEP
        self.assertEqual([r["key"] for r in results], [1, 2, 3, 4])
        self.assertEqual(cache._locks, {})

    def test_stesso_esempio_calcolato_una_volta(self):
        cache, fake = KeyedCache(), FakeCompute()
        results, errors, _ = run_parallel(cache, [7] * 8, fake)
        self.assertEqual(errors, [])
        self.assertEqual(fake.calls, 1)
        self.assertTrue(all(r is results[0] for r in results))
        cache.get(7, lambda: fake(7))  # dalla cache, nessun nuovo calcolo
        self.assertEqual(fake.calls, 1)
        self.assertEqual(cache._locks, {})

    def test_errore_non_salvato_e_nessun_lucchetto_rimasto(self):
        cache, fake = KeyedCache(), FakeCompute(fail_first=True)
        with self.assertRaises(RuntimeError):
            cache.get(5, lambda: fake(5))
        self.assertNotIn(5, cache._data)
        self.assertEqual(cache._locks, {})
        self.assertEqual(cache.get(5, lambda: fake(5)), {"key": 5})
        self.assertEqual(fake.calls, 2)

    def test_errore_con_richieste_in_attesa(self):
        cache, fake = KeyedCache(), FakeCompute(fail_first=True)
        results, errors, _ = run_parallel(cache, [9] * 4, fake)
        self.assertEqual(len(errors), 1)  # solo il primo calcolo fallisce, chi aspettava riprova
        self.assertEqual(fake.calls, 2)
        self.assertEqual(sum(r is not None for r in results), 3)
        self.assertEqual(cache._locks, {})


if __name__ == "__main__":
    unittest.main()
