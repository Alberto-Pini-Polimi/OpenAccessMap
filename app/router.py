from datetime import datetime
from typing import Dict
import OTP_routing
import ORS_routing
import maps
from ORS_utility import passi_da_otp
import gtfs_coverage
from tempi import registro, fase


# Main Function that main.py (server) calls
# then this calls route_OTP() and route_ORS()
def route(from_obj, to_obj, on_foot, wheelchair, walkSpeed):
    # Una riga nei log per ogni percorso: quanto pesano OTP, ORS e la ricerca degli ostacoli.
    with registro() as r:
        ok = False
        try:
            out = _route(from_obj, to_obj, on_foot, wheelchair, walkSpeed)
            ok = True
            return out
        finally:
            print(r.riga(esito="ok" if ok else "errore", carrozzina=int(bool(wheelchair)), soloapiedi=int(bool(on_foot))))


def _route(from_obj, to_obj, on_foot, wheelchair, walkSpeed):

    # creating empty folium map to return with the result
    map = maps.Map()

    # ===============
    # |  OTP part   |
    # ===============

    # Giorni non coperti dagli orari (il Comune non ha ancora pubblicato il file nuovo): si calcola
    # con gli orari dello stesso giorno della settimana nell'ultima settimana coperta, segnato come
    # "orari stimati". Se oggi è già fuori dal GTFS si va diretti alla data di ripiego: una sola
    # chiamata a OTP invece di due (sul piano gratuito ognuna può richiedere decine di secondi).
    map.schedule = None
    moved = None if on_foot else gtfs_coverage.fallback_moment(OTP_routing.get_now_local())

    with fase("otp"):
        otp_patterns = OTP_routing.route_OTP(
            from_obj=from_obj, to_obj=to_obj, on_foot=on_foot, wheelchair=wheelchair,
            walkSpeed=walkSpeed, numberOfPatterns=1, when=moved,
        )
    if moved is not None and _has_transit(otp_patterns):
        _start, end = gtfs_coverage.coverage()
        map.schedule = {
            "estimated": True,
            "basedOn": moved.date().isoformat(),
            "coverageEnd": end.isoformat() if end else None,
        }

    # check if no error occured
    if otp_patterns is None:
        # throw an error
        raise RuntimeError("Impossibile calcolare questo percorso con OTP!")
    # deduplicate patterns that are equal
    if len(otp_patterns) > 1:
        otp_patterns = deduplicatePatterns(otp_patterns)

    # logs calculated patterns:
    outputData = generateOutputDataForThePathSummary(otp_patterns, wheelchair)

    # =================================
    # |  Working on OTP output part   |
    # =================================

    # work only on the best itinerary (pattern)
    best_pattern = otp_patterns[0]

    # extract legs from the best pattern
    legs = best_pattern.get("legs") or []

    # create a list of legs with mode=WALK and mode=TRANSIT
    walk_legs = []
    transit_legs = []
    for leg in legs:
        if leg.get("mode").upper() == "FOOT":
            # extract walk leg data and add it to the list
            walk_legs.append(extractWalkLegData(leg))
        else:
            # extract transit leg data and add it to the list
            transit_legs.append(extractTransitLegData(leg))

    # ======================
    # |  Constructing Map  |
    # ======================

    # add transit legs to the map
    for leg in transit_legs:
        map = map.aggiungiMezzoPubblico(  # a questi posso potenzialmente aggiungere le durate dei viaggi con tanto di orario di inizio e di fine
            inizio=leg.get("start_coordinates"),
            fine=leg.get("end_coordinates"),
            nome_inizio=leg.get("start_name"),
            nome_fine=leg.get("end_name"),
            tipologia_mezzo=leg.get("type"),
            nome_linea=leg.get("line_name"),
            traccia=leg.get("track"),
            dati_accessibilita=wheelchair # se wheelchair = True, devo fornire i dati sull'accessibilità delle stazioni
        )
    
    # add foot legs to the map
    for leg in walk_legs:
        map = ORS_routing.calculateWalkingLegAndAddResultToMap(
            coordinateInizio=leg.get("start_coordinates"), # Coordinate di inizio del segmento pedonale
            coordinateFine=leg.get("end_coordinates"),     # Coordinate di fine del segmento pedonale
            percorsoPolyline=leg.get("track"),
            passiOTP=leg.get("steps"),
            mappaSuCuiAggiungereLaWalkLegDaCalcolare=map,  # Oggetto mappa da aggiornare
            wheelchair=wheelchair
        )

    # ======================
    # |  Fit map to route  |
    # ======================

    # raccoglie le coordinate di partenza e arrivo di tutti i legs
    # per avere un bounding box preciso che include anche le stazioni intermedie
    coordinate_partenza_percorso = (
        from_obj["coordinates"]["latitude"],
        from_obj["coordinates"]["longitude"]
    )
    coordinate_arrivo_percorso = (
        to_obj["coordinates"]["latitude"],
        to_obj["coordinates"]["longitude"]
    )

    # punti intermedi (stazioni di salita/discesa dei mezzi)
    punti_intermedi = []
    for leg in transit_legs:
        if leg.get("start_coordinates"):
            punti_intermedi.append(leg["start_coordinates"])
        if leg.get("end_coordinates"):
            punti_intermedi.append(leg["end_coordinates"])
    for leg in walk_legs:
        if leg.get("start_coordinates"):
            punti_intermedi.append(leg["start_coordinates"])
        if leg.get("end_coordinates"):
            punti_intermedi.append(leg["end_coordinates"])

    map.adattaVistaAlPercorso(
        coordinate_partenza=coordinate_partenza_percorso,
        coordinate_arrivo=coordinate_arrivo_percorso,
        coordinate_extra=punti_intermedi
    )

    return map, outputData



