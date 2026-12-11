import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (data) => ipcRenderer.invoke('data:save', data),
  saveSync: (data) => ipcRenderer.sendSync('data:saveSync', data),
  exportAttivita: (json) => ipcRenderer.invoke('scad:export', json),
  importAttivita: () => ipcRenderer.invoke('scad:import'),
  salvaJson: (nome, titolo, json) => ipcRenderer.invoke('json:save', nome, titolo, json),
  apriJson: (titolo) => ipcRenderer.invoke('json:open', titolo),
  salvaIcs: (nome, testo) => ipcRenderer.invoke('ics:save', nome, testo),
  salvaFile: (nome, titolo, dati, filtro) => ipcRenderer.invoke('file:save', nome, titolo, dati, filtro),
  apriFile: (p) => ipcRenderer.invoke('file:open-path', p),
  scegliPdf: () => ipcRenderer.invoke('pdf:scegli'),
  ocr: (img) => ipcRenderer.invoke('ocr', img),
  salvaAllegati: (contrattoId, files) => ipcRenderer.invoke('allegati:salva', contrattoId, files),
  apriAllegato: (file) => ipcRenderer.invoke('allegati:apri', file),
  eliminaAllegato: (file) => ipcRenderer.invoke('allegati:elimina', file),
  onApriAttivita: (cb) => {
    const h = (_e, id) => cb(id);
    ipcRenderer.on('apri-attivita', h);
    return () => ipcRenderer.removeListener('apri-attivita', h);
  },
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  exportBackup: () => ipcRenderer.invoke('backup:export'),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  exportCsv: () => ipcRenderer.invoke('export:csv'),
  ai: {
    stato: () => ipcRenderer.invoke('ai:stato'),
    chiave: (k) => ipcRenderer.invoke('ai:chiave', k),
    modello: (m) => ipcRenderer.invoke('ai:modello', m),
    nuova: () => ipcRenderer.invoke('ai:nuova'),
    interrompi: () => ipcRenderer.invoke('ai:interrompi'),
    invia: (testo, dati, today) => ipcRenderer.invoke('ai:invia', testo, dati, today),
    onEvento: (cb) => {
      const h = (_e, ev) => cb(ev);
      ipcRenderer.on('ai:evento', h);
      return () => ipcRenderer.removeListener('ai:evento', h);
    },
  },
  backupAuto: {
    get: () => ipcRenderer.invoke('backupAuto:get'),
    set: (patch) => ipcRenderer.invoke('backupAuto:set', patch),
    cartella: () => ipcRenderer.invoke('backupAuto:cartella'),
    esegui: () => ipcRenderer.invoke('backupAuto:esegui'),
    apri: () => ipcRenderer.invoke('backupAuto:apri'),
  },
});
