import { MapView } from "../features/map/MapView";

/** Fascia di Milano in 3D che riempie lo spazio sotto le pagine brevi (decorativa). */
export function MapBand({ center = [9.1912, 45.4642] as [number, number], bearing = -20 }: { center?: [number, number]; bearing?: number }) {
  return (
    <div className="mapband" aria-hidden="true">
      <MapView camera={{ center, zoom: 15.4, pitch: 64, bearing }} interactive={false} label="" fallback={<div />} />
    </div>
  );
}
