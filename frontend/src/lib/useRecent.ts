import { useCallback, useEffect, useState } from "react";
import { api, type RecentRoute } from "../api/client";
import { useSession } from "../app/state";
import { encodePoint } from "./points";

/** Percorsi calcolati di recente (solo con l'account). */
export function useRecent() {
  const { user } = useSession();
  const [routes, setRoutes] = useState<RecentRoute[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!user) {
      setRoutes([]);
      setReady(true);
      return;
    }
    let alive = true;
    api
      .recent()
      .then((r) => alive && setRoutes(r.routes))
      .catch(() => alive && setRoutes([]))
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = useCallback((id: number) => {
    setRoutes((xs) => xs.filter((x) => x.id !== id));
    api.deleteRecent(id).catch(() => null);
  }, []);
  return { routes, ready, remove };
}

export const recentHref = (r: RecentRoute) =>
  `/route?${new URLSearchParams({ from: encodePoint(r.from), to: encodePoint(r.to), wheel: r.wheelchair ? "1" : "0", foot: r.onFoot ? "1" : "0", speed: String(r.speed) })}`;
