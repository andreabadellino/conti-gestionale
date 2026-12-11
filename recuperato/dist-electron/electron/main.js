"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_path_1 = __importDefault(require("node:path"));
const node_fs_1 = __importDefault(require("node:fs"));
const electron_1 = require("electron");
const store_1 = require("./store");
const logic_1 = require("../src/logic");
const scad_1 = require("../src/scad");
const tesseract_js_1 = require("tesseract.js");
const locazioni_1 = require("../src/locazioni");
const compravendite_1 = require("../src/compravendite");
const backupAuto_1 = require("./backupAuto");
const assistente_1 = require("./assistente");
const TITLE = 'CONTI Gestionale';
const NOME = 'CONTI Gestionale';
// %APPDATA%\ContiPagamenti\conti-pagamenti.db
const DATA_DIR = node_path_1.default.join(electron_1.app.getPath('appData'), 'ContiPagamenti');
const store = new store_1.Store(node_path_1.default.join(DATA_DIR, 'conti-pagamenti.db'));
// Il nome del programma è cambiato (CONTI Gestionale): la cartella interna di Electron resta la stessa
electron_1.app.setPath('userData', node_path_1.default.join(electron_1.app.getPath('appData'), 'Conti Pagamenti'));
const ICON = node_path_1.default.join(__dirname, '../../build/icon.png');
// Avviato da Windows all'accesso: resta nell'area di notifica senza aprire la finestra
const AVVIO_NASCOSTO = process.argv.includes('--nascosto');
let win = null;
let tray = null;
let uscita = false; // true quando l'utente chiede davvero di chiudere il programma
let avvisoTrayMostrato = false;
if (!electron_1.app.requestSingleInstanceLock())
    electron_1.app.quit();
