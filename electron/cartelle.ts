// Elenco dei file di una cartella (e sottocartelle) per l'importazione dei contratti in massa.
import path from 'node:path';
import fs from 'node:fs';

/** File trovato: percorso assoluto, percorso relativo alla cartella scelta (con «/») e dimensione. */
export interface FileCartella { percorso: string; rel: string; nome: string; dimensione: number }

/** File di sistema o temporanei da non considerare. */
const ESCLUSI = /^(~\$|\.|thumbs\.db$|desktop\.ini$)/i;

/** File della cartella fino a `profondita` livelli, al massimo `max` (i più vicini alla radice per primi). */
export function elencaCartella(radice: string, profondita = 8, max = 5000): FileCartella[] {
  const out: FileCartella[] = [];
  const visita = (dir: string, livello: number) => {
    if (out.length >= max) return;
    let voci: fs.Dirent[];
    try {
      voci = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    voci.sort((a, b) => a.name.localeCompare(b.name, 'it'));
    for (const v of voci) {
      if (out.length >= max) return;
      if (ESCLUSI.test(v.name)) continue;
      const p = path.join(dir, v.name);
      if (v.isFile()) {
        let dimensione = 0;
        try {
          dimensione = fs.statSync(p).size;
        } catch {
          continue;
        }
        out.push({ percorso: p, rel: path.relative(radice, p).split(path.sep).join('/'), nome: v.name, dimensione });
      }
    }
    if (livello >= profondita) return;
    for (const v of voci) {
      if (v.isDirectory() && !ESCLUSI.test(v.name)) visita(path.join(dir, v.name), livello + 1);
    }
  };
  visita(radice, 0);
  return out;
}

/** Il percorso è dentro la cartella (e non è la cartella stessa). */
export function dentroCartella(radice: string, p: string): boolean {
  const r = path.resolve(radice);
  const x = path.resolve(p);
  return x.startsWith(r + path.sep);
}
