from pathlib import Path
from enum import Enum
from pyproj import Transformer
from shapely.geometry import Point, LineString, Polygon, MultiPolygon
import polyline
import os
import json
import threading

base_directory = Path(__file__).resolve().parent.parent # this corresponds to the base directory of the repo

# definisco un'area di distanza attorno ai percorsi
BUFFER_FACILITATORI_IN_METRI = 10
BUFFER_BARRIERE_IN_METRI = 5
BUFFER_INFRASTRUTTURE_IN_METRI = 50
BUFFER_ATTORNO_AL_QUALE_SI_CREA_UNA_ZONA_PROIBITA_IN_METRI = 15

# enum con problemi di mobilitò
class ProblemiMobilità(Enum):

    # Disabilità Fisica
    MOTORIA = "Motoria"

    # Disabilità Sensoriali
    VISIVA = "Visiva"
    UDITIVA = "Uditiva"

    # Altre disabilità
    MULTIPLE = "Multiple"
    ALTRE = "Altre"

    def __str__(self):
        return self.value
    
    def to_json(self):
        """Metodo per serializzare l'Enum in JSON."""
        return self.value

# enum con tipologie di elementi nella mappa
class TipoElemento(Enum):
    # Barriera
    BARRIERA = "Barriera"

    # Facilitatore
    FACILITATORE = "Facilitatore"

    # Infrastruttura
    INFRASTRUTTURA = "Infrastruttura"

    def __str__(self):
        return self.value
    
    def to_json(self):
        """Metodo per serializzare l'Enum in JSON."""
        return self.value
    

class Elemento:
    """
        Classe base per qualsiasi elemento (barriera / facilitatore / infrastruttura)
    """
    
    def __init__(self, elemento_del_DB):
        self.id = elemento_del_DB['id']
        self.coordinate_centroide = elemento_del_DB["coordinateCentroide"]
        self.autore = elemento_del_DB["autore"]
        self.ranking = elemento_del_DB["ranking"]
        self.nome = elemento_del_DB["nome"]
        self.descrizione = elemento_del_DB["descrizione"]
        self.barriera_per = elemento_del_DB["barrieraPer"] 
        self.facilitatore_per = elemento_del_DB["facilitatorePer"] 
        self.infrastruttura_per = elemento_del_DB["infrastrutturaPer"] 

    def cambiaRanking(self, quantità):

        self.ranking += quantità

        # saturo
        if self.ranking > 100:
            self.ranking = 100
        elif self.ranking < 0:
            self.ranking = 0

    def per(self, problematica):
        """
            Ritorna cosa self è per l'utente (barriera / facilitatore / infrastruttura)
        """
        if problematica in self.barriera_per:
            return TipoElemento.BARRIERA
        elif problematica in self.facilitatore_per:
            return TipoElemento.FACILITATORE
        elif problematica in self.infrastruttura_per:
            return TipoElemento.INFRASTRUTTURA
        else:
            return None

# Definisci i sistemi di coordinate e le funzioni per la trasformazione tra i sistemi
wgs84 = 'EPSG:4326' # Sistema di coordinate geografiche (lat/lon)
utm_zone = 'EPSG:32632' # Proiezione UTM adatta (Milano nella zona UTM 32N)
project_to_utm = Transformer.from_crs(wgs84, utm_zone, always_xy=True).transform
project_to_wgs = Transformer.from_crs(utm_zone, wgs84, always_xy=True).transform

def inverti_coordinate(coord):
    return coord[1], coord[0]


