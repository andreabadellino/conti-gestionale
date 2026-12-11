# Ricostruzione del sorgente di CONTI Gestionale 2.11.0

Il sorgente TypeScript/React originale è andato perso. Va ricostruito dall'app compilata.
App desktop Electron 45 + React 19 + TypeScript + Vite, interamente in italiano, per un'agenzia immobiliare.

## Fonti
- `recuperato/decompilato/entry.js` — bundle dell'interfaccia **decompilato** (JSX già ripristinato da wakaru, nomi di variabili compressi).
  Contiene anche le librerie (React, lucide, docx, pdf.js…): ricostruisci SOLO le righe che ti sono assegnate.
- `recuperato/decompilato/mapping.json` — nome compresso → `{ mod, orig }`: la funzione/costante originale del modulo `src/<mod>.ts`
  (es. `"oo": { "mod": "locazioni", "orig": "contesto" }` → `import { contesto } from '../locazioni'`). `mod: "index"` = `src/calcoli` (import da `'../calcoli'`), `mod: "parametri"` = `src/calcoli/parametri`.
  Le funzioni piccole non mappate vanno riconosciute leggendo `src/*.ts` (stesso corpo).
  Funzioni di `logic.ts` usate ovunque: `fmtD` (H nel bundle), `fmtE`, `fmtE2`, `numIt`, `days`, `uid`, `todayISO` (cn), `numInput`, `parseImporto`.
- `src/*.ts`, `src/calcoli/*.ts`, `electron/*.ts` — logica già convertita in TS (i tipi li sta aggiungendo un altro agente: NON modificarli).
- `src/types.ts` — modello dei dati (non modificarlo; se manca qualcosa dillo nel resoconto).
- `src/ctx.ts` — interfaccia `Ctx` passata a tutte le viste; le viste la importano con `import type { Ctx } from '../App'`.
- `recuperato/dist/assets/index-*.css` — CSS compilato (per i nomi delle classi).

## Regole
- Scrivi file `.tsx`/`.ts` in TypeScript **strict**, stile del progetto: 2 spazi, apici singoli, punto e virgola, righe anche lunghe, componenti funzione `export function Nome({ ctx, ... }: { ctx: Ctx; ... })`, testi e commenti in italiano.
- Mantieni ESATTAMENTE il comportamento, i testi, le classi CSS, gli stili inline, le chiavi di localStorage e l'ordine degli elementi del bundle.
- Dai nomi leggibili alle variabili. Usa `React`/hook da `'react'` (`l.useState` → `useState`), le icone da `'lucide-react'` (nel bundle sono componenti come `Ne`, `Z1`: riconoscile dal nome dell'icona nella definizione, es. `"calculator"` → `Calculator`).
- Nomi dei file ed export: quelli della tabella sotto (sono importati da altri file, non cambiarli). Funzioni interne: nomi sensati.
- Import tra viste: `import { Num } from './ProgettoEditor'`, `import { Cerca } from './Cerca'`, `import { Riga, Elenco } from './ImpostazioniProgetti'`, ecc. (vedi tabella).
- Verifica: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "src/(views/)?(TuoFile1|TuoFile2)"` e correggi gli errori **nei tuoi file**. Gli errori dovuti a file di altri ancora mancanti o non tipizzati vanno ignorati.
- Non toccare file non assegnati. Non fare commit git.
- Nel resoconto finale elenca: file scritti, export di ciascuno, dubbi o parti incerte, eventuali tipi mancanti in `types.ts`/`ctx.ts`.

## File ed export (tutti)
| File | Export |
|---|---|
| src/api.ts | `api`, `isDesktop`, `normalizzaDati`, `type Api` |
| src/ordinamento.tsx | `usePersistente` e gli helper di ordinamento usati da Pratiche/Scadenziario |
| src/docx.ts | `type DocContratto`, `docxContratto`, `docxTesto` (+ helper) |
| src/importa.ts | estrazione dati dai PDF dei contratti (`Estrazione`, `AltraParte`, `numDa`, ...) |
| src/pdftesto.ts | lettura testo/OCR dei PDF |
| src/seed.ts | `seed` (pratiche di esempio) e simili |
| views/Dashboard.tsx | `Dashboard` |
| views/Pratiche.tsx | `Pratiche`, `type FiltroStato` |
| views/Scadenziario.tsx | `Scadenziario` (+ componenti dell'elenco attività) |
| views/AttivitaPratica.tsx | `AttivitaCollegate` |
| views/Dettaglio.tsx | `Dettaglio` |
| views/Report.tsx | `Report` |
| views/ProgettoEditor.tsx | `ProgettoEditor`, `Num` |
| views/ImpostazioniProgetti.tsx | `ImpostazioniProgetti`, `Riga`, `Elenco` |
| views/ImpostazioniFisco.tsx | `ImpostazioniFisco` |
| views/ImpostazioniScadenziario.tsx | `ImpostazioniScadenziario` |
| views/ImpostazioniModelli.tsx | `ImpostazioniModelli` |
| views/ImpostazioniLocazioni.tsx | `ImpostazioniLocazioni` |
| views/Assistente.tsx | `useAssistente`, `AssistenteView`, `ImpostazioniAssistente` |
| views/ImpostazioniCompravendite.tsx | `ImpostazioniCompravendite` |
| views/Impostazioni.tsx | `Impostazioni`, `BackupAutomatico` |
| views/Cerca.tsx | `Cerca` |
| views/Modal.tsx | `ModalHost`, `type ModalState` |
| views/AttivitaPanel.tsx | `AttivitaPanel` |
| views/Portafoglio.tsx | `Portafoglio` |
| views/Home.tsx | `Home` |
| views/ProgettoScheda.tsx | `ProgettoScheda` |
| views/LocDocumento.tsx | `LocDocumento`, `DocumentoUnione` |
| views/Stampa.tsx | `AreaStampa`, `type TipoStampa` |
| views/MenuNuovo.tsx | `MenuNuovo` |
| views/LocCalcolatrice.tsx | `LocCalcolatrice`, `calcoloVuoto`, `precompila`, `type StatoCalcolo` |
| views/Calcolatrice.tsx | `Calcolatrice`, `statoCalcVuoto`, `regDaContratto`, `ravDaAdempimento`, `acqDaCv`, `prelDaCv`, `apriParametri`, `type StatoCalc`, `type TabCalc` |
| views/LocIstat.tsx | `LocIstat` |
| views/Compravendite.tsx | `CvTrattative`, `CvScheda` |
| views/CvEditor.tsx | `CvEditor` |
| views/CvDocumento.tsx | `CvDocumento` |
| views/LocImporta.tsx | `LocImporta` |
| views/Calendario.tsx | `Calendario` |
| views/LocAdempimenti.tsx | `LocAdempimenti`, `RigaAdempimento`, `BadgeStato` |
| views/LocElenchi.tsx | `LocContratti`, `LocImmobili`, `LocAnagrafiche` |
| views/LocScheda.tsx | `SchedaContratto`, `SchedaImmobile`, `SchedaSoggetto` |
| views/LocForm.tsx | `LocForms`, `apriForm`, `type FormLoc`, `type KindForm`, `type KindLoc` |
| src/App.tsx | `default App`, `type Ctx`, `type View` |
