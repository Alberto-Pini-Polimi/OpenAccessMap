"""Test dell'aggiornamento automatico (refresh/), senza rete: python -m unittest test_refresh"""
import sqlite3
import tempfile
import unittest
from pathlib import Path

from refresh.job import Job, ValidationError, atomic_write
from refresh.osm_job import validate
from refresh.scheduler import Scheduler
from refresh.store import Store


def sqlite_store(path):
    def connect():
        c = sqlite3.connect(path)
        c.row_factory = sqlite3.Row
        return c
    return Store(connect)


class FakeJob(Job):
    name = "fake"
    interval_s = 3600
    retry_s = 60

    def __init__(self, target: Path, fail=False, fp="v1"):
        self.files = (target,)
        self.target, self.fail, self.fp, self.calls = target, fail, fp, 0

    def fingerprint(self):
        return self.fp

    def run(self):
        self.calls += 1
        if self.fail:
            raise ValidationError("dati non validi")
        atomic_write(self.target, f"versione {self.calls}".encode())
        return {"n": self.calls}


class SchedulerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.store = sqlite_store(self.root / "db.sqlite")
        self.target = self.root / "sub" / "dati.txt"
        atomic_write(self.target, b"repository")

    def tearDown(self):
        self.tmp.cleanup()

    def sched(self, job):
        s = Scheduler([job], self.store, data_dir=self.root, log=lambda *_: None)
        s.restore()
        return s

    def test_success_installs_saves_and_waits_interval(self):
        job = FakeJob(self.target)
        s = self.sched(job)
        s.tick(block=True)
        self.assertEqual(self.target.read_bytes(), b"versione 1")
        st = self.store.get("fake")
        self.assertIsNone(st.error)
        self.assertGreater(st.next_at, st.updated_at + 3000)
        self.assertEqual(st.meta["n"], 1)
        s.tick(block=True)  # non è ancora il momento
        self.assertEqual(job.calls, 1)
        self.assertTrue(s.status()["fake"]["ok"])

    def test_failure_keeps_old_data_and_backs_off(self):
        job = FakeJob(self.target, fail=True)
        s = self.sched(job)
        s.tick(block=True)
        st = self.store.get("fake")
        self.assertEqual(self.target.read_bytes(), b"repository")
        self.assertEqual((st.failures, st.next_at - st.checked_at), (1, 60))
        self.assertIn("dati non validi", st.error)
        # secondo errore: attesa doppia
        self.store._run(lambda c: c.execute("UPDATE refresh_jobs SET next_at = 0"))
        s.tick(block=True)
        st = self.store.get("fake")
        self.assertEqual((st.failures, st.next_at - st.checked_at), (2, 120))
        self.assertFalse(s.status()["fake"]["ok"])

    def test_restore_after_restart(self):
        self.sched(FakeJob(self.target)).tick(block=True)
        atomic_write(self.target, b"repository")  # il disco si azzera (Render)
        self.sched(FakeJob(self.target))
        self.assertEqual(self.target.read_bytes(), b"versione 1")

    def test_restore_skipped_when_definition_changes(self):
        self.sched(FakeJob(self.target)).tick(block=True)
        atomic_write(self.target, b"repository")
        self.sched(FakeJob(self.target, fp="v2"))
        self.assertEqual(self.target.read_bytes(), b"repository")

    def test_claim_is_exclusive(self):
        self.store.ensure("fake", 0)
        self.assertTrue(self.store.claim("fake", 100, 3600))
        self.assertFalse(self.store.claim("fake", 101, 3600))
        self.assertTrue(self.store.claim("fake", 3701, 3600))  # prenotazione scaduta


def item(lat=45.46, lon=9.19, i=0):
    return {"id": str(i), "coordinateCentroide": {"latitudine": lat, "longitudine": lon}}


class OsmValidationTest(unittest.TestCase):
    def test_ok(self):
        validate([item(i=i) for i in range(10)], {"a.txt": 10}, 10, 0.8)

    def test_empty_query(self):
        with self.assertRaisesRegex(ValidationError, "b.txt"):
            validate([item()], {"a.txt": 1, "b.txt": 0}, 1, 0.8)

    def test_big_drop(self):
        with self.assertRaisesRegex(ValidationError, "minimo"):
            validate([item(i=i) for i in range(7)], {"a.txt": 7}, 10, 0.8)

    def test_outside_milan(self):
        with self.assertRaisesRegex(ValidationError, "fuori"):
            validate([item(41.9, 12.5, i) for i in range(5)], {"a.txt": 5}, 0, 0.8)

    def test_stable_ids(self):
        from refresh.osm_job import _extractor
        ex = _extractor()
        el = {"type": "node", "id": 42, "lat": 45.46, "lon": 9.19, "tags": {"barrier": "kerb", "kerb": "raised"}}
        a = ex.parsa_dati({"elements": [el]})[0]["id"]
        b = ex.parsa_dati({"elements": [dict(el)]})[0]["id"]
        self.assertEqual(a, b)


class OsmJobTest(unittest.TestCase):
    """Il lavoro OSM per intero, con Overpass finto."""

    def run_job(self, elements_per_query, previous):
        import json
        from unittest import mock
        from refresh import osm_job
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "fromOSM.json"
            target.write_text(json.dumps(previous))
            real = osm_job._extractor
            answers = iter(elements_per_query)

            def fake_extractor():
                ex = real()
                ex.esegui_query_overpass = lambda q: {"elements": next(answers)}
                return ex

            with mock.patch.object(osm_job, "_extractor", fake_extractor):
                job = osm_job.OsmJob(min_ratio=0.8, pause_s=0, target=target)
                try:
                    return job.run(), json.loads(target.read_text())
                except ValidationError:
                    return None, json.loads(target.read_text())

    def node(self, i, **tags):
        return {"type": "node", "id": i, "lat": 45.46, "lon": 9.19, "tags": tags}

    def test_installs_valid_data(self):
        from refresh.osm_job import EXTRACTOR_DIR
        n = len(list((EXTRACTOR_DIR / "queries").glob("*.txt")))
        answers = [[self.node(q * 10 + 1, barrier="kerb", kerb="raised")] for q in range(n)]
        meta, data = self.run_job(answers, previous=[{}] * n)
        self.assertEqual((meta["points"], meta["barriers"], len(data)), (n, n, n))

    def test_keeps_old_data_when_query_empty(self):
        meta, data = self.run_job([[]] * 20, previous=[{"vecchio": 1}])
        self.assertIsNone(meta)
        self.assertEqual(data, [{"vecchio": 1}])


if __name__ == "__main__":
    unittest.main()