class Percorso():

    """
        input per l'inizializzazione:
        percorso: {
            "summary": {
                "distance": 100,
                "duration": 100
            },
            "segments" <-- ignoro totalmente
            "bbox": [coordinate],
            "geometry": encoded_data_per_la_rappresentazione_del_percorso_come_un_poligono,
            "waypoints" <-- ignoro totalmente
        }
    
    """

    # geo = shapely -> formato "semplice" cioè insiemi di coordinate (con classi Point Line Polygon ...)
    # utm -> formato usato per le funzioni di buffer e contains
    
    def __init__(self, percorso):

        # prendo i dati del summary
        self.distanza = percorso["summary"]["distance"]
        # indicazioni svolta per svolta (solo se ORS le ha restituite)
        self.passi = passi_da_ors(percorso.get("segments") or [], percorso.get("geometry"))
        self.durata = percorso["summary"]["duration"]
        # prendo il bbox (bounding box per acere un rang in cui cercare)
        self.bbox = percorso["bbox"] # lo userò per cercare barriere e facilitatori nel DB
        # faccio il decoding della polyline (encodata in geometry)
        self.coordinate_della_polyline = polyline.decode(percorso["geometry"]) # decode restituisce un inseme di nodi (coordinate)
        
        # Inverti le coordinate per shapely (lon, lat)
        coordinate_shapely = [inverti_coordinate(coord) for coord in self.coordinate_della_polyline]
        self.percorso_geo = LineString(coordinate_shapely)
        # Proietta la polyline in UTM
        percorso_utm_coords = [project_to_utm(lon, lat) for lat, lon in self.coordinate_della_polyline]
        self.percorso_utm = LineString(percorso_utm_coords)
        
        # Inizializza attributi
        self.barriere_trovate = []
        self.facilitatori_trovati = []
        self.infrastrutture_trovate = []
        self.barriere_da_evitare = []
        self.facilitatori_da_includere = []
        self.infrastrutture_da_includere = []
        
        # Crea il buffer di default
        self.creaBufferBarriere()
        self.creaBufferFacilitatori()
        self.creaBufferInfrastrutture()

    def creaBufferFacilitatori(self):
        """Crea un buffer attorno al percorso in UTM per i facilitatori"""
        self.bufferFacilitatori_utm = self.percorso_utm.buffer(BUFFER_FACILITATORI_IN_METRI)
        # Riproietta il buffer in WGS84 per la visualizzazione e il controllo dei facilitatori
        area_limitrofa_al_percorso_geo_coords = [project_to_wgs(x, y) for x, y in self.bufferFacilitatori_utm.exterior.coords]
        # Crea un poligono per i facilitatori
        self.bufferFacilitatori_geo = Polygon(area_limitrofa_al_percorso_geo_coords)

    def creaBufferBarriere(self):
        """Crea un buffer attorno al percorso in UTM per le barriere"""
        self.bufferBarriere_utm = self.percorso_utm.buffer(BUFFER_BARRIERE_IN_METRI)
        # Riproietta il buffer in WGS84 per la visualizzazione e il controllo delle barriere
        area_limitrofa_al_percorso_geo_coords = [project_to_wgs(x, y) for x, y in self.bufferBarriere_utm.exterior.coords]
        # Crea un poligono per le barriere
        self.bufferBarriere_geo = Polygon(area_limitrofa_al_percorso_geo_coords)

    def creaBufferInfrastrutture(self):
        """Crea un buffer attorno al percorso in UTM per le infrastrutture"""
        self.bufferInfrastrutture_utm = self.percorso_utm.buffer(BUFFER_INFRASTRUTTURE_IN_METRI)
        # Riproietta il buffer in WGS84 per la visualizzazione e il controllo delle infrastrutture
        area_limitrofa_al_percorso_geo_coords = [project_to_wgs(x, y) for x, y in self.bufferInfrastrutture_utm.exterior.coords]
        # Crea un poligono per le infrastrutture
        self.bufferInfrastrutture_geo = Polygon(area_limitrofa_al_percorso_geo_coords)

    def isNelBuffer(self, elemento_osm, tipo_buffer):
        """Verifica se un punto è all'interno del buffer"""

        punto_geo = Point([elemento_osm.coordinate_centroide.get("longitudine"), elemento_osm.coordinate_centroide.get("latitudine")])
            
        # Proietta il punto barriera in UTM
        punto_utm = project_to_utm(punto_geo.x, punto_geo.y)
        punto_utm_geo = Point(punto_utm)
        # Verifica il contenimento nel buffer UTM e ritorna vero o falso
        if tipo_buffer == "barriere":
            return self.bufferBarriere_utm.contains(punto_utm_geo)
        elif tipo_buffer == "facilitatori":
            return self.bufferFacilitatori_utm.contains(punto_utm_geo)
        elif tipo_buffer == "infrastrutture":
            return self.bufferInfrastrutture_utm.contains(punto_utm_geo)
        else:
            raise ValueError("Tipo di buffer non valido. Deve essere 'barriere' o 'facilitatori'.")

    def trovaElementiSulPercorso(self, elementsFromORS_Data, wheelchair=False):
        """
            Trova barriere, facilitatori ed infrastrutture sul percorso in base agli elementi caricati e all'utente.
            Categorizza gli elementi per un certo utente e verifica che questi rientrino nel buffer appositio della 
            categoria di elemento calcolata.
        """
        self.barriere_trovate = []
        self.facilitatori_trovati = []
        self.infrastrutture_trovate = []

        problematica = ""
        if wheelchair:
            problematica = "Motoria"

        for elemento in elementsFromORS_Data:
            
            # Verifica cosa l'elemento è per l'utente e se è nel rispettivo buffer

            if elemento.per(problematica) == TipoElemento.FACILITATORE and self.isNelBuffer(elemento, "facilitatori"):
                self.facilitatori_trovati.append(elemento)
            
            elif elemento.per(problematica) == TipoElemento.BARRIERA and self.isNelBuffer(elemento, "barriere"):
                self.barriere_trovate.append(elemento)
            
            elif elemento.per(problematica) == TipoElemento.INFRASTRUTTURA and self.isNelBuffer(elemento, "infrastrutture"):
                self.infrastrutture_trovate.append(elemento)
            
            else:
                continue
        
        return self.barriere_trovate, self.facilitatori_trovati, self.infrastrutture_trovate






