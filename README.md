# CONTI Gestionale

Programma interno di Conti Immobiliare (Bra, CN): pratiche e pagamenti, scadenziario, compravendite, locazioni, progetti immobiliari, calcolatrice fiscale e assistente AI. Applicazione desktop per Windows (Electron + React + TypeScript), che lavora offline su un archivio SQLite locale.

## Sezioni
- **Dashboard e Calendario**: scadenze di tutte le sezioni, filtri per sezione.
- **Ricerca (Ctrl+K)**: una casella che trova persone, compravendite, contratti, immobili, pratiche, progetti e attività e apre la scheda con Invio.
- **Rubrica**: tutte le persone e società dell'archivio (proprietari, inquilini, parti di compravendite e pratiche) riunite per codice fiscale o nome, con la scheda di ciascuna e tutto ciò che la riguarda; i contatti modificati qui si aggiornano in tutte le schede. Vista «Da completare» con i dati mancanti; nella scheda, le mail scambiate con la persona (Gmail e PEC, in sola lettura).
- **Attività** (prima Scadenziario, unita alla To-do Conti): Oggi, Prossimi giorni, Riepilogo, Liste e Board; liste con sezioni, data facoltativa con ora, ripetizioni, etichette, commenti, sotto-attività, promemoria e notifiche di Windows. Inserimento rapido con il tasto Q («Chiamare Rossi domani alle 9 p1 @telefonate»), modelli di pratica e regole automatiche. In Oggi e Prossimi giorni compaiono anche le scadenze di pagamenti, locazioni e compravendite (in sola lettura).
- **Compravendite**: trattative per fase (vista a colonne ed elenco), documenti presenti e mancanti con solleciti, visite, proposte d'acquisto, compromesso (registrazione e imposte), provvigioni proposte in Pagamenti, costi per l'acquirente, documenti da stampare.
- **Locazioni**: contratti, immobili, proprietari (con quote) e inquilini; adempimenti con scadenze fiscali, imposta di registro, ravvedimento, adeguamento ISTAT, stampa unione dei contratti, importazione dei contratti da PDF (anche scansioni, con OCR), allegati.
- **Pagamenti**: pratiche con parti e voci da incassare, fatture, rimborsi, report per mese, agente, modalità, tipo e voce.
- **Progetti**: operazioni di acquisto, ristrutturazione e vendita con costi, cantiere, cash flow, scenari e fiscalità della plusvalenza.
- **Calcolatrice**: imposte annue, registro delle locazioni, ravvedimento, compromesso, imposte d'acquisto, mutuo, interessi legali. I valori normativi si modificano in *Impostazioni › Parametri fiscali*.
- **Assistente AI** (facoltativo, richiede una chiave API): risponde sui dati, propone inserimenti da confermare, scrive lettere, fa i calcoli.
- **Automazioni**: backup giornaliero e backup automatico in una cartella, notifiche, adeguamento ISTAT, avviso e installazione degli aggiornamenti.

## Dati
- Archivio: `%APPDATA%\ContiPagamenti\conti-pagamenti.db` (con backup giornaliero nella stessa cartella).
- Allegati: nella stessa cartella dati.

## Sviluppo
```bash
npm install
npm run dev        # app in sviluppo (Vite + Electron)
npm test           # compila il processo principale e lancia i test (vitest)
npm run dist:win   # installer Windows in release/
```
- `src/` interfaccia e logica (React/TypeScript); `src/calcoli/` motore dei calcoli fiscali; `electron/` processo principale (archivio, backup, notifiche, OCR, assistente).
- `build/tessdata/ita.traineddata.gz` dati per l'OCR in italiano.

## Storia del codice
Il sorgente originale della versione 2.11.0 è andato perso ed è stato ricostruito a dicembre 2026 dall'installer:
la logica è stata ricompilata in modo identico all'originale e le schermate sono state confrontate pixel per pixel con quelle della 2.11.0 (37 su 38 identiche, l'ultima differiva solo per il percorso della cartella di prova).
I file recuperati e il bundle decompilato restano in `recuperato/` come riferimento; la procedura è descritta in `tools/RICOSTRUZIONE.md`.

