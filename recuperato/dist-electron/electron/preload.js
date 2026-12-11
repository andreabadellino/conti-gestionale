"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('api', {
    load: () => electron_1.ipcRenderer.invoke('data:load'),
    save: (data) => electron_1.ipcRenderer.invoke('data:save', data),
    saveSync: (data) => electron_1.ipcRenderer.sendSync('data:saveSync', data),
    exportAttivita: (json) => electron_1.ipcRenderer.invoke('scad:export', json),
    importAttivita: () => electron_1.ipcRenderer.invoke('scad:import'),
    salvaJson: (nome, titolo, json) => electron_1.ipcRenderer.invoke('json:save', nome, titolo, json),
    apriJson: (titolo) => electron_1.ipcRenderer.invoke('json:open', titolo),
    salvaIcs: (nome, testo) => electron_1.ipcRenderer.invoke('ics:save', nome, testo),
    salvaFile: (nome, titolo, dati, filtro) => electron_1.ipcRenderer.invoke('file:save', nome, titolo, dati, filtro),
    apriFile: (p) => electron_1.ipcRenderer.invoke('file:open-path', p),
    scegliPdf: () => electron_1.ipcRenderer.invoke('pdf:scegli'),
    ocr: (img) => electron_1.ipcRenderer.invoke('ocr', img),
    salvaAllegati: (contrattoId, files) => electron_1.ipcRenderer.invoke('allegati:salva', contrattoId, files),
    apriAllegato: (file) => electron_1.ipcRenderer.invoke('allegati:apri', file),
    eliminaAllegato: (file) => electron_1.ipcRenderer.invoke('allegati:elimina', file),
    onApriAttivita: (cb) => {
        const h = (_e, id) => cb(id);
        electron_1.ipcRenderer.on('apri-attivita', h);
        return () => electron_1.ipcRenderer.removeListener('apri-attivita', h);
    },
    openDataFolder: () => electron_1.ipcRenderer.invoke('data:openFolder'),
    exportBackup: () => electron_1.ipcRenderer.invoke('backup:export'),
    importBackup: () => electron_1.ipcRenderer.invoke('backup:import'),
    exportCsv: () => electron_1.ipcRenderer.invoke('export:csv'),
    ai: {
        stato: () => electron_1.ipcRenderer.invoke('ai:stato'),
        chiave: (k) => electron_1.ipcRenderer.invoke('ai:chiave', k),
        modello: (m) => electron_1.ipcRenderer.invoke('ai:modello', m),
        nuova: () => electron_1.ipcRenderer.invoke('ai:nuova'),
        interrompi: () => electron_1.ipcRenderer.invoke('ai:interrompi'),
        invia: (testo, dati, today) => electron_1.ipcRenderer.invoke('ai:invia', testo, dati, today),
        onEvento: (cb) => {
            const h = (_e, ev) => cb(ev);
            electron_1.ipcRenderer.on('ai:evento', h);
            return () => electron_1.ipcRenderer.removeListener('ai:evento', h);
        },
    },
    backupAuto: {
        get: () => electron_1.ipcRenderer.invoke('backupAuto:get'),
        set: (patch) => electron_1.ipcRenderer.invoke('backupAuto:set', patch),
        cartella: () => electron_1.ipcRenderer.invoke('backupAuto:cartella'),
        esegui: () => electron_1.ipcRenderer.invoke('backupAuto:esegui'),
        apri: () => electron_1.ipcRenderer.invoke('backupAuto:apri'),
    },
});
