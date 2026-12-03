# Obiettivi

**Obiettivo principale (SMART)**: entro la consegna del redesign, un visitatore nuovo capisce
cosa fa OpenAccessMap e vede un percorso accessibile reale in meno di 60 secondi dalla
copertina, senza registrarsi (prova di un esempio), e chi è registrato calcola un percorso in
al massimo 3 passaggi dalla home.

| KPI | Partenza | Traguardo | Come si misura |
|---|---|---|---|
| Tempo dalla copertina a un percorso d'esempio | non misurabile (esempi nascosti nel login) | ≤ 60 s, 2 clic | test end-to-end cronometrato |
| Passaggi dalla home al percorso calcolato | 1 pagina lunga con 2 menu a tendina per lato | ≤ 3 interazioni con un luogo salvato | test end-to-end |
| Accessibilità | non verificata | 0 violazioni axe gravi/critiche su tutte le pagine | axe-core |
| Prestazioni copertina (telefono) | n/d | LCP ≤ 2,5 s in locale, scroll senza scatti (fotogramma più lungo ≤ 50 ms) | Lighthouse + `verifica-pagina.mjs scatti` |

## Persone tipo
1. **Giulia, 34 anni, sedia a rotelle manuale**, vive a Milano, usa il telefono per strada. Vuole
   sapere prima se una fermata ha l'ascensore e dove sono i cordoli alti.
2. **Marco, 71 anni, cammina piano** con un bastone. Vuole tragitti brevi e senza scale, li
   prepara a casa sul computer.
3. **Valutatore** (docente, tecnico): vuole vedere in fretta cosa fa il sistema, senza account.

## Storie d'uso (MoSCoW)

| # | Storia | Priorità | Criteri di accettazione |
|---|---|---|---|
| S1 | Come visitatore voglio capire dalla copertina cosa fa l'app | Must | La hero dice in una frase cosa fa e per chi; la pagina mostra dati reali (barriere, stazioni) e come si calcola un percorso |
| S2 | Come visitatore voglio provare un percorso d'esempio senza account | Must | Dalla copertina un clic su un esempio produce la pagina del percorso (rotta `/debug-route`) |
| S3 | Come visitatore voglio registrarmi e accedere | Must | Form con etichette, errori accanto al campo, password nascosta con mostra/nascondi; dopo l'accesso arrivo alla home |
| S4 | Come utente voglio cercare partenza e arrivo per indirizzo o luogo salvato | Must | Ricerca limitata all'area di Milano, risultati navigabili da tastiera, anteprima sulla mappa, scelta rapida dai luoghi salvati |
| S5 | Come utente voglio impostare sedia a rotelle, solo a piedi e velocità | Must | Controlli grandi, valori leggibili, velocità in km/h con valori tipici indicati |
| S6 | Come utente voglio vedere il percorso con i tratti e gli ostacoli | Must | Mappa a tutta larghezza, tratti in timeline con modo, orari, durata, linea; riepilogo dei parametri |
| S7 | Come utente voglio gestire profilo e luoghi salvati | Must | Modifica nome utente, email, esigenze di mobilità, preferenze predefinite; cambio password; rinomina ed elimina luoghi |
| S8 | Come utente voglio scegliere la lingua | Must | Selettore EN/IT su ogni pagina, la scelta resta tra le pagine |
| S9 | Come utente voglio vedere quali stazioni sono senza ascensore oggi | Should | Elenco dalla baseline giornaliera in home e copertina |
| S10 | Come utente voglio che le preferenze precompilino la ricerca | Should | I valori predefiniti del profilo sono già impostati nel form |
| S11 | Segnalare un ostacolo | Won't (questa volta) | Previsto nel README come sviluppo futuro |

## Requisiti non funzionali
- WCAG 2.2 AA: contrasto ≥ 4,5:1 per il testo, focus visibile, bersagli ≥ 44 px, tutto da tastiera.
- `prefers-reduced-motion`: la copertina mostra una versione statica completa, senza film.
- Copertina sotto 3 MB al primo caricamento esclusi i fotogrammi del film; fotogrammi caricati a
  finestra (il motore decodifica solo quelli vicini).
- Nessuna dipendenza da CDN a runtime: librerie servite da `app/static/vendor/`.