### 2.15.1
- Gli stessi campi (Tipo, Cognome/Nome/Codice fiscale oppure Nominativo/P. IVA, più telefoni e più email, residenza o sede) sono nei moduli di proprietari, inquilini e parti delle compravendite. I suggerimenti della rubrica compaiono scrivendo il cognome (o il nominativo della società) e scegliendo una persona si copiano cognome, nome, codice fiscale, tutti i telefoni e le email e la residenza.
- Dati esistenti: i numeri o gli indirizzi scritti nella stessa casella («335 1111111 / 0172 412345», «a@x.it; b@y.it») diventano recapiti separati all'apertura dell'archivio; per i nominativi già in archivio cognome e nome vengono proposti dividendo il nominativo (l'ultima parola è il nome) e salvati alla prima modifica della scheda.

### 2.25.0
- **Immobili è una sezione a sé** nel menu, con l'archivio completo. Ogni immobile ha le spunte **Locazione** e **Vendita** (anche tutte e due): in Locazioni › Immobili compaiono solo quelli per la locazione, in Compravendite solo quelli per la vendita. Un contratto attivo mette «Locazione» e una trattativa in corso mette «Vendita»; finché ci sono, la spunta non si toglie. Per gli immobili già in archivio le spunte vengono da contratti e trattative; quelli senza nessuno dei due restano in Locazione.
- Per gli immobili solo in vendita il proprietario è facoltativo (bastano i venditori della trattativa, che compaiono nella scheda) e non risultano «da completare» per questo.
- **Compravendite › Immobili in vendita**: elenco con venditore, fase della trattativa e prezzo, filtri In trattativa / Senza trattativa / Venduti e il link «Apri trattativa».
- **Compravendite › Scadenze**: incarichi, proposte, registrazione del compromesso, termine del rogito, rogiti, delibere del mutuo e solleciti, divisi in scadute, entro 30 giorni e più avanti. Il menu mostra quante sono scadute.
- La scheda immobile torna all'elenco da cui è stata aperta e mostra contratto e storico delle locazioni solo per gli immobili in locazione.

### 2.24.0
- **Compravendite e archivio Immobili insieme**: ogni trattativa è collegata a un immobile dell'archivio, lo stesso delle locazioni. Nel modulo della trattativa si sceglie l'immobile dall'archivio (i proprietari vengono proposti come venditori, con le quote) oppure se ne scrive uno nuovo, che si aggiunge all'archivio salvando. Le modifiche ai dati dell'immobile valgono in entrambe le sezioni.
- **Trattative già inserite collegate da sole** all'apertura: per dati catastali o per indirizzo e civico. Se l'immobile non c'era viene aggiunto all'archivio; se ci sono più immobili possibili (per esempio più subalterni allo stesso civico) la trattativa resta da collegare e il modulo propone quelli trovati.
- Scheda immobile: pulsante **Metti in vendita**, etichetta «In vendita» e elenco delle compravendite. In Locazioni › Immobili c'è il filtro **In vendita**. Dalla scheda della trattativa si apre la scheda dell'immobile.
- Rubrica: chi ha **visitato un immobile** compare in Rubrica (con il telefono) e nella visita il nome si cerca in Rubrica. Dalla scheda di una persona, pulsante **Nuova vendita** con la persona già come venditore.

### 2.23.3
- **File RLI: nome del file a scelta**. Nella finestra File RLI c'è il campo «Nome del file», da scrivere come si preferisce (l'estensione .xml si aggiunge da sola). Il nome proposto non usa più il riferimento interno («Rif. n.») ma l'adempimento, l'inquilino e l'indirizzo, per esempio «RLI prima registrazione - Neri Paola - Via Roma 12».

