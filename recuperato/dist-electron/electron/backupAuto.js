"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BACKUP_AUTO_DEFAULT = void 0;
exports.normalizzaBackupAuto = normalizzaBackupAuto;
exports.nomeBackup = nomeBackup;
exports.backupDovuto = backupDovuto;
exports.eseguiBackup = eseguiBackup;
// Backup automatico dell'archivio in una cartella scelta dall'utente (es. OneDrive, Dropbox, disco esterno).
const node_path_1 = __importDefault(require("node:path"));
const node_fs_1 = __importDefault(require("node:fs"));
exports.BACKUP_AUTO_DEFAULT = { attivo: false, cartella: '', frequenza: 'giornaliero', copie: 14, ultimo: null, errore: null };
function normalizzaBackupAuto(x) {
    const o = (x && typeof x === 'object' ? x : {});
    const d = exports.BACKUP_AUTO_DEFAULT;
    return {
        attivo: typeof o.attivo === 'boolean' ? o.attivo : d.attivo,
        cartella: typeof o.cartella === 'string' ? o.cartella : d.cartella,
        frequenza: o.frequenza === 'settimanale' ? 'settimanale' : 'giornaliero',
        copie: Math.max(1, Math.min(365, Math.round(Number(o.copie) || d.copie))),
        ultimo: typeof o.ultimo === 'string' ? o.ultimo : null,
        errore: typeof o.errore === 'string' ? o.errore : null,
    };
}
const PREFISSO = 'CONTI Gestionale backup ';
const RE_FILE = /^CONTI Gestionale backup \d{4}-\d{2}-\d{2} \d{2}\.\d{2}\.db$/;
/** Nome del file di backup: "CONTI Gestionale backup 2026-10-27 18.30.db". */
function nomeBackup(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${PREFISSO}${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.db`;
}
/** È ora di un nuovo backup? Tolleranza di un'ora, così un controllo orario non slitta ogni giorno. */
function backupDovuto(c, ora) {
    if (!c.attivo || !c.cartella)
        return false;
    if (!c.ultimo)
        return true;
    const giorni = c.frequenza === 'settimanale' ? 7 : 1;
    return ora.getTime() - new Date(c.ultimo).getTime() >= giorni * 86_400_000 - 3_600_000;
}
/** Copia l'archivio nella cartella e tiene solo le ultime `copie`; restituisce la configurazione aggiornata. */
function eseguiBackup(c, copia, ora = new Date()) {
    try {
        if (!c.cartella)
            throw new Error('Nessuna cartella scelta.');
        if (!node_fs_1.default.existsSync(c.cartella))
            throw new Error(`La cartella ${c.cartella} non è raggiungibile (disco scollegato o cartella spostata?).`);
        copia(node_path_1.default.join(c.cartella, nomeBackup(ora)));
        const vecchi = node_fs_1.default.readdirSync(c.cartella).filter(f => RE_FILE.test(f)).sort();
        vecchi.slice(0, Math.max(0, vecchi.length - c.copie)).forEach(f => node_fs_1.default.unlinkSync(node_path_1.default.join(c.cartella, f)));
        return { ...c, ultimo: ora.toISOString(), errore: null };
    }
    catch (e) {
        return { ...c, errore: e instanceof Error ? e.message : String(e) };
    }
}
