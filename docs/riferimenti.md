# Analisi dei siti di riferimento

Catture del 2026-12-01 (Playwright, 1440×900 e 390×844, scroll con rotella ogni 0,6 schermi).
I fogli di contatto stanno in `docs/riferimenti/`; le catture complete (circa 500 fotogrammi)
restano nello spazio di lavoro e non vanno su GitHub.

| Sito | Tecnica | Tipografia | Palette | Cosa prendiamo |
|---|---|---|---|---|
| **Contra Labs, Creative Intelligence 2026** (`contra-desk-*.jpg`) | Framer + Lenis, 38 video, un'unica ripresa continua (fiori → fiume d'oro → stelle → nuvole) che fa da sfondo a tutto il report | Source Serif 4 a 180 px, peso 400, sans GT Standard per il testo | verde petrolio notte, oro, rosa cipria, azzurro nuvola | **La ripresa continua come colonna vertebrale**: il film non è un video in testa, è il mondo in cui stanno i dati. Indicatore dei capitoli a punti sul bordo sinistro. Grafici veri appoggiati sopra lo sfondo cinematografico, in carte chiare. |
| **Fruitful** (`fruitful-desk-*.jpg`) | Webflow, telefono incollato mentre i testi a sinistra cambiano; linee verdi a ramo che collegano i passi; timeline con nodi | PP Neue Montreal 68 px / 500 + Figtree | bianco, grigio azzurro, un verde unico | **La linea che collega**: un tratto continuo che scende nella pagina e si ramifica verso i passi. **Il prodotto vero dentro un dispositivo incollato** mentre la storia scorre. Campo di domanda direttamente nella hero. |
| **Ghost AI** (`ghost-desk-*.jpg`) | lettere giganti spaziate ("C O R E"), oggetto 3D, vista esplosa su fondo blueprint con etichette arancio, diorama di una stanza tra le nuvole | Archivo + Archivo Narrow | nero blu, grigio carta, arancio segnale, blu cielo | **Le etichette tecniche agganciate all'oggetto** (tag arancio con riga e valore): perfette per annotare un ostacolo ("CORDOLO 12 cm"). Fondo blueprint come strato di dati. |
| **Oatly** (`oatly2-desk.jpg`) | interfaccia a "finestra del browser" con cornice, scroll interno, griglia di carte con tag colorati, retino a puntini, footer a tabella | display condensato fatto a mano, mono per le etichette | carta panna, nero, rosa, azzurro | **La voce**: onesta, ironica, mai corporate. **Il footer come tabella** con bordi pieni. Griglia millimetrata come carta. Tag colorati per categoria. |
| **Varsity** (`varsity-desk-*.jpg`) | GSAP ScrollTrigger: griglia di foto in bianco e nero con le voci di menu negli angoli delle celle, blocchi di colore che si aprono, parole-tag che fluttuano attorno al titolo, corde intrecciate che scendono | Tfarrow (serif condensato maiuscolo) 106 px | bianco, nero, lime, magenta, rosa, arancio | **La navigazione dentro la griglia della hero**. **Parole sparse attorno al titolo** che si avvicinano con lo scroll. Le corde verticali: un'altra forma della "linea". |
| **Stripe Press** (`stripe-press-desk-0.jpg`) | oggetti 3D (libri) che cadono e si allineano, nastro orizzontale di titoli in corsivo | serif editoriale (Cardinal Fruit) + Suisse Mono 11 px tra parentesi quadre | carta calda #E8E7E0, inchiostro #191715 | **Le etichette mono tra parentesi** (`[ NUOVE USCITE ]`) per l'impalcatura dell'interfaccia; serif grande e quieto per i contenuti. Contrasto carta/inchiostro. |

## Schemi ricorrenti utili per OpenAccessMap

1. **Una ripresa sola, molti capitoli** (Contra): l'hero non è una foto, è un viaggio. Per noi:
   il viaggio di un percorso accessibile attraverso Milano.
2. **La linea come filo** (Fruitful, Varsity): un tratto continuo che attraversa la pagina. Per
   noi è letterale: è il percorso.
3. **Annotazioni tecniche** (Ghost): etichette con riga e valore attaccate agli oggetti. Per noi:
   cordoli, gradini, ascensori fuori servizio.
4. **Impalcatura mono tra parentesi** (Stripe Press, Oatly): l'interfaccia parla piccolo e preciso,
   i contenuti parlano grande.
5. **Voce onesta** (Oatly): dire cosa non sappiamo, dove non arriviamo (solo Milano), senza
   giri di parole.

## Cosa evitiamo

- I gradienti viola-blu da "startup AI", le card con ombra morbida tutte uguali, le icone emoji
  dell'interfaccia attuale.
- Fondo scuro blu notte generico (l'interfaccia attuale): non dice niente della città.
- Effetti che nascondono il contenuto a chi ha attivato "riduci movimento": qui il pubblico
  include persone con disabilità, quindi ogni scena ha una versione statica completa.
