import { contextBridge, ipcRenderer } from 'electron';
import type { IpcRendererEvent } from 'electron';
import type { AppData, BackupAuto } from '../src/types';
contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (data: AppData) => ipcRenderer.invoke('data:save', data),
  saveSync: (data: AppData) => ipcRenderer.sendSync('data:saveSync', data),
  exportAttivita: (json: unknown) => ipcRenderer.invoke('scad:export', json),
  importAttivita: () => ipcRenderer.invoke('scad:import'),
  leggiTodo: (scegli: boolean) => ipcRenderer.invoke('todo:leggi', scegli),
  salvaJson: (nome: string, titolo: string, json: unknown) => ipcRenderer.invoke('json:save', nome, titolo, json),
  apriJson: (titolo: string) => ipcRenderer.invoke('json:open', titolo),
  salvaIcs: (nome: string, testo: string) => ipcRenderer.invoke('ics:save', nome, testo),
  salvaFile: (nome: string, titolo: string, dati: Uint8Array | string, filtro?: { name: string; extensions: string[] }) => ipcRenderer.invoke('file:save', nome, titolo, dati, filtro),
  apriFile: (p: string) => ipcRenderer.invoke('file:open-path', p),
  scegliPdf: () => ipcRenderer.invoke('pdf:scegli'),
  ocr: (img: Uint8Array) => ipcRenderer.invoke('ocr', img),
  testoWord: (dati: Uint8Array) => ipcRenderer.invoke('word:testo', dati),
  scegliCartella: () => ipcRenderer.invoke('cartella:scegli'),
  leggiFileCartella: (p: string) => ipcRenderer.invoke('cartella:leggi', p),
  salvaAllegati: (contrattoId: string, files: { nome: string; percorso?: string; dati?: Uint8Array }[]) => ipcRenderer.invoke('allegati:salva', contrattoId, files),
  apriAllegato: (file: string) => ipcRenderer.invoke('allegati:apri', file),
  eliminaAllegato: (file: string) => ipcRenderer.invoke('allegati:elimina', file),
  onApriAttivita: (cb: (id: string | null) => void) => {
    const h = (_e: IpcRendererEvent, id: string | null) => cb(id);
    ipcRenderer.on('apri-attivita', h);
    return () => ipcRenderer.removeListener('apri-attivita', h);
  },
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  exportCsv: () => ipcRenderer.invoke('export:csv'),
  ai: {
    stato: () => ipcRenderer.invoke('ai:stato'),
    chiave: (k: string | null) => ipcRenderer.invoke('ai:chiave', k),
    modello: (m: string) => ipcRenderer.invoke('ai:modello', m),
    nuova: () => ipcRenderer.invoke('ai:nuova'),
    interrompi: () => ipcRenderer.invoke('ai:interrompi'),
    invia: (testo: string, dati: AppData, today: string) => ipcRenderer.invoke('ai:invia', testo, dati, today),
    onEvento: (cb: (ev: unknown) => void) => {
      const h = (_e: IpcRendererEvent, ev: unknown) => cb(ev);
      ipcRenderer.on('ai:evento', h);
      return () => ipcRenderer.removeListener('ai:evento', h);
    },
  },
  aggiornamenti: {
    controlla: () => ipcRenderer.invoke('agg:controlla'),
    scarica: () => ipcRenderer.invoke('agg:scarica'),
    installa: () => ipcRenderer.invoke('agg:installa'),
    pagina: () => ipcRenderer.invoke('agg:pagina'),
    onProgresso: (cb: (pct: number) => void) => {
      const h = (_e: IpcRendererEvent, pct: number) => cb(pct);
      ipcRenderer.on('agg:progresso', h);
      return () => ipcRenderer.removeListener('agg:progresso', h);
    },
  },
  posta: {
    stato: () => ipcRenderer.invoke('posta:stato'),
    salva: (id: string, patch: Record<string, unknown>, password?: string | null) => ipcRenderer.invoke('posta:salva', id, patch, password),
    prova: (id: string) => ipcRenderer.invoke('posta:prova', id),
    cerca: (indirizzi: string[]) => ipcRenderer.invoke('posta:cerca', indirizzi),
    apri: (id: string, cartella: string, uid: number) => ipcRenderer.invoke('posta:apri', id, cartella, uid),
    allegato: (id: string, cartella: string, uid: number, idx: number, azione: 'apri' | 'salva') => ipcRenderer.invoke('posta:allegato', id, cartella, uid, idx, azione),
    gmail: (messageId: string) => ipcRenderer.invoke('posta:gmail', messageId),
  },
  backupAuto: {
    get: () => ipcRenderer.invoke('backupAuto:get'),
    set: (patch: Partial<BackupAuto>) => ipcRenderer.invoke('backupAuto:set', patch),
    cartella: () => ipcRenderer.invoke('backupAuto:cartella'),
    esegui: () => ipcRenderer.invoke('backupAuto:esegui'),
    apri: () => ipcRenderer.invoke('backupAuto:apri'),
  },
});
