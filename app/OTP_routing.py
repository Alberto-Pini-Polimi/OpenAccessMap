import requests
import os
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

URL = os.getenv("OTP_URL", "http://localhost:8080/otp/transmodel/v3")
HEADERS = {"Content-Type": "application/json"}

QUERY = """
query trip(
  $dateTime: DateTime,
  $from: Location!,
  $to: Location!,
  $modes: Modes,
  $wheelchair: Boolean,
  $searchWindow: Int,
  $arriveBy: Boolean,
  $walkSpeed: Float,
  $timetableView: Boolean
) {
  trip(
    dateTime: $dateTime,
    from: $from,
    to: $to,
    modes: $modes,
    wheelchairAccessible: $wheelchair,
    searchWindow: $searchWindow,
    arriveBy: $arriveBy,
    walkSpeed: $walkSpeed,
    timetableView: $timetableView
  ) {
    tripPatterns {
      duration
      distance
      generalizedCost
      expectedStartTime
      expectedEndTime
      systemNotices { tag text }
      legs {
        mode
        expectedStartTime
        expectedEndTime
        duration
        distance
        fromPlace {
            name
            latitude
            longitude
            quay { id name latitude longitude }
        }
        toPlace {
            name
            latitude
            longitude
            quay { id name latitude longitude }
        }
        line { 
          publicCode 
          name 
          id 
          presentation { 
            colour 
          } 
        }
        pointsOnLink {
          points
          length
        }
        steps {
          distance
          relativeDirection
          streetName
          exit
          stayOn
          area
          bogusName
          latitude
          longitude
        }
      }
    }
  }
}
"""

# helper function for construct_variables()
def get_now_local():
    """Adesso, ora di Milano (o OAM_ROUTING_TIME per le prove)."""
    milan_tz = ZoneInfo("Europe/Rome")
    now = datetime.now(milan_tz)
    # Solo per prove: OAM_ROUTING_TIME="2026-11-27T09:30" (ora di Milano) calcola come in quel
    # momento, utile quando il GTFS caricato non copre la data di oggi.
    fixed = os.getenv("OAM_ROUTING_TIME", "").strip()
    if fixed:
        now = datetime.fromisoformat(fixed).replace(tzinfo=milan_tz)
    return now


def get_now_local_iso(at=None):
    now = at or get_now_local()

    # Formatta in ISO 8601 UTC (OTP richiede UTC)
    # Converti a UTC per evitare problemi di interpretazione del timezone
    # Risultato es: '2026-05-03T13:50:00Z' (UTC, 2 ore prima di Milano)
    now_utc = now.astimezone(timezone.utc)
    return now_utc.replace(microsecond=0, tzinfo=timezone.utc).isoformat()

# OTP prepara una cache dei trasbordi per ogni combinazione di velocità e sedia a rotelle: sul
# piano gratuito di Render ognuna richiede circa 2 minuti e ~decine di MB di heap. Con i mezzi la
# velocità è quindi fissa (TRANSIT_WALK_SPEED) e le due cache (con e senza sedia a rotelle) sono
# pronte dall'avvio (transferCacheRequests in router-config.json): nessuna richiesta aspetta.
# A piedi OTP non usa la cache dei trasbordi, quindi si usa la velocità esatta dell'utente.
TRANSIT_WALK_SPEED = 1.1  # m/s, circa 4 km/h: deve coincidere con router-config.json


def walk_speed_for(walkSpeed, on_foot):
    if not on_foot:
        return TRANSIT_WALK_SPEED
    try:
        v = float(walkSpeed)
    except (TypeError, ValueError):
        return TRANSIT_WALK_SPEED
    return v if v > 0 else TRANSIT_WALK_SPEED


# constructing variable to pass along query to OTPv2 local server instance
def construct_variables(from_obj, to_obj, on_foot, wheelchair, walkSpeed, when=None):
    vars = {
        "from": from_obj, # queste sono solo coordinate di default, verranno sovrascritte da main.py
        "to": to_obj,
        "dateTime": get_now_local_iso(when), # ora di partenza (in formato ISO locale) viene presa al momento della richiesta
        "timetableView": False,
        "arriveBy": False, # alla destinazione ci arrivo quando voglio ma il trip parte da "dateTime"
        "searchWindow": 20, # minuti di partenze considerate: se ne mostra una sola, e sul piano gratuito ogni minuto in più costa secondi
        "modes": {
            "transportModes": [
                {"transportMode": "bus"},
                {"transportMode": "metro"},
                {"transportMode": "tram"},
                {"transportMode": "rail"},
            ],
            "accessMode": "foot",
            "egressMode": "foot",
            "directMode": "foot",
        },
        "wheelchair": wheelchair,
        "walkSpeed": walk_speed_for(walkSpeed, on_foot), # m/s: fissa con i mezzi (cache dei trasbordi), esatta a piedi
    }

    if on_foot: # if user wants on_foot, I will not use public transport
        vars["modes"]["transportModes"] = []

    return vars