### 2.23.2
- Impostazioni › Locazioni › Invio telematico RLI: **conto di addebito e numero REA sono facoltativi** e lo dice la schermata. L'IBAN viene chiesto solo quando il file RLI ha qualcosa da pagare; il REA serve solo se l'agenzia presenta la registrazione come mediatore.

### 2.23.1
- **File RLI verificato con il modulo di controllo dell'Agenzia** (RLI 3.2.6 del 12/11/2026, lo stesso di Desktop Telematico): prima registrazione, anche con cedolare secca o in ritardo con sanzioni, annualità, proroga, cessione, risoluzione e subentro risultano corretti, con gli stessi importi calcolati dall'Agenzia.
- **Uffici soppressi**: in Impostazioni › Locazioni › Invio telematico RLI si scelgono solo gli uffici territoriali attivi. Bra (TSM) è soppresso dal 2014 e il controllo dell'Agenzia scartava il file: se è ancora impostato, la finestra File RLI lo segnala e propone gli uffici attivi della provincia (Alba, Cuneo, Mondovì, Saluzzo).
- La finestra ricorda di controllare e inviare il file entro la data di invio indicata: dal giorno dopo l'Agenzia lo scarta e va generato di nuovo.

### 2.23.0
- **File RLI per l'Agenzia delle Entrate**: nella scheda del contratto il pulsante **File RLI** crea il file telematico del modello RLI nel formato XML ufficiale (specifiche RLI12 aggiornate a novembre 2026), da aprire in Desktop Telematico: Controlla con il modulo RLI, Autentica e Invia. Vale per prima registrazione, annualità successive, proroga, cessione, risoluzione e subentro.
- Il file si compila con i dati già nel gestionale: locatori con le quote, conduttori, immobile e pertinenze con i dati catastali, canone, durata, cedolare secca, codice identificativo del contratto registrato. Sesso, data e comune di nascita si ricavano dal codice fiscale; cognome e nome si separano in modo coerente con il codice fiscale.
- Imposta di registro, bollo (16 € per foglio e per copia), intera durata con lo sconto, minimo di 67 €, e in caso di ritardo sanzioni e interessi del ravvedimento sono calcolati con le regole delle specifiche dell'Agenzia; l'importo è addebitato sull'IBAN indicato.
- Prima di creare il file la finestra elenca cosa manca (codici fiscali, rendita, foglio e particella, comune, email del richiedente…). Per gli abitativi semplici il testo del contratto non va allegato; negli altri casi si allega il PDF/A.
- Nuove impostazioni in Impostazioni › Locazioni › **Invio telematico RLI**: codice fiscale dell'intermediario, ufficio territoriale, conto di addebito, recapiti e REA dell'agenzia, copie firmate.
- Da compilare ancora nel software dell'Agenzia: canoni diversi per annualità, sublocazioni, garanzie di terzi, cedolare solo per alcuni locatori, contratti con IVA, fondi rustici, rinegoziazioni.

### 2.22.0
- **Importazione di molti contratti da una cartella**: in Contratti › **Importa cartella** (o Nuovo › «Importa contratti da una cartella») si sceglie una cartella, anche con sottocartelle per palazzina e alloggio. Il gestionale legge contratti PDF e Word (.doc e .docx, anche scansioni con OCR), ricevute di registrazione, proroghe e risoluzioni, e i file dei recapiti, poi mostra un elenco da controllare prima di salvare: per ogni contratto immobile, inquilini, periodo, canone e stato, con gli avvisi e i campi da correggere. Si importano solo le righe spuntate; i file si possono allegare ai contratti.
- **Controlli prima dell'importazione**: stessa persona riconosciuta dal codice fiscale (una sola scheda anche se compare in più contratti), codice fiscale che non corrisponde al nome o usato per nomi diversi, codici fiscali mancanti, contratto Word diverso da quello registrato, contratti già presenti in archivio, date e IBAN non validi, scadenza calcolata dalla durata (es. 4+4). Un contratto seguito da un altro nello stesso alloggio senza risoluzione viene segnato «cessato (presunto)».
- **Lettura dei contratti migliorata**: anche l'importazione del singolo contratto legge i file Word, le comunicazioni di risoluzione (il contratto viene chiuso con l'adempimento già fatto), due o più locatori con le quote, le pertinenze (box, cantine) dai dati catastali e l'IBAN del canone.

