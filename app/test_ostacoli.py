"""Test dell'archivio degli ostacoli e del registro dei tempi: python -m unittest test_ostacoli"""
import json
import os
import tempfile
import threading
import time
import unittest

import ORS_utility as U
import tempi


def el(i, lon, lat, barriera=(), facilitatore=(), infrastruttura=()):
    return {"id": f"e{i}", "coordinateCentroide": {"longitudine": lon, "latitudine": lat}, "autore": "t",
            "ranking": 100, "nome": f"n{i}", "descrizione": "", "barrieraPer": list(barriera),
            "facilitatorePer": list(facilitatore), "infrastrutturaPer": list(infrastruttura)}


class ArchivioOstacoli(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.scrivi("a.json", [
            el(1, 9.19, 45.46, barriera=["Motoria"]),
            el(2, 9.20, 45.47, facilitatore=["Motoria"]),
            el(3, 9.19, 45.46, infrastruttura=["Visiva"]),
            el(4, 9.50, 45.90, barriera=["Motoria"]),  # fuori dalla bbox
            el(5, 9.19, 45.46),                          # non è nulla per nessuno
        ])
        self.scrivi("vuoto.json", "")
        self.scrivi("note.txt", "non json")
        self.bbox = [9.18, 45.45, 9.21, 45.48]

    def scrivi(self, nome, dati):
        with open(os.path.join(self.dir, nome), "w", encoding="utf-8") as f:
            f.write(dati if isinstance(dati, str) else json.dumps(dati))

    def ids(self, els):
        return sorted(e.id for e in els)

    def test_filtro_bbox_e_profilo(self):
        self.assertEqual(self.ids(U.caricaElementiDaJSON(self.dir, self.bbox, wheelchair=True)), ["e1", "e2", "e3"])
        self.assertEqual(self.ids(U.caricaElementiDaJSON(self.dir, self.bbox, wheelchair=False)), ["e3"])

    def test_letto_una_volta_e_oggetti_stabili(self):
        a = U.caricaElementiDaJSON(self.dir, self.bbox, wheelchair=True)
        b = U.caricaElementiDaJSON(self.dir, self.bbox, wheelchair=True)
        # stessi oggetti: il confronto `barriera not in tutte_barriere_da_evitare` ora funziona
        self.assertTrue(all(x is y for x, y in zip(sorted(a, key=lambda e: e.id), sorted(b, key=lambda e: e.id))))

    def test_si_ricarica_se_il_file_cambia(self):
        U.caricaElementiDaJSON(self.dir, self.bbox, wheelchair=True)
        time.sleep(0.01)
        self.scrivi("a.json", [el(9, 9.19, 45.46, barriera=["Motoria"])])
        self.assertEqual(self.ids(U.caricaElementiDaJSON(self.dir, self.bbox, wheelchair=True)), ["e9"])

    def test_json_rotto_non_blocca_gli_altri_file(self):
        self.scrivi("rotto.json", "[{")
        self.assertEqual(self.ids(U.caricaElementiDaJSON(self.dir, self.bbox, wheelchair=False)), ["e3"])

    def test_letture_concorrenti(self):
        out = []
        ts = [threading.Thread(target=lambda: out.append(len(U.caricaElementiDaJSON(self.dir, self.bbox, True)))) for _ in range(8)]
        [t.start() for t in ts]
        [t.join() for t in ts]
        self.assertEqual(out, [3] * 8)


class RegistroTempi(unittest.TestCase):
    def test_fasi_sommate(self):
        with tempi.registro() as r:
            with tempi.fase("ors"):
                pass
            with tempi.fase("ors"):
                pass
            with tempi.fase("otp"):
                pass
        self.assertEqual(r.volte, {"ors": 2, "otp": 1})
        self.assertIn("ors=", r.riga(esito="ok"))
        self.assertIn("esito=ok", r.riga(esito="ok"))

    def test_senza_registro_non_fa_nulla(self):
        with tempi.fase("ors"):
            x = 1
        self.assertEqual(x, 1)

    def test_eccezione_registrata_e_propagata(self):
        with tempi.registro() as r:
            with self.assertRaises(ValueError):
                with tempi.fase("ors"):
                    raise ValueError
        self.assertEqual(r.volte, {"ors": 1})


if __name__ == "__main__":
    unittest.main()
