import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { BrowserWindow, Menu, Notification, Tray, app, dialog, ipcMain, nativeImage, net, shell } from 'electron';
import { Store } from './store';
import { agenteVoce, fmtD, pill, rimborsoVoce, statoVoce, todayISO, utileVoce } from '../src/logic';
import { daNotificare } from '../src/scad';
import { createWorker } from 'tesseract.js';
import WordExtractor from 'word-extractor';
import { dentroCartella, elencaCartella } from './cartelle';
import type { Worker } from 'tesseract.js';
import { daNotificareIstat, daNotificareLoc } from '../src/locazioni';
import { daNotificareCv } from '../src/compravendite';
import { backupDovuto, eseguiBackup, normalizzaBackupAuto } from './backupAuto';
import type { ConfigBackupAuto } from './backupAuto';
import { Assistente } from './assistente';
import { Posta, urlGmail } from './posta';
import { URL_ULTIMA, leggiRelease } from './aggiornamenti';
import type { Aggiornamento } from './aggiornamenti';
import type { AppData, BackupAuto } from '../src/types';
const TITLE = 'CONTI Gestionale';
const NOME = 'CONTI Gestionale';
// %APPDATA%\ContiPagamenti\conti-pagamenti.db
const DATA_DIR = path.join(app.getPath('appData'), 'ContiPagamenti');
const store = new Store(path.join(DATA_DIR, 'conti-pagamenti.db'));
// Il nome del programma è cambiato (CONTI Gestionale): la cartella interna di Electron resta la stessa
app.setPath('userData', path.join(app.getPath('appData'), 'Conti Pagamenti'));
const ICON = path.join(__dirname, '../../build/icon.png');
// Avviato da Windows all'accesso: resta nell'area di notifica senza aprire la finestra
const AVVIO_NASCOSTO = process.argv.includes('--nascosto');
let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let uscita = false; // true quando l'utente chiede davvero di chiudere il programma
let avvisoTrayMostrato = false;
if (!app.requestSingleInstanceLock())
  app.quit();