### 2.21.1
- **Il programma non si blocca più scrivendo le date del contratto**: mentre si scriveva l'anno della data di inizio (o una data con un anno a 5 cifre) il modulo «Nuovo contratto» andava in errore e la finestra restava bianca. Ora le date incomplete vengono ignorate finché non sono finite, l'anno accetta al massimo 4 cifre e, se si salva con un anno non valido, compare l'avviso «Controllare le date».
- **Niente più finestra bianca in caso di errore imprevisto**: compare un messaggio con «Chiudi» / «Riprova» (o «Ricarica il programma»); i dati già salvati restano intatti.

### 2.21.0
- **Utenze nella scheda immobile**: nel modulo dell'immobile, sezione «Utenze», si aggiungono luce (POD), gas (PDR), acqua (matricola del contatore) e altre utenze (teleriscaldamento, internet…), ognuna con fornitore e note (intestatario, ultima lettura). Compaiono in un riquadro della scheda immobile e si trovano con la ricerca dell'elenco e con Ctrl+K. Nei modelli di contratto c'è il nuovo campo `{{immobile.utenze}}` («luce (POD …), gas (PDR …) e acqua (matricola contatore …)»), da inserire dove serve.
- **IBAN per il pagamento del canone**: nel modulo del contratto si indicano l'IBAN e, se diverso dai locatori, l'intestatario del conto. L'IBAN viene controllato (cifre di controllo) e mostrato a gruppi di 4 nella scheda del contratto. Nei contratti generati dai modelli predefiniti la frase del canone prosegue con «mediante bonifico bancario sul conto IBAN … intestato a …» (anche nei modelli già salvati e non modificati); senza IBAN la frase resta com'era. Nuovi campi `{{contratto.pagamento}}`, `{{contratto.iban}}` e `{{contratto.ibanIntestatario}}`. L'IBAN compare anche nel testo del sollecito di pagamento.

### 2.20.1
- **Data di fine dei contratti cessati**: al posto del solo «Cessato» compare «Cessato il …» oppure «Risolto il …» per la risoluzione anticipata, nella scheda del contratto, negli elenchi, nello storico contratti dell'immobile e nelle stampe. La data è quella indicata con «Segna cessato»; per i contratti chiusi prima della 2.19 è il giorno in cui erano stati segnati cessati, oppure la scadenza. La scheda del contratto ha anche la riga «Fine del contratto», e lo storico dell'immobile mostra il periodo fino alla fine effettiva.

### 2.20.0
- **Nome dell'immobile**: nel modulo dell'immobile c'è il campo facoltativo «Nome dell'immobile» (es. «Scala A a destra»). Compare in un'etichetta verde accanto all'indirizzo nell'elenco immobili, nell'elenco contratti, nelle schede e nelle liste di proprietari e inquilini, così immobili allo stesso indirizzo si distinguono senza aprirli. Si trova con la ricerca dell'elenco e con Ctrl+K, e compare quando si sceglie l'immobile nel modulo del contratto, nella calcolatrice e nei report. Non viene stampato nei contratti, nelle lettere e nei documenti.
- **Amministratore di condominio**: nel modulo dell'immobile, sezione «Condominio», si sceglie l'amministratore dalla Rubrica oppure si scrive un nome nuovo. Diventa un contatto «Altro» con la sottocategoria «Amministratore di condominio» (aggiunta da sola alle impostazioni della Rubrica), dove si completano telefono ed email. Vale per tutti i contratti dell'immobile: compare nella scheda immobile e nella scheda di ogni suo contratto, con i recapiti e il collegamento alla Rubrica.

