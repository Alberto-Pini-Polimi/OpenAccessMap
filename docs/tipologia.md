# Tipologia, mappa del sito ed esperienza

**Tipologia**: web app di servizio con copertina cinematografica (landing + app).

## Mappa del sito

| Rotta | Pagina | Modalità | Accesso | Note |
|---|---|---|---|---|
| `/` | Copertina | Persuadere / Esperienza | pubblico | Film a scorrimento, come funziona, dati veri, esempi, area servita, invito a registrarsi. Se l'utente è già entrato resta visibile, con il pulsante "Vai alla home" |
| `/login` | Accedi | Operare | pubblico | |
| `/signup` | Registrati | Operare | pubblico | |
| `/home` | Home | Operare | utente | Saluto, ricerca rapida, luoghi salvati, stazioni senza ascensore oggi, esempi |
| `/dashboard` | Pianifica (ricerca) | Operare | utente | Stessa rotta di oggi (GET form, POST calcolo); contiene la ricerca completa |
| (POST `/dashboard`) | Percorso | Operare | utente | Risultato: mappa, timeline dei tratti, parametri |
| `/debug-route?path_id=N` | Percorso d'esempio | Operare | pubblico | Stessa pagina del risultato |
| `/profile` | Profilo | Operare | utente | Dati, esigenze, preferenze, password, uscita |
| `/places` | Luoghi salvati | Operare | utente | Elenco, aggiunta da indirizzo, rinomina, elimina |
| `/how-it-works` | Come funziona | Leggere | pubblico | OTP, ORS, OSM, monitoraggio orario, limiti |
| `/accessibility` | Dichiarazione di accessibilità | Leggere | pubblico | |
| `/privacy` | Privacy | Leggere | pubblico | Dati salvati (account, luoghi), nessun tracciamento |
| 404 | Pagina non trovata | Operare | pubblico | |

**Navigazione** (massimo 5 voci): pubblico: Come funziona, Esempi, Accedi, Registrati (pulsante).
Utente: Home, Pianifica, Luoghi, Profilo; lingua EN/IT sempre visibile.

## Percorso principale

```mermaid
flowchart LR
  C["Copertina /"] -->|prova un esempio| R["Percorso"]
  C -->|registrati| S["/signup"] --> L["/login"] --> H["/home"]
  H -->|luogo salvato o indirizzo| P["/dashboard"] -->|calcola| R
  R -->|nuova ricerca| P
  H --> PL["/places"]
  H --> PR["/profile"]
```

## Stati da progettare
- Ricerca indirizzo: vuoto, in corso, risultati, nessun risultato, errore di rete.
- Calcolo percorso: in corso (può durare secondi: schermata di attesa con l'avanzamento, il
  pulsante si disabilita), errore "fuori da Milano", errore generico (messaggio leggibile, i
  dettagli tecnici in un pannello richiudibile, non nel messaggio).
- Luoghi salvati: nessun luogo (stato vuoto con invito), nome già usato.
- Messaggi flash: successo, errore, informazione; annunciati agli screen reader (`role="status"`).

## Obblighi
- Dichiarazione di accessibilità e privacy (dati personali di account e luoghi).
- Attribuzione dati: © OpenStreetMap contributors (ODbL) su mappe e copertina.
