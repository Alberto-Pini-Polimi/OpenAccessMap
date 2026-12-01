# Design v2 (2026-12-01): "Milano in cornice"

Riapertura della fase 5 su richiesta della persona: React al posto dei template, mappa 3D vera,
voce e impaginazione ispirate a Oatly, nuovo logo, icone ovunque, popup gestiti meglio, niente
bordi troppo bianchi né spazi vuoti. Riferimenti analizzati in `docs/riferimenti.md`.

## Decisioni della persona
- Direzione: **mappa 3D di Milano + voce/cornice Oatly** (non un mondo nuovo).
- Logo: **Pin a rampa** (variante B): il pin sta sul marciapiede, che a destra scende in rampa.
  È il bordo ribassato visto di profilo. Critica indipendente sulle tre proposte in
  `docs/revisioni/logo-2026-12-01.md`.
- 3D: edifici reali (OpenFreeMap, dati OpenStreetMap) + modelli Meshy per pochi oggetti narrativi.

## Piano (frontend-design, primo passaggio)

**Colore** (nomi del mondo di Milano, nessun crema "da AI", nessun nero tinto):

| Nome | Hex | Ruolo |
|---|---|---|
| Asfalto | `#15181C` | testo, cornice, linee di griglia |
| Carta mappa | `#E7E8E3` | fondo dell'app (il grigio freddo della mappa di giorno) |
| Lastra | `#F3F4F1` | pannelli e campi (mai bianco pieno su grandi superfici) |
| Blu sedia | `#0B4EA2` | azione primaria, percorso accessibile, marchio |
| Rosso segnale | `#B8312F` | ostacoli (solo segnali e errori) |
| Verde aiuto | `#1E7A4E` | facilitatori, conferme |
| Giallo M3 / Lilla M5 | `#F2B705` / `#9C7BC4` | etichette (tag) e campiture dei poster, come le linee della metro |

**Tipografia**: Bricolage Grotesque, larghezza 75 e peso 800, per i titoli-poster (enormi,
interlinea 0.86, mai tutto maiuscolo nelle etichette); Atkinson Hyperlegible Next per tutto il
resto (scelta per la leggibilità del pubblico, già approvata). Scala: 14 / 16 / 18 / 22 / 30 /
44 / 72 / clamp(72-200).

**Layout**: tutta l'app sta in una **finestra** (cornice di 1,5 px color asfalto su un margine a
tratteggio diagonale, come Oatly) con una barra di **icone in celle** in alto (marchio, cerca,
pianifica, luoghi, lingua, account). Dentro: la copertina è la mappa 3D a tutta finestra, guidata
dallo scroll; poi una **griglia a collage** con celle bordate e tag colorati (numeri veri, esempi,
come funziona collegato da una linea); il piè di pagina è una **tabella**. Allineamento a
sinistra, celle a filo (niente card fluttuanti con ombra).

```
+--[pin]--[cerca]---------------------------[mappa][luoghi][globo][account]--+
|                                                                            |
|   I PERCORSI A MILANO          (mappa 3D: la camera scende su Gioia,       |
|   CHE PUOI FARE DAVVERO.        il percorso corto si accende di triangoli,  |
|   [Prova un percorso]           Lima si spegne, il blu ridisegna)           |
|                                                         [capitoli: linea]  |
+-------------------+-----------------+--------------------------------------+
| 3.738 barriere    | 126 stazioni    |  esempio: Centrale > Lima  [tag]     |
+-------------------+-----------------+--------------------------------------+
```

**Principi**
1. La mappa è la scena: ogni pagina operativa ha la mappa viva dietro i pannelli.
2. Icone ovunque con testo accanto quando l'azione non è universale (lettori di schermo
   ricevono sempre il nome).
3. Popup con una sola grammatica: finestra con barra del titolo, chiusura con icona ed Esc,
   fuoco intrappolato, sfondo a tratteggio.
4. Movimento: un solo grande momento (la copertina). Il resto risponde alle azioni.
5. Ostacoli = triangolo bianco bordo rosso; aiuti = cerchio verde; servizi = quadrato blu.

## Revisione del piano contro i default
- *Rischio "broadsheet a filetti, raggio zero"* (default 3): è il brief (Oatly) a chiederlo, lo
  teniamo ma con il **tratteggio della cornice** e i **tag a pillola** per non sembrare un
  giornale; i pannelli sulla mappa hanno raggio 14 come le app di mappe.
- *Rischio "etichetta mono maiuscola"* (default 5): niente monospazio, niente maiuscoletto nelle
  etichette; i dati usano le cifre tabellari di Atkinson.
