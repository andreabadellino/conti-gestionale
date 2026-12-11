"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canoneAdeguato = exports.variazioneIstat = exports.nomeMese = exports.istatPct = exports.durataMesi = exports.GRUPPI_URGENZA = exports.STATO_AD = exports.sommaQuote = exports.fmtQuota = exports.haInquilino = exports.haProprietario = exports.inquiliniDi = exports.etichettaImmobile = exports.indirizzoImmobile = exports.normalizza = exports.locVuote = exports.categoriaPerTipologia = exports.CATEGORIE_CATASTALI = exports.locCfgDefault = exports.RICORRENTI = exports.TIPI_ADEMPIMENTO_DEFAULT = void 0;
exports.normalizzaLocCfg = normalizzaLocCfg;
exports.aliquotaComune = aliquotaComune;
exports.moltiplicatore = moltiplicatore;
exports.imuImmobile = imuImmobile;
exports.nuovoSoggetto = nuovoSoggetto;
exports.nuovoImmobile = nuovoImmobile;
exports.normalizzaLoc = normalizzaLoc;
exports.elencoNomi = elencoNomi;
exports.proprietariDi = proprietariDi;
exports.quoteUguali = quoteUguali;
exports.contesto = contesto;
exports.labelAdempimento = labelAdempimento;
exports.urgenza = urgenza;
exports.statoContratto = statoContratto;
exports.tuttiAdempimenti = tuttiAdempimenti;
exports.nextRifContratto = nextRifContratto;
exports.registroContratto = registroContratto;
exports.impostaAdempimento = impostaAdempimento;
exports.nuovoAdempimento = nuovoAdempimento;
exports.prossimaAnnualita = prossimaAnnualita;
exports.adempimentiIniziali = adempimentiIniziali;
exports.cambiaStato = cambiaStato;
exports.meseRiferimento = meseRiferimento;
exports.proposteIstat = proposteIstat;
exports.applicaIstat = applicaIstat;
exports.saltaIstat = saltaIstat;
exports.daNotificareIstat = daNotificareIstat;
exports.icsAdempimenti = icsAdempimenti;
exports.daNotificareLoc = daNotificareLoc;
exports.seedLocazioni = seedLocazioni;
// Locazioni: regole ricavate dal prototipo "Scadenziario Contratti" (classe Component).
const logic_1 = require("./logic");
const scad_1 = require("./scad");
const documenti_1 = require("./documenti");
const calcoli_1 = require("./calcoli");
// ---------- Impostazioni ----------
exports.TIPI_ADEMPIMENTO_DEFAULT = [
    { key: 'registrazione', label: 'Registrazione contratto' },
    { key: 'imposta', label: 'Imposta di registro annuale' },
    { key: 'istat', label: 'Adeguamento ISTAT canone' },
    { key: 'proroga', label: 'Proroga / Rinnovo / Disdetta' },
    { key: 'scadenza', label: 'Scadenza contratto' },
    { key: 'cedolare', label: 'Opzione cedolare secca' },
    { key: 'comunicazione', label: 'Comunicazione al cliente' },
    { key: 'cessazione', label: 'Cessazione e restituzione' },
];
/** Tipi che si ripetono ogni anno: completandoli si crea l'annualità successiva. */
exports.RICORRENTI = ['imposta', 'istat'];
const locCfgDefault = () => ({
    tipologieImmobile: ['Appartamento', 'Villetta', 'Negozio', 'Ufficio', 'Magazzino', 'Box auto'],
    tipiContratto: ['Residenziale 4+4', 'Residenziale 3+2', 'Transitorio 18 mesi', 'Commerciale 6+6', 'Uso foresteria', 'Locazione box'],
    adempimenti: exports.TIPI_ADEMPIMENTO_DEFAULT.map(x => ({ ...x })),
    classiEnergetiche: ['A4', 'A3', 'A2', 'A1', 'B', 'C', 'D', 'E', 'F', 'G'],
    aliquoteImu: [
        { comune: 'Bra', anno: 2026, aliquota: 10.6 },
        { comune: 'Alba', anno: 2026, aliquota: 10.6 },
        { comune: 'Cherasco', anno: 2026, aliquota: 9.6 },
    ],
    giorniRegistrazione: 30,
    ricorrenti: true,
    notifiche: true,
    modelli: (0, documenti_1.modelliDefault)(),
    indiciIstat: [],
});
exports.locCfgDefault = locCfgDefault;
const str = (v, def = '') => (typeof v === 'string' ? v : v == null ? def : String(v));
const lista = (v, def) => {
    const l = Array.isArray(v) ? v.map(x => str(x).trim()).filter(Boolean) : [];
    return l.length ? [...new Set(l)] : def;
};
const numN = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
function normalizzaLocCfg(x) {
    const d = (0, exports.locCfgDefault)();
    if (!x || typeof x !== 'object')
        return d;
    const o = x;
    const ad = Array.isArray(o.adempimenti)
        ? o.adempimenti.filter(a => a && typeof a.key === 'string' && a.key && typeof a.label === 'string').map(a => ({ key: a.key, label: a.label }))
        : [];
    return {
        tipologieImmobile: lista(o.tipologieImmobile, d.tipologieImmobile),
        tipiContratto: lista(o.tipiContratto, d.tipiContratto),
        adempimenti: ad.length ? ad : d.adempimenti,
        classiEnergetiche: lista(o.classiEnergetiche, d.classiEnergetiche),
        aliquoteImu: Array.isArray(o.aliquoteImu)
            ? o.aliquoteImu.filter(a => a && typeof a.comune === 'string').map(a => ({ comune: a.comune, anno: Math.round(+a.anno || 0), aliquota: +a.aliquota || 0 }))
            : d.aliquoteImu,
        giorniRegistrazione: Math.max(0, Math.min(365, Math.round(numN(o.giorniRegistrazione) ?? d.giorniRegistrazione))),
        ricorrenti: typeof o.ricorrenti === 'boolean' ? o.ricorrenti : d.ricorrenti,
        notifiche: typeof o.notifiche === 'boolean' ? o.notifiche : d.notifiche,
        modelli: o.modelli === undefined ? d.modelli : (0, documenti_1.normalizzaModelli)(o.modelli),
        indiciIstat: Array.isArray(o.indiciIstat)
            ? o.indiciIstat.filter(x => x && /^\d{4}-\d{2}$/.test(String(x.mese)) && Number.isFinite(+x.variazione)).map(x => ({ mese: String(x.mese), variazione: +x.variazione }))
                .sort((a, b) => b.mese.localeCompare(a.mese))
            : [],
    };
}
/** Aliquota IMU (‰) del comune: quella dell'anno più recente; null se non impostata. */
function aliquotaComune(cfg, comune) {
    const c = comune.trim().toLowerCase();
    if (!c)
        return null;
    const r = cfg.aliquoteImu.filter(a => a.comune.trim().toLowerCase() === c).sort((a, b) => b.anno - a.anno)[0];
    return r ? r.aliquota : null;
}
exports.CATEGORIE_CATASTALI = ['A/1', 'A/2', 'A/3', 'A/4', 'A/5', 'A/6', 'A/7', 'A/8', 'A/9', 'A/10', 'A/11', 'B/1', 'C/1', 'C/2', 'C/3', 'C/4', 'C/5', 'C/6', 'C/7', 'D', 'D/5'];
const CAT_PER_TIPOLOGIA = { Appartamento: 'A/2', Villetta: 'A/7', Negozio: 'C/1', Ufficio: 'A/10', Magazzino: 'C/2', 'Box auto': 'C/6' };
const categoriaPerTipologia = (t) => CAT_PER_TIPOLOGIA[t] || '';
exports.categoriaPerTipologia = categoriaPerTipologia;
/** Moltiplicatore catastale IMU per categoria (rendita rivalutata del 5%). */
function moltiplicatore(cat) {
    const c = cat.toUpperCase().replace(/\s/g, '');
    if (!c)
        return null;
    if (c === 'A/10' || c === 'D/5')
        return 80;
    if (c.startsWith('A') || ['C/2', 'C/6', 'C/7'].includes(c))
        return 160;
    if (c.startsWith('B') || ['C/3', 'C/4', 'C/5'].includes(c))
        return 140;
    if (c === 'C/1')
        return 55;
    if (c.startsWith('D'))
        return 65;
    return null;
}
/** IMU annua stimata: rendita × 1,05 × moltiplicatore × aliquota ‰; null se mancano dati. */
function imuImmobile(m, cfg) {
    const molt = moltiplicatore(m.categoria);
    const aliquota = aliquotaComune(cfg, m.comune);
    if (!m.rc || molt == null || aliquota == null)
        return null;
    return { imu: Math.round(m.rc * 1.05 * molt * aliquota) / 1000, aliquota, molt };
}
// ---------- Normalizzazione ----------
const locVuote = () => ({ proprietari: [], inquilini: [], immobili: [], contratti: [] });
exports.locVuote = locVuote;
function nuovoSoggetto(extra = {}) {
    return { id: (0, logic_1.uid)(), nome: '', tipo: 'Persona fisica', doc: '', tel: '', email: '', residenza: '', note: '', ...extra };
}
function nuovoImmobile(extra = {}) {
    return { id: (0, logic_1.uid)(), proprietari: [], indirizzo: '', civico: '', comune: '', tipologia: '', piano: '', mq: null, vani: '', classe: '', categoria: '', rc: null, foglio: '', particella: '', sub: '', note: '', ...extra };
}
function soggetto(x) {
    return {
        id: str(x.id) || (0, logic_1.uid)(), nome: str(x.nome ?? x.name), tipo: (x.tipo === 'Società' ? 'Società' : 'Persona fisica'),
        doc: str(x.doc), tel: str(x.tel), email: str(x.email), residenza: str(x.residenza), note: str(x.note),
    };
}
/** Proprietari con quota; fino alla 2.5 c'era un solo `proprietarioId` (quota 100%). */
function quote(x) {
    if (Array.isArray(x.proprietari)) {
        return x.proprietari.filter(q => q && str(q.id))
            .map(q => ({ id: str(q.id), quota: Number.isFinite(+q.quota) ? Math.max(0, Math.min(100, +q.quota)) : 0 }));
    }
    return str(x.proprietarioId) ? [{ id: str(x.proprietarioId), quota: 100 }] : [];
}
function immobile(x) {
    const { proprietarioId: _old, ...base } = { ...nuovoImmobile(), ...Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === 'string')) };
    return { ...base, id: str(x.id) || (0, logic_1.uid)(), proprietari: quote(x), mq: numN(x.mq), rc: numN(x.rc) };
}
const STATI_AD = ['da_fare', 'in_corso', 'completato'];
function adempimento(x) {
    const stato = STATI_AD.includes(x.stato) ? x.stato : 'da_fare';
    return {
        id: str(x.id) || (0, logic_1.uid)(), tipo: str(x.tipo) || 'custom', etichetta: str(x.etichetta), scadenza: str(x.scadenza),
        stato, completatoIl: stato === 'completato' ? str(x.completatoIl) || null : null, note: str(x.note),
    };
}
function contratto(x) {
    return {
        id: str(x.id) || (0, logic_1.uid)(), rif: str(x.rif), immobileId: str(x.immobileId), tipo: str(x.tipo),
        // fino alla 2.5 un solo `inquilinoId`
        inquilini: Array.isArray(x.inquilini) ? [...new Set(x.inquilini.map(v => str(v)).filter(Boolean))] : str(x.inquilinoId) ? [str(x.inquilinoId)] : [],
        canone: +x.canone || 0, deposito: numN(x.deposito), cedolare: !!x.cedolare,
        inizio: str(x.inizio), scadenza: str(x.scadenza), codiceReg: str(x.codiceReg), stato: x.stato === 'cessato' ? 'cessato' : 'attivo',
        praticaId: str(x.praticaId), note: str(x.note), identificativo: x.identificativo ? str(x.identificativo) : undefined,
        istatPct: numN(x.istatPct) != null ? Math.max(0, Math.min(100, numN(x.istatPct))) : undefined,
        ultimoIstat: x.ultimoIstat ? str(x.ultimoIstat) : undefined,
        registro: x.registro && typeof x.registro === 'object' ? (r => ({
            tipo: calcoli_1.TIPI_LOCAZIONE.some(t => t.key === r.tipo) ? r.tipo : 'abitativo', concordato: !!r.concordato, unica: !!r.unica,
        }))(x.registro) : undefined,
        allegati: Array.isArray(x.allegati) ? x.allegati.filter(a => a && a.file).map(a => ({ nome: str(a.nome), file: str(a.file) })) : undefined,
        adempimenti: Array.isArray(x.adempimenti) ? x.adempimenti.map(a => adempimento(a)) : [],
        storico: Array.isArray(x.storico) ? x.storico.map(s => ({ data: str(s.data), testo: str(s.testo) })) : [],
    };
}
function normalizzaLoc(x) {
    const o = (x && typeof x === 'object' ? x : {});
    const arr = (k) => (Array.isArray(o[k]) ? o[k] : []);
    return {
        proprietari: arr('proprietari').map(soggetto),
        inquilini: arr('inquilini').map(soggetto),
        immobili: arr('immobili').map(immobile),
        contratti: arr('contratti').map(contratto),
    };
}
exports.normalizza = { soggetto, immobile, contratto };
// ---------- Etichette e ricerche ----------
const indirizzoImmobile = (m) => m ? [m.indirizzo, m.civico].filter(Boolean).join(' ') : '—';
exports.indirizzoImmobile = indirizzoImmobile;
const etichettaImmobile = (m) => m ? `${(0, exports.indirizzoImmobile)(m)}${m.comune ? ', ' + m.comune : ''}` : 'Immobile non trovato';
exports.etichettaImmobile = etichettaImmobile;
/** Elenco di nomi leggibile: "A", "A e B", "A, B e C". */
function elencoNomi(xs, vuoto = '—') {
    const n = xs.filter((x) => !!x).map(x => x.nome || 'Senza nome');
    return !n.length ? vuoto : n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
}
/** Proprietari dell'immobile con la loro quota (in %). */
function proprietariDi(loc, imm) {
    return (imm?.proprietari || []).flatMap(q => {
        const s = loc.proprietari.find(p => p.id === q.id);
        return s ? [{ s, quota: q.quota }] : [];
    });
}
const inquiliniDi = (loc, c) => (c?.inquilini || []).map(id => loc.inquilini.find(t => t.id === id)).filter((t) => !!t);
exports.inquiliniDi = inquiliniDi;
const haProprietario = (imm, id) => imm.proprietari.some(q => q.id === id);
exports.haProprietario = haProprietario;
const haInquilino = (c, id) => c.inquilini.includes(id);
exports.haInquilino = haInquilino;
/** Etichetta di quota: "50%", "33,33%". */
const fmtQuota = (q) => `${String(Math.round(q * 100) / 100).replace('.', ',')}%`;
exports.fmtQuota = fmtQuota;
const sommaQuote = (qs) => Math.round(qs.reduce((a, q) => a + (+q.quota || 0), 0) * 100) / 100;
exports.sommaQuote = sommaQuote;
/** Quote uguali che sommano 100 (l'ultimo assorbe l'arrotondamento). */
function quoteUguali(ids) {
    const base = Math.floor((100 / Math.max(1, ids.length)) * 100) / 100;
    return ids.map((id, i) => ({ id, quota: i === ids.length - 1 ? Math.round((100 - base * (ids.length - 1)) * 100) / 100 : base }));
}
function contesto(loc, c) {
    const imm = loc.immobili.find(m => m.id === c.immobileId);
    const props = proprietariDi(loc, imm).map(x => x.s);
    const inqs = (0, exports.inquiliniDi)(loc, c);
    // prop/inq: primo intestatario; propNomi/inqNomi: tutti, per le etichette
    return { imm, props, inqs, prop: props[0], inq: inqs[0], propNomi: elencoNomi(props), inqNomi: elencoNomi(inqs) };
}
function labelAdempimento(cfg, a) {
    if (a.tipo === 'custom')
        return a.etichetta || 'Adempimento';
    return cfg.adempimenti.find(t => t.key === a.tipo)?.label || exports.TIPI_ADEMPIMENTO_DEFAULT.find(t => t.key === a.tipo)?.label || a.etichetta || a.tipo;
}
exports.STATO_AD = {
    da_fare: { label: 'Da fare', color: 'var(--ink-600)', bg: 'var(--paper-100)' },
    in_corso: { label: 'In corso', color: 'var(--info)', bg: 'var(--info-bg)' },
    completato: { label: 'Completato', color: 'var(--success)', bg: 'var(--success-bg)' },
};
exports.GRUPPI_URGENZA = [
    { key: 'scadute', label: 'Scadute', color: 'var(--danger)' },
    { key: 'settimana', label: 'Questa settimana', color: 'var(--warning)' },
    { key: 'mese', label: 'Entro il mese', color: 'var(--info)' },
    { key: 'prossime', label: 'Prossime', color: 'var(--ink-500)' },
    { key: 'completate', label: 'Completate', color: 'var(--success)' },
];
/** Urgenza: giorni residui rispetto a oggi (<0 scaduto; 0 oggi; ≤7 settimana; ≤30 mese). */
function urgenza(a, today) {
    const d = (0, logic_1.days)(today, a.scadenza);
    if (a.stato === 'completato')
        return { key: 'completate', label: a.completatoIl ? `Completato il ${(0, logic_1.fmtD)(a.completatoIl)}` : 'Completato', color: 'var(--success)', giorni: d };
    if (d < 0)
        return { key: 'scadute', label: `${-d} gg di ritardo`, color: 'var(--danger)', giorni: d };
    if (d === 0)
        return { key: 'settimana', label: 'Oggi', color: 'var(--danger)', giorni: d };
    if (d <= 7)
        return { key: 'settimana', label: d === 1 ? 'Domani' : `Tra ${d} gg`, color: 'var(--warning)', giorni: d };
    if (d <= 30)
        return { key: 'mese', label: `Tra ${d} gg`, color: 'var(--info)', giorni: d };
    return { key: 'prossime', label: `Tra ${d} gg`, color: 'var(--ink-500)', giorni: d };
}
/** Stato sintetico del contratto (badge nel dettaglio e negli elenchi). */
function statoContratto(c, today) {
    if (c.stato === 'cessato')
        return { label: 'Cessato', color: 'var(--ink-500)', bg: 'var(--paper-100)' };
    const aperti = c.adempimenti.filter(a => a.stato !== 'completato');
    if (aperti.some(a => a.scadenza < today))
        return { label: 'Scadenze in ritardo', color: 'var(--danger)', bg: 'var(--danger-bg)' };
    if ((c.scadenza && (0, logic_1.days)(today, c.scadenza) <= 90) || aperti.some(a => (0, logic_1.days)(today, a.scadenza) <= 7))
        return { label: 'In scadenza', color: 'var(--warning)', bg: 'var(--warning-bg)' };
    return { label: 'In regola', color: 'var(--success)', bg: 'var(--success-bg)' };
}
function tuttiAdempimenti(loc) {
    const out = [];
    loc.contratti.forEach(c => {
        const ctx = contesto(loc, c);
        c.adempimenti.forEach(a => out.push({ a, c, ...ctx }));
    });
    return out;
}
function nextRifContratto(contratti) {
    const n = Math.max(0, ...contratti.map(c => parseInt(c.rif.replace(/\D/g, '')) || 0));
    return `Rif. ${n + 1}`;
}
/** Impostazioni del registro del contratto; se non indicate si deducono da tipo di contratto e categoria dell'immobile. */
function registroContratto(c, imm) {
    if (c.registro)
        return c.registro;
    const t = c.tipo.toLowerCase();
    const cat = (imm?.categoria || (0, exports.categoriaPerTipologia)(imm?.tipologia || '') || '').toUpperCase();
    const abit = cat ? cat.startsWith('A/') && cat !== 'A/10' : !/commerc|negozio|uffic|box|garage|capannon/.test(t);
    return { tipo: abit && !/commerc/.test(t) ? 'abitativo' : 'non_abitativo', concordato: /3\s*\+\s*2|concordat|student/.test(t), unica: false };
}
/** Durata del contratto in mesi (senza scadenza: 12). */
const durataMesi = (c) => {
    if (!c.inizio || !c.scadenza || c.scadenza <= c.inizio)
        return 12;
    return Math.max(1, (0, calcoli_1.mesiTra)(c.inizio, (0, scad_1.addDays)(c.scadenza, 1)));
};
exports.durataMesi = durataMesi;
/**
 * Imposta di registro di un adempimento (registrazione o annualità), con i parametri fiscali:
 * arrotondata all'euro, minimo solo sulla prima annualità, concordato e unica soluzione.
 */
