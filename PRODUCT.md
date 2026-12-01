# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Primary: people in Milan who use a wheelchair, walk slowly or with an aid, and the people who travel with them. They plan a trip before leaving (at home, on a laptop) or check it on the street (phone, one hand, daylight). Their job: know in advance whether a route is actually doable, where the kerbs, steps and inaccessible stations are, and how long it really takes at their own speed.
Secondary: evaluators (university course staff, technical reviewers) who want to see quickly what the system does, without creating an account; the ready-made example routes exist for them.

## Product Purpose
OpenAccessMap computes the best route between two points in Milan for the user's mobility needs, combining public transport (OpenTripPlanner on Milan GTFS) and pedestrian/wheelchair routing (OpenRouteService), and shows every known obstacle along the way so the user can decide before leaving. Success: a person sees a route they can trust, with the obstacles named, in seconds.

## Positioning
Mainstream maps hide what matters most to this audience. OpenAccessMap reroutes around barriers mapped in OpenStreetMap, drops metro stations whose lifts are out of service (checked against the operator's data every hour), and links each obstacle to Street View so the user can judge it themselves.

## Operating Context
Flow: register / log in, pick origin and destination (address via Nominatim or a saved place), set wheelchair / no public transport / walking speed, get a map with the highlighted route, obstacle markers, Street View links, and a leg-by-leg table. Six example routes run without an account. Backend: Flask, SQLite, OTP 2.7, ORS API, Docker on Portainer.

## Capabilities and Constraints
- Coverage: Milan only (OTP graph and GTFS are Milan's). The product does not claim other cities.
- Bilingual interface: English default, Italian selectable.
- Accounts: username, email, bcrypt password, optional mobility description, saved places.
- Not yet built: community reporting of obstacles (planned, mentioned as future work only).

## Brand Commitments
- Name: OpenAccessMap, written in full.
- Voice: everyday language anyone understands at first read. Simple, concrete, kind; no technical terms (say "marciapiede senza rampa", not "cordolo"), no rhetorical or witty lines, never pitiful, never corporate.
- UX first: every screen must be simple and immediate for everyone; when in doubt, fewer controls and plainer words.

## Evidence on Hand
Real data in `data/` (snapshot 2026-12-01): 15,115 mapped points from OSM; 3,738 barriers (3,303 for motor disability, 435 for visual); 3,599 kerbs; 1,782 pedestrian crossings; 173 lifts; 395 public toilets; 126 metro stations monitored, 71 accessible in the daily baseline. Real screenshots of the current UI in `docs/images/` (device frames, used by the README). No testimonials, user counts or press exist: never invent them.

## Product Principles
1. Show the obstacle, don't hide it: the user decides, the product informs.
2. Their speed, their route: every estimate respects the user's own pace.
3. Honest coverage: say clearly what we know and where we stop.
4. Works for the body using it: large targets, readable in daylight, keyboard and screen reader complete.

## Accessibility & Inclusion
WCAG 2.2 AA is the floor. Primary users include wheelchair users and older adults: targets at least 44 px, body text at least 17 px, reduced-motion users get a complete static experience, no information conveyed by color alone (barrier / facilitator / infrastructure markers also differ in shape and label).