### 2.19.0
- **Cessione del contratto e subentro**: nella scheda del contratto il pulsante **Cessione o subentro** registra chi esce e chi entra, conduttore o locatore, scegliendo dalle anagrafiche o dalla Rubrica oppure scrivendo un nome nuovo. Il gestionale aggiorna i conduttori del contratto, oppure i proprietari dell'immobile (la quota di chi esce passa in parti uguali a chi entra), e scrive lo storico.
  - *Cessione* (per accordo): crea l'adempimento «Cessione del contratto (RLI)» entro 30 giorni con l'imposta di registro di 67 € fissi, oppure il 2% del corrispettivo con un minimo di 67 € (F24 codice 1502). È dovuta anche con la cedolare secca.
  - *Subentro* (decesso, vendita dell'immobile, separazione, operazioni societarie): crea l'adempimento «Subentro (RLI)» entro 30 giorni con la tipologia del modello RLI, senza imposta. Se cambia il locatore, crea anche il promemoria per l'opzione della cedolare secca del nuovo proprietario.
- **Risoluzione anticipata**: «Segna cessato» chiede la data di fine e se il contratto finisce alla scadenza o prima. Con la risoluzione anticipata crea l'adempimento «Risoluzione anticipata (RLI)» entro 30 giorni (67 €, codice 1503; nessuna imposta con la cedolare) e toglie annualità, ISTAT, disdetta e scadenza ancora da fare dopo quella data. L'adempimento resta visibile tra gli Adempimenti anche se il contratto è cessato.
- **Imposta e ravvedimento anche per proroghe, cessioni e risoluzioni**: l'importo compare nella scheda del contratto, si può correggere nel modulo dell'adempimento e si può addebitare alla pratica collegata. Se il versamento è scaduto, il pulsante **Ravvedimento** apre la calcolatrice con il codice tributo giusto. La proroga calcola il 2% della prima annualità del nuovo periodo e l'imposta annuale successiva riparte dall'anno dopo, senza chiedere due volte la stessa annualità.
- Il tipo «Proroga / Rinnovo / Disdetta» si chiama ora «Proroga o rinnovo (RLI)», perché la disdetta ha già un tipo suo.

### 2.18.0
- **Pertinenze e altri subalterni nella scheda immobile**: nel modulo dell'immobile, sotto i dati catastali, si aggiungono box, posti auto, cantine o altri subalterni (descrizione, categoria, rendita, subalterno; foglio e particella solo se diversi da quelli dell'immobile). Così un contratto che comprende appartamento, box e cantina resta un solo immobile.
- Nei contratti generati dai modelli la descrizione dell'immobile prosegue con «unitamente alle pertinenze: box auto (subalterno 21, categoria C/6) e cantina (…)»; senza pertinenze la frase non compare. Il nuovo campo `{{immobile.pertinenze}}` viene aggiunto da solo ai modelli predefiniti, anche se già salvati; nei modelli scritti da sé si può inserire dall'elenco dei campi.
- L'IMU stimata nella scheda immobile e la calcolatrice Imposte annue sommano le rendite delle pertinenze, ognuna con il suo moltiplicatore; nella calcolatrice le pertinenze si possono anche aggiungere o togliere a mano. Pertinenze visibili anche nella scheda, nelle stampe, nell'elenco immobili, nella ricerca e nel report annuale per il commercialista.

### 2.17.2
- Rubrica: se lo stesso codice fiscale (o P. IVA) compare in schede con nomi diversi, di solito un codice copiato per errore, la scheda della persona lo segnala in rosso con i nomi coinvolti. Finché non si corregge il codice nella scheda sbagliata, la modifica unica dalla Rubrica e le spunte dei ruoli sono bloccate, così i dati di una persona non finiscono nella scheda dell'altra. Il caso compare anche in «Da completare» («codice fiscale usato per nomi diversi»).
- Quando la spunta Inquilino non si può togliere, il messaggio indica anche con quale nome la persona compare nel contratto, se è diverso.