def _has_transit(patterns) -> bool:
    for p in patterns or []:
        for leg in p.get("legs") or []:
            if str(leg.get("mode", "")).upper() != "FOOT":
                return True
    return False


# ==== LEG DATA EXTRACTORS ====

def extractWalkLegData(leg) -> Dict:
    start = leg.get('fromPlace') or {}
    end   = leg.get('toPlace') or {}
    start_coord = (start.get("latitude"), start.get("longitude"))
    end_coord   = (end.get("latitude")  , end.get("longitude")  )
    start_time = leg.get('expectedStartTime') or leg.get('startTime')
    end_time = leg.get('expectedEndTime') or leg.get('endTime')
    duration = leg.get("duration")
    start_name  = start.get("name") or "?"
    end_name    = end.get("name") or "?"
    foot_polyline = leg.get("pointsOnLink").get("points")
    # indicazioni di OTP (via, svolta, piazza, ascensore...) nel formato comune di ORS_utility
    passi = passi_da_otp(leg.get("steps") or [])

    return {
        "start_coordinates": start_coord,
        "end_coordinates": end_coord,
        "start_time": start_time,
        "end_time": end_time,
        "duration": duration,
        "start_name": start_name,
        "end_name": end_name,
        "track": foot_polyline,
        "steps": passi,
    }

def extractTransitLegData(leg) -> Dict:

    # get transport mode (FOOT, BUS, ecc.)
    modeOfTransit = (leg.get('mode') or "").upper()
    
    # start and end
    start = leg.get('fromPlace') or {}
    end   = leg.get('toPlace') or {}
    start_coord = (start.get("latitude"), start.get("longitude"))
    end_coord   = (end.get("latitude")  , end.get("longitude")  )
    start_time = leg.get("expectedStartTime") or leg.get("startTime")
    end_time = leg.get("expectedEndTime") or leg.get("endTime")
    duration = leg.get("duration")
    start_name  = start.get("name") or "?"
    end_name    = end.get("name") or "?"

    # line characteristics
    line = leg.get("line") or {}
    line_code = line.get("publicCode") or "?"
    line_name = line.get("name") or "?"
    line_extended_name = (f"{line_code} {line_name}").strip() or "Linea sconosciuta"
    line_polyline = leg.get("pointsOnLink").get("points")

    return {
        "start_coordinates": start_coord,
        "end_coordinates": end_coord,
        "start_time": start_time,
        "end_time": end_time,
        "duration": duration,
        "start_name": start_name,
        "end_name": end_name,
        "type": modeOfTransit,
        "line_name": line_extended_name,
        "track": line_polyline
    }