electron_1.app.on('second-instance', () => mostraFinestra());
function mostraFinestra() {
    if (!win)
        return createWindow(true);
    if (win.isMinimized())
        win.restore();
    win.show();
    win.focus();
}
electron_1.app.setAppUserModelId('it.contiimmobiliare.pagamenti');
// Interfaccia in italiano anche per i controlli nativi (calendario, menu contestuali).
electron_1.app.commandLine.appendSwitch('lang', 'it-IT');
function createWindow(mostra = true) {
    win = new electron_1.BrowserWindow({
        width: 1320,
        height: 860,
        minWidth: 1100,
        minHeight: 700,
        title: TITLE,
        backgroundColor: '#F6F1E7',
        show: false,
        icon: ICON,
        webPreferences: {
            preload: node_path_1.default.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            spellcheck: false,
        },
    });
    // all'avvio la finestra si apre a tutto schermo
    win.once('ready-to-show', () => { if (mostra) {
        win?.maximize();
        win?.show();
    } });
    // Con l'esecuzione in background la chiusura della finestra la nasconde soltanto
    win.on('close', e => {
        if (uscita || !inBackground())
            return;
        e.preventDefault();
        win?.hide();
        if (!avvisoTrayMostrato && electron_1.Notification.isSupported()) {
            avvisoTrayMostrato = true;
            new electron_1.Notification({ title: `${NOME} è ancora attivo`, body: 'Resta nell\'area di notifica per avvisare delle scadenze. Per chiuderlo: clic destro sull\'icona → Esci.', icon: ICON }).show();
        }
    });
    win.on('closed', () => { win = null; });
    win.on('page-title-updated', e => e.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    const dev = process.env.VITE_DEV_SERVER_URL;
    if (dev)
        win.loadURL(dev);
    else
        win.loadFile(node_path_1.default.join(__dirname, '../../dist/index.html'));
}
const stamp = () => (0, logic_1.todayISO)().replace(/-/g, '');
// ---------- Esecuzione in background, avvio automatico e notifiche ----------
const inBackground = () => {
    try {
        return store.read().scad.avvioAutomatico;
    }
    catch {
        return false;
    }
};
function applicaImpostazioni(data) {
    const bg = data.scad.avvioAutomatico;
    if (process.platform === 'win32' && electron_1.app.isPackaged) {
        electron_1.app.setLoginItemSettings({ openAtLogin: bg, args: ['--nascosto'] });
    }
    if (bg && !tray)
        creaTray();
    if (!bg && tray) {
        tray.destroy();
        tray = null;
    }
}
function creaTray() {
    try {
        tray = new electron_1.Tray(electron_1.nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
        tray.setToolTip(NOME);
        tray.setContextMenu(electron_1.Menu.buildFromTemplate([
            { label: `Apri ${NOME}`, click: () => mostraFinestra() },
            { type: 'separator' },
            { label: 'Esci', click: () => { uscita = true; electron_1.app.quit(); } },
        ]));
        tray.on('click', () => mostraFinestra());
    }
    catch {
        tray = null;
    }
}
/** Notifiche già inviate oggi, per non ripeterle (file accanto all'archivio). */
const NOTIF_FILE = node_path_1.default.join(DATA_DIR, 'notifiche-inviate.json');
function inviate(today) {
    try {
        const j = JSON.parse(node_fs_1.default.readFileSync(NOTIF_FILE, 'utf8'));
        if (j.data === today && Array.isArray(j.inviate))
            return new Set(j.inviate);
    }
    catch { /* nessuna */ }
    return new Set();
}
// ---- Riconoscimento del testo (OCR) offline, lingua italiana: il motore resta attivo per qualche minuto
let ocrW = null;
let ocrT;
function workerOcr() {
    clearTimeout(ocrT);
    if (!ocrW) {
        // in Electron tesseract.js tratta langPath come un indirizzo web: i dati della lingua si leggono dalla "cache"
        // locale, una cartella con ita.traineddata (il contenuto compresso .gz viene riconosciuto e decompresso)
        const dir = node_path_1.default.join(electron_1.app.getPath('userData'), 'tessdata');
        const dest = node_path_1.default.join(dir, 'ita.traineddata');
        const src = electron_1.app.isPackaged ? node_path_1.default.join(process.resourcesPath, 'tessdata', 'ita.traineddata.gz') : node_path_1.default.join(electron_1.app.getAppPath(), 'node_modules', '@tesseract.js-data', 'ita', '4.0.0', 'ita.traineddata.gz');
        if (!node_fs_1.default.existsSync(dest) || node_fs_1.default.statSync(dest).size !== node_fs_1.default.statSync(src).size) {
            node_fs_1.default.mkdirSync(dir, { recursive: true });
            node_fs_1.default.copyFileSync(src, dest);
        }
        ocrW = (0, tesseract_js_1.createWorker)('ita', 1, { cachePath: dir, cacheMethod: 'readOnly' });
        ocrW.catch(() => { ocrW = null; });
    }
    return ocrW;
}
function rilasciaOcr() {
    clearTimeout(ocrT);
    ocrT = setTimeout(() => { const w = ocrW; ocrW = null; w?.then(x => x.terminate()).catch(() => { }); }, 3 * 60_000);
}
function controllaNotifiche() {
    let data;
    try {
        data = store.read();
    }
    catch {
        return;
    }
    if (!electron_1.Notification.isSupported())
        return;
    const today = (0, logic_1.todayISO)();
    const sent = inviate(today);
    const nuove = [
        ...(data.scad.notifiche ? (0, scad_1.daNotificare)(data.attivita, today).map(n => ({ ...n, apri: n.id })) : []),
        // adempimenti delle locazioni: al clic si apre il contratto
        ...(data.locCfg?.notifiche ? (0, locazioni_1.daNotificareLoc)(data.loc, data.locCfg, today).map(n => ({ ...n, apri: 'ct:' + n.contrattoId })) : []),
        ...(data.cvCfg?.notifiche ? (0, compravendite_1.daNotificareCv)(data.cv || [], data.cvCfg, today).map(n => ({ ...n, apri: 'cv:' + n.compravenditaId })) : []),
        ...(data.locCfg?.notifiche ? (0, locazioni_1.daNotificareIstat)(data.loc, data.locCfg, today, !!data.fisco?.istatNegativo).map(n => ({ ...n, apri: 'istat' })) : []),
    ].filter(n => !sent.has(n.id));
    if (!nuove.length)
        return;
    const apri = (id) => () => {
        mostraFinestra();
        const invia = () => win?.webContents.send('apri-attivita', id ?? null);
        if (win?.webContents.isLoading())
            win.webContents.once('did-finish-load', invia);
        else
            invia();
    };
    if (nuove.length > 3) {
        const n = new electron_1.Notification({ title: `${nuove.length} scadenze richiedono attenzione`, body: nuove.slice(0, 3).map(x => '• ' + x.testo).join('\n') + '\n…', icon: ICON });
        n.on('click', apri());
        n.show();
    }
    else {
        nuove.forEach(x => {
            const n = new electron_1.Notification({ title: x.titolo, body: x.testo, icon: ICON });
            n.on('click', apri(x.apri));
            n.show();
        });
    }
    nuove.forEach(x => sent.add(x.id));
    try {
        node_fs_1.default.writeFileSync(NOTIF_FILE, JSON.stringify({ data: today, inviate: [...sent] }));
    }
    catch { /* ignora */ }
}
// ---- Backup automatico in una cartella scelta (impostazione del computer, non inclusa nei backup)
const BACKUP_AUTO_FILE = node_path_1.default.join(DATA_DIR, 'backup-automatico.json');
// impostazioni dell'assistente AI (chiave cifrata): del computer, non incluse nei backup
const assistente = new assistente_1.Assistente(node_path_1.default.join(DATA_DIR, 'assistente-ai.json'));
function leggiBackupAuto() {
    try {
        return (0, backupAuto_1.normalizzaBackupAuto)(JSON.parse(node_fs_1.default.readFileSync(BACKUP_AUTO_FILE, 'utf8')));
    }
    catch {
        return (0, backupAuto_1.normalizzaBackupAuto)(null);
    }
}
function scriviBackupAuto(c) {
    try {
        node_fs_1.default.writeFileSync(BACKUP_AUTO_FILE, JSON.stringify(c, null, 2));
    }
    catch { /* ignora */ }
}
/** Esegue il backup se è il momento (o subito con `forza`); un nuovo errore viene segnalato con una notifica. */
function backupAutomatico(forza = false) {
    const c = leggiBackupAuto();
    if (!forza && !(0, backupAuto_1.backupDovuto)(c, new Date()))
        return c;
    if (!c.cartella)
        return c;
    const r = (0, backupAuto_1.eseguiBackup)(c, dest => store.exportTo(dest));
    scriviBackupAuto(r);
    if (r.errore && r.errore !== c.errore && electron_1.Notification.isSupported()) {
        const n = new electron_1.Notification({ title: 'Backup automatico non riuscito', body: r.errore, icon: ICON });
        n.on('click', () => mostraFinestra());
        n.show();
    }
    return r;
}
function csv(data) {
    const today = (0, logic_1.todayISO)();
    const q = (v) => {
        const s = String(v);
        return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const F = data.preferenze.usaFatture;
    const head = ['Rif.', 'Tipo', 'Immobile', 'Agente', 'Ruolo', 'Parte', 'Voce', 'Descrizione', 'Importo', 'di cui utile', 'di cui rimborso', 'Scadenza', 'Stato',
        ...(F ? ['N. fattura', 'Data fattura', 'Data incasso'] : ['Data pagamento']), 'Modalità'];
    const lines = [head.join(';')];
    [...data.pratiche].sort((a, b) => (a.rif < b.rif ? -1 : 1)).forEach(p => p.parti.forEach(pt => pt.rate.forEach(r => {
        const st = (0, logic_1.statoVoce)(r, today, F);
        lines.push([
            p.rif, p.tipo, p.immobile, (0, logic_1.agenteVoce)(p, r), pt.ruolo, pt.nome, r.voce, r.descr,
            ...[r.importo, (0, logic_1.utileVoce)(r), (0, logic_1.rimborsoVoce)(r)].map(n => n.toFixed(2).replace('.', ',')), (0, logic_1.fmtD)(r.scadenza),
            st === 'ritardo' ? (0, logic_1.pill)(st, F).label + ' (scaduta)' : (0, logic_1.pill)(st, F).label,
            ...(F ? [r.fattura?.n ?? '', r.fattura ? (0, logic_1.fmtD)(r.fattura.data) : ''] : []),
            r.incasso ? (0, logic_1.fmtD)(r.incasso) : '',
            r.incasso ? r.modalita || '' : '',
        ].map(q).join(';'));
    })));
    return '﻿' + lines.join('\r\n') + '\r\n';
}
function registerIpc() {
    electron_1.ipcMain.handle('data:load', () => ({ ...store.read(), dbPath: store.file }));
    electron_1.ipcMain.handle('data:save', (_e, data) => {
        store.write(data);
        applicaImpostazioni(data);
        return true;
    });
    // Salvataggio sincrono usato alla chiusura della finestra (modifiche ancora in attesa)
    electron_1.ipcMain.on('data:saveSync', (e, data) => {
        try {
            store.write(data);
            e.returnValue = true;
        }
        catch {
            e.returnValue = false;
        }
    });
    electron_1.ipcMain.handle('scad:export', async (_e, json) => {
        const r = await electron_1.dialog.showSaveDialog(win, {
            title: 'Esporta attività',
            defaultPath: node_path_1.default.join(electron_1.app.getPath('documents'), `scadenziario-${(0, logic_1.todayISO)()}.json`),
            filters: [{ name: 'JSON', extensions: ['json'] }],
        });
        if (r.canceled || !r.filePath)
            return null;
        node_fs_1.default.writeFileSync(r.filePath, JSON.stringify(json, null, 2), 'utf8');
        return r.filePath;
    });
    // File JSON generici (backup dei progetti)
    electron_1.ipcMain.handle('json:save', async (_e, nome, titolo, json) => {
        const r = await electron_1.dialog.showSaveDialog(win, {
            title: titolo,
            defaultPath: node_path_1.default.join(electron_1.app.getPath('documents'), nome),
            filters: [{ name: 'JSON', extensions: ['json'] }],
        });
        if (r.canceled || !r.filePath)
            return null;
        node_fs_1.default.writeFileSync(r.filePath, JSON.stringify(json, null, 2), 'utf8');
        return r.filePath;
    });
    electron_1.ipcMain.handle('ics:save', async (_e, nome, testo) => {
        const r = await electron_1.dialog.showSaveDialog(win, {
            title: 'Esporta promemoria per il calendario',
            defaultPath: node_path_1.default.join(electron_1.app.getPath('documents'), nome),
            filters: [{ name: 'Calendario (iCalendar)', extensions: ['ics'] }],
        });
        if (r.canceled || !r.filePath)
            return null;
        node_fs_1.default.writeFileSync(r.filePath, testo, 'utf8');
        return r.filePath;
    });
    electron_1.ipcMain.handle('file:save', async (_e, nome, titolo, dati, filtro) => {
        const r = await electron_1.dialog.showSaveDialog(win, { title: titolo, defaultPath: node_path_1.default.join(electron_1.app.getPath('documents'), nome), filters: [filtro] });
        if (r.canceled || !r.filePath)
            return null;
        node_fs_1.default.writeFileSync(r.filePath, Buffer.from(dati));
        return r.filePath;
    });
    electron_1.ipcMain.handle('file:open-path', async (_e, p) => electron_1.shell.openPath(p));
    // ---- Importazione contratti: lettura file, riconoscimento del testo (OCR) e documenti allegati
    electron_1.ipcMain.handle('pdf:scegli', async () => {
        const r = await electron_1.dialog.showOpenDialog(win, {
            title: 'Scegli contratto, ricevuta di registrazione o proroga', properties: ['openFile', 'multiSelections'],
            filters: [{ name: 'PDF o immagini', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'tif', 'tiff'] }],
        });
        if (r.canceled)
            return [];
        return r.filePaths.map(p => ({ nome: node_path_1.default.basename(p), percorso: p, dati: new Uint8Array(node_fs_1.default.readFileSync(p)) }));
    });
    electron_1.ipcMain.handle('ocr', async (_e, img) => {
        const w = await workerOcr();
        const { data } = await w.recognize(Buffer.from(img));
        rilasciaOcr();
        return { testo: data.text, confidenza: Math.round(data.confidence) };
    });
    const DOC_DIR = node_path_1.default.join(store.dir, 'documenti');
    electron_1.ipcMain.handle('allegati:salva', (_e, contrattoId, files) => {
        const dir = node_path_1.default.join(DOC_DIR, contrattoId.replace(/[^\w-]/g, ''));
        node_fs_1.default.mkdirSync(dir, { recursive: true });
        return files.map(f => {
            const base = f.nome.replace(/[\\/:*?"<>|]/g, '_');
            let nome = base, i = 1;
            while (node_fs_1.default.existsSync(node_path_1.default.join(dir, nome)))
                nome = base.replace(/(\.[^.]*)?$/, m => ` (${i++})${m}`);
            if (f.percorso)
                node_fs_1.default.copyFileSync(f.percorso, node_path_1.default.join(dir, nome));
            else
                node_fs_1.default.writeFileSync(node_path_1.default.join(dir, nome), Buffer.from(f.dati));
            return { nome, file: node_path_1.default.relative(DOC_DIR, node_path_1.default.join(dir, nome)) };
        });
    });
    const dentro = (rel) => { const p = node_path_1.default.resolve(DOC_DIR, rel); return p.startsWith(DOC_DIR + node_path_1.default.sep) ? p : null; };
    electron_1.ipcMain.handle('allegati:apri', (_e, rel) => { const p = dentro(rel); return p ? electron_1.shell.openPath(p) : 'percorso non valido'; });
    electron_1.ipcMain.handle('allegati:elimina', (_e, rel) => { const p = dentro(rel); if (p && node_fs_1.default.existsSync(p))
        node_fs_1.default.unlinkSync(p); return true; });
    electron_1.ipcMain.handle('json:open', async (_e, titolo) => {
        const r = await electron_1.dialog.showOpenDialog(win, { title: titolo, properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
        if (r.canceled || !r.filePaths[0])
            return null;
        try {
            return { json: JSON.parse(node_fs_1.default.readFileSync(r.filePaths[0], 'utf8')) };
        }
        catch {
            return { error: 'Il file selezionato non è valido.' };
        }
    });
    electron_1.ipcMain.handle('scad:import', async () => {
        const r = await electron_1.dialog.showOpenDialog(win, {
            title: 'Importa attività',
            properties: ['openFile'],
            filters: [{ name: 'JSON', extensions: ['json'] }],
        });
        if (r.canceled || !r.filePaths[0])
            return null;
        try {
            return { json: JSON.parse(node_fs_1.default.readFileSync(r.filePaths[0], 'utf8')) };
        }
        catch {
            return { error: 'Il file selezionato non è valido.' };
        }
    });
    electron_1.ipcMain.handle('data:openFolder', () => electron_1.shell.openPath(store.dir));
    electron_1.ipcMain.handle('backup:export', async () => {
        const r = await electron_1.dialog.showSaveDialog(win, {
            title: 'Esporta backup',
            defaultPath: node_path_1.default.join(electron_1.app.getPath('documents'), `Backup CONTI Gestionale ${stamp()}.db`),
            filters: [{ name: 'Archivio CONTI Gestionale', extensions: ['db'] }],
        });
        if (r.canceled || !r.filePath)
            return null;
        store.exportTo(r.filePath);
        return r.filePath;
    });
    electron_1.ipcMain.handle('backup:import', async () => {
        const r = await electron_1.dialog.showOpenDialog(win, {
            title: 'Ripristina da backup',
            properties: ['openFile'],
            filters: [{ name: 'Archivio CONTI Gestionale', extensions: ['db'] }],
        });
        if (r.canceled || !r.filePaths[0])
            return null;
        const conferma = await electron_1.dialog.showMessageBox(win, {
            type: 'warning',
            title: 'Ripristina da backup',
            message: 'Sostituire l\'archivio attuale con il backup selezionato?',
            detail: 'Una copia dell\'archivio attuale viene comunque salvata nella cartella backup.',
            buttons: ['Ripristina', 'Annulla'],
            defaultId: 1,
            cancelId: 1,
        });
        if (conferma.response !== 0)
            return null;
        try {
            return { ...(await store.importFrom(r.filePaths[0])), dbPath: store.file };
        }
        catch (e) {
            return { error: e instanceof Error ? e.message : String(e) };
        }
    });
    electron_1.ipcMain.handle('backupAuto:get', () => ({ ...leggiBackupAuto(), esiste: !!leggiBackupAuto().cartella && node_fs_1.default.existsSync(leggiBackupAuto().cartella) }));
    electron_1.ipcMain.handle('backupAuto:set', (_e, patch) => {
        const c = (0, backupAuto_1.normalizzaBackupAuto)({ ...leggiBackupAuto(), ...patch, ultimo: leggiBackupAuto().ultimo, errore: patch.cartella !== undefined ? null : leggiBackupAuto().errore });
        scriviBackupAuto(c);
        const r = c.attivo ? backupAutomatico() : c;
        return { ...r, esiste: !!r.cartella && node_fs_1.default.existsSync(r.cartella) };
    });
    electron_1.ipcMain.handle('backupAuto:cartella', async () => {
        const r = await electron_1.dialog.showOpenDialog(win, { title: 'Cartella per il backup automatico', properties: ['openDirectory', 'createDirectory'], defaultPath: leggiBackupAuto().cartella || electron_1.app.getPath('documents') });
        return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
    });
    electron_1.ipcMain.handle('backupAuto:esegui', () => { const r = backupAutomatico(true); return { ...r, esiste: !!r.cartella && node_fs_1.default.existsSync(r.cartella) }; });
    electron_1.ipcMain.handle('backupAuto:apri', () => electron_1.shell.openPath(leggiBackupAuto().cartella));
    electron_1.ipcMain.handle('ai:stato', () => assistente.stato());
    electron_1.ipcMain.handle('ai:chiave', async (_e, k) => {
        try {
            return await assistente.impostaChiave(k);
        }
        catch (e) {
            return { errore: e instanceof Error ? e.message : String(e) };
        }
    });
    electron_1.ipcMain.handle('ai:modello', (_e, m) => assistente.impostaModello(m));
    electron_1.ipcMain.handle('ai:nuova', () => { assistente.nuova(); return true; });
    electron_1.ipcMain.handle('ai:interrompi', () => { assistente.interrompi(); return true; });
    electron_1.ipcMain.handle('ai:invia', async (e, testo, dati, today) => {
        await assistente.invia(testo, dati, today, ev => { if (!e.sender.isDestroyed())
            e.sender.send('ai:evento', ev); });
        return true;
    });
    electron_1.ipcMain.handle('export:csv', async () => {
        const r = await electron_1.dialog.showSaveDialog(win, {
            title: 'Esporta voci in CSV',
            defaultPath: node_path_1.default.join(electron_1.app.getPath('documents'), `CONTI Gestionale voci ${stamp()}.csv`),
            filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
        });
        if (r.canceled || !r.filePath)
            return null;
        node_fs_1.default.writeFileSync(r.filePath, csv(store.read()), 'utf8');
        return r.filePath;
    });
}
electron_1.app.whenReady().then(async () => {
    electron_1.Menu.setApplicationMenu(null);
    try {
        await store.open();
    }
    catch (e) {
        electron_1.dialog.showErrorBox(NOME, `Impossibile aprire l'archivio dati:\n${store.file}\n\n${e instanceof Error ? e.message : e}`);
        electron_1.app.quit();
        return;
    }
    registerIpc();
    applicaImpostazioni(store.read());
    createWindow(!AVVIO_NASCOSTO);
    setTimeout(controllaNotifiche, 10_000);
    setInterval(controllaNotifiche, 15 * 60_000);
    // backup automatico: un minuto dopo l'avvio e poi ogni ora (si esegue solo quando è il momento)
    setTimeout(() => backupAutomatico(), 60_000);
    setInterval(() => backupAutomatico(), 60 * 60_000);
});
electron_1.app.on('before-quit', () => { uscita = true; });
electron_1.app.on('window-all-closed', () => {
    if (!inBackground())
        electron_1.app.quit();
});