### 2.17.1
- Rubrica: quando una spunta Proprietario o Inquilino non si può togliere, il motivo resta scritto sotto le spunte e indica gli immobili o i contratti (compresi quelli cessati) in cui la persona compare ancora; la conferma «verrà tolta dalla rubrica» compare solo se il ruolo si può davvero togliere.

### 2.17.0
- **Ruoli nella scheda della Rubrica**: nella scheda di ogni persona ci sono le spunte **Proprietario**, **Inquilino** e **Altro**. Spuntare Proprietario o Inquilino crea la scheda nelle anagrafiche delle locazioni con gli stessi dati (così chi era stato inserito come inquilino diventa proprietario con un clic); togliere la spunta toglie la scheda, ma solo se non è usata in un immobile o in un contratto.
- **Contatti «Altro» con sottocategorie**: tecnici, notai, fornitori, potenziali acquirenti e qualsiasi altro contatto si inseriscono dalla Rubrica con **Nuovo contatto**, scegliendo una o più sottocategorie. Le sottocategorie si modificano in **Impostazioni › Rubrica**.
- Rubrica: filtri **Proprietari**, **Inquilini** e **Altro** (con i conteggi per sottocategoria); la ricerca della Rubrica e la ricerca globale (Ctrl+K) trovano anche per sottocategoria (es. «notaio»).

### 2.16.1
- **Proprietari e inquilini dalla Rubrica**: nei campi Proprietario (immobile) e Inquilino (contratto), scrivendo un nome compaiono anche le persone già presenti in Rubrica con un altro ruolo, sotto «Dalla rubrica: crea la scheda» (per esempio chi era stato inserito come inquilino e invece è proprietario). Sceglierle apre la scheda del nuovo proprietario o inquilino già compilata con cognome, nome, codice fiscale, recapiti e residenza: basta «Crea e seleziona».

### 2.16.0
- **Posta nella Rubrica**: collegando Gmail e la PEC (Impostazioni › Posta), nella scheda di ogni persona compaiono le mail scambiate con i suoi indirizzi, ricevute e inviate, le più recenti in alto. Si apre la mail con il testo e gli allegati (Apri / Salva) e, per Gmail, «Apri in Gmail». Per la PEC si mostra il messaggio originale contenuto nella busta e il mittente vero; le ricevute di accettazione e consegna non compaiono.
- Sola lettura: il programma non invia, non cancella, non sposta e non segna come lette le mail, e non ne conserva copia. Le password restano sul computer, cifrate con la protezione di Windows, e non finiscono nei backup. Gmail richiede una «password per le app». Per sicurezza i file eseguibili allegati non si aprono dal programma (si possono solo salvare).
- **Rubrica › Da completare**: le persone a cui manca il codice fiscale o la P. IVA (o è errato: si controlla il carattere di controllo), il telefono, l'email o la residenza/sede, con i conteggi cliccabili per dato e la stampa dell'elenco. Nella scheda della persona i dati mancanti sono evidenziati con il pulsante «Completa». Chi compare solo nelle pratiche dei pagamenti non è controllato.
- **Da completare anche in Immobili, Contratti e Compravendite**: pulsante «Da completare (N)» accanto ai filtri. Immobili: indirizzo, foglio e particella, categoria, rendita, classe energetica, m², proprietario. Contratti attivi: immobile, inquilino, canone, tipologia, date, estremi di registrazione, deposito. Compravendite in corso: dati dell'immobile, prezzo richiesto, scadenza dell'incarico, venditore e codice fiscale di ogni parte. I dati mancanti compaiono sotto ogni riga (e sulle schede della vista a colonne) e nella stampa.