- *Rischio "grande numero + piccola etichetta"*: i numeri stanno nel collage solo dove sono
  dati veri del progetto, composti come poster con il pittogramma del loro segnale.

---

# Design: concept e direzione

## Derivazione (metodo Impeccable, mondo nuovo)

**Meccanismo**: un percorso che aggira le barriere mappate in OSM e scarta le stazioni con
l'ascensore fermo, controllate ogni ora. **Scena**: una persona in sedia a rotelle a Milano che
prepara il tragitto a casa o lo controlla per strada. **Casa culturale**: Milano, la sua rete di
trasporto e le sue superfici. **Il solito**: landing da app di mappe (titolo, campo di ricerca,
telefono, card blu). **Il suo opposto prevedibile**: "tech for good" scuro con neon.

Sette sistemi visivi del mondo del pubblico, in ordine di risonanza:

1. **Segnaletica della metropolitana di Bob Noorda (1964)**: la fascia colorata continua ad
   altezza corrimano con i nomi delle stazioni. Porta il percorso come linea.
2. **Tavole di rilievo e cianografie dell'Ufficio tecnico**: tratteggi, quote, linee di richiamo.
   Porta le annotazioni sugli ostacoli.
3. **Superfici della città**: cordoli in granito, cubetti di porfido, lastre di beola. Porta
   l'ostacolo come materia.
4. **Segnaletica orizzontale e percorsi tattili**: vernice gialla e bianca, stencil, piastre
   loges. Porta la guida a terra.
5. **Il tram Ventotto e le tendine di destinazione**: livrea arancione, cartelli smaltati, rulli
   di tela che scorrono i nomi delle fermate. Porta lo scorrimento e la destinazione.
6. **Modernismo grafico milanese** (Olivetti, Pirelli, Max Huber): sovrastampe, griglia, colori
   pieni.
7. **I cartelli "Ascensore fuori servizio"** fotocopiati e attaccati col nastro. Porta la voce
   onesta del guasto.

Famiglie di materiali: segnaletica (1, 5), superfici urbane (3, 4), carta e rilievo (2, 7),
grafica (6).

**Tiro di Impeccable** (`seed:63fe492acd053ba5`, modalità Persuadere, **degradato**: il servizio
dei mondi di catalogo non è raggiungibile da qui, quindi niente sfidanti né tavole di qualità):
assegnato il candidato **5**. La nostra prima scelta per risonanza (1) entra come "scelta di
Impeccable".

## Critica indipendente (cancello 5)

`critico-design` con contesto pulito (rapporto in `docs/revisioni/concept-2026-12-01.md`): A
memorabile ma fragile (contrasti su arancio, contraddizione del tram, tendina inadatta al
planner), B chiara e solidissima sulle pagine app ma poco distinta. Angolo nuovo proposto:
**camera a 110 cm**, l'altezza dello sguardo di chi siede. Ho applicato tutte le correzioni
qui sotto; l'angolo dei 110 cm entra in B come rilancio (Impeccable ammette una sola scelta
oltre all'assegnata).

## Direzione A, assegnata: "Ventotto" (rilanciata)

**Mondo**. Il tram 1928 e le sue tendine di destinazione. **La contraddizione è la trama**: il
Ventotto è il mezzo più amato di Milano e ha tre gradini; la camera non sale mai a bordo.

| Ruolo | Hex | Contrasto |
|---|---|---|
| Arancio livrea (campi del racconto) | `#E8701F` | testo inchiostro 5,97:1; **mai testo bianco** (3,1:1) |
| Nero tendina | `#171513` | lettere tela `#F2EDE4` 15,6:1; arancio su nero 5,87:1 |
| Grigio carrozzeria (app) | `#E4E2DD` | inchiostro 14,3:1 |
| Verde palina (accessibile) | `#1E6B43` | 5,0:1 su grigio; **mai su arancio** |
| Rosso segnale (barriera) | `#B3261A` | 5,1:1 su grigio; **mai su arancio** |

**Tipografia**: Sofia Sans Extra Condensed (tendine, titoli), Sofia Sans (testo e interfaccia).
**Prima schermata**: tendina in alto che rulla fino a una destinazione (nome in testo vero, non
nel fotogramma), frase del prodotto, "Prova un percorso" e "Crea un account".
**Film**: 0-5 s la tendina si ferma su DUOMO, la porta del tram si apre sui tre gradini, la camera
resta a terra; 5-15 s la linea arancio si stacca dai binari e corre lungo il marciapiede tra
cordoli con la quota; 15-22 s il beat dei dati veri (3.738 barriere, 126 stazioni); 22-28 s
arrivo, la tendina finale mostra una destinazione raggiunta.
**App**: campi di ricerca standard (la tendina resta solo nella copertina e nei titoli);
l'arancio diventa accento (bordo del tratto attivo, intestazioni), non un altro mondo.
**Rischio onesto**: un tema nostalgico che va tenuto a bada; lavoro Remotion medio-alto.