def _query(from_obj, to_obj, on_foot, wheelchair, walkSpeed, when):
    """Una richiesta a OTP: tutti i tripPatterns (anche quelli segnati dai filtri), o None."""
    variables = construct_variables(from_obj, to_obj, on_foot, wheelchair, walkSpeed, when)
    otp_request = requests.post(
        url=URL,  # URL del server OTP
        json={"query": QUERY, "variables": variables},  # Payload GraphQL con query e variabili
        headers=HEADERS,  # Headers con Content-Type application/json
        timeout=float(os.getenv("OAM_OTP_TIMEOUT", "150"))  # ricerca a piedi fino a 30 s per tratta sulla CPU del piano gratuito
    )
    otp_request.raise_for_status()  # If there is any error, raise it
    responce_data = otp_request.json() # parsing the data

    # handling Graph.obj errors
    if responce_data.get("errors"):
        print("GraphQL errors:")
        for errore in responce_data["errors"]:
            print(" -", errore.get("message"))
        return None  # Ritorna None in caso di errori
    return (responce_data.get("data") or {}).get("trip", {}).get("tripPatterns") or []


# =========================
# Tempi alla velocità vera dell'utente
# =========================
# Con i mezzi OTP calcola i tratti a piedi a TRANSIT_WALK_SPEED (cache dei trasbordi). Qui ogni
# soluzione si ricalcola alla velocità dell'utente: i tratti a piedi durano distanza / velocità,
# i mezzi tengono i loro orari. Se a piedi si arriva alla fermata dopo la partenza, si prende il
# passaggio successivo (stimato con la frequenza tipica della linea, oppure con una seconda
# richiesta a OTP più tardi). Si sceglie la soluzione che arriva prima: così chi va piano ha la
# metro o il bus quando conviene, e chi va veloce vede i tempi veri.

# frequenza tipica in secondi, solo per stimare il passaggio successivo quando se ne perde uno
_HEADWAY_S = {"metro": 300, "tram": 600, "bus": 600, "trolleybus": 600, "rail": 1800}
# filtri di OTP (router-config "debug": "list-all"): soluzioni che OTP stesso scarterebbe. Si
# tengono quelle fuori dalla finestra di ricerca e quelle scartate perché "camminare conviene":
# OTP lo giudica a TRANSIT_WALK_SPEED, qui si rifà il conto alla velocità vera.
_KEEP_TAGS = {"outside-search-window", "transit-vs-walk-filter", "transit-vs-street-filter"}
# OTP aggiunge circa 60000 al costo per ogni fermata non accessibile in sedia a rotelle: soluzioni
# molto più care della migliore non si usano
_COST_MARGIN = 30000


def _ts(iso):
    return datetime.fromisoformat(iso).timestamp() if isinstance(iso, str) else None


def _iso(ts, tz):
    return datetime.fromtimestamp(ts, tz).replace(microsecond=0).isoformat()


def _usable(pattern):
    tags = {n.get("tag") for n in pattern.get("systemNotices") or []}
    return not (tags - _KEEP_TAGS)