### 2.15.0
- Rubrica: per le persone fisiche Cognome, Nome e Codice fiscale; per le società Nominativo e P. IVA. Si possono indicare più numeri di telefono e più indirizzi email (in elenco il primo, con «+N» se ce ne sono altri). La scheda mostra i dati in sola lettura; il pulsante **Modifica** apre il modulo (Annulla/Salva) e la modifica viene scritta in tutte le schede collegate.
- Aliquote IMU: nuova colonna facoltativa «Concordato ‰» con l'aliquota agevolata per le abitazioni locate a canone concordato (Bra 5,5‰, Alba 5,3‰ dai prospetti 2026; vuota = come l'ordinaria). Per gli immobili con un contratto concordato in corso la stima IMU usa quell'aliquota e la riduzione di legge del 25%; nella calcolatrice c'è la casella «Abitazione locata a canone concordato», precompilata dal contratto.

### 2.14.1
- Tutti gli elenchi delle impostazioni si riordinano con le frecce su/giù (agenti, modalità e voci di pagamento, documenti e tipologie delle compravendite, adempimenti, regole di disdetta, elenchi e aliquote delle locazioni, voci e categorie dei progetti, liste e sezioni delle attività, etichette, modelli di pratica e i loro passi, regole automatiche, modelli di contratto).
- Aliquote IMU 2026 «altri fabbricati» di Bra (10‰), Alba (9,4‰) e di 23 comuni vicini, dai prospetti ufficiali del Dipartimento delle Finanze: pulsante «Aggiorna con le aliquote 2026…» in Impostazioni › Locazioni › Aliquote IMU (aggiorna le righe dello stesso comune e anno, aggiunge le mancanti).

### 2.14.0
- Ricerca globale con **Ctrl+K** (o la casella «Cerca…» sotto «Nuovo»): persone, compravendite, contratti, immobili, pratiche, progetti, attività e sezioni del programma; frecce e Invio per aprire.
- Nuova sezione **Rubrica**: le persone che compaiono in più sezioni sono riunite per codice fiscale/P. IVA o, se manca, per nome (gli omonimi con codici diversi restano separati). La scheda mostra immobili, contratti, compravendite, pratiche e attività aperte collegate; modificando telefono, email, residenza, codice fiscale o nome la modifica viene scritta in tutte le schede (nelle pratiche solo il nome).
- Scrivendo un nominativo in compravendite, proprietari, inquilini e pratiche compaiono le persone già in archivio: scegliendone una si riportano codice fiscale e contatti.
- Aggiornamenti: all'avvio e più volte al giorno il programma controlla se è uscita una nuova versione e la propone con le novità; «Scarica e installa» scarica l'installer (verificato), salva una copia dell'archivio, chiude il programma, aggiorna e lo riapre. In Impostazioni › Dati e backup: versione in uso e «Controlla ora».

### 2.13.0
- Scadenziario e To-do Conti diventano una sola sezione **Attività**: viste Oggi e Prossimi giorni (7/14/30) con anche le scadenze di pagamenti, locazioni e compravendite in sola lettura (raccolte per sezione quando sono molte), Riepilogo, Liste e Board.
- Le categorie diventano liste con sezioni facoltative; il board di una lista si mostra per stato o per sezione (scelta salvata per lista).
- Attività: data facoltativa («Senza data»), ora, ripetizioni (completandola passa alla scadenza successiva), etichette, commenti, priorità «nessuna».
- Inserimento rapido (tasto Q, pulsante «Rapida» e campi «Aggiungi…» in Oggi, Prossimi giorni e nelle schede): riconosce data, ora, ripetizione, p1…p4, #lista e @etichetta.
- Modelli di pratica (incarico di vendita, dopo il rogito, assemblea condominiale, modificabili): applicati dalla scheda di pratica, compravendita, contratto o progetto creano un'attività per passo, già collegata e scadenzata.
- Regole automatiche (quando aggiungo, completo o un'attività è in ritardo): priorità, etichetta, lista, scadenza, nuova attività o modello. Impostazioni › Attività per etichette, modelli e regole.
- Importazione dalla To-do Conti (Documenti\TO-DO CONTI\dati.json): proposta al primo avvio e pulsante in Impostazioni › Attività. I progetti diventano liste con le stesse sezioni; si conservano sotto-attività, commenti, etichette, ripetizioni, modelli e regole.

### 2.12.3
- Conguaglio spese per annualità del contratto: data del primo conguaglio nel contratto (predefinita 12 mesi dopo l'inizio), poi ogni 12 mesi; in ogni conguaglio la data in cui si fa, riportata nel prospetto. Il promemoria scade alla data del conguaglio (tolta l'impostazione generale «entro il 31 marzo»). I conguagli salvati con la 2.12.2 passano all'annualità dell'anno dopo.
- Adempimenti: si sceglie fino a quando mostrare le prossime scadenze (30, 60, 90 giorni o tutte); le scadute si vedono sempre.

### 2.12.2
- Spese accessorie e conguaglio indipendenti dalla gestione incassi: acconto spese mensile nel contratto; conguaglio per anno solare con acconti considerati versati (correggibili), spese effettive per voci (elenco in Impostazioni › Locazioni) e prospetto da stampare per l'inquilino.
- Promemoria «Conguaglio spese» dell'anno (scadenza impostabile, predefinita 31 marzo dell'anno successivo), completato quando il conguaglio è segnato regolato.
- Corretto: nei campi numerici scrivere la virgola azzerava la casella (es. aliquote IMU).

