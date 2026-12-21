// Accesso ai dati e alle funzioni del computer: in Electron passa da `window.api` (preload),
// nell'anteprima del browser usa localStorage e i download.
import { normalizzaCompravendite, normalizzaCvCfg } from './compravendite';
import { normalizzaLoc, normalizzaLocCfg } from './locazioni';
import { normalizzaContattiRubrica, normalizzaRubricaCfg } from './contatti';
import { PREF_DEFAULT, defConfig, normalizzaReport } from './logic';
import { normalizzaProgCfg } from './progetti';
import { normalizzaAttivita, normalizzaScad } from './scad';
import { normalizzaParametri } from './calcoli/parametri';
import type { AppData, BackupAuto, LoadResult } from './types';
import type { Casella, EsitoRicerca, MessaggioAperto } from './posta';

/** Chiave dell'archivio nell'anteprima del browser. */
const STORAGE_KEY = 'conti-pagamenti-dev';

/** Nuova versione pubblicata. */
export interface Aggiornamento {
  versione: string;
  note: string;
  data: string;
  pagina: string;
  file: { nome: string; url: string; dimensione: number; sha256: string };
}
export interface EsitoControllo { versione: string; nuovo: Aggiornamento | null; errore?: string }

/** Esito di una scelta di file JSON: annullata (null), file non valido o contenuto letto. */
export type EsitoJson = null | { error: string } | { json: unknown };
/** PDF scelto dall'utente. */
export interface PdfScelto { nome: string; percorso: string; dati: Uint8Array }
/** File di una cartella scelta per l'importazione in massa (`rel` con «/» come separatore). */
export interface FileCartella { percorso: string; rel: string; nome: string; dimensione: number }
/** Cartella scelta con i suoi file (anche nelle sottocartelle). */
export interface CartellaScelta { radice: string; nome: string; files: FileCartella[] }
/** File da copiare tra gli allegati: dal percorso sul disco oppure dai dati. */
export interface FileAllegato { nome: string; percorso?: string; dati?: Uint8Array }
/** Allegato salvato nella cartella dati (percorso relativo). */
export interface AllegatoSalvato { nome: string; file: string }
/** Filtro della finestra di salvataggio. */
export interface FiltroFile { name: string; extensions: string[] }

/** Stato del backup automatico come lo restituisce il processo principale. */
export interface StatoBackupAuto extends BackupAuto {
  /** Ultimo errore del backup (null = nessuno). */
  errore: string | null;
  /** La cartella scelta esiste ed è raggiungibile. */
  esiste: boolean;
}

/** Stato dell'assistente AI. */
export interface StatoAi {
  chiave: boolean;
  modello: string;
  modelli: { id: string; nome: string }[];
  cifratura: boolean;
  inCorso: boolean;
}
/** Proposta di modifica dell'assistente, da confermare. */
export interface PropostaAi { id: string; tipo: string; dati: Record<string, unknown> }
/** Eventi inviati dall'assistente durante una risposta. */
export type EventoAi =
  | { tipo: 'testo'; testo: string }
  | { tipo: 'strumento'; nome: string }
  | { tipo: 'proposta'; proposta: PropostaAi }
  | { tipo: 'errore'; messaggio: string }
  | { tipo: 'fine'; token?: unknown };

/** Caselle di posta di questo computer (la password non esce mai dal processo principale). */
export interface StatoPosta { caselle: (Casella & { password: boolean })[]; cifratura: boolean }