app.on('second-instance', () => mostraFinestra());
function mostraFinestra() {
  if (!win)
    return createWindow(true);
  if (win.isMinimized())
    win.restore();
  win.show();
  win.focus();
}
app.setAppUserModelId('it.contiimmobiliare.pagamenti');
// Interfaccia in italiano anche per i controlli nativi (calendario, menu contestuali).
app.commandLine.appendSwitch('lang', 'it-IT');
function createWindow(mostra = true) {
  win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1100,
    minHeight: 700,
    title: TITLE,
    backgroundColor: '#F6F1E7',
    show: false,
    icon: ICON,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  // all'avvio la finestra si apre a tutto schermo
  win.once('ready-to-show', () => { if (mostra) { win?.maximize(); win?.show(); } });
  // Con l'esecuzione in background la chiusura della finestra la nasconde soltanto
  win.on('close', e => {
    if (uscita || !inBackground())
      return;
    e.preventDefault();
    win?.hide();
    if (!avvisoTrayMostrato && Notification.isSupported()) {
      avvisoTrayMostrato = true;
      new Notification({ title: `${NOME} è ancora attivo`, body: 'Resta nell\'area di notifica per avvisare delle scadenze. Per chiuderlo: clic destro sull\'icona → Esci.', icon: ICON }).show();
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
    win.loadFile(path.join(__dirname, '../../dist/index.html'));
}
const stamp = () => todayISO().replace(/-/g, '');
// ---------- Esecuzione in background, avvio automatico e notifiche ----------
const inBackground = () => {
  try {
    return store.read().scad.avvioAutomatico;
  }
  catch {
    return false;
  }
};
function applicaImpostazioni(data: AppData) {
  const bg = data.scad.avvioAutomatico;
  if (process.platform === 'win32' && app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: bg, args: ['--nascosto'] });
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
    tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
    tray.setToolTip(NOME);
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: `Apri ${NOME}`, click: () => mostraFinestra() },
      { type: 'separator' },
      { label: 'Esci', click: () => { uscita = true; app.quit(); } },
    ]));
    tray.on('click', () => mostraFinestra());
  }
  catch {
    tray = null;
  }
}
/** Notifiche già inviate oggi, per non ripeterle (file accanto all'archivio). */
const NOTIF_FILE = path.join(DATA_DIR, 'notifiche-inviate.json');
function inviate(today: string): Set<string> {
  try {
    const j = JSON.parse(fs.readFileSync(NOTIF_FILE, 'utf8'));
    if (j.data === today && Array.isArray(j.inviate))
      return new Set(j.inviate);
  }
  catch { /* nessuna */ }
  return new Set();
}
// ---- Riconoscimento del testo (OCR) offline, lingua italiana: il motore resta attivo per qualche minuto
let ocrW: Promise<Worker> | null = null;
let ocrT: ReturnType<typeof setTimeout> | undefined;
function workerOcr() {
  clearTimeout(ocrT);
  if (!ocrW) {
    // in Electron tesseract.js tratta langPath come un indirizzo web: i dati della lingua si leggono dalla "cache"
    // locale, una cartella con ita.traineddata (il contenuto compresso .gz viene riconosciuto e decompresso)
    const dir = path.join(app.getPath('userData'), 'tessdata');
    const dest = path.join(dir, 'ita.traineddata');
    const src = app.isPackaged ? path.join(process.resourcesPath, 'tessdata', 'ita.traineddata.gz') : path.join(app.getAppPath(), 'node_modules', '@tesseract.js-data', 'ita', '4.0.0', 'ita.traineddata.gz');
    if (!fs.existsSync(dest) || fs.statSync(dest).size !== fs.statSync(src).size) {
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(src, dest);
    }
    ocrW = createWorker('ita', 1, { cachePath: dir, cacheMethod: 'readOnly' });
    ocrW.catch(() => { ocrW = null; });
  }
  return ocrW;
}
function rilasciaOcr() {
  clearTimeout(ocrT);
  ocrT = setTimeout(() => { const w = ocrW; ocrW = null; w?.then(x => x.terminate()).catch(() => { }); }, 3 * 60_000);
}
function controllaNotifiche() {
  let data: AppData;
  try {
    data = store.read();
  }
  catch {
    return;
  }
  if (!Notification.isSupported())
    return;
  const today = todayISO();
  const sent = inviate(today);
  const nuove = [
    ...(data.scad.notifiche ? daNotificare(data.attivita, today).map(n => ({ ...n, apri: n.id })) : []),
    // adempimenti delle locazioni: al clic si apre il contratto
    ...(data.locCfg?.notifiche ? daNotificareLoc(data.loc, data.locCfg, today).map(n => ({ ...n, apri: 'ct:' + n.contrattoId })) : []),
    ...(data.cvCfg?.notifiche ? daNotificareCv(data.cv || [], data.cvCfg, today).map(n => ({ ...n, apri: 'cv:' + n.compravenditaId })) : []),
    ...(data.locCfg?.notifiche ? daNotificareIstat(data.loc, data.locCfg, today, !!data.fisco?.istatNegativo).map(n => ({ ...n, apri: 'istat' })) : []),
  ].filter(n => !sent.has(n.id));
  if (!nuove.length)
    return;
  const apri = (id?: string) => () => {
    mostraFinestra();
    const invia = () => win?.webContents.send('apri-attivita', id ?? null);
    if (win?.webContents.isLoading())
      win.webContents.once('did-finish-load', invia);
    else
      invia();
  };
  if (nuove.length > 3) {
    const n = new Notification({ title: `${nuove.length} scadenze richiedono attenzione`, body: nuove.slice(0, 3).map(x => '• ' + x.testo).join('\n') + '\n…', icon: ICON });
    n.on('click', apri());
    n.show();
  }
  else {
    nuove.forEach(x => {
      const n = new Notification({ title: x.titolo, body: x.testo, icon: ICON });
      n.on('click', apri(x.apri));
      n.show();
    });
  }
  nuove.forEach(x => sent.add(x.id));
  try {
    fs.writeFileSync(NOTIF_FILE, JSON.stringify({ data: today, inviate: [...sent] }));
  }
  catch { /* ignora */ }
}
// ---- Backup automatico in una cartella scelta (impostazione del computer, non inclusa nei backup)
const BACKUP_AUTO_FILE = path.join(DATA_DIR, 'backup-automatico.json');
// impostazioni dell'assistente AI (chiave cifrata): del computer, non incluse nei backup
const assistente = new Assistente(path.join(DATA_DIR, 'assistente-ai.json'));
// caselle di posta (password cifrate): del computer, non incluse nei backup
const posta = new Posta(path.join(DATA_DIR, 'posta.json'));
function leggiBackupAuto() {
  try {
    return normalizzaBackupAuto(JSON.parse(fs.readFileSync(BACKUP_AUTO_FILE, 'utf8')));
  }
  catch {
    return normalizzaBackupAuto(null);
  }
}
function scriviBackupAuto(c: ConfigBackupAuto) {
  try {
    fs.writeFileSync(BACKUP_AUTO_FILE, JSON.stringify(c, null, 2));
  }
  catch { /* ignora */ }
}
/** Esegue il backup se è il momento (o subito con `forza`); un nuovo errore viene segnalato con una notifica. */
function backupAutomatico(forza = false): ConfigBackupAuto {
  const c = leggiBackupAuto();
  if (!forza && !backupDovuto(c, new Date()))
    return c;
  if (!c.cartella)
    return c;
  const r = eseguiBackup(c, dest => store.exportTo(dest));
  scriviBackupAuto(r);
  if (r.errore && r.errore !== c.errore && Notification.isSupported()) {
    const n = new Notification({ title: 'Backup automatico non riuscito', body: r.errore, icon: ICON });
    n.on('click', () => mostraFinestra());
    n.show();
  }
  return r;
}
// ---- Aggiornamenti del programma (release pubblicate su GitHub)
let aggiornamento: Aggiornamento | null = null;
let installer: string | null = null;
async function controllaAggiornamento() {
  const versione = app.getVersion();
  try {
    const r = await net.fetch(URL_ULTIMA, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CONTI-Gestionale' }, cache: 'no-store' });
    if (r.status === 404)
      return { versione, nuovo: null };
    if (!r.ok)
      return { versione, nuovo: null, errore: `Il server degli aggiornamenti ha risposto con un errore (${r.status}).` };
    aggiornamento = leggiRelease(await r.json(), versione);
    return { versione, nuovo: aggiornamento };
  }
  catch {
    return { versione, nuovo: null, errore: 'Impossibile verificare: controllare la connessione a internet.' };
  }
}
/** Scarica l'installer nella cartella temporanea, verificandone l'impronta SHA-256 se pubblicata. */
async function scaricaAggiornamento(invia: (pct: number) => void): Promise<{ ok: true } | { errore: string }> {
  const a = aggiornamento;
  if (!a)
    return { errore: 'Nessun aggiornamento da scaricare.' };
  const dest = path.join(app.getPath('temp'), a.file.nome);
  try {
    const r = await net.fetch(a.file.url, { headers: { 'User-Agent': 'CONTI-Gestionale' } });
    if (!r.ok || !r.body)
      return { errore: `Download non riuscito (${r.status}).` };
    const totale = Number(r.headers.get('content-length')) || a.file.dimensione;
    const hash = crypto.createHash('sha256');
    const out = fs.createWriteStream(dest);
    const reader = r.body.getReader();
    let letti = 0;
    let ultimo = -1;
    for (;;) {
      const { done, value } = await reader.read();
      if (done)
        break;
      hash.update(value);
      if (!out.write(value))
        await new Promise(res => out.once('drain', res));
      letti += value.length;
      const pct = totale ? Math.floor(letti / totale * 100) : 0;
      if (pct !== ultimo) {
        ultimo = pct;
        invia(pct);
      }
    }
    await new Promise<void>((res, rej) => out.end((e?: Error | null) => (e ? rej(e) : res())));
    if ((a.file.dimensione && letti !== a.file.dimensione) || (a.file.sha256 && hash.digest('hex') !== a.file.sha256)) {
      fs.rmSync(dest, { force: true });
      return { errore: 'Il file scaricato non è integro: riprovare più tardi.' };
    }
    installer = dest;
    // copia di sicurezza dell'archivio prima di installare
    store.backupGiornaliero(true);
    return { ok: true };
  }
  catch (e) {
    fs.rmSync(dest, { force: true });
    return { errore: `Download non riuscito: ${e instanceof Error ? e.message : e}` };
  }
}
function csv(data: AppData) {
  const today = todayISO();
  const q = (v: unknown) => {
    const s = String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const F = data.preferenze.usaFatture;
  const head = ['Rif.', 'Tipo', 'Immobile', 'Agente', 'Ruolo', 'Parte', 'Voce', 'Descrizione', 'Importo', 'di cui utile', 'di cui rimborso', 'Scadenza', 'Stato',
    ...(F ? ['N. fattura', 'Data fattura', 'Data incasso'] : ['Data pagamento']), 'Modalità'];
  const lines = [head.join(';')];
  [...data.pratiche].sort((a, b) => (a.rif < b.rif ? -1 : 1)).forEach(p => p.parti.forEach(pt => pt.rate.forEach(r => {
    const st = statoVoce(r, today, F);
    lines.push([
      p.rif, p.tipo, p.immobile, agenteVoce(p, r), pt.ruolo, pt.nome, r.voce, r.descr,
      ...[r.importo, utileVoce(r), rimborsoVoce(r)].map(n => n.toFixed(2).replace('.', ',')), fmtD(r.scadenza),
      st === 'ritardo' ? pill(st, F).label + ' (scaduta)' : pill(st, F).label,
      ...(F ? [r.fattura?.n ?? '', r.fattura ? fmtD(r.fattura.data) : ''] : []),
      r.incasso ? fmtD(r.incasso) : '',
      r.incasso ? r.modalita || '' : '',
    ].map(q).join(';'));
  })));
  return '﻿' + lines.join('\r\n') + '\r\n';
}
function registerIpc() {
  ipcMain.handle('data:load', () => ({ ...store.read(), dbPath: store.file }));
  ipcMain.handle('data:save', (_e, data: AppData) => {
    store.write(data);
    applicaImpostazioni(data);
    return true;
  });
  // Salvataggio sincrono usato alla chiusura della finestra (modifiche ancora in attesa)
  ipcMain.on('data:saveSync', (e, data: AppData) => {
    try {
      store.write(data);
      e.returnValue = true;
    }
    catch {
      e.returnValue = false;
    }
  });
  ipcMain.handle('scad:export', async (_e, json: unknown) => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Esporta attività',
      defaultPath: path.join(app.getPath('documents'), `scadenziario-${todayISO()}.json`),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePath)
      return null;
    fs.writeFileSync(r.filePath, JSON.stringify(json, null, 2), 'utf8');
    return r.filePath;
  });
  // File JSON generici (backup dei progetti)
  ipcMain.handle('json:save', async (_e, nome: string, titolo: string, json: unknown) => {
    const r = await dialog.showSaveDialog(win!, {
      title: titolo,
      defaultPath: path.join(app.getPath('documents'), nome),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePath)
      return null;
    fs.writeFileSync(r.filePath, JSON.stringify(json, null, 2), 'utf8');
    return r.filePath;
  });
  ipcMain.handle('ics:save', async (_e, nome: string, testo: string) => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Esporta promemoria per il calendario',
      defaultPath: path.join(app.getPath('documents'), nome),
      filters: [{ name: 'Calendario (iCalendar)', extensions: ['ics'] }],
    });
    if (r.canceled || !r.filePath)
      return null;
    fs.writeFileSync(r.filePath, testo, 'utf8');
    return r.filePath;
  });
  ipcMain.handle('file:save', async (_e, nome: string, titolo: string, dati: Uint8Array | string, filtro: Electron.FileFilter) => {
    const r = await dialog.showSaveDialog(win!, { title: titolo, defaultPath: path.join(app.getPath('documents'), nome), filters: [filtro] });
    if (r.canceled || !r.filePath)
      return null;
    fs.writeFileSync(r.filePath, Buffer.from(dati as Uint8Array));
    return r.filePath;
  });
  ipcMain.handle('file:open-path', async (_e, p: string) => shell.openPath(p));
  // ---- Importazione contratti: lettura file, riconoscimento del testo (OCR) e documenti allegati
  ipcMain.handle('pdf:scegli', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Scegli contratto, ricevuta di registrazione o proroga', properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'PDF, Word o immagini', extensions: ['pdf', 'docx', 'doc', 'png', 'jpg', 'jpeg', 'tif', 'tiff'] }],
    });
    if (r.canceled)
      return [];
    return r.filePaths.map(p => ({ nome: path.basename(p), percorso: p, dati: new Uint8Array(fs.readFileSync(p)) }));
  });
  ipcMain.handle('ocr', async (_e, img: Uint8Array) => {
    const w = await workerOcr();
    const { data } = await w.recognize(Buffer.from(img));
    rilasciaOcr();
    return { testo: data.text, confidenza: Math.round(data.confidence) };
  });
  // testo dei documenti Word (.docx e .doc)
  ipcMain.handle('word:testo', async (_e, dati: Uint8Array) => {
    const doc = await new WordExtractor().extract(Buffer.from(dati));
    return doc.getBody();
  });
  // importazione in massa: cartella scelta (solo da lì si possono poi leggere i file)
  let cartellaImport: string | null = null;
  ipcMain.handle('cartella:scegli', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Scegli la cartella dei contratti', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0])
      return null;
    cartellaImport = r.filePaths[0];
    return { radice: cartellaImport, nome: path.basename(cartellaImport), files: elencaCartella(cartellaImport) };
  });
  ipcMain.handle('cartella:leggi', (_e, p: string) => {
    if (!cartellaImport || !dentroCartella(cartellaImport, p))
      throw new Error('File fuori dalla cartella scelta');
    return new Uint8Array(fs.readFileSync(p));
  });
  const DOC_DIR = path.join(store.dir, 'documenti');
  ipcMain.handle('allegati:salva', (_e, contrattoId: string, files: { nome: string; percorso?: string; dati?: Uint8Array }[]) => {
    const dir = path.join(DOC_DIR, contrattoId.replace(/[^\w-]/g, ''));
    fs.mkdirSync(dir, { recursive: true });
    return files.map(f => {
      const base = f.nome.replace(/[\\/:*?"<>|]/g, '_');
      let nome = base, i = 1;
      while (fs.existsSync(path.join(dir, nome)))
        nome = base.replace(/(\.[^.]*)?$/, m => ` (${i++})${m}`);
      if (f.percorso)
        fs.copyFileSync(f.percorso, path.join(dir, nome));
      else
        fs.writeFileSync(path.join(dir, nome), Buffer.from(f.dati!));
      return { nome, file: path.relative(DOC_DIR, path.join(dir, nome)) };
    });
  });
  const dentro = (rel: string) => { const p = path.resolve(DOC_DIR, rel); return p.startsWith(DOC_DIR + path.sep) ? p : null; };
  ipcMain.handle('allegati:apri', (_e, rel: string) => { const p = dentro(rel); return p ? shell.openPath(p) : 'percorso non valido'; });
  ipcMain.handle('allegati:elimina', (_e, rel: string) => { const p = dentro(rel); if (p && fs.existsSync(p)) fs.unlinkSync(p); return true; });
  ipcMain.handle('json:open', async (_e, titolo: string) => {
    const r = await dialog.showOpenDialog(win!, { title: titolo, properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
    if (r.canceled || !r.filePaths[0])
      return null;
    try {
      return { json: JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')) };
    }
    catch {
      return { error: 'Il file selezionato non è valido.' };
    }
  });
  // To-do Conti: dati in Documenti\TO-DO CONTI (con `scegli` si sceglie il file a mano)
  ipcMain.handle('todo:leggi', async (_e, scegli: boolean) => {
    // la cartella Documenti (come la usa la To-do); in alternativa quella dentro la cartella utente
    const dir = [path.join(app.getPath('documents'), 'TO-DO CONTI'), path.join(app.getPath('home'), 'Documents', 'TO-DO CONTI')]
      .find(d => fs.existsSync(d)) || path.join(app.getPath('documents'), 'TO-DO CONTI');
    let file = path.join(dir, 'dati.json');
    if (scegli) {
      const r = await dialog.showOpenDialog(win!, {
        title: 'Importa dalla To-do Conti',
        defaultPath: fs.existsSync(dir) ? dir : app.getPath('documents'),
        properties: ['openFile'],
        filters: [{ name: 'To-do Conti', extensions: ['json'] }],
      });
      if (r.canceled || !r.filePaths[0])
        return null;
      file = r.filePaths[0];
    }
    for (const f of scegli ? [file] : [file, file + '.bak']) {
      try {
        if (fs.existsSync(f))
          return { json: JSON.parse(fs.readFileSync(f, 'utf8')) };
      }
      catch {
        if (scegli)
          return { error: 'Il file selezionato non è valido.' };
      }
    }
    return null;
  });
  ipcMain.handle('scad:import', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Importa attività',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePaths[0])
      return null;
    try {
      return { json: JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')) };
    }
    catch {
      return { error: 'Il file selezionato non è valido.' };
    }
  });
  ipcMain.handle('data:openFolder', () => shell.openPath(store.dir));
  ipcMain.handle('backup:export', async () => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Esporta backup',
      defaultPath: path.join(app.getPath('documents'), `Backup CONTI Gestionale ${stamp()}.db`),
      filters: [{ name: 'Archivio CONTI Gestionale', extensions: ['db'] }],
    });
    if (r.canceled || !r.filePath)
      return null;
    store.exportTo(r.filePath);
    return r.filePath;
  });
  ipcMain.handle('backup:import', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Ripristina da backup',
      properties: ['openFile'],
      filters: [{ name: 'Archivio CONTI Gestionale', extensions: ['db'] }],
    });
    if (r.canceled || !r.filePaths[0])
      return null;
    const conferma = await dialog.showMessageBox(win!, {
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
  ipcMain.handle('backupAuto:get', () => ({ ...leggiBackupAuto(), esiste: !!leggiBackupAuto().cartella && fs.existsSync(leggiBackupAuto().cartella) }));
  ipcMain.handle('backupAuto:set', (_e, patch: Partial<BackupAuto>) => {
    const c = normalizzaBackupAuto({ ...leggiBackupAuto(), ...patch, ultimo: leggiBackupAuto().ultimo, errore: patch.cartella !== undefined ? null : leggiBackupAuto().errore });
    scriviBackupAuto(c);
    const r = c.attivo ? backupAutomatico() : c;
    return { ...r, esiste: !!r.cartella && fs.existsSync(r.cartella) };
  });
  ipcMain.handle('backupAuto:cartella', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Cartella per il backup automatico', properties: ['openDirectory', 'createDirectory'], defaultPath: leggiBackupAuto().cartella || app.getPath('documents') });
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0];
  });
  ipcMain.handle('backupAuto:esegui', () => { const r = backupAutomatico(true); return { ...r, esiste: !!r.cartella && fs.existsSync(r.cartella) }; });
  ipcMain.handle('backupAuto:apri', () => shell.openPath(leggiBackupAuto().cartella));
  ipcMain.handle('agg:controlla', () => controllaAggiornamento());
  ipcMain.handle('agg:scarica', e => scaricaAggiornamento(pct => {
    if (!e.sender.isDestroyed())
      e.sender.send('agg:progresso', pct);
  }));
  ipcMain.handle('agg:installa', () => new Promise<boolean>(res => {
    if (!installer || !fs.existsSync(installer))
      return res(false);
    // l'installer chiude il programma, aggiorna e lo riapre (/AGGIORNA salta le domande)
    const p = spawn(installer, ['/AGGIORNA'], { detached: true, stdio: 'ignore' });
    p.on('error', () => res(false));
    p.on('spawn', () => {
      p.unref();
      res(true);
      uscita = true;
      setTimeout(() => app.quit(), 300);
    });
  }));
  ipcMain.handle('agg:pagina', () => (aggiornamento ? shell.openExternal(aggiornamento.pagina) : false));
  // ---- Posta (sola lettura)
  const errorePosta = (e: unknown) => ({ errore: e instanceof Error ? e.message : String(e) });
  ipcMain.handle('posta:stato', () => posta.stato());
  ipcMain.handle('posta:salva', async (_e, id: string, patch: Record<string, unknown>, password?: string | null) => {
    try {
      return await posta.salva(id, patch, password);
    }
    catch (e) {
      return errorePosta(e);
    }
  });
  ipcMain.handle('posta:prova', (_e, id: string) => posta.prova(id));
  ipcMain.handle('posta:cerca', (_e, indirizzi: string[]) => posta.cerca(Array.isArray(indirizzi) ? indirizzi.map(String) : []));
  ipcMain.handle('posta:apri', async (_e, id: string, cartella: string, uid: number) => {
    try {
      return await posta.apri(id, cartella, uid);
    }
    catch (e) {
      return errorePosta(e);
    }
  });
  ipcMain.handle('posta:allegato', async (_e, id: string, cartella: string, uid: number, idx: number, azione: 'apri' | 'salva') => {
    try {
      if (azione === 'apri')
        return { errore: await shell.openPath(await posta.allegatoTemporaneo(id, cartella, uid, idx)) };
      const { nome, dati } = await posta.allegato(id, cartella, uid, idx);
      const r = await dialog.showSaveDialog(win!, { title: 'Salva allegato', defaultPath: path.join(app.getPath('downloads'), nome) });
      if (r.canceled || !r.filePath)
        return { errore: '', percorso: null };
      fs.writeFileSync(r.filePath, dati);
      return { errore: '', percorso: r.filePath };
    }
    catch (e) {
      return errorePosta(e);
    }
  });
  ipcMain.handle('posta:gmail', (_e, messageId: string) => {
    const g = posta.stato().caselle.find(c => c.tipo === 'gmail');
    return typeof messageId === 'string' && messageId ? shell.openExternal(urlGmail(g?.indirizzo || '', messageId)) : false;
  });
  ipcMain.handle('ai:stato', () => assistente.stato());
  ipcMain.handle('ai:chiave', async (_e, k: string | null) => {
    try {
      return await assistente.impostaChiave(k);
    }
    catch (e) {
      return { errore: e instanceof Error ? e.message : String(e) };
    }
  });
  ipcMain.handle('ai:modello', (_e, m: string) => assistente.impostaModello(m));
  ipcMain.handle('ai:nuova', () => { assistente.nuova(); return true; });
  ipcMain.handle('ai:interrompi', () => { assistente.interrompi(); return true; });
  ipcMain.handle('ai:invia', async (e, testo: string, dati: AppData, today: string) => {
    await assistente.invia(testo, dati, today, ev => { if (!e.sender.isDestroyed()) e.sender.send('ai:evento', ev); });
    return true;
  });
  ipcMain.handle('export:csv', async () => {
    const r = await dialog.showSaveDialog(win!, {
      title: 'Esporta voci in CSV',
      defaultPath: path.join(app.getPath('documents'), `CONTI Gestionale voci ${stamp()}.csv`),
      filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
    });
    if (r.canceled || !r.filePath)
      return null;
    fs.writeFileSync(r.filePath, csv(store.read()), 'utf8');
    return r.filePath;
  });
}
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  try {
    await store.open(app.getVersion());
  }
  catch (e) {
    dialog.showErrorBox(NOME, `Impossibile aprire l'archivio dati:\n${store.file}\n\n${e instanceof Error ? e.message : e}`);
    app.quit();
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
app.on('before-quit', () => { uscita = true; });
app.on('window-all-closed', () => {
  if (!inBackground())
    app.quit();
});
