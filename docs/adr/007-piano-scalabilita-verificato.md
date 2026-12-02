# ADR-007: Piano di scalabilità — cosa si fa, cosa no, con le misure

- **Stato**: accettata (backend da confermare con Alberto in revisione della PR)
- **Data**: 2026-12-02
- **Chi decide**: il team, dopo la verifica del piano proposto contro il codice e le misure

## Contesto
Il team ha proposto un piano in due parti (frontend, backend) per preparare il sito a più
traffico. Prima di applicarlo ogni ipotesi è stata verificata nel codice e, dove possibile,
misurata. Diverse ipotesi non reggevano; altre reggevano ma per un motivo diverso.

## Misure (data/ORS_data: 15 115 elementi, 13 MB)
Percorsi sintetici a Milano, 5 per lunghezza, a piedi e in carrozzina (30 casi):

| Fase | 0,5 km | 2 km | 5 km |
|---|---|---|---|
| Lettura e parsing dei JSON, prima | 132 ms | 116 ms | 121 ms |
| Lettura dall'archivio in memoria, dopo | 0,5 ms | 0,5 ms | 0,6 ms |
| Controllo dei buffer (invariato) | 0,2 ms | 0,5 ms | 2,3 ms |

Elementi trovati identici in 30 casi su 30. Percorsi reali in carrozzina con barriere
(Duomo–Castello, Centrale–Duomo): `ors=443-521ms(2) ostacoli=8-12ms(2)`.

## Decisione

| Proposta | Esito | Perché |
|---|---|---|
| Strategy per la fonte di posizione, "correzione" dei passi | **No come pattern; sì il bug vero** | La modalità senza passi esiste già (`fusion.setStepsEnabled`, usata dal navigatore). Il buco era altrove: fuori dal navigatore il GPS ignorava il profilo, e all'uscita dal navigatore i passi tornavano sempre accesi. Risolto con un default di profilo in `liveLocation.ts`; un flag basta, una Strategy non aggiunge nulla. |
| Reducer per la pagina Risultato | **Sì** | Tre `useState` (stato, risveglio, navigatore) permettevano combinazioni senza senso: con una nuova richiesta a navigatore acceso il navigatore si riapriva da solo sul percorso nuovo. `pages/resultState.ts` + test per ogni transizione. |
| Command con "Annulla" per i luoghi salvati | **No** | C'è già il dialogo di conferma. "Annulla" richiederebbe di ricreare il luogo (nuovo id) o un'eliminazione ritardata: complessità senza un problema riportato. |
| Documentare i pattern | **Sì, solo quelli presenti** | `docs/architettura.md`. Non c'è una Facade dichiarata: `router.route` lo è di fatto ed è scritto così. |
| Registro dei tempi per fase | **Sì, per primo** | `app/tempi.py`: una riga per percorso nei log, nessun effetto sul comportamento. |
| Archivio ostacoli in memoria + STRtree | **Sì l'archivio, no lo STRtree** | Il costo era la rilettura dei 13 MB a ogni tratto e a ogni tentativo di aggiramento (fino a 4 volte per tratto), non il controllo dei buffer. Dopo l'archivio il controllo costa 0,1-2 ms: uno STRtree aggiungerebbe una dipendenza di comportamento senza guadagno visibile. Effetto collaterale utile: gli oggetti sono stabili, quindi `barriera not in tutte_barriere_da_evitare` ora toglie davvero i doppioni (prima confrontava oggetti ricreati e non li trovava mai). |
| Cache davanti a openrouteservice | **Rimandata** | ORS si chiama solo se OTP non dà il tracciato o se ci sono barriere in carrozzina; gli esempi hanno già una cache oraria sull'intero risultato (`api.py`). Si decide quando il registro dei tempi mostra quota di `ors` e ripetizioni. Trovato invece un difetto più urgente: la chiamata a ORS non aveva timeout. Ora 20 s. |
| Strategy per l'aggiramento delle barriere | **Rimandata** | D'accordo: quando si tocca di nuovo quella funzione. |
| Togliere `idx_favourites_coordinates` | **Sì** | Nessuna query filtra per coordinate; esisteva solo su SQLite. `DROP INDEX IF EXISTS` nella migrazione idempotente. |
| Trigger dei 12 percorsi recenti | **No** | `add_recent_route` già li taglia nella stessa transazione; un trigger andrebbe scritto due volte (SQLite e PostgreSQL) per la stessa regola. |
| Correzione su Nominatim | **Vera nel codice, incompleta nei documenti** | `main.py` prova Photon, poi ORS, poi Nominatim; Photon saltato 30 minuti dopo un errore (per processo). Le "due pagine corrette" non sono nel repository; il README diceva ancora solo Nominatim: corretto. |

## Conseguenze
- Positive: un percorso a piedi con 3 tratti e aggiramenti risparmia fino a ~1,4 s di sola
  lettura file; i log dicono dove va il tempo; una risposta di ORS che non arriva non blocca più.
- Negative: ~15 000 oggetti `Elemento` restano in memoria per processo (pochi MB) e sono
  condivisi tra richieste: vanno trattati in sola lettura (`cambiaRanking` oggi non è usato).
- Da rivedere: cache ORS e STRtree, con i numeri del registro dei tempi dopo una settimana.