# Archivio degli elementi in memoria, letto una volta per processo.
# Prima ogni tratto a piedi (e ogni tentativo di aggiramento delle barriere) rileggeva e
# riparsava i ~13 MB di data/ORS_data: ~120 ms a lettura, fino a 4 letture per tratto.
# Il controllo dei buffer invece costa 0,2-2 ms: è la lettura il collo di bottiglia.
# Gli oggetti Elemento sono condivisi tra le richieste: vanno trattati in sola lettura.
# Se un file cambia (data e dimensione diverse) l'archivio si ricarica da solo.
_ARCHIVIO_LOCK = threading.Lock()
_ARCHIVIO = {}  # directory -> (firma dei file, [(lon, lat, Elemento), ...])


def _firmaFile(directoryDatiORS):
    firma = []
    for file_name in sorted(os.listdir(directoryDatiORS)):
        if file_name.endswith('.json'):
            st = os.stat(os.path.join(directoryDatiORS, file_name))
            firma.append((file_name, st.st_mtime_ns, st.st_size))
    return tuple(firma)


def _leggiArchivio(directoryDatiORS):
    """Legge tutti i file .json della directory e crea gli Elemento una volta sola."""
    elementi = []
    for file_name in sorted(os.listdir(directoryDatiORS)):
        if not file_name.endswith('.json'):
            continue
        file_path = os.path.join(directoryDatiORS, file_name)
        with open(file_path, 'r', encoding='utf-8') as file:
            contenuto = file.read()
        if not contenuto.strip():  # file vuoto: si passa al successivo
            continue
        elemento = None
        try:
            for elemento in json.loads(contenuto):
                c = elemento["coordinateCentroide"]
                elementi.append((c["longitudine"], c["latitudine"], Elemento(elemento)))
        except json.JSONDecodeError:
            print(f"Errore nel parsing del file JSON: {file_path}")
        except Exception as e:
            # come prima: gli elementi letti fino all'errore restano
            print(f"Errore durante l'elaborazione del file {file_path}: {e}")
            if isinstance(elemento, dict):
                print(f"Id elemento: {elemento.get('id')}")
    return elementi


