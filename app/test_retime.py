"""Test dei tempi alla velocità vera (OTP_routing.retime), senza OTP: python -m unittest test_retime"""
import unittest
from datetime import datetime
from zoneinfo import ZoneInfo

import OTP_routing as O

TZ = ZoneInfo("Europe/Rome")
NOW = datetime(2026, 11, 27, 9, 30, tzinfo=TZ)


def leg(mode, dist, start=None, end=None):
    return {"mode": mode, "distance": dist, "expectedStartTime": start, "expectedEndTime": end}


METRO = {"generalizedCost": 1000, "legs": [
    leg("foot", 330),  # 5 minuti a 1,1 m/s
    leg("metro", 2600, "2026-11-27T09:40:00+01:00", "2026-11-27T09:46:00+01:00"),
    leg("foot", 220),
]}
WALK = {"generalizedCost": 900, "legs": [leg("foot", 2000)]}


class Retime(unittest.TestCase):
    def test_piedi_alla_velocita_vera(self):
        p, missed = O.retime(WALK, 1.0, NOW)
        self.assertEqual(p["duration"], 2000)
        self.assertEqual(missed, 0)

    def test_si_parte_in_tempo_per_il_mezzo(self):
        p, missed = O.retime(METRO, 1.1, NOW)
        self.assertEqual(missed, 0)
        self.assertEqual(p["legs"][0]["expectedStartTime"][11:16], "09:35")
        self.assertEqual(p["legs"][1]["expectedStartTime"][11:16], "09:40")
        self.assertNotIn("estimatedDeparture", p["legs"][1])

    def test_mezzo_perso_passaggio_dopo(self):
        p, missed = O.retime(METRO, 0.25, NOW)  # 330 m in 22 minuti: la metro delle 9:40 è persa
        self.assertGreater(missed, 60)
        self.assertTrue(p["legs"][1]["estimatedDeparture"])
        self.assertEqual(p["legs"][1]["expectedStartTime"][11:16], "09:55")  # 3 passaggi da 5 min

    def test_chi_va_piano_prende_la_metro(self):
        best = O._best([WALK, METRO], 1 / 3.6, NOW)
        self.assertEqual(best[0][0]["legs"][1]["mode"], "metro")
        best = O._best([WALK, METRO], 6 / 3.6, NOW)
        self.assertEqual(best[0][0]["legs"][1]["mode"], "metro")

    def test_fermate_non_accessibili_escluse(self):
        caro = dict(METRO, generalizedCost=1000 + 120000)
        best = O._best([WALK, caro], 1 / 3.6, NOW)
        self.assertEqual(len(best), 1)
        self.assertEqual(best[0][0]["legs"][0]["mode"], "foot")


if __name__ == "__main__":
    unittest.main()