## Direzione B, scelta di Impeccable: "Linea a 110 cm" (rilanciata)

**Mondo**. La fascia continua di Noorda ad altezza corrimano, letta **dall'altezza di chi siede**:
110 cm. Una sola linea attraversa tutte le pagine (navigazione, titoli, e nel risultato il
percorso). Sulla fascia compaiono le **quote degli ostacoli** ("CORDOLO 12 cm") e il guasto ha la
voce del cartello "FUORI SERVIZIO" fotocopiato.

| Ruolo | Hex | Contrasto |
|---|---|---|
| Carta (fondo app) | `#F1EFEA` | inchiostro `#1B1B1A` 15,0:1 |
| Ceppo (fondo racconto) | `#D6D3CB` | inchiostro 11,5:1 |
| Fascia, rosso M1 | `#C8231B` | bianco 5,7:1 |
| Metro M2 / M3 / M5, solo se il tratto è su quella linea | `#00804A` / `#F2B10E` / `#7E4C8F` | bianco 5,0 / **inchiostro** 9,1 / bianco 6,3 |
| A piedi | inchiostro, tratteggio | |
| Barriera e "fuori servizio" | arancio cartello `#F26B1D` con inchiostro, triangolo | 5,7:1 |

**Tipografia**: grottesco neutro alla Noorda (Schibsted Grotesk) bianco su fascia, inchiostro su
carta.
**Prima schermata**: la fascia rossa taglia lo schermo a 110 cm con il nome del prodotto; sopra
la frase grande; subito sotto "Prova un percorso" (esempio), poi il campo Da/A vero.
**Film**: la camera a 110 cm scorre lungo la parete di una stazione seguendo la fascia; esce in
superficie, la fascia scende a terra e diventa la linea del percorso; incontra un cordolo
(quota 12 cm, deviazione), un ascensore "fuori servizio" (stazione scartata), arriva.
Trasformazione continua: è sempre la stessa linea.
**Rischio onesto**: il linguaggio della segnaletica dei trasporti è il più familiare della
categoria; la distinzione la portano i 110 cm, le quote e la voce del guasto.

## Direzione scelta (fissata dalla persona): "La mappa che si accende"

La persona ha scartato A e B: il sito deve dire subito cosa è, **una mappa tipo Google Maps per
chi ha difficoltà motorie**. Direzione fissata dalla persona (`seed: none (pinned)`), vince sul
tiro di Impeccable.

- **Il sito è una mappa.** Copertina: una mappa vera di Milano (dati OSM) guidata dallo scroll:
  dalla città intera a una strada; il percorso "normale" passa su cordoli e gradini; si accendono
  le barriere mappate; la stazione senza ascensore si spegne; il percorso accessibile si ridisegna
  attorno agli ostacoli.
- **Interfaccia da app di mappe**: casella "Dove vai?", pannelli flottanti sulla mappa, foglio
  che sale dal basso su telefono, ostacoli con forma, nome e quota.
- **Mappa di giorno**, leggibile al sole. Percorso accessibile nel **blu del simbolo
  internazionale della sedia a rotelle**; ostacoli in **arancio segnale**; stazione non
  accessibile in grigio barrato.
- **Carattere**: Atkinson Hyperlegible Next (Braille Institute, progettato per l'ipovisione),
  per titoli e testo.

### Regole dei testi (richiesta della persona: niente "AI slop")
- Solo parole del progetto: mappa, percorso, partenza, arrivo, cordolo, gradino, rampa,
  ascensore, stazione, attraversamento, velocità, sedia a rotelle, a piedi, mezzi.
- Niente metafore, slogan, aggettivi vuoti ("seamless", "potente", "rivoluzionario",
  "journey", "empower"), niente punti esclamativi, niente trattini lunghi come pausa.
- Ogni numero viene dai dati del repository o dal calcolo del momento; mai inventato.
- Frasi brevi, soggetto e verbo. Dire anche cosa non facciamo (solo Milano).

## Uscita standard (sempre disponibile)

Landing da app di mappe fatta bene: titolo e campo di ricerca a sinistra, telefono con la mappa
a destra, tre card di funzionalità, palette chiara con un blu. Prevedibile, sicura.
