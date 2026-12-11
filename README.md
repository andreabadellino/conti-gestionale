# CONTI Gestionale — codice recuperato (versione 2.11.0)

Il sorgente originale (TypeScript/React) è andato perso con l'ambiente di lavoro precedente: non era mai stato salvato su GitHub.
Questa cartella contiene quello che è stato possibile recuperare dall'installer `CONTI-Gestionale-Setup-2.11.0.exe`.

## Contenuto

| Cartella | Cosa contiene | Stato |
|---|---|---|
| `recuperato/dist-electron/src/` | Logica dell'app: locazioni, compravendite, progetti, pagamenti, scadenziario, calcoli fiscali, assistente | JavaScript leggibile (compilato da TypeScript, senza tipi) |
| `recuperato/dist-electron/electron/` | Processo principale Electron: archivio SQLite, backup, notifiche, assistente AI | JavaScript leggibile |
| `recuperato/dist/` | Interfaccia (React) compilata | Compressa: va ricostruita |
| `recuperato/package.json` | Nome, versione, dipendenze di esecuzione | Da completare con gli strumenti di sviluppo |
| `riferimenti/scadenziario-0.2.0/main.js` | Interfaccia del prototipo "Scadenziario CONTI" 0.2.0 (Tauri), per il confronto | Compressa, solo riferimento |

## Prossimo passo
Ricostruire il progetto sorgente completo (TypeScript, viste React, configurazione Vite/Electron, test) partendo da questi file, verificando che l'app ricostruita si comporti come la 2.11.0.
