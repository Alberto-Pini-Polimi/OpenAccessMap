# Stato del progetto: OpenAccessMap (redesign interfaccia, v2 React)

- **Modalità**: rapida
- **Dove si lavora**: spazio di lavoro cloud, ambiente personale "OpenAccessMap"
- **Repository GitHub**: mchartt/OpenAccessMap, branch `claude/laughing-galileo-xqxec3` (v2, parte da `claude/lucid-noether-4r7ok9`)
- **Partito da una ricetta?**: no

## Mappa delle fasi
- [x] 0. Setup strumenti (Remotion in locale, ffmpeg, Chrome, Playwright; fal rifiutato, Higgsfield in sola lettura)
- [x] 1. Idea chiarita (`docs/brief.md`, `PRODUCT.md`)
- [x] 2. Obiettivi (`docs/obiettivi.md`)
- [x] 3. Tipologia e UX (`docs/tipologia.md`)
- [x] 4. Architettura (`docs/architettura.md`)
- [x] 5. Design: direzione "La mappa che si accende" fissata dalla persona dopo il confronto A/B (https://claude.ai/artifact/LB1gCkke9ZZt6oszpQyrfJ)
- [x] 6. Asset: dati OSM della copertina (`film/scripts/`), film Remotion desktop e verticale, poster, sfondo di accesso, font in locale
- [x] 7. Costruzione: tutte le pagine, i18n EN/IT, preferenze, CSRF
- [ ] 8. Verifica: axe 0 violazioni, flusso Playwright completo, fps misurati; **revisioni indipendenti in corso**
- [ ] 9. Messa online (stack Docker/Portainer esistente, a cura della persona)
- [ ] 10. Manuale e ricetta

## Fase corrente
v2 (2026-12-01): fasi 4-7 riaperte su richiesta della persona e chiuse; 8 Verifica in corso.
- 4 Architettura: React + Vite servito da Flask, API `/api/v2` (ADR-006).
- 5 Design: "Milano in cornice" (mappa 3D + voce/cornice Oatly), logo "Pin a rampa"; critica
  indipendente in `docs/revisioni/logo-2026-12-01.md`; correzioni del critico sulle pagine applicate.
- 6 Asset: kit del logo (`frontend/public/brand/`), pittogrammi ripresi da `feature/frontend-redesign`,
  dati della storia (`frontend/public/data/story.json`). **Modelli Meshy approvati ma non generati**:
  il login Meshy è scaduto due volte senza approvazione nel browser.
- 7 Costruzione: copertina 3D guidata dallo scroll, home, planner, risultato ed esempi, accesso,
  registrazione, profilo, luoghi, ricerca Ctrl K, come funziona, accessibilità, privacy, 404.
- 8 Verifica: tipi e build ok, rilevatore Impeccable 0, axe 0 violazioni su 12 pagine, foto 1440 e
  390 px in `docs/foto/v2/`, revisione del codice applicata (chiave di sessione, credenziali,
  cookie Secure, OTP non bloccante, geocoding con cache e limite, effetti React).

## Prossima azione
1. **GTFS**: il Comune non ha ancora pubblicato gli orari di dicembre. Nel frattempo i percorsi
   usano gli orari stimati (stesso giorno della settimana, ultima settimana coperta) con avviso;
   il download automatico sostituisce il file appena esce. Verificare su Render che il portale
   del Comune risponda (dal container di sviluppo non è raggiungibile) o impostare `OAM_GTFS_URL`.
1. **Supabase**: impostare `DATABASE_URL` sul servizio Render `openaccessmap` (vedi
   `deploy/render/LEGGIMI.md`).
2. Render: `openaccessmap` pubblica dal branch `claude/laughing-galileo-xqxec3` e
   `openaccessmap-otp` da `claude/lucid-noether-4r7ok9`. Prima di cancellare quei branch,
   nel pannello Render (Settings, Branch) impostare entrambi i servizi su `main`.
3. Pulizia dei branch (comandi nel registro v2.2).
4. Stack Docker su Portainer: impostare `FLASK_SECRET_KEY` (su Render è impostata).

## Registro v2.3 (2026-12-01): revisione mobile e UX
- Percorsi senza account (limite 20 ogni 10 minuti per indirizzo); l'account salva luoghi e
  percorsi recenti (ultimi 12), che sostituiscono gli esempi per chi ha l'account.
- Account su Supabase (PostgreSQL) con `DATABASE_URL`, SQLite altrimenti; provati entrambi.
- Orari stimati nei giorni non coperti dal GTFS + download automatico del GTFS nuovo.
- "La tua posizione" come partenza, chiesta subito sul planner; "Vai lì da dove sei" sugli esempi.
- Navigatore a svolte (destra, sinistra, leggermente, rotonda, inversione) calcolate dalla
  geometria; ostacoli come cartelli sulla mappa; pulsante che alterna distanza all'arrivo e al
  prossimo ostacolo. Cartello ostacolo con bollino rosso di divieto e pittogrammi gradini/barriera.
- Telefono: foglio trascinabile fino in fondo, planner in una schermata, schede in basso senza
  doppia ricerca, hover solo con il mouse, anelli di fuoco solo da tastiera, footer compatto,
  bussola trascinabile, pagina d'errore al posto dello schermo bianco, copertina sopra le schede.

## Registro v2.2 (2026-12-01)
- PR #4 e #5 unite a `main`.
- `FLASK_SECRET_KEY` impostata sul servizio Render `openaccessmap` (valore solo su Render, mai nel repository).
- Comandi di mappa semplificati, font Overpass + Atkinson Hyperlegible Next, icone accanto ai
  titoli, testi italiani senza gergo né calchi, zoom della pagina bloccato solo sulle mappe.
- Branch da archiviare e cancellare (la sessione non ha il permesso di farlo):
  `git tag archivio/<nome> origin/<branch>` per `gifted-mayer`, `wizardly-heisenberg`,
  `feature/frontend-redesign`; poi `git push origin --tags` e `git push origin --delete` dei
  branch vecchi (vedi punto 2 per i due usati da Render).

## Registro v2.1 (2026-12-01)
- PR #3 unita a `main` su richiesta della persona.
- Palette: giallo tattile al posto del blu (scelta della persona); logo con rampa gialla.
- Backend provato davvero in locale: OTP 2.7 + openrouteservice; vedi `docs/sviluppo-locale.md`.
- Telefono come un'app di mappe: mappa piena, foglio trascinabile, schede in basso, navigatore.
- Mappa 3D: rotazione, bussola, 3D/2D, edifici pieni/trasparenti/nascosti, posizione; lo scroll
  morbido non intercetta più lo zoom della pagina.
- Registrazione in 3 passi (account, come ti muovi, luoghi); dal planner senza account si torna
  al percorso dopo la registrazione. Esempi in tutti i campi.
- Prove di stress (nomi di 40-300 caratteri, 30 luoghi, 120 ostacoli): nessuno sforamento a 390
  e 1440 px; elenchi lunghi con "mostra tutti"; massimo 100 luoghi per utente.

## Misure (2026-12-01, container senza GPU)
- Copertina, scroll con rotella: mediana 16,7 ms per fotogramma (59,9 fps). Telefono 390 px: 95-98% dei fotogrammi sotto 18,5 ms; desktop 1440 px: 85-90%. Disegno della mappa: 0,2-0,5 ms per fotogramma. Senza la mappa lo stesso container fa già 1,4% (telefono) e 6,8% (desktop) di fotogrammi lenti: il resto è il rendering software.
- Dati della mappa: 1,6 MB (0,5 MB compressi), al posto di 20-40 MB di fotogrammi.

## Domande aperte
- Nessuna bloccante. Da verificare su un telefono vero la fluidità con GPU.

## Da ricontrollare più avanti (assunzioni approvate)
- Pubblico primario persone con mobilità ridotta, poi valutatori (fase 1)
- Budget 0 €, film generato in locale con Remotion (fase 0)

## Termini già spiegati
API key, proxy di rete, Remotion, mipmap, CSRF

## Speso finora
0 €

## Registro sessioni
- 2026-12-01: catture dei 6 siti di riferimento, fasi 1-4, PRODUCT.md, due direzioni criticate da `critico-design`; direzione fissata dalla persona; mappa viva in copertina (al posto dei fotogrammi, per i 60 fps richiesti); costruzione e verifiche.
- 2026-12-01 (sera): cartella `web/` rinominata `frontend/` e riordinata per funzione (`app`,
  `api`, `components`, `features/*`, `lib`, `pages`, `styles`, `assets`); backend con la stessa
  struttura. Tolti `film/`, `app/static/`, vecchie schermate e il workflow GitHub degli orari: il
  controllo del GTFS lo fa l'app (`app/gtfs_watch.py`, deploy hook in `OAM_DEPLOY_HOOKS`).
  Navigatore con le indicazioni di OpenTripPlanner e openrouteservice: nomi di vie e piazze,
  ponti, sottopassi, attraversamenti, rotonde con l'uscita, "poi prosegui per X m fino a Y".
  Corretto un crash della registrazione (effetto React che restituiva la Promise di
  `window.scrollTo` nei Chromium recenti). README nuovo con foto in cornici di iPhone e MacBook.
