// Backup automatico dell'archivio in una cartella scelta dall'utente (es. OneDrive, Dropbox, disco esterno).
import path from 'node:path';
import fs from 'node:fs';
import type { BackupAuto } from '../src/types';
/** Configurazione salvata, con l'esito dell'ultimo tentativo. */
export interface ConfigBackupAuto extends BackupAuto {
  /** Ultimo errore del backup (null = nessuno). */
  errore: string | null;
}
export const BACKUP_AUTO_DEFAULT: ConfigBackupAuto = { attivo: false, cartella: '', frequenza: 'giornaliero', copie: 14, ultimo: null, errore: null };
export function normalizzaBackupAuto(x: unknown): ConfigBackupAuto {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const d = BACKUP_AUTO_DEFAULT;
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
export function nomeBackup(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${PREFISSO}${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.db`;
}
/** È ora di un nuovo backup? Tolleranza di un'ora, così un controllo orario non slitta ogni giorno. */
export function backupDovuto(c: ConfigBackupAuto, ora: Date) {
  if (!c.attivo || !c.cartella)
    return false;
  if (!c.ultimo)
    return true;
  const giorni = c.frequenza === 'settimanale' ? 7 : 1;
  return ora.getTime() - new Date(c.ultimo).getTime() >= giorni * 86_400_000 - 3_600_000;
}
/** Copia l'archivio nella cartella e tiene solo le ultime `copie`; restituisce la configurazione aggiornata. */
export function eseguiBackup(c: ConfigBackupAuto, copia: (destinazione: string) => void, ora = new Date()): ConfigBackupAuto {
  try {
    if (!c.cartella)
      throw new Error('Nessuna cartella scelta.');
    if (!fs.existsSync(c.cartella))
      throw new Error(`La cartella ${c.cartella} non è raggiungibile (disco scollegato o cartella spostata?).`);
    copia(path.join(c.cartella, nomeBackup(ora)));
    const vecchi = fs.readdirSync(c.cartella).filter(f => RE_FILE.test(f)).sort();
    vecchi.slice(0, Math.max(0, vecchi.length - c.copie)).forEach(f => fs.unlinkSync(path.join(c.cartella, f)));
    return { ...c, ultimo: ora.toISOString(), errore: null };
  }
  catch (e) {
    return { ...c, errore: e instanceof Error ? e.message : String(e) };
  }
}