### 2.12.1
- Riepilogo annuale per la dichiarazione dei redditi (Report locazioni): per ogni immobile del proprietario periodo locato, regime (cedolare secca o ordinario), canoni di competenza e, per i contratti seguiti, incassati e non incassati.
- Riepilogo «Da fare oggi» al primo avvio della giornata: canoni non pagati, disdette da inviare entro 30 giorni, imposte e registrazioni entro 7 giorni (si disattiva in Impostazioni › Locazioni).
- Copia di sicurezza dell'archivio al primo avvio dopo ogni aggiornamento, in backup\aggiornamenti (ultime 10).
- La voce Report delle Locazioni si chiama «Report locazioni»; la finestra di rinnovo si chiude con Esc.
- Corretto: la 2.12.0 creava il promemoria della disdetta anche quando il termine era già passato (quelli mai toccati vengono rimossi).
- Stampa degli elenchi: righe di intestazione su righe separate.

### 2.12.0
- Locazioni · disdetta: per ogni tipologia di contratto il preavviso e la durata del rinnovo (regole modificabili in Impostazioni › Locazioni); nuovo adempimento «Termine per la disdetta».
- Locazioni · incassi canoni: gestione per contratto (incassa l'agenzia o il proprietario, compenso percentuale o fisso, giorno di scadenza, acconto spese), rate del mese, morosità con testo del sollecito, versamenti al proprietario.
- Locazioni · deposito cauzionale: interessi legali anno per anno e restituzione con trattenute.
- Locazioni · spese accessorie: acconti mensili e conguaglio annuale.
- Locazioni · rinnovi e proroghe dalla scheda del contratto, con gli adempimenti conseguenti (RLI, imposta, nuova disdetta e scadenza); storico dei canoni dopo gli adeguamenti ISTAT.
- All'avvio vengono allineati gli adempimenti creati prima della 2.10 (imposta annuale sull'annualità corretta, termine di disdetta mancante).
- Centro report delle locazioni (situazione, storico, rendiconto per proprietario) e pulsante Stampa su contratti, immobili, anagrafiche e adempimenti.

### 2.11.1
- Sorgente ricostruito (nessuna differenza di funzionamento rispetto alla 2.11.0).
- Corretto: l'opzione "Solo da avere" dei documenti delle compravendite non veniva ricordata correttamente al riavvio.

Senza Wine (ad esempio su Linux dove non funziona) l'installer si crea con `npm run dist:nsis`: electron-builder prepara il programma e `makensis` (pacchetto `nsis`) costruisce l'installer da `build/installer.nsi`, con la stessa cartella di installazione e la stessa chiave di disinstallazione di electron-builder.
