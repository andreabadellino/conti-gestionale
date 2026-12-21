// Persistenza su file SQLite locale (sql.js, nessuna dipendenza nativa).
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';
import type { Database, ParamsObject, SqlJsStatic, SqlValue } from 'sql.js';
import { PREF_DEFAULT, RIMBORSO_DEFAULT, TIPI, defConfig, normalizzaReport } from '../src/logic';
import { normalizzaAttivita, normalizzaScad, scadDefault } from '../src/scad';
import { normalizzaProgCfg, normalizzaProgetto, progCfgDefault } from '../src/progetti';
import { cvCfgDefault, normalizzaCv, normalizzaCvCfg } from '../src/compravendite';
import { normalizzaParametri, parametriDefault } from '../src/calcoli/parametri';
import { locCfgDefault, locVuote, normalizzaLoc, normalizzaLocCfg } from '../src/locazioni';
import { normalizzaContatto, normalizzaRubricaCfg, rubricaCfgDefault } from '../src/contatti';
import type { AppData, Attivita, Compravendita, Contatto, Locazioni, Parte, Pratica, Prio, Progetto, SottoAttivita, StatoAttivita, TipoPratica, Voce } from '../src/types';
const SCHEMA_VERSION = '1';
const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (chiave TEXT PRIMARY KEY, valore TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pratiche (
  id TEXT PRIMARY KEY, rif TEXT NOT NULL, tipo TEXT NOT NULL, immobile TEXT NOT NULL,
  agente TEXT NOT NULL, aperta TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS parti (
  id INTEGER PRIMARY KEY, pratica_id TEXT NOT NULL REFERENCES pratiche(id) ON DELETE CASCADE,
  ordine INTEGER NOT NULL, ruolo TEXT NOT NULL, nome TEXT NOT NULL, prov REAL NOT NULL, perc REAL
);
CREATE TABLE IF NOT EXISTS voci (
  id TEXT PRIMARY KEY, parte_id INTEGER NOT NULL REFERENCES parti(id) ON DELETE CASCADE,
  ordine INTEGER NOT NULL, voce TEXT NOT NULL, descr TEXT NOT NULL DEFAULT '', importo REAL NOT NULL,
  scadenza TEXT NOT NULL, fattura_n TEXT, fattura_data TEXT, incasso TEXT, agente TEXT,
  rimborso REAL NOT NULL DEFAULT 0, modalita TEXT
);
CREATE TABLE IF NOT EXISTS agenti (nome TEXT PRIMARY KEY, ordine INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS modalita (nome TEXT PRIMARY KEY, ordine INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS voci_config (
  tipo TEXT NOT NULL, nome TEXT NOT NULL, ordine INTEGER NOT NULL, PRIMARY KEY (tipo, nome)
);
CREATE TABLE IF NOT EXISTS preferenze (chiave TEXT PRIMARY KEY, valore TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS parti_pratica ON parti(pratica_id);
CREATE INDEX IF NOT EXISTS voci_parte ON voci(parte_id);
CREATE TABLE IF NOT EXISTS attivita (
  id TEXT PRIMARY KEY, ordine INTEGER NOT NULL, title TEXT NOT NULL, date TEXT NOT NULL, cat TEXT NOT NULL,
  prio TEXT NOT NULL, status TEXT NOT NULL, reminder TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '',
  pratica_id TEXT NOT NULL DEFAULT '', completed_at TEXT, progetto_id TEXT NOT NULL DEFAULT '',
  contratto_id TEXT NOT NULL DEFAULT '', compravendita_id TEXT NOT NULL DEFAULT '', extra TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS sottoattivita (
  id TEXT PRIMARY KEY, attivita_id TEXT NOT NULL REFERENCES attivita(id) ON DELETE CASCADE,
  position INTEGER NOT NULL, text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sottoattivita_att ON sottoattivita(attivita_id);
CREATE TABLE IF NOT EXISTS progetti (id TEXT PRIMARY KEY, ordine INTEGER NOT NULL, dati TEXT NOT NULL);
-- Locazioni: proprietari, inquilini, immobili, contratti (con adempimenti e storico)
CREATE TABLE IF NOT EXISTS compravendite (id TEXT PRIMARY KEY, ordine INTEGER NOT NULL, dati TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS locazioni (tipo TEXT NOT NULL, id TEXT NOT NULL, ordine INTEGER NOT NULL, dati TEXT NOT NULL, PRIMARY KEY (tipo, id));
-- Rubrica: contatti con ruolo «Altro» (tecnici, notai, fornitori…)
CREATE TABLE IF NOT EXISTS contatti (id TEXT PRIMARY KEY, ordine INTEGER NOT NULL, dati TEXT NOT NULL);
`;
let SQL: SqlJsStatic | null = null;
export async function loadSqlJs(): Promise<SqlJsStatic> {
  if (!SQL) {
    const wasm = fs.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm'));
    SQL = await initSqlJs({ wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) });
  }
  return SQL;
}
function rows(db: Database, sql: string, params: SqlValue[] = []): ParamsObject[] {
  const st = db.prepare(sql);
  st.bind(params);
  const out: ParamsObject[] = [];
  while (st.step())
    out.push(st.getAsObject());
  st.free();
  return out;
}
/** Legge l'intero archivio da un database aperto. Lancia un errore se lo schema non è valido. */
export function readAll(db: Database): AppData {
  const pratiche: Pratica[] = rows(db, 'SELECT * FROM pratiche').map(p => ({
    id: String(p.id), rif: String(p.rif), tipo: p.tipo as TipoPratica, immobile: String(p.immobile),
    agente: String(p.agente), aperta: String(p.aperta), parti: [],
  }));
  const byId = new Map(pratiche.map(p => [p.id, p]));
  const parti = new Map<number, Parte>();
  rows(db, 'SELECT * FROM parti ORDER BY pratica_id, ordine').forEach(r => {
    const pt: Parte = { ruolo: String(r.ruolo), nome: String(r.nome), prov: Number(r.prov), perc: r.perc == null ? null : Number(r.perc), rate: [] };
    parti.set(Number(r.id), pt);
    byId.get(String(r.pratica_id))?.parti.push(pt);
  });
  rows(db, 'SELECT * FROM voci ORDER BY parte_id, ordine').forEach(r => {
    const v: Voce = {
      id: String(r.id), voce: String(r.voce), descr: String(r.descr ?? ''), importo: Number(r.importo), scadenza: String(r.scadenza),
      fattura: r.fattura_n != null && r.fattura_data != null ? { n: String(r.fattura_n), data: String(r.fattura_data) } : null,
      incasso: r.incasso == null ? null : String(r.incasso),
      agente: r.agente == null ? null : String(r.agente),
      rimborso: r.rimborso == null ? 0 : Number(r.rimborso),
      modalita: r.modalita == null ? null : String(r.modalita),
    };
    parti.get(Number(r.parte_id))?.rate.push(v);
  });
  const config = defConfig();
  const agenti = rows(db, 'SELECT nome FROM agenti ORDER BY ordine').map(r => String(r.nome));
  if (agenti.length)
    config.agenti = agenti;
  try {
    const mod = rows(db, 'SELECT nome FROM modalita ORDER BY ordine').map(r => String(r.nome));
    if (mod.length)
      config.modalita = mod;
  }
  catch {
    /* archivio precedente alla 1.5: modalità predefinite */
  }
  const vc = rows(db, 'SELECT tipo, nome FROM voci_config ORDER BY tipo, ordine');
  TIPI.forEach(t => {
    const list = vc.filter(r => r.tipo === t).map(r => String(r.nome));
    if (list.length)
      config.voci[t] = list;
  });
  const preferenze = { ...PREF_DEFAULT, report: normalizzaReport(null) };
  rows(db, 'SELECT chiave, valore FROM preferenze').forEach(r => {
    const v = String(r.valore);
    if (r.chiave === 'giorniAvviso')
      preferenze.giorniAvviso = Math.max(0, parseInt(v) || 0);
    if (r.chiave === 'nascondiConcluse')
      preferenze.nascondiConcluse = v === '1';
    if (r.chiave === 'mostraAgente')
      preferenze.mostraAgente = v === '1';
    if (r.chiave === 'usaFatture')
      preferenze.usaFatture = v === '1';
    if (r.chiave === 'report') {
      try {
        preferenze.report = normalizzaReport(JSON.parse(v));
      }
      catch { /* valori predefiniti */ }
    }
  });
  // Scadenziario (tabelle assenti negli archivi precedenti alla 1.8)
  let attivita: Attivita[] = [];
  let scad = scadDefault();
  try {
    const subs = new Map<string, SottoAttivita[]>();
    rows(db, 'SELECT * FROM sottoattivita ORDER BY attivita_id, position').forEach(r => {
      const k = String(r.attivita_id);
      subs.set(k, [...(subs.get(k) || []), { id: String(r.id), text: String(r.text), done: !!r.done }]);
    });
    attivita = rows(db, 'SELECT * FROM attivita ORDER BY ordine').map(r => {
      let extra: Record<string, unknown> = {};
      try {
        extra = JSON.parse(String(r.extra ?? '{}')) || {};
      }
      catch { /* campi aggiuntivi illeggibili: valori predefiniti */ }
      return normalizzaAttivita({
        ...extra,
        id: String(r.id), title: String(r.title), date: String(r.date), cat: String(r.cat), prio: String(r.prio) as Prio,
        status: String(r.status) as StatoAttivita, reminder: String(r.reminder), notes: String(r.notes ?? ''),
        subs: subs.get(String(r.id)) || [], praticaId: String(r.pratica_id ?? ''), progettoId: String(r.progetto_id ?? ''), contrattoId: String(r.contratto_id ?? ''), compravenditaId: String(r.compravendita_id ?? ''), completedAt: r.completed_at == null ? null : String(r.completed_at),
      });
    });
    const sc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'scadenziario'")[0];
    if (sc)
      scad = normalizzaScad(JSON.parse(String(sc.valore)));
  }
  catch {
    /* archivio senza scadenziario */
  }
  // Progetti immobiliari (tabella assente negli archivi precedenti alla 2.0)
  let progetti: Progetto[] = [];
  try {
    progetti = rows(db, 'SELECT dati FROM progetti ORDER BY ordine').map(r => normalizzaProgetto(JSON.parse(String(r.dati))));
  }
  catch {
    /* archivio senza progetti */
  }
  let progCfg = progCfgDefault();
  try {
    const pc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'progetti'")[0];
    if (pc)
      progCfg = normalizzaProgCfg(JSON.parse(String(pc.valore)));
  }
  catch { /* valori predefiniti */ }
  // Locazioni (tabella assente negli archivi precedenti alla 2.2)
  let loc = locVuote();
  let locCfg = locCfgDefault();
  try {
    const g: Record<string, unknown[]> = { proprietari: [], inquilini: [], immobili: [], contratti: [] };
    rows(db, 'SELECT tipo, dati FROM locazioni ORDER BY tipo, ordine').forEach(r => g[String(r.tipo)]?.push(JSON.parse(String(r.dati))));
    loc = normalizzaLoc(g);
    const lc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'locazioni'")[0];
    if (lc)
      locCfg = normalizzaLocCfg(JSON.parse(String(lc.valore)));
  }
  catch { /* archivio senza locazioni */ }
  // Compravendite (tabella assente negli archivi precedenti alla 2.9)
  let cv: Compravendita[] = [];
  let cvCfg = cvCfgDefault();
  try {
    cv = rows(db, 'SELECT dati FROM compravendite ORDER BY ordine').map(r => normalizzaCv(JSON.parse(String(r.dati))));
    const cc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'compravendite'")[0];
    if (cc)
      cvCfg = normalizzaCvCfg(JSON.parse(String(cc.valore)));
  }
  catch { /* archivio senza compravendite */ }
  let fisco = parametriDefault();
  try {
    const fc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'fisco'")[0];
    if (fc)
      fisco = normalizzaParametri(JSON.parse(String(fc.valore)));
  }
  catch { /* valori predefiniti */ }
  // Contatti della rubrica (tabella assente negli archivi precedenti alla 2.17)
  let contatti: Contatto[] = [];
  let rubricaCfg = rubricaCfgDefault();
  try {
    contatti = rows(db, 'SELECT dati FROM contatti ORDER BY ordine').map(r => normalizzaContatto(JSON.parse(String(r.dati))));
    const rc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'rubrica'")[0];
    if (rc)
      rubricaCfg = normalizzaRubricaCfg(JSON.parse(String(rc.valore)));
  }
  catch { /* archivio senza contatti */ }
  return { fisco, cv, cvCfg, pratiche, progetti, config, preferenze, attivita, scad, progCfg, loc, locCfg, contatti, rubricaCfg };
}
export function writeAll(db: Database, data: AppData) {
  db.run('BEGIN');
  try {
    ['voci', 'parti', 'pratiche', 'agenti', 'modalita', 'voci_config', 'preferenze', 'sottoattivita', 'attivita', 'progetti', 'locazioni', 'compravendite', 'contatti'].forEach(t => db.run(`DELETE FROM ${t}`));
    (data.contatti || []).forEach((c, i) => db.run('INSERT INTO contatti VALUES (?,?,?)', [c.id, i, JSON.stringify(c)]));
    db.run('INSERT INTO preferenze VALUES (?,?)', ['rubrica', JSON.stringify(normalizzaRubricaCfg(data.rubricaCfg))]);
    (data.cv || []).forEach((c, i) => db.run('INSERT INTO compravendite VALUES (?,?,?)', [c.id, i, JSON.stringify(c)]));
    db.run('INSERT INTO preferenze VALUES (?,?)', ['compravendite', JSON.stringify(normalizzaCvCfg(data.cvCfg))]);
    (data.progetti || []).forEach((p, i) => db.run('INSERT INTO progetti VALUES (?,?,?)', [p.id, i, JSON.stringify(p)]));
    const insA = db.prepare('INSERT INTO attivita (id, ordine, title, date, cat, prio, status, reminder, notes, pratica_id, completed_at, progetto_id, contratto_id, compravendita_id, extra) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    const insS = db.prepare('INSERT INTO sottoattivita VALUES (?,?,?,?,?)');
    (data.attivita || []).forEach((a, i) => {
      const extra = { time: a.time || '', recur: a.recur || null, labels: a.labels || [], commenti: a.commenti || [], sezioneId: a.sezioneId || '', auto: a.auto || {} };
      insA.run([a.id, i, a.title, a.date || '', a.cat, a.prio, a.status, a.reminder, a.notes || '', a.praticaId || '', a.completedAt, a.progettoId || '', a.contrattoId || '', a.compravenditaId || '', JSON.stringify(extra)]);
      a.subs.forEach((s, j) => insS.run([s.id, a.id, j, s.text, s.done ? 1 : 0]));
    });
    insA.free();
    insS.free();
    db.run('INSERT INTO preferenze VALUES (?,?)', ['scadenziario', JSON.stringify(normalizzaScad(data.scad))]);
    db.run('INSERT INTO preferenze VALUES (?,?)', ['progetti', JSON.stringify(normalizzaProgCfg(data.progCfg))]);
    db.run('INSERT INTO preferenze VALUES (?,?)', ['locazioni', JSON.stringify(normalizzaLocCfg(data.locCfg))]);
    db.run('INSERT INTO preferenze VALUES (?,?)', ['fisco', JSON.stringify(normalizzaParametri(data.fisco))]);
    const insL = db.prepare('INSERT INTO locazioni VALUES (?,?,?,?)');
    const loc = data.loc || locVuote();
    (['proprietari', 'inquilini', 'immobili', 'contratti'] as (keyof Locazioni)[]).forEach(t => (loc[t] as { id: string }[]).forEach((x, i) => insL.run([t, x.id, i, JSON.stringify(x)])));
    insL.free();
    const insP = db.prepare('INSERT INTO pratiche VALUES (?,?,?,?,?,?)');
    const insPt = db.prepare('INSERT INTO parti VALUES (?,?,?,?,?,?,?)');
    const insV = db.prepare('INSERT INTO voci (id, parte_id, ordine, voce, descr, importo, scadenza, fattura_n, fattura_data, incasso, agente, rimborso, modalita) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
    let ptId = 0;
    data.pratiche.forEach(p => {
      insP.run([p.id, p.rif, p.tipo, p.immobile, p.agente, p.aperta]);
      p.parti.forEach((pt, i) => {
        ptId++;
        insPt.run([ptId, p.id, i, pt.ruolo, pt.nome, pt.prov, pt.perc]);
        pt.rate.forEach((r, j) => insV.run([r.id, ptId, j, r.voce, r.descr || '', r.importo, r.scadenza, r.fattura?.n ?? null, r.fattura?.data ?? null, r.incasso, r.agente || null, r.rimborso || 0, r.incasso ? r.modalita || null : null]));
      });
    });
    insP.free();
    insPt.free();
    insV.free();
    data.config.agenti.forEach((a, i) => db.run('INSERT INTO agenti VALUES (?,?)', [a, i]));
    data.config.modalita.forEach((m, i) => db.run('INSERT INTO modalita VALUES (?,?)', [m, i]));
    TIPI.forEach(t => data.config.voci[t].forEach((v, i) => db.run('INSERT INTO voci_config VALUES (?,?,?)', [t, v, i])));
    const pr = data.preferenze;
    ([['giorniAvviso', String(pr.giorniAvviso)], ['nascondiConcluse', pr.nascondiConcluse ? '1' : '0'], ['mostraAgente', pr.mostraAgente ? '1' : '0'], ['usaFatture', pr.usaFatture ? '1' : '0'], ['report', JSON.stringify(normalizzaReport(pr.report))]] as [string, string][])
      .forEach(kv => db.run('INSERT INTO preferenze VALUES (?,?)', kv));
    db.run('COMMIT');
  }
  catch (e) {
    db.run('ROLLBACK');
    throw e;
  }
}
/** Aggiorna lo schema di archivi creati con versioni precedenti. Restituisce true se ha modificato qualcosa. */
export function migra(db: Database) {
  const colonne = rows(db, 'PRAGMA table_info(voci)').map(c => c.name);
  if (!colonne.length)
    return false;
  let mod = false;
  // 1.3: agente per singolo pagamento
  if (!colonne.includes('agente')) {
    db.run('ALTER TABLE voci ADD COLUMN agente TEXT');
    mod = true;
  }
  // 1.4: quota di rimborso; le categorie tipicamente di rimborso diventano rimborso pieno
  if (!colonne.includes('rimborso')) {
    db.run('ALTER TABLE voci ADD COLUMN rimborso REAL NOT NULL DEFAULT 0');
    db.run(`UPDATE voci SET rimborso = importo WHERE voce IN (${RIMBORSO_DEFAULT.map(() => '?').join(',')})`, RIMBORSO_DEFAULT);
    mod = true;
  }
  // 1.5: modalità di pagamento (i pagamenti già registrati restano "non indicata")
  if (!colonne.includes('modalita')) {
    db.run('ALTER TABLE voci ADD COLUMN modalita TEXT');
    mod = true;
  }
  // 2.0: attività collegate anche ai progetti immobiliari
  const colAtt = rows(db, 'PRAGMA table_info(attivita)').map(c => c.name);
  if (colAtt.length && !colAtt.includes('progetto_id')) {
    db.run("ALTER TABLE attivita ADD COLUMN progetto_id TEXT NOT NULL DEFAULT ''");
    mod = true;
  }
  // 2.2: attività collegate ai contratti di locazione
  if (colAtt.length && !rows(db, 'PRAGMA table_info(attivita)').some(c => c.name === 'contratto_id')) {
    db.run("ALTER TABLE attivita ADD COLUMN contratto_id TEXT NOT NULL DEFAULT ''");
    mod = true;
  }
  // 2.9: attività collegate alle compravendite
  if (colAtt.length && !rows(db, 'PRAGMA table_info(attivita)').some(c => c.name === 'compravendita_id')) {
    db.run("ALTER TABLE attivita ADD COLUMN compravendita_id TEXT NOT NULL DEFAULT ''");
    mod = true;
  }
  // 2.13: ora, ricorrenza, etichette, commenti e sezione delle attività
  if (colAtt.length && !rows(db, 'PRAGMA table_info(attivita)').some(c => c.name === 'extra')) {
    db.run("ALTER TABLE attivita ADD COLUMN extra TEXT NOT NULL DEFAULT '{}'");
    mod = true;
  }
  return mod;
}
export class Store {
  file: string;
  db!: Database;
  constructor(file: string) {
    this.file = file;
  }
  get dir() { return path.dirname(this.file); }
  /** @param versione versione del programma: al primo avvio di una versione nuova si salva una copia dell'archivio. */
  async open(versione?: string) {
    const SQL = await loadSqlJs();
    fs.mkdirSync(this.dir, { recursive: true });
    const exists = fs.existsSync(this.file);
    if (exists)
      this.backupGiornaliero();
    if (versione)
      this.backupAggiornamento(versione);
    this.db = exists ? new SQL.Database(fs.readFileSync(this.file)) : new SQL.Database();
    this.db.run(SCHEMA);
    // Aggiorna gli archivi creati con versioni precedenti
    if (migra(this.db) && exists)
      this.persist();
    this.db.run('INSERT OR REPLACE INTO meta VALUES (?,?)', ['schema_version', SCHEMA_VERSION]);
    if (!exists) {
      writeAll(this.db, { fisco: parametriDefault(), cv: [], cvCfg: cvCfgDefault(), pratiche: [], progetti: [], config: defConfig(), preferenze: { ...PREF_DEFAULT }, attivita: [], scad: scadDefault(), progCfg: progCfgDefault(), loc: locVuote(), locCfg: locCfgDefault(), contatti: [], rubricaCfg: rubricaCfgDefault() });
      this.persist();
    }
  }
  read() { return readAll(this.db); }
  write(data: AppData) {
    writeAll(this.db, data);
    this.persist();
  }
  /** Scrittura atomica: file temporaneo + rename. */
  persist() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, Buffer.from(this.db.export()));
    fs.renameSync(tmp, this.file);
  }
  exportTo(dest: string) { fs.writeFileSync(dest, Buffer.from(this.db.export())); }
  /** Sostituisce l'archivio con un backup, dopo averne verificato lo schema. */
  async importFrom(src: string) {
    const SQL = await loadSqlJs();
    const incoming = new SQL.Database(fs.readFileSync(src));
    let data: AppData;
    try {
      migra(incoming);
      data = readAll(incoming);
    }
    catch {
      incoming.close();
      throw new Error('Il file selezionato non è un archivio di CONTI Gestionale.');
    }
    incoming.close();
    this.backupGiornaliero(true);
    this.write(data);
    return data;
  }
  /**
   * Copia dell'archivio fatta prima che una nuova versione del programma lo usi (e lo aggiorni) per la prima volta,
   * in backup\aggiornamenti\ (ne conserva 10, non toccate dalla rotazione giornaliera). Restituisce il file creato.
   */
  backupAggiornamento(versione: string): string | null {
    const segno = path.join(this.dir, 'versione.txt');
    try {
      const prima = fs.existsSync(segno) ? fs.readFileSync(segno, 'utf8').trim() : '';
      if (prima === versione)
        return null;
      let dest: string | null = null;
      if (fs.existsSync(this.file)) {
        const dir = path.join(this.dir, 'backup', 'aggiornamenti');
        fs.mkdirSync(dir, { recursive: true });
        const d = new Date();
        const p2 = (n: number) => String(n).padStart(2, '0');
        const stamp = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}`;
        dest = path.join(dir, `${stamp} prima della ${versione}${prima ? ` (da ${prima})` : ''}.db`);
        fs.copyFileSync(this.file, dest);
        const files = fs.readdirSync(dir).filter(f => f.endsWith('.db')).sort();
        files.slice(0, Math.max(0, files.length - 10)).forEach(f => fs.unlinkSync(path.join(dir, f)));
      }
      fs.writeFileSync(segno, versione);
      return dest;
    }
    catch {
      return null; // non deve mai bloccare l'avvio
    }
  }
  /** Copia di sicurezza in backup\ (una al giorno, ne conserva 30). */
  backupGiornaliero(forza = false) {
    try {
      const dir = path.join(this.dir, 'backup');
      fs.mkdirSync(dir, { recursive: true });
      const d = new Date();
      const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dest = path.join(dir, `conti-pagamenti-${stamp}${forza ? '-' + d.getTime() : ''}.db`);
      if (!fs.existsSync(dest) && fs.existsSync(this.file))
        fs.copyFileSync(this.file, dest);
      const files = fs.readdirSync(dir).filter(f => f.endsWith('.db')).sort();
      files.slice(0, Math.max(0, files.length - 30)).forEach(f => fs.unlinkSync(path.join(dir, f)));
    }
    catch {
      /* il backup automatico non deve mai bloccare l'avvio */
    }
  }
}