export interface Api {
  load: () => Promise<LoadResult>;
  save: (data: AppData) => Promise<boolean>;
  saveSync: (data: AppData) => boolean;
  openDataFolder: () => Promise<string>;
  /** Percorso del backup salvato, null se annullato. */
  exportBackup: () => Promise<string | null>;
  importBackup: () => Promise<null | { error: string } | LoadResult>;
  exportCsv: () => Promise<string | null>;
  exportAttivita: (json: unknown) => Promise<string | null>;
  importAttivita: () => Promise<EsitoJson>;
  /** Legge i dati della To-do Conti (Documenti\\TO-DO CONTI\\dati.json, oppure un file scelto). */
  leggiTodo: (scegli: boolean) => Promise<EsitoJson>;
  salvaJson: (nome: string, titolo: string, json: unknown) => Promise<string | null>;
  apriJson: (titolo: string) => Promise<EsitoJson>;
  salvaFile: (nome: string, titolo: string, dati: Uint8Array | string, filtro?: FiltroFile) => Promise<string | null>;
  /** Apre un file con l'applicazione predefinita; restituisce un messaggio d'errore ('' = riuscito). */
  apriFile: (percorso: string) => Promise<string>;
  scegliPdf: () => Promise<PdfScelto[]>;
  ocr: (img: Uint8Array) => Promise<{ testo: string; confidenza: number }>;
  /** Testo di un documento Word (.docx o .doc). */
  testoWord: (dati: Uint8Array) => Promise<string>;
  /** Sceglie una cartella e ne elenca i file (null se annullato). */
  scegliCartella: () => Promise<CartellaScelta | null>;
  /** Contenuto di un file della cartella scelta. */
  leggiFileCartella: (percorso: string) => Promise<Uint8Array>;
  salvaAllegati: (contrattoId: string, files: FileAllegato[]) => Promise<AllegatoSalvato[]>;
  apriAllegato: (file: string) => Promise<string>;
  eliminaAllegato: (file: string) => Promise<boolean>;
  salvaIcs: (nome: string, testo: string) => Promise<string | null>;
  /** Apertura di un'attività dalla notifica di sistema; restituisce la funzione per smettere di ascoltare. Solo desktop. */
  onApriAttivita?: (cb: (id: string | null) => void) => () => void;
  /** Assistente AI (solo desktop). */
  ai?: {
    stato: () => Promise<StatoAi>;
    chiave: (k: string | null) => Promise<StatoAi | { errore: string }>;
    modello: (m: string) => Promise<StatoAi>;
    nuova: () => Promise<boolean>;
    interrompi: () => Promise<boolean>;
    invia: (testo: string, dati: AppData, today: string) => Promise<boolean>;
    onEvento: (cb: (ev: EventoAi) => void) => () => void;
  };
  /** Backup automatico in una cartella (solo desktop). */
  /** Aggiornamenti del programma (solo nel programma installato). */
  aggiornamenti?: {
    controlla: () => Promise<EsitoControllo>;
    scarica: () => Promise<{ ok: true } | { errore: string }>;
    installa: () => Promise<boolean>;
    pagina: () => Promise<unknown>;
    onProgresso: (cb: (pct: number) => void) => () => void;
  };
  /** Posta in sola lettura (solo desktop). */
  posta?: {
    stato: () => Promise<StatoPosta>;
    salva: (id: string, patch: Partial<Casella>, password?: string | null) => Promise<StatoPosta | { errore: string }>;
    /** '' se il collegamento riesce, altrimenti il motivo. */
    prova: (id: string) => Promise<string>;
    cerca: (indirizzi: string[]) => Promise<EsitoRicerca>;
    apri: (id: string, cartella: string, uid: number) => Promise<MessaggioAperto | { errore: string }>;
    allegato: (id: string, cartella: string, uid: number, idx: number, azione: 'apri' | 'salva') => Promise<{ errore: string; percorso?: string | null }>;
    gmail: (messageId: string) => Promise<unknown>;
  };
  backupAuto?: {
    get: () => Promise<StatoBackupAuto>;
    set: (patch: Partial<BackupAuto>) => Promise<StatoBackupAuto>;
    cartella: () => Promise<string | null>;
    esegui: () => Promise<StatoBackupAuto>;
    apri: () => Promise<string>;
  };
}

declare global {
  interface Window { api?: Api }
}

/** Unisce i dati salvati (anche parziali o di versioni precedenti) con i valori predefiniti. */
export function normalizzaDati(d: Partial<AppData>): AppData {
  return {
    cv: normalizzaCompravendite(d.cv),
    cvCfg: normalizzaCvCfg(d.cvCfg),
    pratiche: d.pratiche || [],
    progetti: d.progetti || [],
    config: { ...defConfig(), ...(d.config || {}) },
    preferenze: { ...PREF_DEFAULT, ...(d.preferenze || {}), report: normalizzaReport(d.preferenze?.report) },
    attivita: (d.attivita || []).map(a => normalizzaAttivita(a as Parameters<typeof normalizzaAttivita>[0])),
    scad: normalizzaScad(d.scad),
    progCfg: normalizzaProgCfg(d.progCfg),
    loc: normalizzaLoc(d.loc),
    locCfg: normalizzaLocCfg(d.locCfg),
    fisco: normalizzaParametri(d.fisco),
    contatti: normalizzaContattiRubrica(d.contatti),
    rubricaCfg: normalizzaRubricaCfg(d.rubricaCfg),
  };
}

/** Scarica un file nel browser. */
function scarica(nome: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
}

/** Anteprima nel browser: archivio in localStorage, salvataggi come download. */
const browserApi: Api = {
  async load() {
    let d: Partial<AppData> | null = null;
    try {
      d = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch { /* ignora */ }
    return { ...normalizzaDati(d || {}), dbPath: 'localStorage (anteprima browser)' };
  },
  async save(d) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch { /* ignora */ }
    return true;
  },
  saveSync(d) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch { /* ignora */ }
    return true;
  },
  async openDataFolder() {
    return '';
  },
  async exportBackup() {
    return null;
  },
  async importBackup() {
    return null;
  },
  async exportCsv() {
    return null;
  },
  async exportAttivita() {
    return null;
  },
  async importAttivita() {
    return null;
  },
  async leggiTodo() {
    return null;
  },
  async salvaJson(nome, _titolo, json) {
    scarica(nome, new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' }));
    return nome;
  },
  async apriJson() {
    return null;
  },
  async salvaFile(nome, _titolo, dati) {
    scarica(nome, new Blob([dati as BlobPart]));
    return nome;
  },
  async apriFile() {
    return '';
  },
  async scegliPdf() {
    return [];
  },
  async ocr() {
    return { testo: '', confidenza: 0 };
  },
  async testoWord() {
    return '';
  },
  async scegliCartella() {
    return null;
  },
  async leggiFileCartella() {
    return new Uint8Array();
  },
  async salvaAllegati() {
    return [];
  },
  async apriAllegato() {
    return '';
  },
  async eliminaAllegato() {
    return true;
  },
  async salvaIcs(nome, testo) {
    scarica(nome, new Blob([testo], { type: 'text/calendar' }));
    return nome;
  },
};

/** Vero nell'app desktop (Electron). */
export const isDesktop = typeof window !== 'undefined' && !!window.api;
export const api: Api = (typeof window !== 'undefined' && window.api) || browserApi;