def archivioElementi(directoryDatiORS):
    """Tutti gli elementi della directory, dalla memoria; si rilegge solo se i file cambiano."""
    key = str(directoryDatiORS)
    firma = _firmaFile(directoryDatiORS)
    cached = _ARCHIVIO.get(key)
    if cached is not None and cached[0] == firma:
        return cached[1]
    with _ARCHIVIO_LOCK:
        cached = _ARCHIVIO.get(key)
        if cached is None or cached[0] != firma:
            cached = (firma, _leggiArchivio(directoryDatiORS))
            _ARCHIVIO[key] = cached
    return cached[1]


def caricaElementiDaJSON(directoryDatiORS, bbox, wheelchair=False):
    """
        Restituisce gli elementi dei file JSON nella directory "data" che:
            - abbiano il centroide all'interno della bbox specificata
            - che siano di interesse per l'utente specificato
        Il file si legge una volta sola (vedi archivioElementi); qui si filtra soltanto.
    """
    min_lon, min_lat, max_lon, max_lat = bbox[0], bbox[1], bbox[2], bbox[3]
    elementi = []
    for lon, lat, elemento_osm in archivioElementi(directoryDatiORS):
        if min_lon <= lon <= max_lon and min_lat <= lat <= max_lat:
            # includo tutte le infrastrutture (purché siano per qualcuno) e, se voglio wheelchair anche tutte le barriere e i facilitatori per una problematica motoria
            if elemento_osm.infrastruttura_per != [] or wheelchair and ("Motoria" in elemento_osm.barriera_per or "Motoria" in elemento_osm.facilitatore_per):
                elementi.append(elemento_osm)
    return elementi



# =========================
# Indicazioni per il navigatore
# =========================
# Formato comune per OTP e ORS:
# {"dir": depart|continue|left|right|slightlyLeft|slightlyRight|hardLeft|hardRight|uturn|
#         keepLeft|keepRight|roundabout|exitRoundabout|elevator|enterStation|exitStation|
#         followSigns|arrive,
#  "name": nome della via o None, "area": True se piazza o area pedonale, "exit": uscita della
#  rotonda, "distance": metri fino al passo successivo, "lat", "lon"}

_ORS_TIPI = {0: "left", 1: "right", 2: "hardLeft", 3: "hardRight", 4: "slightlyLeft", 5: "slightlyRight",
             6: "continue", 7: "roundabout", 8: "exitRoundabout", 9: "uturn", 10: "arrive", 11: "depart",
             12: "keepLeft", 13: "keepRight"}
_OTP_DIR = {"uturnLeft": "uturn", "uturnRight": "uturn", "circleClockwise": "roundabout",
            "circleCounterclockwise": "roundabout"}


def _nome(n):
    n = (n or "").strip()
    return None if n in ("", "-") else n


def passi_da_ors(segmenti, geometria):
    try:
        coords = polyline.decode(geometria) if geometria else []
    except Exception:
        coords = []
    out = []
    for seg in segmenti:
        for st in seg.get("steps") or []:
            wp = (st.get("way_points") or [0])[0]
            if not coords or wp >= len(coords):
                continue
            lat, lon = coords[wp]
            out.append({
                "dir": _ORS_TIPI.get(st.get("type"), "continue"),
                "name": _nome(st.get("name")),
                "area": False,
                "exit": str(st["exit_number"]) if st.get("exit_number") else None,
                "distance": round(st.get("distance") or 0),
                "lat": round(lat, 6), "lon": round(lon, 6),
            })
    return out


def passi_da_otp(steps):
    out = []
    for st in steps:
        if st.get("latitude") is None or st.get("longitude") is None:
            continue
        d = st.get("relativeDirection") or "continue"
        out.append({
            "dir": _OTP_DIR.get(d, d),
            "name": None if st.get("bogusName") else _nome(st.get("streetName")),
            # tratti senza nome: OTP indica il tipo (sidewalk, crosswalk, path, steps...)
            "generic": (st.get("streetName") or "").strip().lower() if st.get("bogusName") else None,
            "area": bool(st.get("area")),
            "exit": st.get("exit"),
            "distance": round(st.get("distance") or 0),
            "lat": round(st["latitude"], 6), "lon": round(st["longitude"], 6),
        })
    return out