def retime(pattern, speed, now):
    """Copia della soluzione con i tempi alla velocità `speed` (m/s) partendo non prima di `now`.

    Restituisce (soluzione, ritardo) dove ritardo sono i secondi di cui si è perso il primo mezzo
    (0 se lo si prende): serve a chiedere a OTP partenze più tardi.
    """
    tz = now.tzinfo
    t0 = now.timestamp()
    legs = [dict(leg) for leg in pattern.get("legs") or []]
    walk = [(leg.get("distance") or 0) / speed for leg in legs]
    first = next((i for i, leg in enumerate(legs) if str(leg.get("mode")).lower() != "foot"), None)

    # partenza: per chi prende un mezzo, il più tardi possibile per arrivare in tempo alla fermata
    missed = 0.0
    t = t0
    if first is not None:
        dep = _ts(legs[first].get("expectedStartTime"))
        before = sum(walk[:first])
        if dep is not None:
            missed = max(0.0, t0 + before - dep)
            t = max(t0, dep - before)

    for i, leg in enumerate(legs):
        if str(leg.get("mode")).lower() == "foot":
            leg["expectedStartTime"] = _iso(t, tz)
            t += walk[i]
            leg["expectedEndTime"] = _iso(t, tz)
            leg["duration"] = round(walk[i])
            continue
        dep, arr = _ts(leg.get("expectedStartTime")), _ts(leg.get("expectedEndTime"))
        if dep is None or arr is None:
            t += leg.get("duration") or 0
            continue
        if t > dep + 20:  # mezzo perso: il passaggio dopo
            h = _HEADWAY_S.get(str(leg.get("mode")).lower(), 900)
            k = -(-(t - dep) // h)
            dep, arr = dep + k * h, arr + k * h
            leg["estimatedDeparture"] = True
        leg["expectedStartTime"], leg["expectedEndTime"] = _iso(dep, tz), _iso(arr, tz)
        t = arr

    out = dict(pattern)
    out["legs"] = legs
    out["expectedStartTime"] = legs[0]["expectedStartTime"] if legs else _iso(t0, tz)
    out["expectedEndTime"] = _iso(t, tz)
    out["duration"] = round(t - _ts(out["expectedStartTime"]))
    out["arrival"] = t
    return out, missed


def _best(patterns, speed, now):
    """Soluzioni utilizzabili ricalcolate, dalla prima che arriva (a parità, costo di OTP minore)."""
    usable = [p for p in patterns if _usable(p)]
    costs = [p["generalizedCost"] for p in usable if isinstance(p.get("generalizedCost"), (int, float))]
    if costs:
        usable = [p for p in usable if (p.get("generalizedCost") or 0) <= min(costs) + _COST_MARGIN]
    timed = [retime(p, speed, now) for p in usable]

    def key(x):
        p = x[0]
        rides = [leg for leg in p["legs"] if str(leg.get("mode")).lower() != "foot"]
        guessed = sum(1 for leg in rides if leg.get("estimatedDeparture"))
        # a parità di arrivo meglio meno cambi e orari veri: 3 minuti per cambio, 5 per stima
        score = p["arrival"] + 180 * max(0, len(rides) - 1) + 300 * guessed
        return (round(score / 60), p.get("generalizedCost") or float("inf"))

    timed.sort(key=key)
    return timed


def route_OTP(from_obj, to_obj, on_foot, wheelchair, walkSpeed, numberOfPatterns=2, when=None):
    """Le `numberOfPatterns` soluzioni che arrivano prima alla velocità vera dell'utente."""
    now = when or get_now_local()
    patterns = _query(from_obj, to_obj, on_foot, wheelchair, walkSpeed, when)
    if patterns is None:
        return None
    try:
        speed = float(walkSpeed)
    except (TypeError, ValueError):
        speed = TRANSIT_WALK_SPEED
    if not speed > 0:
        speed = TRANSIT_WALK_SPEED

    timed = _best(patterns, speed, now)
    # chi va più piano di OTP perde il primo mezzo: una seconda richiesta più tardi trova le
    # partenze vere invece di quelle stimate con la frequenza
    # (al massimo tre richieste in più, finché un mezzo si prende davvero)
    def rides(x):
        return any(str(leg.get("mode")).lower() != "foot" for leg in x[0]["legs"])

    shifted = 0
    for _ in range(3):
        if on_foot or speed >= TRANSIT_WALK_SPEED:
            break
        transit = [x for x in timed if rides(x)]
        if not transit or transit[0][1] <= 60:  # la migliore col mezzo lo prende davvero
            break
        shifted = max(shifted + 2, round(transit[0][1] / 60) + 2)
        later = _query(from_obj, to_obj, on_foot, wheelchair, walkSpeed, now + timedelta(minutes=shifted))
        if not later:
            break
        patterns = patterns + later
        timed = _best(patterns, speed, now)
    # una soluzione che perde il primo mezzo (partenza stimata) lascia il posto a una con la
    # partenza vera, se questa arriva al massimo 15 minuti dopo
    real = [x[0]["arrival"] for x in timed if rides(x) and x[1] <= 60]
    if real:
        timed = [x for x in timed if not rides(x) or x[1] <= 60 or min(real) > x[0]["arrival"] + 900]

    if not timed:
        print("Nessun tripPattern trovato.")
        return None
    return [p for p, _m in timed[:numberOfPatterns]]

# helper function
def isPatternOutsideOfSearchWindow(pattern):

    # if no system notices exist then I am sure it is inside the search window
    if pattern.get("systemNotices") is None:
        return False

    # iterate all notices to see if one says that it is outside of search window
    for notice in pattern.get("systemNotices"):
        if notice.get("tag") == "outside-search-window":
            return True

    return False
    
    