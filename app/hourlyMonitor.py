import json
from pathlib import Path

# file di estrazione
from extractScraperData import DATA_URL, getData, Station

OTP_DATA_FOLDER = Path(__file__).resolve().parent.parent / "data/OTP_data"
BASELINE_FILE = OTP_DATA_FOLDER / "daily_accessibility_baseline.json"
# Nuovo path per il file di testo
OUTPUT_FILE = OTP_DATA_FOLDER / "inaccessible_stations_till_last_GTFSzip_file_update.txt"

def check_new_breakdowns():
    """Aggiorna il file dei guasti e restituisce le stazioni guaste; solleva se i dati mancano."""
    print("🔍 Controllo orario guasti ascensori/scale mobili...")
    
    # 1. Controlliamo se esiste la baseline delle 24H
    if not BASELINE_FILE.exists():
        raise FileNotFoundError("nessuna baseline delle stazioni: fai girare prima dailyGTFSzipUpdater.py")
        
    with open(BASELINE_FILE, 'r') as f:
        daily_baseline = json.load(f)

    # 2. Scarichiamo i dati live dallo scraper
    live_data = getData(DATA_URL)
    if not live_data:
        raise RuntimeError("dati live dello scraper non disponibili")
        
    # 3. Creiamo gli oggetti per valutare l'accessibilità live
    live_stations = {s["station_name"].upper(): Station(s) for s in live_data}
    
    broken_stations = []

    # 4. Confrontiamo!
    for name, live_station in live_stations.items():
        # Se la stazione esiste nella nostra baseline
        if name in daily_baseline:
            was_accessible = daily_baseline[name]
            is_accessible_now = live_station.definedAsAccessible()
            
            # Se all'aggiornamento del GTFS era accessibile, ma ORA NON lo è più:
            if was_accessible and not is_accessible_now:
                broken_stations.append(name) # aggiungo il nome della stazione al file

    # 5. Scriviamo/Aggiorniamo il file di output
    # Sovrascriviamo il file ('w') ad ogni esecuzione. (per garantire che le riparazioni di stazioni siano considerati di nuovo come funzionanti)
    # scrittura atomica: chi legge (stops.py, maps.py) non vede mai un file a metà
    tmp = OUTPUT_FILE.with_suffix(".tmp")
    tmp.write_text("".join(f"{station}\n" for station in sorted(broken_stations)), encoding="utf-8")
    tmp.replace(OUTPUT_FILE)
    print(f"📝 File '{OUTPUT_FILE.name}' aggiornato con successo.")

    # 6. Risultati a schermo
    if broken_stations:
        print(f"🚨 ATTENZIONE! Rilevati {len(broken_stations)} guasti rispetto all'ultimo aggiornamento GTFS:")
        for station in sorted(broken_stations):
            print(f"   ❌ {station}")
    else:
        print("✅ Nessun nuovo guasto rilevante. Tutte le stazioni accessibili prima lo sono ancora.")
    return broken_stations

if __name__ == "__main__":
    check_new_breakdowns()