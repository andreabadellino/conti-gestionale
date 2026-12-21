// Contesto passato a tutte le viste (costruito in App.tsx).
import type { AdRef } from './locazioni';
import type { DocContratto } from './docx';
import type { AppData, Attivita, Compravendita } from './types';
import type { ModalState } from './views/Modal';
import type { ElencoStampa, TipoStampa } from './views/Stampa';
import type { StatoCalcolo } from './views/LocCalcolatrice';
import type { KindForm, KindLoc } from './views/LocForm';

export type View =
  | 'home' | 'dashboard' | 'pratiche' | 'dettaglio' | 'report' | 'impostazioni'
  | 'att-oggi' | 'att-prossimi' | 'att-riepilogo' | 'att-lista' | 'att-kanban' | 'prog-portafoglio' | 'prog-scheda'
  | 'calendario' | 'loc-adempimenti' | 'loc-contratti' | 'loc-immobili' | 'loc-anagrafiche' | 'loc-scheda'
  | 'calcolatrice' | 'loc-documento' | 'loc-importa' | 'loc-importa-cartella' | 'loc-istat' | 'loc-incassi' | 'loc-report' | 'assistente'
  | 'cv-trattative' | 'cv-scheda' | 'cv-documento' | 'cv-immobili' | 'cv-scadenze' | 'immobili' | 'rubrica';

export interface MutateOpts {
  /** Messaggio mostrato dopo il salvataggio. */
  toast?: string;
  /** Salvataggio ritardato (digitazione nei campi). */
  differito?: boolean;
}

export interface Ctx {
  data: AppData;
  today: string;
  /** Sostituisce l'archivio e lo salva subito. */
  commit: (d: AppData, toast?: string) => void;
  mutate: (fn: (d: AppData) => AppData, opts?: MutateOpts) => void;
  toast: (msg: string) => void;
  openModal: (m: ModalState | null) => void;
  openPratica: (id: string) => void;
  /** Anno della panoramica Pagamenti. */
  anno: number;
  setAnno: (a: number) => void;
  apriAttivita: (id: string) => void;
  nuovaAttivita: (extra?: Partial<Attivita>) => void;
  /** Apre l'inserimento rapido (tasto Q), con eventuali valori di partenza. */
  aggiuntaRapida: (base?: Partial<Attivita>) => void;
  /** Attività aperta nel pannello laterale. */
  attSel: string | null;
  /** Apre la scheda di una persona della rubrica (chiave dell'indice). */
  apriPersona: (chiave: string) => void;
  /** Mostra l'avviso di una nuova versione del programma. */
  mostraAggiornamento: (a: import('./api').Aggiornamento) => void;
  /** Apre la ricerca globale (Ctrl+K). */
  cerca: () => void;
  vaiA: (v: View) => void;
  /** Elenco da cui è stata aperta la scheda dell'immobile (Immobili, Locazioni o Compravendite). */
  listaImmobili: View;
  /** Stampa un elenco o un prospetto già preparato. */
  stampaElenco: (e: ElencoStampa) => void;
  progetti: {
    apri: (id: string) => void;
    nuovo: () => void;
    modifica: (id: string) => void;
    elimina: (id: string) => void;
    /** Senza tipo apre la scelta del report. */
    stampa: (tipo: TipoStampa | null, id?: string) => void;
  };
  cv: {
    apri: (id: string) => void;
    nuova: (extra?: Partial<Compravendita>) => void;
    modifica: (id: string) => void;
    salva: (c: Compravendita, toast?: string) => void;
    aggiorna: (id: string, fn: (c: Compravendita) => Compravendita, opts?: MutateOpts) => void;
    /** Cambia fase; alla fase delle provvigioni propone di aggiungerle nella pratica. */
    fase: (id: string, key: string) => void;
    elimina: (id: string) => void;
    documento: (id: string, modelloId?: string) => void;
    esempi: () => void;
    /** Calcolatrice: imposte d'acquisto precompilate dalla trattativa. */
    costi: (id: string) => void;
    /** Calcolatrice: imposte e ravvedimento del compromesso. */
    compromesso: (id: string) => void;
  };
  loc: {
    /** `da`: elenco degli immobili da cui si apre la scheda (per tornarci). */
    apri: (kind: KindLoc, id: string, da?: View) => void;
    nuovo: (kind: KindForm, extra?: Record<string, unknown>) => void;
    modifica: (kind: KindForm, id: string, contrattoId?: string) => void;
    elimina: (kind: KindLoc, id: string) => void;
    /** Senza modo apre la scelta Situazione / Storico. */
    stampa: (kind: KindLoc, id: string, modo?: 'situazione' | 'storico') => void;
    cicla: (contrattoId: string, adempimentoId: string) => void;
    cessa: (contrattoId: string) => void;
    ics: (refs: AdRef[]) => void;
    /** Calcolatrice imposte, eventualmente precompilata da un immobile/contratto. */
    calcola: (immobileId?: string, contrattoId?: string) => void;
    /** Calcolatrice: ravvedimento di un adempimento scaduto. */
    ravvedimento: (contrattoId: string, adempimentoId: string) => void;
    stampaCalcolo: (c: StatoCalcolo) => void;
    /** Stampa unione: genera il documento del contratto. */
    documento: (contrattoId: string) => void;
    importa: () => void;
    /** Importazione in massa dei contratti da una cartella. */
    importaCartella: () => void;
    stampaDocumento: (d: DocContratto) => void;
    esempi: () => void;
  };
}
