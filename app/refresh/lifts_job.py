"""Ascensori della metro fuori servizio, ogni ora (dati dello scraper ATM del team)."""
from __future__ import annotations

from .job import DATA_DIR, Job

BROKEN = DATA_DIR / "OTP_data" / "inaccessible_stations_till_last_GTFSzip_file_update.txt"


class LiftsJob(Job):
    name = "lifts"
    interval_s = 3600
    retry_s = 600
    stale_after_s = 3 * 3600
    files = (BROKEN,)

    def run(self) -> dict:
        import hourlyMonitor
        broken = hourlyMonitor.check_new_breakdowns()
        return {"broken": len(broken)}
