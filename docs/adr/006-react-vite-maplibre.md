# ADR-006: Interfaccia in React (Vite) servita da Flask, mappa 3D MapLibre, API JSON /api/v2

- **Stato**: accettata
- **Data**: 2026-12-01
- **Chi decide**: la persona (React + Vite servito da Flask), su proposta di Claude

## Contesto
La persona chiede effetti 3D più ricchi, scroll fluido, popup e icone coerenti: con template Jinja
e JavaScript sparso ogni pagina reinventava i suoi componenti. Il backend Python (OTP, ORS,
SQLite, monitor orario) funziona e resta.

## Decisione
- **React 19 + Vite 8 + React Router 8** in `frontend/`, compilato in `frontend/dist` e servito da Flask
  (`main.py`, rotta `spa`): stesso servizio su Render, nessun server Node in produzione.
- **API JSON `/api/v2`** in `app/api.py`, scritta sopra le funzioni del backend (non avvolge le
  vecchie viste HTML come il ponte `/api/v1` di `feature/frontend-redesign`). Errori come codici
  stabili tradotti dal client. CSRF: intestazione `X-OAM-Client: 1` + controllo di `Origin`.
- **MapLibre GL 6** con tile vettoriali **OpenFreeMap** (dati OSM, gratuiti, senza chiave) ed
  edifici estrusi: la stessa mappa 3D in copertina, planner, risultato, luoghi, home, accesso.
- `maps.Map` registra anche la geometria (`getGeoData()`): percorsi, tratte dei mezzi, elementi
  OSM con tipo; la mappa folium resta per compatibilità.
- Copertina: **GSAP ScrollTrigger + Lenis** guidano una regia di camera pura (`landing/story.ts`);
  con `prefers-reduced-motion` la mappa è ferma e i capitoli diventano un elenco.
- Modelli 3D opzionali (Meshy, GLB in `frontend/public/models/`) in un livello three.js che condivide
  la camera: se i file mancano la storia resta completa.

## Alternative
| Alternativa | Perché no |
|---|---|
| Astro + isole React (`feature/frontend-redesign`) | La persona ha chiesto React per gli effetti 3D; un'app unica evita il passaggio di stato tra isole |
| Next.js separato | Due servizi da tenere online, costi e configurazione in più |
| Film di fotogrammi (Remotion) in copertina | 3D vero, interattivo e leggero (0,07 MB di dati della storia + tile) |
| React Three Fiber | Una sola scena three.js opzionale dentro MapLibre: three diretto basta |

## Conseguenze
- Serve Node 22 per compilare (fase `web` nei Dockerfile). Il frontend non gira senza build.
- Le tile arrivano da OpenFreeMap: dichiarato nella privacy.
- Senza WebGL ogni mappa mostra un'alternativa (immagine o testo).

## Come verificarla
`npm run build` in `frontend/`; `python app/main.py` serve `/` e `/api/v2/stats`; foto Playwright
della copertina a 8 momenti dello scroll e di tutte le pagine (1440 e 390 px).
