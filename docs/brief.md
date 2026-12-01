# Brief: OpenAccessMap (redesign dell'interfaccia)

**Frase unica**: OpenAccessMap trova a Milano il percorso che puoi fare davvero, con la sedia a
rotelle o a passo lento, e ti dice prima dove sono i cordoli, i gradini e le stazioni senza
ascensore.

## Cosa cambia e cosa no
- **Cambia**: tutta l'interfaccia grafica, il design system, i testi e gli esempi.
- **Resta**: il flusso utente (accesso → scelta di partenza e arrivo da indirizzo o luogo salvato →
  parametri → percorso su mappa con tabella dei tratti), il motore (Flask, OTP, ORS, dati OSM),
  le rotte esistenti.
- **Si aggiunge**: copertina (landing) con hero a scorrimento, home dopo l'accesso, gestione del
  profilo e dei luoghi salvati, pagine di servizio (come funziona, accessibilità, privacy, 404),
  sito bilingue.

## Registro della chiarezza

| Voce | Stato | Valore | Fonte |
|---|---|---|---|
| Attività* | chiaro | Pianificatore di percorsi accessibili per persone in sedia a rotelle o con mobilità ridotta | README + messaggio |
| Area servita* | chiaro | Solo Milano (dati OTP/GTFS e OSM di Milano) | risposta 1, "rimaniamo solo su Milano" |
| Pubblico* | assunzione approvata | Persone in sedia a rotelle, con mobilità ridotta o a passo lento, e chi le accompagna; secondariamente docenti e tecnici che valutano il progetto | README (sezione "per il prof") |
| Azione principale* | chiaro | Calcolare un percorso; per chi è nuovo, provare un esempio e poi registrarsi | flusso esistente |
| Lingua* | chiaro | Bilingue, inglese predefinito, italiano selezionabile | risposta 1 |
| Stile* | chiaro | Bello, moderno, fluido; riferimenti Oatly, Contra, Fruitful, Ghost (molto apprezzati), Stripe Press, Varsity | messaggio |
| Hero* | chiaro | Hero a scorrimento che fa da copertina e spiega; film generato | risposta 1 e 2 |
| Motore del film* | assunzione approvata | Remotion in locale (Higgsfield collegato ma in sola lettura e piano gratuito; chiave fal rifiutata) | risposta 3 + verifica connettore |
| Esempi* | chiaro | Gli esempi attuali non piacciono: vanno riscritti | messaggio |
| Dati veri da mostrare | chiaro | 15.115 punti mappati, 3.738 barriere (3.303 motorie, 435 visive), 3.599 cordoli, 173 ascensori, 126 stazioni metro monitorate ogni ora | `data/` del repository, 2026-12-01 |
| Budget | assunzione approvata | 0 €: tutto in locale e con librerie libere | rifiuto chiave a pagamento |
| Messa online | assunzione approvata | Resta lo stack Docker/Portainer esistente, nessun nuovo hosting | repository |
