# CONTI Gestionale

Programma interno di Conti Immobiliare (Bra, CN): pratiche e pagamenti, scadenziario, compravendite, locazioni, progetti immobiliari, calcolatrice fiscale e assistente AI. Applicazione desktop per Windows (Electron + React + TypeScript), che lavora offline su un archivio SQLite locale.

## Sezioni
- **Dashboard e Calendario**: scadenze di tutte le sezioni, filtri per sezione.
- **Scadenziario**: attività con categorie, priorità, promemoria e notifiche di Windows; riepilogo, lista e kanban.
- **Compravendite**: trattative per fase (vista a colonne ed elenco), documenti presenti e mancanti con solleciti, visite, proposte d'acquisto, compromesso (registrazione e imposte), provvigioni proposte in Pagamenti, costi per l'acquirente, documenti da stampare.
- **Locazioni**: contratti, immobili, proprietari (con quote) e inquilini; adempimenti con scadenze fiscali, imposta di registro, ravvedimento, adeguamento ISTAT, stampa unione dei contratti, importazione dei contratti da PDF (anche scansioni, con OCR), allegati.
- **Pagamenti**: pratiche con parti e voci da incassare, fatture, rimborsi, report per mese, agente, modalità, tipo e voce.
- **Progetti**: operazioni di acquisto, ristrutturazione e vendita con costi, cantiere, cash flow, scenari e fiscalità della plusvalenza.
- **Calcolatrice**: imposte annue, registro delle locazioni, ravvedimento, compromesso, imposte d'acquisto, mutuo, interessi legali. I valori normativi si modificano in *Impostazioni › Parametri fiscali*.
- **Assistente AI** (facoltativo, richiede una chiave API): risponde sui dati, propone inserimenti da confermare, scrive lettere, fa i calcoli.
- **Automazioni**: backup giornaliero e backup automatico in una cartella, notifiche, adeguamento ISTAT.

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