function impostaAdempimento(c, a, imm, P = calcoli_1.PARAMETRI_DEFAULT) {
    if (c.cedolare || !(c.canone > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(c.inizio) || !/^\d{4}-\d{2}-\d{2}$/.test(a.scadenza))
        return null;
    const rg = registroContratto(c, imm);
    const r = (0, calcoli_1.registroLocazione)({ canoneAnnuo: c.canone * 12, durataMesi: (0, exports.durataMesi)(c), tipo: rg.tipo, concordato: rg.concordato, unica: rg.unica, dataRegistrazione: c.inizio }, P);
    if (a.tipo === 'registrazione')
        return r.impostaRegistrazione;
    if (a.tipo !== 'imposta')
        return null;
    // annualità che inizia nell'anniversario precedente la scadenza del versamento
    const k = Math.max(1, Math.min(r.annualita.length, Math.floor((0, calcoli_1.mesiTra)(c.inizio, a.scadenza) / 12) + 1));
    return r.annualita[k - 1].imposta;
}
// ---------- Operazioni ----------
function nuovoAdempimento(extra = {}) {
    return { id: (0, logic_1.uid)(), tipo: 'comunicazione', etichetta: '', scadenza: '', stato: 'da_fare', completatoIl: null, note: '', ...extra };
}
/** Prima annualità successiva a `dopo` (anniversario della decorrenza), entro la scadenza. */
function prossimaAnnualita(c, dopo) {
    if (!c.inizio)
        return null;
    const [y, m, d] = c.inizio.split('-').map(Number);
    for (let k = 1; k < 100; k++) {
        const dt = new Date(y + k, m - 1, d);
        const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        if (c.scadenza && iso >= c.scadenza)
            return null;
        if (iso > dopo)
            return iso;
    }
    return null;
}
/** Adempimenti proposti alla creazione di un contratto. */
function adempimentiIniziali(c, cfg, today) {
    const out = [];
    const registrato = !!c.codiceReg.trim();
    out.push(nuovoAdempimento({
        tipo: 'registrazione', scadenza: (0, calcoli_1.slittaAlLavorativo)((0, scad_1.addDays)(c.inizio || today, cfg.giorniRegistrazione)),
        stato: registrato ? 'completato' : 'da_fare', completatoIl: registrato ? today : null,
        note: registrato ? '' : `Da registrare presso l'Agenzia delle Entrate entro ${cfg.giorniRegistrazione} giorni`,
    }));
    if (!c.cedolare && !c.registro?.unica) {
        // il versamento dell'annualità scade N giorni dopo l'anniversario (sabati e festivi slittano)
        const ann = prossimaAnnualita(c, (0, scad_1.addDays)(today < c.inizio ? c.inizio : today, -cfg.giorniRegistrazione - 1));
        if (ann)
            out.push(nuovoAdempimento({ tipo: 'imposta', scadenza: (0, calcoli_1.scadenzaAnnualita)(ann, cfg.giorniRegistrazione), note: `Versamento annualità ${ann.slice(0, 4)} (F24 Elide), entro ${cfg.giorniRegistrazione} giorni dall'anniversario` }));
    }
    if (c.scadenza)
        out.push(nuovoAdempimento({ tipo: 'scadenza', scadenza: c.scadenza, note: 'Verificare le intenzioni di rinnovo o disdetta' }));
    return out;
}
const prossimo = (s) => (s === 'da_fare' ? 'in_corso' : s === 'in_corso' ? 'completato' : 'da_fare');
/**
 * Cambia lo stato di un adempimento (senza `stato`: ciclo Da fare → In corso → Completato).
 * Al completamento scrive lo storico e, per i tipi annuali, crea l'annualità successiva.
 */
function cambiaStato(c, aid, cfg, today, stato) {
    const a = c.adempimenti.find(x => x.id === aid);
    if (!a)
        return c;
    const next = stato ?? prossimo(a.stato);
    if (next === a.stato)
        return c;
    const label = labelAdempimento(cfg, a);
    let adempimenti = c.adempimenti.map(x => (x.id === aid ? { ...x, stato: next, completatoIl: next === 'completato' ? today : null } : x));
    let storico = c.storico;
    if (next === 'completato') {
        storico = [...storico, { data: today, testo: `${label} — completato` }];
        if (cfg.ricorrenti && exports.RICORRENTI.includes(a.tipo) && c.stato === 'attivo') {
            const ann = prossimaAnnualita(c, a.scadenza);
            const succ = ann && a.tipo === 'imposta' ? (0, calcoli_1.scadenzaAnnualita)(ann, cfg.giorniRegistrazione) : ann;
            const note = ann && a.tipo === 'imposta' ? a.note.replace(/annualità \d{4}/, `annualità ${ann.slice(0, 4)}`) : a.note;
            if (succ && !c.adempimenti.some(x => x.tipo === a.tipo && x.scadenza === succ)) {
                adempimenti = [...adempimenti, nuovoAdempimento({ tipo: a.tipo, scadenza: succ, note })];
                storico = [...storico, { data: today, testo: `${label} — creata l'annualità del ${(0, logic_1.fmtD)(succ)}` }];
            }
        }
    }
    else if (a.stato === 'completato') {
        storico = [...storico, { data: today, testo: `${label} — riaperto` }];
    }
    return { ...c, adempimenti, storico };
}
// ---------- Adeguamento ISTAT ----------
/** Quota della variazione FOI applicata al canone (0 = nessun adeguamento). Con la cedolare secca non si applica. */
const istatPct = (c) => (c.cedolare ? 0 : c.istatPct ?? 75);
exports.istatPct = istatPct;
/** Mese dell'indice di riferimento: quello precedente l'anniversario (es. anniversario 01/11 → ottobre). */
function meseRiferimento(ann) {
    const [y, m] = ann.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const nomeMese = (mese) => {
    const [y, m] = mese.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
};
exports.nomeMese = nomeMese;
const variazioneIstat = (cfg, mese) => cfg.indiciIstat.find(x => x.mese === mese)?.variazione ?? null;
exports.variazioneIstat = variazioneIstat;
/** Nuovo canone mensile: canone × (1 + variazione% × quota%), arrotondato ai centesimi. Una variazione negativa riduce il canone solo se `negativo`. */
const canoneAdeguato = (canone, variazione, pct, negativo = false) => Math.round(canone * (1 + (Math.max(variazione, negativo ? -Infinity : 0) / 100) * (pct / 100)) * 100) / 100;
exports.canoneAdeguato = canoneAdeguato;
/**
 * Adeguamenti ISTAT da applicare: per ogni contratto attivo con adeguamento previsto, il primo anniversario
 * non ancora gestito entro i prossimi 30 giorni. Senza storico si considerano solo gli ultimi 60 giorni.
 */
function proposteIstat(loc, cfg, today, negativo = false) {
    const out = [];
    const limite = (0, scad_1.addDays)(today, 30);
    loc.contratti.forEach(c => {
        const pct = (0, exports.istatPct)(c);
        if (c.stato !== 'attivo' || !pct || !c.inizio)
            return;
        const da = c.ultimoIstat || [c.inizio, (0, scad_1.addDays)(today, -60)].sort()[1];
        const ann = prossimaAnnualita({ inizio: c.inizio, scadenza: '' }, da);
        if (!ann || ann > limite)
            return;
        const mese = meseRiferimento(ann);
        const variazione = (0, exports.variazioneIstat)(cfg, mese);
        out.push({ c, ann, mese, variazione, pct, nuovo: variazione == null ? null : (0, exports.canoneAdeguato)(c.canone, variazione, pct, negativo) });
    });
    return out.sort((a, b) => a.ann.localeCompare(b.ann));
}
/** Chiude l'eventuale adempimento ISTAT aperto vicino all'anniversario (con creazione dell'annualità successiva). */
function chiudiAdempimentoIstat(c, ann, cfg, today) {
    const a = c.adempimenti.find(x => x.tipo === 'istat' && x.stato !== 'completato' && Math.abs((0, logic_1.days)(x.scadenza, ann)) <= 45);
    return a ? cambiaStato(c, a.id, cfg, today, 'completato') : c;
}
/** Applica l'adeguamento: nuovo canone, storico e anniversario registrato. */
function applicaIstat(c, p, cfg, today, negativo = false) {
    if (p.variazione == null)
        return c;
    const nuovo = (0, exports.canoneAdeguato)(c.canone, p.variazione, p.pct, negativo);
    const v = String(p.variazione).replace('.', ',');
    const x = {
        ...c, canone: nuovo, ultimoIstat: p.ann,
        storico: [...c.storico, { data: today, testo: `Canone adeguato ISTAT dal ${(0, logic_1.fmtD)(p.ann)}: da € ${(0, logic_1.numIt)(c.canone, 2)} a € ${(0, logic_1.numIt)(nuovo, 2)} al mese (FOI ${(0, exports.nomeMese)(p.mese)} ${p.variazione >= 0 ? '+' : ''}${v}% × ${p.pct}%)` }],
    };
    return chiudiAdempimentoIstat(x, p.ann, cfg, today);
}
/** Salta l'adeguamento di quest'anno (canone invariato). */
function saltaIstat(c, ann, cfg, today) {
    const x = { ...c, ultimoIstat: ann, storico: [...c.storico, { data: today, testo: `Adeguamento ISTAT del ${(0, logic_1.fmtD)(ann)} non applicato` }] };
    return chiudiAdempimentoIstat(x, ann, cfg, today);
}
/** Notifiche ISTAT: il giorno dell'anniversario e 7 giorni prima. */
function daNotificareIstat(loc, cfg, today, negativo = false) {
    return proposteIstat(loc, cfg, today, negativo)
        .map(p => ({ p, n: (0, logic_1.days)(today, p.ann) }))
        .filter(x => x.n === 0 || x.n === 7)
        .map(({ p, n }) => ({
        id: `istat:${p.c.id}:${p.ann}:${n}`,
        titolo: n === 0 ? 'Adeguamento ISTAT da applicare oggi' : 'Adeguamento ISTAT tra 7 giorni',
        testo: `${p.c.rif} — ${(0, exports.etichettaImmobile)(contesto(loc, p.c).imm)}${p.nuovo != null ? `: nuovo canone € ${(0, logic_1.numIt)(p.nuovo, 2)}` : ': inserire l\'indice FOI'}`,
    }));
}
// ---------- Calendario (.ics) ----------
const ymd = (iso) => iso.replace(/-/g, '');
const escIcs = (t) => String(t).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
/** File .ics con un evento per adempimento (allarme 7 giorni prima). */
function icsAdempimenti(refs, cfg) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ev = refs.flatMap(({ a, c, imm, prop, inq, propNomi, inqNomi }) => {
        const summary = escIcs(`${labelAdempimento(cfg, a)} — ${prop ? propNomi : inq ? inqNomi : c.rif}`);
        const desc = escIcs(`Immobile: ${(0, exports.etichettaImmobile)(imm)} | Inquilino: ${inqNomi} | Cod. reg.: ${c.codiceReg || '—'} | Contratto: ${c.tipo} | ${c.rif}${a.note ? ' | ' + a.note : ''}`);
        return [
            'BEGIN:VEVENT', `UID:${a.id}@conti-gestionale`, `DTSTAMP:${stamp}`,
            `DTSTART;VALUE=DATE:${ymd(a.scadenza)}`, `DTEND;VALUE=DATE:${ymd((0, scad_1.addDays)(a.scadenza, 1))}`,
            `SUMMARY:${summary}`, `DESCRIPTION:${desc}`,
            'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P7D', `DESCRIPTION:${summary}`, 'END:VALARM', 'END:VEVENT',
        ];
    });
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CONTI Gestionale//Locazioni//IT', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}
// ---------- Notifiche ----------
/** Adempimenti da notificare oggi: in scadenza oggi o tra 7 giorni. */
function daNotificareLoc(loc, cfg, today) {
    return tuttiAdempimenti(loc)
        .filter(r => r.a.stato !== 'completato' && r.c.stato === 'attivo' && r.a.scadenza)
        .map(r => ({ r, n: (0, logic_1.days)(today, r.a.scadenza) }))
        .filter(x => x.n === 0 || x.n === 7)
        .map(({ r, n }) => ({
        id: `ad:${r.a.id}:${n}`, contrattoId: r.c.id,
        titolo: n === 0 ? 'Adempimento in scadenza oggi' : 'Adempimento tra 7 giorni',
        testo: `${labelAdempimento(cfg, r.a)} — ${r.prop ? r.propNomi : r.inq ? r.inqNomi : r.c.rif}, ${(0, exports.etichettaImmobile)(r.imm)}`,
    }));
}
// ---------- Dati di esempio ----------
function seedLocazioni(today) {
    const cfg = (0, exports.locCfgDefault)();
    const persone = ['Rossi Giovanni', 'Ferrero Anna', 'Bianco Piero', 'Gallo Marta', 'Vietti Carlo', 'Bosio Elena', 'Marengo Luca', 'Cravero Silvia'];
    const societa = ['Immobiliare Langhe S.r.l.', 'Tenuta Pollenzo S.s.'];
    const vie = [
        ['Via Rambaudi', '7', 'Bra'], ['Via Vittorio Emanuele', '42', 'Bra'], ['Via Cavour', '18', 'Bra'], ['Piazza Roma', '3', 'Bra'],
        ['Corso IV Novembre', '7', 'Bra'], ['Via Mandelli', '1', 'Alba'], ['Corso Langhe', '60', 'Alba'], ['Via Maestra', '12', 'Alba'],
        ['Via Cuneo', '8', 'Alba'], ['Via Vittorio Veneto', '5', 'Cherasco'], ['Via Roma', '14', 'Pollenzo'], ['Via San Michele', '9', 'Sanfrè'],
        ['Via Marconi', '27', 'La Morra'], ['Via Guala', '11', 'Bra'], ['Corso Piave', '34', 'Alba'],
    ];
    const proprietari = [...persone, ...societa].map((nome, i) => {
        const soc = i >= persone.length;
        const [via, civ, com] = vie[(i * 3) % vie.length];
        return nuovoSoggetto({
            nome, tipo: soc ? 'Società' : 'Persona fisica',
            doc: soc ? 'P. IVA ' + String(3200000000 + i * 173137).slice(0, 11) : 'C.F. ' + (nome.replace(/[^A-Za-z]/g, '').toUpperCase() + 'XXXXXX').slice(0, 6) + '80A01B111' + String.fromCharCode(65 + i),
            tel: soc ? '0172 ' + String(440000 + i * 137) : '335 ' + String(1200000 + i * 84631).slice(0, 7),
            email: soc ? 'info@' + nome.split(' ')[1].toLowerCase() + '.it' : `${nome.split(' ')[1][0].toLowerCase()}.${nome.split(' ')[0].toLowerCase()}@email.it`,
            residenza: `${via} ${civ}, ${com}`,
        });
    });
    const tipologie = ['Appartamento', 'Appartamento', 'Negozio', 'Ufficio', 'Villetta', 'Box auto', 'Appartamento', 'Magazzino'];
    const quanti = [2, 1, 2, 1, 1, 2, 1, 1, 3, 1];
    const immobili = [];
    let k = 0;
    proprietari.forEach((p, pi) => {
        for (let j = 0; j < quanti[pi]; j++, k++) {
            const [via, civ, com] = vie[k % vie.length];
            const t = tipologie[k % tipologie.length];
            const mq = t === 'Box auto' ? 15 + k % 10 : ['Negozio', 'Ufficio', 'Magazzino'].includes(t) ? 60 + (k * 13) % 150 : 55 + (k * 11) % 90;
            immobili.push(nuovoImmobile({
                proprietari: [{ id: p.id, quota: 100 }], indirizzo: via, civico: civ, comune: com, tipologia: t,
                piano: t === 'Villetta' ? 'Su due livelli' : t === 'Box auto' ? 'Piano interrato' : ['Piano terra', 'Piano primo', 'Piano secondo', 'Piano terzo'][k % 4],
                mq, vani: t === 'Box auto' ? '' : `${2 + k % 4} vani`, classe: ['A2', 'B', 'C', 'D', 'E'][k % 5], categoria: (0, exports.categoriaPerTipologia)(t),
                rc: Math.round((t === 'Box auto' ? mq * 3.2 + 60 : mq * 6.4 + 140) * 100) / 100,
                foglio: String(10 + k % 40), particella: String(100 + (k * 7) % 400), sub: String(1 + k % 12),
            }));
        }
    });
    // un immobile in comproprietà, per mostrare le quote
    if (immobili[1] && proprietari[3])
        immobili[1].proprietari = [{ id: immobili[1].proprietari[0].id, quota: 50 }, { id: proprietari[3].id, quota: 50 }];
    const nomiInq = ['Costa Michele', 'Nebiolo Ivano', 'Panero Sara', 'Ghigo Fabio', 'Vacchetto Ilaria', 'Bongiovanni Remo', 'Aimar Debora', 'Racca Stefano', 'Vinovo S.r.l.', 'Caffè del Peso S.r.l.', 'Studio Legale Rocca', 'Occelli Miriam', 'Fresia Dario'];
    const inquilini = nomiInq.map((nome, i) => {
        const soc = /s\.r\.l\.|studio/i.test(nome);
        return nuovoSoggetto({
            nome, tipo: soc ? 'Società' : 'Persona fisica',
            doc: soc ? 'P. IVA ' + String(3600000000 + i * 211711).slice(0, 11) : 'C.F. ' + (nome.replace(/[^A-Za-z]/g, '').toUpperCase() + 'XXXXXX').slice(0, 6) + '85M01D205' + String.fromCharCode(65 + i),
            tel: soc ? '0173 ' + String(220000 + i * 137) : '347 ' + String(1500000 + i * 76543).slice(0, 7),
            email: soc ? `info@${nome.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '')}.it` : `${nome.split(' ')[1][0].toLowerCase()}.${nome.split(' ')[0].toLowerCase()}@email.it`,
        });
    });
    const scadOff = [-20, 40, 95, 160, 330, 620, 900, 1200];
    const contratti = [];
    let n = 0;
    immobili.forEach((imm, i) => {
        if (i % 7 === 3)
            return; // sfitto
        const comm = ['Negozio', 'Ufficio', 'Magazzino'].includes(imm.tipologia);
        const tipo = comm ? 'Commerciale 6+6' : imm.tipologia === 'Box auto' ? 'Locazione box' : ['Residenziale 4+4', 'Residenziale 3+2', 'Transitorio 18 mesi'][i % 3];
        const canone = Math.round((imm.tipologia === 'Box auto' ? 90 + (imm.mq || 0) * 2 : comm ? (imm.mq || 0) * 11 + 300 : (imm.mq || 0) * 7 + 120) / 10) * 10;
        const cedolare = !comm && i % 3 !== 0;
        const scadenza = (0, scad_1.addDays)(today, scadOff[i % scadOff.length]);
        const inizio = (0, scad_1.addDays)(scadenza, -(comm ? 2190 : 1460));
        const c = {
            id: (0, logic_1.uid)(), rif: `Rif. ${300 + n}`, immobileId: imm.id, inquilini: [inquilini[n % inquilini.length].id], tipo, canone, deposito: canone * 2, cedolare,
            inizio, scadenza, codiceReg: `${1 + n % 3}T/${String(4000 + (n * 137) % 5800).padStart(6, '0')}/${inizio.slice(0, 4)}`, stato: 'attivo', praticaId: '', note: '',
            adempimenti: [], storico: [{ data: inizio, testo: 'Contratto stipulato e archiviato' }],
        };
        const ad = [nuovoAdempimento({ tipo: 'registrazione', scadenza: (0, scad_1.addDays)(inizio, 18), stato: 'completato', completatoIl: (0, scad_1.addDays)(inizio, 16), note: 'Registrata telematicamente presso l\'Agenzia delle Entrate' })];
        const pool = [['imposta', -9, 'da_fare'], ['istat', 5, 'da_fare'], ['comunicazione', 2, 'in_corso'], ['cedolare', 14, 'in_corso'], ['imposta', 40, 'da_fare'], ['istat', -3, 'in_corso'], ['comunicazione', 9, 'da_fare'], ['imposta', 75, 'da_fare']];
        for (let j = 0; j < 1 + (n % 2); j++) {
            const [t, off, st] = pool[(n * 3 + j) % pool.length];
            if (t === 'imposta' && cedolare)
                continue;
            ad.push(nuovoAdempimento({ tipo: t, scadenza: (0, scad_1.addDays)(today, off + (n % 5) - 2), stato: st }));
        }
        if (scadOff[i % scadOff.length] <= 180)
            ad.push(nuovoAdempimento({ tipo: scadOff[i % scadOff.length] < 0 ? 'proroga' : 'scadenza', scadenza, note: scadOff[i % scadOff.length] < 0 ? 'Contratto scaduto: valutare rinnovo o disdetta' : 'Verificare le intenzioni di rinnovo del conduttore' }));
        c.adempimenti = ad;
        c.storico.push({ data: (0, scad_1.addDays)(inizio, 16), testo: `${labelAdempimento(cfg, ad[0])} — completato` });
        contratti.push(c);
        n++;
        if (i % 4 === 0) {
            // contratto precedente, cessato
            const fine = (0, scad_1.addDays)(inizio, -30);
            const ini = (0, scad_1.addDays)(fine, -1460);
            contratti.push({
                ...c, id: (0, logic_1.uid)(), rif: `Rif. ${300 + n}`, inquilini: [inquilini[(n + 5) % inquilini.length].id], canone: Math.round(canone * 0.92 / 10) * 10, deposito: null,
                inizio: ini, scadenza: fine, stato: 'cessato', codiceReg: `${1 + n % 3}T/${String(2000 + n * 91).padStart(6, '0')}/${ini.slice(0, 4)}`,
                adempimenti: [
                    nuovoAdempimento({ tipo: 'registrazione', scadenza: (0, scad_1.addDays)(ini, 20), stato: 'completato', completatoIl: (0, scad_1.addDays)(ini, 15) }),
                    nuovoAdempimento({ tipo: 'cessazione', scadenza: fine, stato: 'completato', completatoIl: fine, note: 'Cessazione registrata, immobile riconsegnato' }),
                ],
                storico: [{ data: ini, testo: 'Contratto stipulato e archiviato' }, { data: fine, testo: 'Cessazione e restituzione — completato' }],
            });
            n++;
        }
    });
    // un contratto con due conduttori
    if (contratti[1] && inquilini.length > 12)
        contratti[1].inquilini = [...contratti[1].inquilini, inquilini[12].id];
    inquilini.forEach(t => {
        const c = contratti.find(x => x.inquilini.includes(t.id) && x.stato === 'attivo');
        const imm = c && immobili.find(m => m.id === c.immobileId);
        if (imm)
            t.residenza = (0, exports.etichettaImmobile)(imm);
    });
    return { proprietari, inquilini, immobili, contratti };
}
