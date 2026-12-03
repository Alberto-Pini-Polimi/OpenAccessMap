// Client dell'API /api/v2: JSON, intestazione anti-CSRF, errori come codici stabili.

export interface Prefs {
  wheelchair: boolean;
  onFoot: boolean;
  speed: number;
}
export interface User {
  id: number;
  username: string;
  email: string;
  mobilityProblem: string;
  prefs: Prefs;
}
export interface Place {
  id: number;
  label: string;
  lat: number;
  lon: number;
}
export interface GeoPoint {
  lat: number;
  lon: number;
  label?: string;
}
export interface RouteElement {
  id: string;
  kind: "obstacle" | "facilitator" | "service";
  name: string;
  description: string;
  lat: number;
  lon: number;
}
export interface Stop {
  name: string;
  lat: number;
  lon: number;
  accessible: boolean | null;
}
export interface RouteResult {
  query: { from: GeoPoint; to: GeoPoint; wheelchair: boolean; publicTransport: boolean; speed: number; computedAt: string };
  legs: {
    mode: string;
    line: string | null;
    from: string;
    to: string;
    start: string;
    end: string;
    durationS: number | null;
    distanceM: number | null;
    /** orario del mezzo stimato dalla frequenza della linea */
    estimated?: boolean;
  }[];
  walk: { coordinates: [number, number][]; distanceM: number; durationS: number; steps?: import("../features/navigation/guidance").RawStep[] }[];
  transit: { mode: string; line: string; coordinates: [number, number][]; board: Stop; alight: Stop }[];
  elements: RouteElement[];
  example?: Example | null;
  /** orari stimati: il Comune non ha ancora pubblicato quelli di oggi */
  schedule?: { estimated: boolean; basedOn: string; coverageEnd: string | null } | null;
}
export interface TransitStop {
  id: string;
  name: string;
  lat: number;
  lon: number;
  mode: "metro" | "rail" | "tram" | "bus";
  lines: string[];
  /** true accessibile, false no, null non si sa (metro: stato degli ascensori dell'ultima ora) */
  wheelchair: boolean | null;
}
export interface RecentRoute {
  id: number;
  from: GeoPoint;
  to: GeoPoint;
  wheelchair: boolean;
  onFoot: boolean;
  speed: number;
}
export interface Example {
  id: number;
  key: string;
  wheel: boolean;
  transit: boolean;
  speed: number;
}
export interface Stats {
  osm: { points: number; barriers: number; motor: number; visual: number; kerbs: number; crossings: number; lifts: number };
  story: { usualM: number; usualKerbs: number; accessM: number };
  stations: { total: number; closed: string[] };
  examples: Example[];
  /** Fonti aggiornate dall'app (app/refresh/): osm, lifts, gtfs. */
  data?: Record<string, DataSource>;
}
export interface DataSource {
  updatedAt?: string | null;
  ok: boolean | null;
  meta?: { coverageEnd?: string };
}

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    public field?: string,
  ) {
    super(code);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v2${path}`, {
      method,
      credentials: "same-origin",
      headers: { "X-OAM-Client": "1", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("network", 0);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiError(String(err.code ?? "unknown"), res.status, err.field);
  }
  return data as T;
}

export const api = {
  session: () => request<{ user: User | null }>("GET", "/session"),
  login: (username: string, password: string) => request<{ user: User }>("POST", "/login", { username, password }),
  signup: (b: { username: string; email: string; password: string; mobilityProblem?: string; prefs?: Prefs }) =>
    request<{ user: User }>("POST", "/signup", b),
  logout: () => request<{ user: null }>("POST", "/logout"),
  updateMe: (b: Partial<Pick<User, "username" | "email" | "mobilityProblem">> & { prefs?: Partial<Prefs> }) =>
    request<{ user: User }>("PATCH", "/me", b),
  changePassword: (current: string, next: string) => request<{ ok: true }>("POST", "/me/password", { current, new: next }),
  deleteMe: (confirmUsername: string) => request<{ user: null }>("DELETE", "/me", { confirmUsername }),
  places: () => request<{ places: Place[] }>("GET", "/places"),
  addPlace: (label: string, lat: number, lon: number) => request<{ places: Place[] }>("POST", "/places", { label, lat, lon }),
  renamePlace: (id: number, label: string) => request<{ places: Place[] }>("PATCH", `/places/${id}`, { label }),
  deletePlace: (id: number) => request<{ places: Place[] }>("DELETE", `/places/${id}`),
  stats: () => request<Stats>("GET", "/stats"),
  stops: () => request<{ stops: TransitStop[]; updatedAt: number }>("GET", "/stops"),
  route: (b: { from: GeoPoint; to: GeoPoint; wheelchair: boolean; onFoot: boolean; speed: number }) =>
    request<RouteResult>("POST", "/route", b),
  example: (id: number) => request<RouteResult>("GET", `/examples/${id}`),
  recent: () => request<{ routes: RecentRoute[] }>("GET", "/recent"),
  deleteRecent: (id: number) => request<{ routes: RecentRoute[] }>("DELETE", `/recent/${id}`),
  geocode: async (q: string, lang: string, signal?: AbortSignal): Promise<GeoPoint[]> => {
    const res = await fetch(`/api/v2/geocode?q=${encodeURIComponent(q)}&lang=${lang}`, { signal });
    if (!res.ok) throw new ApiError("geocode", res.status);
    const data = (await res.json()) as { label: string; lat: number; lon: number }[];
    return data.map((d) => ({ label: d.label, lat: d.lat, lon: d.lon }));
  },
};

/** Codice d'errore -> chiave dei testi. */
export const errorKey = (e: unknown): string => `e_${e instanceof ApiError ? e.code : "unknown"}`;
