"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Store = void 0;
exports.loadSqlJs = loadSqlJs;
exports.readAll = readAll;
exports.writeAll = writeAll;
exports.migra = migra;
// Persistenza su file SQLite locale (sql.js, nessuna dipendenza nativa).
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const sql_js_1 = __importDefault(require("sql.js"));
const logic_1 = require("../src/logic");
const scad_1 = require("../src/scad");
const progetti_1 = require("../src/progetti");
const compravendite_1 = require("../src/compravendite");
const parametri_1 = require("../src/calcoli/parametri");
const locazioni_1 = require("../src/locazioni");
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
  contratto_id TEXT NOT NULL DEFAULT ''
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
`;
let SQL = null;
async function loadSqlJs() {
    if (!SQL) {
        const wasm = node_fs_1.default.readFileSync(require.resolve('sql.js/dist/sql-wasm.wasm'));
        SQL = await (0, sql_js_1.default)({ wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) });
    }
    return SQL;
}
function rows(db, sql, params = []) {
    const st = db.prepare(sql);
    st.bind(params);
    const out = [];
    while (st.step())
        out.push(st.getAsObject());
    st.free();
    return out;
}
/** Legge l'intero archivio da un database aperto. Lancia un errore se lo schema non è valido. */
function readAll(db) {
    const pratiche = rows(db, 'SELECT * FROM pratiche').map(p => ({
        id: String(p.id), rif: String(p.rif), tipo: p.tipo, immobile: String(p.immobile),
        agente: String(p.agente), aperta: String(p.aperta), parti: [],
    }));
    const byId = new Map(pratiche.map(p => [p.id, p]));
    const parti = new Map();
    rows(db, 'SELECT * FROM parti ORDER BY pratica_id, ordine').forEach(r => {
        const pt = { ruolo: String(r.ruolo), nome: String(r.nome), prov: Number(r.prov), perc: r.perc == null ? null : Number(r.perc), rate: [] };
        parti.set(Number(r.id), pt);
        byId.get(String(r.pratica_id))?.parti.push(pt);
    });
    rows(db, 'SELECT * FROM voci ORDER BY parte_id, ordine').forEach(r => {
        const v = {
            id: String(r.id), voce: String(r.voce), descr: String(r.descr ?? ''), importo: Number(r.importo), scadenza: String(r.scadenza),
            fattura: r.fattura_n != null && r.fattura_data != null ? { n: String(r.fattura_n), data: String(r.fattura_data) } : null,
            incasso: r.incasso == null ? null : String(r.incasso),
            agente: r.agente == null ? null : String(r.agente),
            rimborso: r.rimborso == null ? 0 : Number(r.rimborso),
            modalita: r.modalita == null ? null : String(r.modalita),
        };
        parti.get(Number(r.parte_id))?.rate.push(v);
    });
    const config = (0, logic_1.defConfig)();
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
    logic_1.TIPI.forEach(t => {
        const list = vc.filter(r => r.tipo === t).map(r => String(r.nome));
        if (list.length)
            config.voci[t] = list;
    });
    const preferenze = { ...logic_1.PREF_DEFAULT, report: (0, logic_1.normalizzaReport)(null) };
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
                preferenze.report = (0, logic_1.normalizzaReport)(JSON.parse(v));
            }
            catch { /* valori predefiniti */ }
        }
    });
    // Scadenziario (tabelle assenti negli archivi precedenti alla 1.8)
    let attivita = [];
    let scad = (0, scad_1.scadDefault)();
    try {
        const subs = new Map();
        rows(db, 'SELECT * FROM sottoattivita ORDER BY attivita_id, position').forEach(r => {
            const k = String(r.attivita_id);
            subs.set(k, [...(subs.get(k) || []), { id: String(r.id), text: String(r.text), done: !!r.done }]);
        });
        attivita = rows(db, 'SELECT * FROM attivita ORDER BY ordine').map(r => ({
            id: String(r.id), title: String(r.title), date: String(r.date), cat: String(r.cat), prio: String(r.prio),
            status: String(r.status), reminder: String(r.reminder), notes: String(r.notes ?? ''),
            subs: subs.get(String(r.id)) || [], praticaId: String(r.pratica_id ?? ''), progettoId: String(r.progetto_id ?? ''), contrattoId: String(r.contratto_id ?? ''), compravenditaId: String(r.compravendita_id ?? ''), completedAt: r.completed_at == null ? null : String(r.completed_at),
        }));
        const sc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'scadenziario'")[0];
        if (sc)
            scad = (0, scad_1.normalizzaScad)(JSON.parse(String(sc.valore)));
    }
    catch {
        /* archivio senza scadenziario */
    }
    // Progetti immobiliari (tabella assente negli archivi precedenti alla 2.0)
    let progetti = [];
    try {
        progetti = rows(db, 'SELECT dati FROM progetti ORDER BY ordine').map(r => (0, progetti_1.normalizzaProgetto)(JSON.parse(String(r.dati))));
    }
    catch {
        /* archivio senza progetti */
    }
    let progCfg = (0, progetti_1.progCfgDefault)();
    try {
        const pc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'progetti'")[0];
        if (pc)
            progCfg = (0, progetti_1.normalizzaProgCfg)(JSON.parse(String(pc.valore)));
    }
    catch { /* valori predefiniti */ }
    // Locazioni (tabella assente negli archivi precedenti alla 2.2)
    let loc = (0, locazioni_1.locVuote)();
    let locCfg = (0, locazioni_1.locCfgDefault)();
    try {
        const g = { proprietari: [], inquilini: [], immobili: [], contratti: [] };
        rows(db, 'SELECT tipo, dati FROM locazioni ORDER BY tipo, ordine').forEach(r => g[String(r.tipo)]?.push(JSON.parse(String(r.dati))));
        loc = (0, locazioni_1.normalizzaLoc)(g);
        const lc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'locazioni'")[0];
        if (lc)
            locCfg = (0, locazioni_1.normalizzaLocCfg)(JSON.parse(String(lc.valore)));
    }
    catch { /* archivio senza locazioni */ }
    // Compravendite (tabella assente negli archivi precedenti alla 2.9)
    let cv = [];
    let cvCfg = (0, compravendite_1.cvCfgDefault)();
    try {
        cv = rows(db, 'SELECT dati FROM compravendite ORDER BY ordine').map(r => (0, compravendite_1.normalizzaCv)(JSON.parse(String(r.dati))));
        const cc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'compravendite'")[0];
        if (cc)
            cvCfg = (0, compravendite_1.normalizzaCvCfg)(JSON.parse(String(cc.valore)));
    }
    catch { /* archivio senza compravendite */ }
    let fisco = (0, parametri_1.parametriDefault)();
    try {
        const fc = rows(db, "SELECT valore FROM preferenze WHERE chiave = 'fisco'")[0];
        if (fc)
            fisco = (0, parametri_1.normalizzaParametri)(JSON.parse(String(fc.valore)));
    }
    catch { /* valori predefiniti */ }
    return { fisco, cv, cvCfg, pratiche, progetti, config, preferenze, attivita, scad, progCfg, loc, locCfg };
}
function writeAll(db, data) {
    db.run('BEGIN');
    try {
        ['voci', 'parti', 'pratiche', 'agenti', 'modalita', 'voci_config', 'preferenze', 'sottoattivita', 'attivita', 'progetti', 'locazioni', 'compravendite'].forEach(t => db.run(`DELETE FROM ${t}`));
        (data.cv || []).forEach((c, i) => db.run('INSERT INTO compravendite VALUES (?,?,?)', [c.id, i, JSON.stringify(c)]));
        db.run('INSERT INTO preferenze VALUES (?,?)', ['compravendite', JSON.stringify((0, compravendite_1.normalizzaCvCfg)(data.cvCfg))]);
        (data.progetti || []).forEach((p, i) => db.run('INSERT INTO progetti VALUES (?,?,?)', [p.id, i, JSON.stringify(p)]));
        const insA = db.prepare('INSERT INTO attivita (id, ordine, title, date, cat, prio, status, reminder, notes, pratica_id, completed_at, progetto_id, contratto_id, compravendita_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
        const insS = db.prepare('INSERT INTO sottoattivita VALUES (?,?,?,?,?)');
        (data.attivita || []).forEach((a, i) => {
            insA.run([a.id, i, a.title, a.date, a.cat, a.prio, a.status, a.reminder, a.notes || '', a.praticaId || '', a.completedAt, a.progettoId || '', a.contrattoId || '', a.compravenditaId || '']);
            a.subs.forEach((s, j) => insS.run([s.id, a.id, j, s.text, s.done ? 1 : 0]));
        });
        insA.free();
        insS.free();
        db.run('INSERT INTO preferenze VALUES (?,?)', ['scadenziario', JSON.stringify((0, scad_1.normalizzaScad)(data.scad))]);
        db.run('INSERT INTO preferenze VALUES (?,?)', ['progetti', JSON.stringify((0, progetti_1.normalizzaProgCfg)(data.progCfg))]);
        db.run('INSERT INTO preferenze VALUES (?,?)', ['locazioni', JSON.stringify((0, locazioni_1.normalizzaLocCfg)(data.locCfg))]);
        db.run('INSERT INTO preferenze VALUES (?,?)', ['fisco', JSON.stringify((0, parametri_1.normalizzaParametri)(data.fisco))]);
        const insL = db.prepare('INSERT INTO locazioni VALUES (?,?,?,?)');
        const loc = data.loc || (0, locazioni_1.locVuote)();
        ['proprietari', 'inquilini', 'immobili', 'contratti'].forEach(t => loc[t].forEach((x, i) => insL.run([t, x.id, i, JSON.stringify(x)])));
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
        logic_1.TIPI.forEach(t => data.config.voci[t].forEach((v, i) => db.run('INSERT INTO voci_config VALUES (?,?,?)', [t, v, i])));
        const pr = data.preferenze;
        [['giorniAvviso', String(pr.giorniAvviso)], ['nascondiConcluse', pr.nascondiConcluse ? '1' : '0'], ['mostraAgente', pr.mostraAgente ? '1' : '0'], ['usaFatture', pr.usaFatture ? '1' : '0'], ['report', JSON.stringify((0, logic_1.normalizzaReport)(pr.report))]]
            .forEach(kv => db.run('INSERT INTO preferenze VALUES (?,?)', kv));
        db.run('COMMIT');
    }
    catch (e) {
        db.run('ROLLBACK');
        throw e;
    }
}
/** Aggiorna lo schema di archivi creati con versioni precedenti. Restituisce true se ha modificato qualcosa. */
function migra(db) {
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
        db.run(`UPDATE voci SET rimborso = importo WHERE voce IN (${logic_1.RIMBORSO_DEFAULT.map(() => '?').join(',')})`, logic_1.RIMBORSO_DEFAULT);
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
    return mod;
}
class Store {
    file;
    db;
    constructor(file) {
        this.file = file;
    }
    get dir() { return node_path_1.default.dirname(this.file); }
    async open() {
        const SQL = await loadSqlJs();
        node_fs_1.default.mkdirSync(this.dir, { recursive: true });
        const exists = node_fs_1.default.existsSync(this.file);
        if (exists)
            this.backupGiornaliero();
        this.db = exists ? new SQL.Database(node_fs_1.default.readFileSync(this.file)) : new SQL.Database();
        this.db.run(SCHEMA);
        // Aggiorna gli archivi creati con versioni precedenti
        if (migra(this.db) && exists)
            this.persist();
        this.db.run('INSERT OR REPLACE INTO meta VALUES (?,?)', ['schema_version', SCHEMA_VERSION]);
        if (!exists) {
            writeAll(this.db, { fisco: (0, parametri_1.parametriDefault)(), cv: [], cvCfg: (0, compravendite_1.cvCfgDefault)(), pratiche: [], progetti: [], config: (0, logic_1.defConfig)(), preferenze: { ...logic_1.PREF_DEFAULT }, attivita: [], scad: (0, scad_1.scadDefault)(), progCfg: (0, progetti_1.progCfgDefault)(), loc: (0, locazioni_1.locVuote)(), locCfg: (0, locazioni_1.locCfgDefault)() });
            this.persist();
        }
    }
    read() { return readAll(this.db); }
    write(data) {
        writeAll(this.db, data);
        this.persist();
    }
    /** Scrittura atomica: file temporaneo + rename. */
    persist() {
        const tmp = this.file + '.tmp';
        node_fs_1.default.writeFileSync(tmp, Buffer.from(this.db.export()));
        node_fs_1.default.renameSync(tmp, this.file);
    }
    exportTo(dest) { node_fs_1.default.writeFileSync(dest, Buffer.from(this.db.export())); }
    /** Sostituisce l'archivio con un backup, dopo averne verificato lo schema. */
    async importFrom(src) {
        const SQL = await loadSqlJs();
        const incoming = new SQL.Database(node_fs_1.default.readFileSync(src));
        let data;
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
    /** Copia di sicurezza in backup\ (una al giorno, ne conserva 30). */
    backupGiornaliero(forza = false) {
        try {
            const dir = node_path_1.default.join(this.dir, 'backup');
            node_fs_1.default.mkdirSync(dir, { recursive: true });
            const d = new Date();
            const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const dest = node_path_1.default.join(dir, `conti-pagamenti-${stamp}${forza ? '-' + d.getTime() : ''}.db`);
            if (!node_fs_1.default.existsSync(dest) && node_fs_1.default.existsSync(this.file))
                node_fs_1.default.copyFileSync(this.file, dest);
            const files = node_fs_1.default.readdirSync(dir).filter(f => f.endsWith('.db')).sort();
            files.slice(0, Math.max(0, files.length - 30)).forEach(f => node_fs_1.default.unlinkSync(node_path_1.default.join(dir, f)));
        }
        catch {
            /* il backup automatico non deve mai bloccare l'avvio */
        }
    }
}
exports.Store = Store;