# WIP
def deduplicatePatterns(patterns):
    return patterns

def generateOutputDataForThePathSummary(patterns, wheelchair):

    outputData = []

    # SVARIATE RIGHE SOLTANTO PER STAMPARE!!
    stringaOutput = ""
    for idx, p in enumerate(patterns, 1):
        # cose per il print
        costo_secondi = p.get("generalizedCost")
        durata_secondi = p.get("duration")

        costo_minuti = (costo_secondi / 60.0) if isinstance(costo_secondi, (int, float)) else None
        durata_minuti = int(durata_secondi / 60) if isinstance(durata_secondi, (int, float)) else None

        costo_str = f"{costo_minuti:.1f} min" if costo_minuti is not None else "n/d"
        durata_str = f"{durata_minuti} min" if durata_minuti is not None else "n/d"

        #stringaOutput += f"\n--- Itinerario #{idx} ---\n"
        stringaOutput += f"Generalized cost: {costo_str} | Durata prevista: {durata_str}\n"

        # STAMPO LE INFO SULLE SINGOLE LEGS
        legs = p.get("legs") or []
        for j, leg in enumerate(legs, 1):
            mode = (leg.get("mode") or "?").upper()
            fp = leg.get("fromPlace") or {}
            tp = leg.get("toPlace") or {}
            nome_partenza = fp.get("name") or "?"
            nome_arrivo = tp.get("name") or "?"
            raw_distance = leg.get("distance")
            distance = round(raw_distance) if isinstance(raw_distance, (int, float)) else 0
            #length = leg.get("pointsOnLink").get("length")

            # covert 2026-03-13T10:04:38+01:00 into 10:04 with propper fromisoformat function
            _raw_start = leg.get("expectedStartTime")
            _raw_end   = leg.get("expectedEndTime")
            start_time = datetime.fromisoformat(_raw_start).strftime("%H:%M") if isinstance(_raw_start, str) else "?"
            end_time   = datetime.fromisoformat(_raw_end).strftime("%H:%M")   if isinstance(_raw_end,   str) else "?"
            duration = leg.get("duration")

            if mode == "FOOT":
                stringaOutput += (
                    f"{j:>2}. "
                    f"{'♿' if wheelchair else '🚶' :<5}"
                    f"{distance:>6} m   "
                    f"{start_time} - {end_time}   "
                    f"{nome_partenza:<25} -> "
                    f"{nome_arrivo:<25}\n"
                )

                outputData.append({
                    "mode": mode,
                    "distance": distance,
                    "start_name": nome_partenza,
                    "end_name": nome_arrivo,
                    "start_time": start_time,
                    "end_time": end_time,
                    "duration": duration
                })

            else:
                line = leg.get("line") or {}

                codice_linea = line.get("publicCode") or ""
                nome_linea = line.get("name") or ""

                linea_completa = (
                    f"{codice_linea} {nome_linea}"
                ).strip() or "Linea sconosciuta"

                stringaOutput += (
                    f"{j:>2}. "
                    f"{mode:<5}"
                    f"{distance:>6} m   "
                    f"{start_time} - {end_time}   "
                    f"{nome_partenza:<25} -> "
                    f"{nome_arrivo:<25} "
                    f"{linea_completa:<30}\n"
                )

                outputData.append({
                    "mode": mode,
                    "distance": distance,
                    "start_name": nome_partenza,
                    "end_name": nome_arrivo,
                    "line_name": linea_completa,
                    "start_time": start_time,
                    "end_time": end_time,
                    "duration": duration,
                    # passaggio stimato con la frequenza della linea (il primo previsto si perde)
                    "estimated": bool(leg.get("estimatedDeparture")),
                })
    
    # print output string
    print(stringaOutput)

    # return output data (to be rendered on the results.html page)
    return outputData
