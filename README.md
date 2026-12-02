# OpenAccessMap

**Step-free routes in Milan.**

OpenAccessMap plans a trip from A to B in Milan for people who use a wheelchair, walk slowly or
just want to avoid steps. It looks for high sidewalks, steps and stations with a broken lift, and
finds a way around them. You can try it here: **[openaccessmap.onrender.com](https://openaccessmap.onrender.com/)**

![OpenAccessMap on a laptop and on a phone](docs/images/hero.webp)

## What it does

- **Plans a route around obstacles.** Sidewalks without a ramp, steps and kerbs come from
  OpenStreetMap. If the fastest route has too many of them, the app asks for a new route that
  avoids them.
- **Uses only accessible public transport.** Metro, tram and bus stops without step-free access
  are skipped. Stations whose lift stopped working in the last hour are flagged.
- **Works at your speed.** You set how fast you move, and the times change with it. Sometimes
  a slower speed means taking the metro is better than walking.
- **Guides you step by step.** On the phone there is a navigator like the ones you already know:
  "Turn right onto Via Moneta, then continue for 92 m to Via dell'Ambrosiana", "Go across Piazza
  Cordusio", "Cross the road", "Take exit 2 at the roundabout".
- **Remembers your places.** With an account you save home, work or school, and your settings
  (wheelchair, no public transport, speed) are used for every new route.
- **Example routes.** Six ready-made routes show what the app does, no account needed.
- **English and Italian.**

![Home, a route and sign-up on a phone](docs/images/phones.webp)

The first page tells the story with a 3D map of Milan that moves while you scroll: the shortest
route crosses 17 sidewalks without a ramp and ends at a station you can't use, then the
accessible route is drawn around them.

![The scrolling 3D story on the first page](docs/images/landing.webp)

## How it works

1. You choose start, arrival and how you move.
2. **OpenTripPlanner** finds the trip with walking and public transport, using only stations
   with step-free access.
3. Each walking part is checked against the obstacles on the map. If it passes too close to
   them, **openrouteservice** calculates a new walking route that avoids them.
4. The result comes back with the map, the obstacles along the way, the times and the
   step-by-step directions.

Public transport times come from the City of Milan open data (GTFS). The app checks by itself
every few hours if a new timetable is out. Until it arrives, it uses the last week it knows and
shows "Estimated times".

## Run it

The easiest way is Docker. You need a free openrouteservice key
([get one here](https://account.heigit.org/)).

```bash
echo "ORS_API_KEY=your_key" > .env
docker compose up --build
```

The first start takes a few minutes, because OpenTripPlanner builds its map of Milan. Then open
http://localhost:5000.

To work on the code without Docker (OpenTripPlanner, Flask and the React app run one by one),
follow [docs/sviluppo-locale.md](docs/sviluppo-locale.md).

## Project folders

| Folder | What is inside |
| --- | --- |
| `app/` | Flask server: routing with OpenTripPlanner and openrouteservice, accounts, JSON API (`/api/v2`) |
| `frontend/` | The website: React, Vite, MapLibre for the 3D map |
| `data/` | Map of Milan (OpenStreetMap), timetables, obstacles and stations |
| `deploy/` | Files for the online version on Render |
| `docs/` | Notes on design, architecture and decisions (in Italian) |

## Built with

Python and Flask, React and TypeScript, MapLibre GL, OpenTripPlanner, openrouteservice,
Photon, openrouteservice autocomplete and Nominatim for addresses (tried in that order: the
first with results wins), GSAP for the scroll story.

## Data

- Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
- Map tiles by [OpenFreeMap](https://openfreemap.org/).
- Public transport timetables: [Comune di Milano open data](https://dati.comune.milano.it/).
- Routing: [OpenTripPlanner](https://www.opentripplanner.org/) and
  [openrouteservice](https://openrouteservice.org/).
