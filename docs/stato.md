# Stato del progetto: OpenAccessMap (redesign interfaccia)

- **Modalità**: rapida
- **Dove si lavora**: spazio di lavoro cloud, ambiente personale "OpenAccessMap"
- **Repository GitHub**: mchartt/OpenAccessMap, branch `claude/lucid-noether-4r7ok9`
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
8 Verifica: revisione finale Impeccable e revisione del codice.

## Prossima azione
Applicare le correzioni materiali dei revisori, scrivere DESIGN.md dal costruito, commit e push.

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
