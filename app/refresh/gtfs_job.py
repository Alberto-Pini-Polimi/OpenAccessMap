"""Orari dei mezzi: controlla se il Comune ha pubblicato un GTFS nuovo (logica in gtfs_watch.py)."""
from __future__ import annotations

import gtfs_watch

from .job import Job


class GtfsJob(Job):
    name = "gtfs"
    interval_s = int(gtfs_watch.CHECK_S)
    retry_s = 3600
    stale_after_s = 3 * 86400
    files = (gtfs_watch.STATE_FILE, gtfs_watch.BASE / "gtfs_coverage.json")

    def run(self) -> dict:
        st = gtfs_watch.check()
        if st.get("error"):
            raise RuntimeError(st["error"])
        return {k: st.get(k) for k in ("coverageStart", "coverageEnd", "rebuildAt") if st.get(k)}
