"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fiscaleCv = exports.CAMPI_CV = exports.provvigioneProposta = exports.STATO_CV = exports.prezzoCv = exports.nomiParti = exports.partiCv = exports.etichettaCv = exports.indirizzoCv = exports.docDaSollecitare = exports.docMancantiProssima = exports.docOk = exports.prossimaFase = exports.indiceFase = exports.labelFase = exports.normalizzaCompravendite = exports.documentiDa = exports.nuovaPropostaCv = exports.nuovaVisita = exports.nuovaParte = exports.immobileVuoto = exports.cvCfgDefault = exports.ESITO_PROPOSTA = exports.ESITO_VISITA = exports.STATO_DOC = exports.FORNITORI = exports.DOCUMENTI_DEFAULT = exports.FASI_DEFAULT = void 0;
exports.gruppiFasi = gruppiFasi;
exports.normalizzaCvCfg = normalizzaCvCfg;
exports.nextRifCv = nextRifCv;
exports.nuovaCompravendita = nuovaCompravendita;
exports.normalizzaCv = normalizzaCv;
exports.impostaFase = impostaFase;
exports.docMancantiPer = docMancantiPer;
exports.statoDocumento = statoDocumento;
exports.scadenzeCv = scadenzeCv;
exports.daNotificareCv = daNotificareCv;
exports.vociProvvigione = vociProvvigione;
exports.valoriUnioneCv = valoriUnioneCv;
exports.modelliCvDefault = modelliCvDefault;
exports.seedCompravendite = seedCompravendite;
exports.aggiungiProvvigioni = aggiungiProvvigioni;
exports.costiAcquirente = costiAcquirente;
// Compravendite: trattative di vendita con fasi, documenti, visite, proposte e scadenze.
const logic_1 = require("./logic");
const scad_1 = require("./scad");
const documenti_1 = require("./documenti");
const calcoli_1 = require("./calcoli");
// ---------- Impostazioni ----------
exports.FASI_DEFAULT = [
    { key: 'incarico', label: 'Incarico', gruppo: 'Acquisizione' },
    { key: 'pubblicazione', label: 'Pubblicato', gruppo: 'Acquisizione' },
    { key: 'visite', label: 'Visite', gruppo: 'In trattativa' },
    { key: 'proposta', label: 'Proposta', gruppo: 'In trattativa' },
    { key: 'accettazione', label: 'Proposta accettata', gruppo: 'Accettata' },
    { key: 'compromesso', label: 'Compromesso', gruppo: 'Accettata' },
    { key: 'mutuo', label: 'Mutuo e perizia', gruppo: 'Verso il rogito' },
    { key: 'rogito', label: 'Rogito fissato', gruppo: 'Verso il rogito' },
    { key: 'concluso', label: 'Rogitato', gruppo: 'Rogitate' },
];
/** Colonne della vista Trattative: fasi consecutive con lo stesso gruppo. */
function gruppiFasi(cfg) {
    const out = [];
    cfg.fasi.forEach(f => {
        const g = f.gruppo.trim() || f.label;
        const ult = out[out.length - 1];
        if (ult && ult.nome === g)
            ult.fasi.push(f);
        else
            out.push({ nome: g, fasi: [f] });
    });
    return out;
}
const D = (gruppo, nome, fornitore, perFase) => ({ gruppo, nome, fornitore, perFase });
exports.DOCUMENTI_DEFAULT = [
    D('Immobile', 'Atto di provenienza', 'venditore', 'incarico'),
    D('Immobile', 'Visura catastale', 'agenzia', 'incarico'),
    D('Immobile', 'Planimetria catastale', 'agenzia', 'incarico'),
    D('Immobile', 'Attestato di prestazione energetica (APE)', 'tecnico', 'pubblicazione'),
    D('Immobile', 'Conformità urbanistica e catastale', 'tecnico', 'compromesso'),
    D('Immobile', 'Certificato di agibilità', 'venditore', 'compromesso'),
    D('Immobile', 'Dichiarazioni di conformità degli impianti', 'venditore', 'rogito'),
    D('Condominio', 'Regolamento di condominio', 'amministratore', 'compromesso'),
    D('Condominio', 'Situazione spese e liberatoria dell\'amministratore', 'amministratore', 'rogito'),
    D('Venditore', 'Documento d\'identità e codice fiscale', 'venditore', 'incarico'),
    D('Venditore', 'Stato civile / regime patrimoniale', 'venditore', 'compromesso'),
    D('Acquirente', 'Documento d\'identità e codice fiscale', 'acquirente', 'proposta'),
    D('Acquirente', 'Delibera del mutuo', 'banca', 'rogito'),
    D('Acquirente', 'Perizia della banca', 'banca', 'rogito'),
];
exports.FORNITORI = ['venditore', 'acquirente', 'agenzia', 'tecnico', 'amministratore', 'notaio', 'banca'];
exports.STATO_DOC = {
    mancante: { label: 'Mancante', color: 'var(--danger)', bg: 'var(--danger-bg, #F6E3DE)' },
    richiesto: { label: 'Richiesto', color: 'var(--warning)', bg: 'var(--warning-bg)' },
    ricevuto: { label: 'Ricevuto', color: 'var(--success)', bg: 'var(--success-bg)' },
    non_necessario: { label: 'Non necessario', color: 'var(--ink-500)', bg: 'var(--paper-100)' },
};
exports.ESITO_VISITA = { interessato: 'Interessato', da_ricontattare: 'Da ricontattare', non_interessato: 'Non interessato' };
exports.ESITO_PROPOSTA = { in_attesa: 'In attesa', accettata: 'Accettata', rifiutata: 'Rifiutata', controproposta: 'Controproposta', scaduta: 'Scaduta' };
const cvCfgDefault = () => ({
    fasi: exports.FASI_DEFAULT.map(f => ({ ...f })),
    documenti: exports.DOCUMENTI_DEFAULT.map(d => ({ ...d })),
    tipologie: ['Appartamento', 'Villetta', 'Casa indipendente', 'Rustico', 'Negozio', 'Ufficio', 'Box auto', 'Terreno'],
    giorniSollecito: 10,
    provvigionePct: 3,
    faseProvvigioni: 'compromesso',
    notifiche: true,
    modelli: modelliCvDefault(),
});
exports.cvCfgDefault = cvCfgDefault;
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const numN = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v);
const arr = (v, f) => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object').map(x => f(x)) : []);
function normalizzaCvCfg(x) {
    const d = (0, exports.cvCfgDefault)();
    if (!x || typeof x !== 'object')
        return d;
    const o = x;
    // fino alla 2.9.0 le fasi non avevano un gruppo: predefinito per quelle note, altrimenti quello della fase precedente
    let prec = '';
    const fasi = arr(o.fasi, f => ({ key: str(f.key), label: str(f.label), gruppo: str(f.gruppo) })).filter(f => f.key && f.label)
        .map(f => { const g = f.gruppo.trim() || exports.FASI_DEFAULT.find(x => x.key === f.key)?.gruppo || prec || f.label; prec = g; return { ...f, gruppo: g }; });
    return {
        fasi: fasi.length ? fasi : d.fasi,
        documenti: Array.isArray(o.documenti) ? arr(o.documenti, z => ({ gruppo: str(z.gruppo) || 'Altro', nome: str(z.nome), fornitore: str(z.fornitore), perFase: str(z.perFase) })).filter(z => z.nome.trim()) : d.documenti,
        tipologie: Array.isArray(o.tipologie) ? o.tipologie.filter(t => typeof t === 'string' && t.trim()) : d.tipologie,
        giorniSollecito: Math.max(1, Math.min(120, Math.round(numN(o.giorniSollecito) ?? d.giorniSollecito))),
        provvigionePct: Math.max(0, Math.min(20, numN(o.provvigionePct) ?? d.provvigionePct)),
        faseProvvigioni: typeof o.faseProvvigioni === 'string' ? o.faseProvvigioni : d.faseProvvigioni,
        notifiche: typeof o.notifiche === 'boolean' ? o.notifiche : d.notifiche,
        modelli: o.modelli === undefined ? d.modelli : (0, documenti_1.normalizzaModelli)(o.modelli),
    };
}
// ---------- Nuova compravendita e normalizzazione ----------
const immobileVuoto = () => ({ indirizzo: '', civico: '', comune: '', tipologia: '', piano: '', mq: null, vani: '', classe: '', categoria: '', rc: null, foglio: '', particella: '', sub: '' });
exports.immobileVuoto = immobileVuoto;
const nuovaParte = (ruolo, extra = {}) => ({ id: (0, logic_1.uid)(), ruolo, nome: '', tipo: 'Persona fisica', doc: '', tel: '', email: '', residenza: '', quota: null, ...extra });
exports.nuovaParte = nuovaParte;
const nuovaVisita = (today) => ({ id: (0, logic_1.uid)(), data: today, cliente: '', tel: '', esito: 'interessato', note: '' });
exports.nuovaVisita = nuovaVisita;
const nuovaPropostaCv = (today) => ({ id: (0, logic_1.uid)(), data: today, acquirente: '', importo: 0, deposito: null, validaFino: (0, scad_1.addDays)(today, 7), condizioni: '', esito: 'in_attesa', controproposta: null, note: '' });
exports.nuovaPropostaCv = nuovaPropostaCv;
const documentiDa = (cfg) => cfg.documenti.map(d => ({ id: (0, logic_1.uid)(), ...d, stato: 'mancante', richiestoIl: null, ricevutoIl: null, note: '' }));
exports.documentiDa = documentiDa;
function nextRifCv(cv) {
    const n = Math.max(0, ...cv.map(c => +(c.rif.match(/(\d+)\s*$/)?.[1] || 0)));
    return `CV ${String(n + 1).padStart(3, '0')}`;
}
function nuovaCompravendita(cfg, all, today, extra = {}) {
    const f0 = cfg.fasi[0]?.key || 'incarico';
    return {
        id: (0, logic_1.uid)(), rif: nextRifCv(all), praticaId: '', agente: '', immobile: { ...(0, exports.immobileVuoto)(), tipologia: cfg.tipologie[0] || '' },
        parti: [(0, exports.nuovaParte)('venditore')], prezzoRichiesto: null, prezzoTrattato: null, provvigioneVenditore: null, provvigioneAcquirente: null,
        fase: f0, date: { [f0]: today }, stato: 'attiva', motivo: '',
        incarico: { scadenza: (0, scad_1.addDays)(today, 180), esclusiva: true }, compromesso: { data: '', caparra: null, acconti: null, rogitoEntro: '', registratoIl: '' }, rogito: { data: '', ora: '', notaio: '' },
        mutuo: { necessario: false, banca: '', importo: null, scadenzaDelibera: '' },
        visite: [], proposte: [], documenti: (0, exports.documentiDa)(cfg), provvigioniCreate: false, note: '', storico: [{ data: today, testo: 'Trattativa aperta' }],
        ...extra,
    };
}
const STATI_CV = ['attiva', 'conclusa', 'persa', 'ritirata'];
const STATI_DOC = Object.keys(exports.STATO_DOC);
function normalizzaCv(x) {
    const im = (x.immobile && typeof x.immobile === 'object' ? x.immobile : {});
    const o = (k) => (x[k] && typeof x[k] === 'object' ? x[k] : {});
    const v = (0, exports.immobileVuoto)();
    return {
        id: str(x.id) || (0, logic_1.uid)(), rif: str(x.rif), praticaId: str(x.praticaId), agente: str(x.agente),
        immobile: { ...v, ...Object.fromEntries(Object.entries(im).filter(([k, val]) => k in v && typeof val === 'string')), mq: numN(im.mq), rc: numN(im.rc) },
        parti: arr(x.parti, p => ({ id: str(p.id) || (0, logic_1.uid)(), ruolo: p.ruolo === 'acquirente' ? 'acquirente' : 'venditore', nome: str(p.nome), tipo: p.tipo === 'Società' ? 'Società' : 'Persona fisica', doc: str(p.doc), tel: str(p.tel), email: str(p.email), residenza: str(p.residenza), quota: numN(p.quota) })),
        prezzoRichiesto: numN(x.prezzoRichiesto), prezzoTrattato: numN(x.prezzoTrattato),
        provvigioneVenditore: numN(x.provvigioneVenditore), provvigioneAcquirente: numN(x.provvigioneAcquirente),
        fase: str(x.fase) || 'incarico',
        date: Object.fromEntries(Object.entries(o('date')).filter(([, d]) => typeof d === 'string' && d)),
        stato: (STATI_CV.includes(str(x.stato)) ? x.stato : 'attiva'), motivo: str(x.motivo),
        incarico: { scadenza: str(o('incarico').scadenza), esclusiva: o('incarico').esclusiva !== false },
        compromesso: { data: str(o('compromesso').data), caparra: numN(o('compromesso').caparra), acconti: numN(o('compromesso').acconti), rogitoEntro: str(o('compromesso').rogitoEntro), registratoIl: str(o('compromesso').registratoIl) },
        rogito: { data: str(o('rogito').data), ora: str(o('rogito').ora), notaio: str(o('rogito').notaio) },
        mutuo: { necessario: !!o('mutuo').necessario, banca: str(o('mutuo').banca), importo: numN(o('mutuo').importo), scadenzaDelibera: str(o('mutuo').scadenzaDelibera) },
        visite: arr(x.visite, z => ({ id: str(z.id) || (0, logic_1.uid)(), data: str(z.data), cliente: str(z.cliente), tel: str(z.tel), esito: (['interessato', 'da_ricontattare', 'non_interessato'].includes(str(z.esito)) ? z.esito : 'interessato'), note: str(z.note) })),
        proposte: arr(x.proposte, z => ({
            id: str(z.id) || (0, logic_1.uid)(), data: str(z.data), acquirente: str(z.acquirente), importo: numN(z.importo) ?? 0, deposito: numN(z.deposito), validaFino: str(z.validaFino), condizioni: str(z.condizioni),
            esito: (Object.keys(exports.ESITO_PROPOSTA).includes(str(z.esito)) ? z.esito : 'in_attesa'), controproposta: numN(z.controproposta), note: str(z.note),
        })),
        documenti: arr(x.documenti, z => ({
            id: str(z.id) || (0, logic_1.uid)(), gruppo: str(z.gruppo) || 'Altro', nome: str(z.nome), stato: (STATI_DOC.includes(str(z.stato)) ? z.stato : 'mancante'),
            fornitore: str(z.fornitore), perFase: str(z.perFase), richiestoIl: z.richiestoIl ? str(z.richiestoIl) : null, ricevutoIl: z.ricevutoIl ? str(z.ricevutoIl) : null, note: str(z.note),
            ...(z.allegato && typeof z.allegato === 'object' && z.allegato.file ? { allegato: { nome: str(z.allegato.nome), file: str(z.allegato.file) } } : {}),
        })),
        fiscale: x.fiscale && typeof x.fiscale === 'object' ? (f => ({
            venditore: (['privato', 'impresa_esente', 'impresa_iva'].includes(str(f.venditore)) ? f.venditore : 'privato'),
            primaCasa: f.primaCasa !== false, prezzoValore: f.prezzoValore !== false,
            pertinenze: arr(f.pertinenze, z => ({ categoria: str(z.categoria) || 'C/6', rendita: numN(z.rendita) })),
            notaio: numN(f.notaio),
        }))(x.fiscale) : undefined,
        provvigioniCreate: !!x.provvigioniCreate, note: str(x.note),
        storico: arr(x.storico, z => ({ data: str(z.data), testo: str(z.testo) })),
    };
}
const normalizzaCompravendite = (x) => arr(x, normalizzaCv);
exports.normalizzaCompravendite = normalizzaCompravendite;
// ---------- Fasi ----------
const labelFase = (cfg, key) => cfg.fasi.find(f => f.key === key)?.label || exports.FASI_DEFAULT.find(f => f.key === key)?.label || key;
exports.labelFase = labelFase;
const indiceFase = (cfg, key) => { const i = cfg.fasi.findIndex(f => f.key === key); return i < 0 ? cfg.fasi.length : i; };
exports.indiceFase = indiceFase;
const prossimaFase = (cfg, c) => cfg.fasi[(0, exports.indiceFase)(cfg, c.fase) + 1];
exports.prossimaFase = prossimaFase;
/** Porta la trattativa a una fase: data di raggiungimento, storico, stato concluso all'ultima fase. */
function impostaFase(c, cfg, key, today) {
    if (key === c.fase)
        return c;
    const ultima = cfg.fasi[cfg.fasi.length - 1]?.key;
    const avanti = (0, exports.indiceFase)(cfg, key) > (0, exports.indiceFase)(cfg, c.fase);
    return {
        ...c, fase: key, date: { ...c.date, [key]: c.date[key] && !avanti ? c.date[key] : today },
        stato: key === ultima ? 'conclusa' : c.stato === 'conclusa' ? 'attiva' : c.stato,
        storico: [...c.storico, { data: today, testo: `${avanti ? 'Fase' : 'Riportata alla fase'}: ${(0, exports.labelFase)(cfg, key)}` }],
    };
}
// ---------- Documenti ----------
const docOk = (d) => d.stato === 'ricevuto' || d.stato === 'non_necessario';
exports.docOk = docOk;
/** Documenti ancora da avere entro la fase indicata (compresi quelli delle fasi precedenti). */
function docMancantiPer(c, cfg, fase) {
    const lim = (0, exports.indiceFase)(cfg, fase);
    return c.documenti.filter(d => !(0, exports.docOk)(d) && (!d.perFase || (0, exports.indiceFase)(cfg, d.perFase) <= lim));
}
/** Documenti mancanti per arrivare alla prossima fase (o per la fase attuale se è l'ultima). */
const docMancantiProssima = (c, cfg) => docMancantiPer(c, cfg, (0, exports.prossimaFase)(cfg, c)?.key || c.fase);
exports.docMancantiProssima = docMancantiProssima;
const docDaSollecitare = (c, cfg, today) => c.documenti.filter(d => d.stato === 'richiesto' && d.richiestoIl && (0, logic_1.days)(d.richiestoIl, today) >= cfg.giorniSollecito);
exports.docDaSollecitare = docDaSollecitare;
/** Nuovo stato di un documento, con le date di richiesta e ricevimento. */
function statoDocumento(d, stato, today) {
    return { ...d, stato, richiestoIl: stato === 'richiesto' ? d.richiestoIl || today : stato === 'mancante' ? null : d.richiestoIl, ricevutoIl: stato === 'ricevuto' ? d.ricevutoIl || today : null };
}
// ---------- Etichette ----------
const indirizzoCv = (c) => [c.immobile.indirizzo, c.immobile.civico].filter(Boolean).join(' ') || 'Immobile senza indirizzo';
exports.indirizzoCv = indirizzoCv;
const etichettaCv = (c) => `${(0, exports.indirizzoCv)(c)}${c.immobile.comune ? ', ' + c.immobile.comune : ''}`;
exports.etichettaCv = etichettaCv;
const partiCv = (c, r) => c.parti.filter(p => p.ruolo === r && p.nome.trim());
exports.partiCv = partiCv;
const nomiParti = (c, r, vuoto = '—') => {
    const n = (0, exports.partiCv)(c, r).map(p => p.nome);
    return !n.length ? vuoto : n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
};
exports.nomiParti = nomiParti;
const prezzoCv = (c) => c.prezzoTrattato ?? c.prezzoRichiesto;
exports.prezzoCv = prezzoCv;
exports.STATO_CV = {
    attiva: { label: 'In corso', color: 'var(--info)', bg: 'var(--info-bg)' },
    conclusa: { label: 'Rogitata', color: 'var(--success)', bg: 'var(--success-bg)' },
    persa: { label: 'Persa', color: 'var(--danger)', bg: 'var(--paper-100)' },
    ritirata: { label: 'Ritirata', color: 'var(--ink-500)', bg: 'var(--paper-100)' },
};
/** Scadenze delle trattative in corso (incarico, proposte, rogito, mutuo, solleciti dei documenti). */
function scadenzeCv(cv, cfg, today) {
    const out = [];
    cv.filter(c => c.stato === 'attiva').forEach(c => {
        const prima = (k) => (0, exports.indiceFase)(cfg, c.fase) < (0, exports.indiceFase)(cfg, k);
        if (c.incarico.scadenza && prima('accettazione'))
            out.push({ c, data: c.incarico.scadenza, titolo: `Scadenza incarico${c.incarico.esclusiva ? ' in esclusiva' : ''}`, tipo: 'incarico' });
        c.proposte.filter(p => p.esito === 'in_attesa' && p.validaFino).forEach(p => out.push({ c, data: p.validaFino, titolo: `Validità proposta${p.acquirente ? ' di ' + p.acquirente : ''} (€ ${(0, logic_1.numIt)(p.importo)})`, tipo: 'proposta' }));
        if (/^\d{4}-\d{2}-\d{2}$/.test(c.compromesso.data) && !c.compromesso.registratoIl)
            out.push({ c, data: (0, calcoli_1.scadenzaRegistrazioneAtto)(c.compromesso.data), titolo: 'Registrazione del compromesso', tipo: 'registrazione' });
        if (c.compromesso.rogitoEntro && !c.rogito.data)
            out.push({ c, data: c.compromesso.rogitoEntro, titolo: 'Termine per il rogito (da compromesso)', tipo: 'rogitoEntro' });
        if (c.rogito.data)
            out.push({ c, data: c.rogito.data, titolo: `Rogito${c.rogito.ora ? ' ore ' + c.rogito.ora : ''}${c.rogito.notaio ? ' — notaio ' + c.rogito.notaio : ''}`, tipo: 'rogito' });
        if (c.mutuo.necessario && c.mutuo.scadenzaDelibera)
            out.push({ c, data: c.mutuo.scadenzaDelibera, titolo: `Delibera del mutuo${c.mutuo.banca ? ' — ' + c.mutuo.banca : ''}`, tipo: 'mutuo' });
        const sol = (0, exports.docDaSollecitare)(c, cfg, today);
        if (sol.length)
            out.push({ c, data: (0, scad_1.addDays)(sol.map(d => d.richiestoIl).sort()[0], cfg.giorniSollecito), titolo: `Sollecitare ${sol.length === 1 ? sol[0].nome.toLowerCase() : `${sol.length} documenti richiesti`}`, tipo: 'sollecito' });
    });
    return out.sort((a, b) => a.data.localeCompare(b.data));
}
/** Notifiche: scadenze di oggi e tra 7 giorni (solleciti solo il giorno stesso). */
function daNotificareCv(cv, cfg, today) {
    return scadenzeCv(cv, cfg, today)
        .map(s => ({ s, n: (0, logic_1.days)(today, s.data) }))
        .filter(x => x.n === 0 || (x.n === 7 && x.s.tipo !== 'sollecito'))
        .map(({ s, n }) => ({
        id: `cv:${s.c.id}:${s.tipo}:${s.data}:${n}`, compravenditaId: s.c.id,
        titolo: n === 0 ? 'Compravendita: scadenza oggi' : 'Compravendita: scadenza tra 7 giorni',
        testo: `${s.titolo} — ${s.c.rif}, ${(0, exports.etichettaCv)(s.c)}`,
    }));
}
// ---------- Provvigioni ----------
/** Voci di provvigione da proporre nella pratica collegata (una per parte con importo). */
function vociProvvigione(c) {
    return [['Venditore', c.provvigioneVenditore, 'venditore'], ['Acquirente', c.provvigioneAcquirente, 'acquirente']]
        .filter(([, imp]) => (imp || 0) > 0)
        .map(([ruolo, imp, r]) => ({ ruolo, importo: imp, nome: (0, exports.nomiParti)(c, r, '') }));
}
const provvigioneProposta = (c, cfg) => {
    const p = (0, exports.prezzoCv)(c);
    return p ? Math.round((p * cfg.provvigionePct) / 100) : null;
};
exports.provvigioneProposta = provvigioneProposta;
// ---------- Stampa unione ----------
exports.CAMPI_CV = [
    { k: 'venditori', d: 'Tutti i venditori con C.F. e residenza' }, { k: 'acquirenti', d: 'Tutti gli acquirenti con C.F. e residenza' },
    { k: 'venditore.nome', d: 'Nome del (primo) venditore' }, { k: 'acquirente.nome', d: 'Nome del (primo) acquirente' },
    { k: 'immobile.indirizzo', d: 'Via' }, { k: 'immobile.civico', d: 'Civico' }, { k: 'immobile.comune', d: 'Comune' }, { k: 'immobile.tipologia', d: 'Tipologia' },
    { k: 'immobile.piano', d: 'Piano' }, { k: 'immobile.mq', d: 'Superficie (mq)' }, { k: 'immobile.vani', d: 'Vani' }, { k: 'immobile.classe', d: 'Classe energetica' },
    { k: 'immobile.foglio', d: 'Foglio' }, { k: 'immobile.particella', d: 'Particella' }, { k: 'immobile.sub', d: 'Subalterno' }, { k: 'immobile.categoria', d: 'Categoria catastale' }, { k: 'immobile.rendita', d: 'Rendita catastale' },
    { k: 'prezzo.richiesto', d: 'Prezzo richiesto' }, { k: 'prezzo.trattato', d: 'Prezzo concordato' },
    { k: 'provvigione.venditore', d: 'Provvigione a carico del venditore' }, { k: 'provvigione.acquirente', d: 'Provvigione a carico dell\'acquirente' },
    { k: 'incarico.scadenza', d: 'Scadenza dell\'incarico' }, { k: 'incarico.esclusiva', d: 'In esclusiva (Sì/No)' },
    { k: 'proposta.importo', d: 'Importo dell\'ultima proposta' }, { k: 'proposta.deposito', d: 'Deposito dell\'ultima proposta' }, { k: 'proposta.validaFino', d: 'Validità dell\'ultima proposta' }, { k: 'proposta.condizioni', d: 'Condizioni dell\'ultima proposta' },
    { k: 'compromesso.caparra', d: 'Caparra confirmatoria' }, { k: 'compromesso.rogitoEntro', d: 'Rogito entro il' },
    { k: 'rogito.data', d: 'Data del rogito' }, { k: 'rogito.notaio', d: 'Notaio' },
    { k: 'costi.imposte', d: 'Imposte d\'acquisto stimate (registro, ipotecaria, catastale, IVA)' }, { k: 'costi.totale', d: 'Costi stimati per l\'acquirente (imposte, mutuo, provvigione, notaio)' },
    { k: 'documenti.mancanti', d: 'Elenco dei documenti mancanti' }, { k: 'agente', d: 'Agente' }, { k: 'rif', d: 'Riferimento' }, { k: 'oggi', d: 'Data odierna' },
];
const cf = (doc) => doc.replace(/^\s*(C\.F\.|P\.?\s*IVA)\s*/i, '').trim();
const parte = (p) => [p.nome, cf(p.doc) ? ` (${p.tipo === 'Società' ? 'P. IVA' : 'C.F.'} ${cf(p.doc)})` : '', p.residenza ? `, ${p.tipo === 'Società' ? 'con sede in' : 'residente in'} ${p.residenza}` : '', p.quota != null ? `, per la quota del ${(0, logic_1.numIt)(p.quota)}%` : ''].join('');
const elenco = (xs) => (xs.length <= 1 ? xs[0] || '' : `${xs.slice(0, -1).join('; ')} e ${xs[xs.length - 1]}`);
const eur = (n) => (n == null ? '' : (0, logic_1.numIt)(n, 2));
function valoriUnioneCv(c, today, P = calcoli_1.PARAMETRI_DEFAULT) {
    const im = c.immobile;
    const costi = costiAcquirente(c, P);
    const ult = [...c.proposte].sort((a, b) => b.data.localeCompare(a.data))[0];
    const manc = c.documenti.filter(d => !(0, exports.docOk)(d));
    return {
        venditori: elenco((0, exports.partiCv)(c, 'venditore').map(parte)), acquirenti: elenco((0, exports.partiCv)(c, 'acquirente').map(parte)),
        'venditore.nome': (0, exports.partiCv)(c, 'venditore')[0]?.nome || '', 'acquirente.nome': (0, exports.partiCv)(c, 'acquirente')[0]?.nome || ult?.acquirente || '',
        'immobile.indirizzo': im.indirizzo, 'immobile.civico': im.civico, 'immobile.comune': im.comune, 'immobile.tipologia': im.tipologia.toLowerCase(), 'immobile.piano': im.piano.toLowerCase(),
        'immobile.mq': im.mq != null ? String(im.mq) : '', 'immobile.vani': im.vani, 'immobile.classe': im.classe, 'immobile.foglio': im.foglio, 'immobile.particella': im.particella,
        'immobile.sub': im.sub, 'immobile.categoria': im.categoria, 'immobile.rendita': eur(im.rc),
        'prezzo.richiesto': eur(c.prezzoRichiesto), 'prezzo.trattato': eur(c.prezzoTrattato),
        'provvigione.venditore': eur(c.provvigioneVenditore), 'provvigione.acquirente': eur(c.provvigioneAcquirente),
        'incarico.scadenza': c.incarico.scadenza ? (0, logic_1.fmtD)(c.incarico.scadenza) : '', 'incarico.esclusiva': c.incarico.esclusiva ? 'Sì' : 'No',
        'proposta.importo': ult ? eur(ult.importo) : '', 'proposta.deposito': ult ? eur(ult.deposito) : '', 'proposta.validaFino': ult?.validaFino ? (0, logic_1.fmtD)(ult.validaFino) : '', 'proposta.condizioni': ult?.condizioni || '',
        'compromesso.caparra': eur(c.compromesso.caparra), 'compromesso.rogitoEntro': c.compromesso.rogitoEntro ? (0, logic_1.fmtD)(c.compromesso.rogitoEntro) : '',
        'rogito.data': c.rogito.data ? (0, logic_1.fmtD)(c.rogito.data) : '', 'rogito.notaio': c.rogito.notaio,
        'costi.imposte': costi.imposte ? eur(costi.imposte.totale) : '', 'costi.totale': costi.imposte ? eur(costi.totale) : '',
        'documenti.mancanti': manc.map(d => `- ${d.nome}`).join('\n'), agente: c.agente, rif: c.rif, oggi: (0, logic_1.fmtD)(today),
    };
}
let nSez = 0;
const sz = (label, testo, attiva = true) => ({ id: `c${++nSez}`, label, attiva, testo });
function modelliCvDefault() {
    nSez = 0;
    return [
        {
            id: 'incarico', nome: 'Incarico di mediazione per la vendita', titolo: 'Incarico di mediazione per la vendita di immobile',
            intro: 'Con la presente scrittura {{venditori}}, di seguito "Venditore", conferisce all\'agenzia CONTI Immobiliare l\'incarico di promuovere la vendita dell\'immobile di seguito descritto.',
            sezioni: [
                sz('Immobile', 'L\'immobile è sito in {{immobile.indirizzo}} {{immobile.civico}} — {{immobile.comune}}: {{immobile.tipologia}}, {{immobile.piano}}, di circa {{immobile.mq}} m², censito al foglio {{immobile.foglio}} particella {{immobile.particella}} subalterno {{immobile.sub}}, categoria {{immobile.categoria}}, classe energetica {{immobile.classe}}.'),
                sz('Prezzo', 'Il prezzo di vendita richiesto è di € {{prezzo.richiesto}}.'),
                sz('Durata ed esclusiva', 'L\'incarico ha validità fino al {{incarico.scadenza}}. Esclusiva: {{incarico.esclusiva}}.'),
                sz('Provvigione', 'A conclusione dell\'affare il Venditore corrisponderà all\'agenzia una provvigione di € {{provvigione.venditore}} oltre IVA.'),
                sz('Documenti', 'Il Venditore si impegna a fornire la documentazione dell\'immobile necessaria alla vendita, in particolare:\n{{documenti.mancanti}}', false),
            ],
        },
        {
            id: 'proposta', nome: 'Proposta d\'acquisto', titolo: 'Proposta irrevocabile di acquisto',
            intro: 'Il/I sottoscritto/i {{acquirenti}}, di seguito "Proponente", formula proposta irrevocabile di acquisto dell\'immobile di proprietà di {{venditori}}.',
            sezioni: [
                sz('Immobile', 'Immobile sito in {{immobile.indirizzo}} {{immobile.civico}} — {{immobile.comune}}, {{immobile.tipologia}}, foglio {{immobile.foglio}} particella {{immobile.particella}} subalterno {{immobile.sub}}.'),
                sz('Prezzo e deposito', 'Il prezzo offerto è di € {{proposta.importo}}. A garanzia della proposta il Proponente consegna un deposito di € {{proposta.deposito}}, che in caso di accettazione verrà imputato a caparra confirmatoria.'),
                sz('Validità', 'La proposta è irrevocabile fino al {{proposta.validaFino}}.'),
                sz('Condizioni', '{{proposta.condizioni}}'),
                sz('Provvigione', 'In caso di accettazione il Proponente corrisponderà all\'agenzia una provvigione di € {{provvigione.acquirente}} oltre IVA.'),
            ],
        },
        {
            id: 'richiesta-documenti', nome: 'Richiesta di documenti', titolo: 'Richiesta di documentazione',
            intro: 'Gentile {{venditore.nome}},\nper proseguire la pratica di vendita dell\'immobile di {{immobile.indirizzo}} {{immobile.civico}} — {{immobile.comune}} (rif. {{rif}}) le chiediamo cortesemente di farci avere i seguenti documenti:',
            sezioni: [sz('Documenti da consegnare', '{{documenti.mancanti}}'), sz('Saluti', 'Restiamo a disposizione per ogni chiarimento.\nCordiali saluti,\n{{agente}} — CONTI Immobiliare')],
        },
    ];
}
// ---------- Dati di esempio ----------
function seedCompravendite(today, cfg = (0, exports.cvCfgDefault)()) {
    const base = [
        ['Via Vittorio Emanuele', '84', 'Bra', 'Appartamento', 95, 189000, 'incarico', -5, ['Gallo Renata']],
        ['Strada Montenera', '12', 'Pocapaglia', 'Casa indipendente', 180, 265000, 'visite', -40, ['Bertola Mauro', 'Bertola Lucia']],
        ['Corso Garibaldi', '7', 'Bra', 'Appartamento', 72, 128000, 'proposta', -60, ['Cravero Paolo']],
        ['Via Cuneo', '33', 'Alba', 'Villetta', 150, 349000, 'compromesso', -110, ['Saglietti Anna']],
        ['Via Marconi', '5', 'Cherasco', 'Appartamento', 64, 99000, 'rogito', -150, ['Fissore Giorgio']],
        ['Piazza Caduti', '2', 'Bra', 'Negozio', 48, 85000, 'pubblicazione', -20, ['Immobiliare Roero S.r.l.']],
    ];
    const acquirenti = ['Ferrero Davide', 'Marengo Chiara', 'Rinaldi Luca'];
    return base.map(([via, civ, com, tip, mq, prezzo, fase, off, venditori], i) => {
        const ini = (0, scad_1.addDays)(today, off);
        const c = nuovaCompravendita(cfg, [], ini, {
            rif: `CV ${String(i + 1).padStart(3, '0')}`, agente: i % 2 ? 'Marco' : 'Giulia',
            immobile: { ...(0, exports.immobileVuoto)(), indirizzo: via, civico: civ, comune: com, tipologia: tip, mq, piano: tip === 'Appartamento' ? 'Piano secondo' : '', vani: `${2 + (i % 4)} vani`, classe: ['C', 'E', 'D', 'B', 'F', 'G'][i], categoria: tip === 'Negozio' ? 'C/1' : 'A/2', foglio: String(20 + i), particella: String(300 + i * 17), sub: String(1 + i) },
            parti: venditori.map(n => (0, exports.nuovaParte)('venditore', { nome: n, tipo: /S\.r\.l\./.test(n) ? 'Società' : 'Persona fisica', tel: `335 ${1100000 + i * 4321}`, quota: venditori.length > 1 ? 50 : null })),
            prezzoRichiesto: prezzo, provvigioneVenditore: Math.round(prezzo * 0.03),
            incarico: { scadenza: (0, scad_1.addDays)(ini, 180), esclusiva: i !== 5 },
        });
        let x = c;
        const idx = (0, exports.indiceFase)(cfg, fase);
        cfg.fasi.slice(1, idx + 1).forEach((f, k) => { x = impostaFase(x, cfg, f.key, (0, scad_1.addDays)(ini, 10 * (k + 1))); });
        // documenti: quelli delle fasi già superate ricevuti, uno richiesto da tempo
        x.documenti = x.documenti.map((d, k) => ((0, exports.indiceFase)(cfg, d.perFase) <= idx - 1 || (k % 3 === 0 && (0, exports.indiceFase)(cfg, d.perFase) <= idx) ? statoDocumento(d, 'ricevuto', (0, scad_1.addDays)(ini, 5)) : k % 4 === 1 ? statoDocumento(d, 'richiesto', (0, scad_1.addDays)(today, -14)) : d));
        if (idx >= (0, exports.indiceFase)(cfg, 'visite'))
            x.visite = [0, 1, 2].slice(0, 1 + (i % 3)).map(k => ({ ...(0, exports.nuovaVisita)((0, scad_1.addDays)(today, -30 + k * 6)), cliente: acquirenti[k], tel: `347 ${2200000 + k * 1111}`, esito: ['interessato', 'da_ricontattare', 'non_interessato'][(i + k) % 3], note: k === 0 ? 'Chiede margine sul prezzo' : '' }));
        if (idx >= (0, exports.indiceFase)(cfg, 'proposta')) {
            const acc = idx >= (0, exports.indiceFase)(cfg, 'accettazione');
            x.proposte = [{ ...(0, exports.nuovaPropostaCv)((0, scad_1.addDays)(today, -12)), acquirente: acquirenti[i % 3], importo: Math.round(prezzo * 0.94), deposito: 5000, validaFino: acc ? (0, scad_1.addDays)(today, -5) : (0, scad_1.addDays)(today, 3), condizioni: 'Subordinata alla concessione del mutuo', esito: acc ? 'accettata' : 'in_attesa' }];
            if (acc) {
                x.prezzoTrattato = Math.round(prezzo * 0.94);
                x.parti = [...x.parti, (0, exports.nuovaParte)('acquirente', { nome: acquirenti[i % 3], tel: '347 5550000' })];
                x.provvigioneAcquirente = Math.round(prezzo * 0.94 * 0.03);
            }
        }
        if (idx >= (0, exports.indiceFase)(cfg, 'compromesso'))
            x.compromesso = { data: x.date.compromesso || (0, scad_1.addDays)(today, -10 - i), caparra: 20000, acconti: null, rogitoEntro: (0, scad_1.addDays)(today, 45 - i * 5), registratoIl: i % 2 ? '' : (0, scad_1.addDays)(today, -5) };
        if (idx >= (0, exports.indiceFase)(cfg, 'rogito'))
            x.rogito = { data: (0, scad_1.addDays)(today, 6), ora: '10:30', notaio: 'Dott. Rossi' };
        if (i === 3)
            x.mutuo = { necessario: true, banca: 'Banca d\'Alba', importo: 200000, scadenzaDelibera: (0, scad_1.addDays)(today, 12) };
        return x;
    });
}
/** Aggiunge le provvigioni pattuite alla pratica collegata (creandola se manca) e la collega alla compravendita. */
function aggiungiProvvigioni(d, id, today) {
    const c = d.cv.find(x => x.id === id);
    if (!c)
        return d;
    const voci = vociProvvigione(c);
    const scadenza = c.rogito.data || c.compromesso.rogitoEntro || (0, scad_1.addDays)(today, 30);
    const voce = (importo) => ({ id: (0, logic_1.uid)(), voce: 'Provvigione', descr: `Compravendita ${c.rif} — ${(0, exports.etichettaCv)(c)}`, importo, scadenza, fattura: null, incasso: null, rimborso: 0, modalita: null, agente: null });
    let pratiche = d.pratiche;
    let praticaId = c.praticaId;
    const esistente = d.pratiche.find(p => p.id === c.praticaId);
    if (esistente) {
        let parti = [...esistente.parti];
        voci.forEach(v => {
            const i = parti.findIndex(pt => pt.ruolo.toLowerCase() === v.ruolo.toLowerCase());
            if (i >= 0)
                parti[i] = { ...parti[i], nome: parti[i].nome || v.nome, rate: [...parti[i].rate, voce(v.importo)] };
            else
                parti = [...parti, { ruolo: v.ruolo, nome: v.nome, prov: v.importo, perc: null, rate: [voce(v.importo)] }];
        });
        pratiche = d.pratiche.map(p => (p.id === esistente.id ? { ...p, parti } : p));
    }
    else {
        const p = {
            id: (0, logic_1.uid)(), rif: (0, logic_1.nextRif)(d.pratiche, today), tipo: 'Compravendita', immobile: (0, exports.etichettaCv)(c), agente: c.agente || d.config.agenti[0] || '', aperta: today,
            parti: voci.map(v => ({ ruolo: v.ruolo, nome: v.nome, prov: v.importo, perc: null, rate: [voce(v.importo)] })),
        };
        pratiche = [...d.pratiche, p];
        praticaId = p.id;
    }
    const rif = pratiche.find(p => p.id === praticaId).rif;
    return {
        ...d, pratiche,
        cv: d.cv.map(x => (x.id === id ? { ...x, praticaId, provvigioniCreate: true, storico: [...x.storico, { data: today, testo: `Provvigioni aggiunte nella pratica ${rif}: ${voci.map(v => `${v.ruolo.toLowerCase()} € ${(0, logic_1.numIt)(v.importo)}`).join(', ')}` }] } : x)),
    };
}
// ---------- Costi per l'acquirente ----------
const fiscaleCv = (c) => c.fiscale || { venditore: 'privato', primaCasa: true, prezzoValore: true, pertinenze: [], notaio: null };
exports.fiscaleCv = fiscaleCv;
/** Imposte d'acquisto, imposta sostitutiva sul mutuo, provvigione e notaio della trattativa. */
function costiAcquirente(c, P = calcoli_1.PARAMETRI_DEFAULT) {
    const f = (0, exports.fiscaleCv)(c);
    const prezzo = (0, exports.prezzoCv)(c);
    let imposte = null, errore = '';
    if (!prezzo)
        errore = 'Manca il prezzo.';
    else if (!c.immobile.categoria)
        errore = 'Manca la categoria catastale dell\'immobile.';
    else {
        try {
            imposte = (0, calcoli_1.imposteCompravendita)({ venditore: f.venditore, prezzo, primaCasa: f.primaCasa, prezzoValore: f.prezzoValore, unita: [{ categoria: c.immobile.categoria, rendita: c.immobile.rc }, ...f.pertinenze] }, P);
        }
        catch (e) {
            errore = e.message;
        }
    }
    const sostitutiva = c.mutuo.necessario && c.mutuo.importo ? (0, calcoli_1.sostitutivaMutuo)(c.mutuo.importo, f.primaCasa, P) : 0;
    const provvigione = c.provvigioneAcquirente ?? 0, notaio = f.notaio ?? 0;
    // imposta proporzionale pagata sul compromesso: si scomputa dal registro del rogito (fino a concorrenza)
    const pagata = c.compromesso.caparra || c.compromesso.acconti ? (0, calcoli_1.imposteCompromesso)({ caparra: c.compromesso.caparra, acconti: c.compromesso.acconti, iva: f.venditore === 'impresa_iva' }, P).scomputabile : 0;
    const scomputo = imposte && imposte.iva === 0 ? Math.min(pagata, imposte.registro) : 0;
    return { imposte, errore, sostitutiva, provvigione, notaio, scomputo, totale: (imposte?.totale ?? 0) - scomputo + sostitutiva + provvigione + notaio };
}
