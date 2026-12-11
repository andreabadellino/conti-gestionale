"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.annullaVoce = exports.praticheAnno = exports.annoPratica = exports.somma = exports.agenteVoce = exports.diffProvvigione = exports.statoVoce = exports.uid = exports.numInput = exports.fmtPerc = exports.oggiLabel = exports.days = exports.fmtD = exports.fmtE2 = exports.fmtE = exports.PILL = exports.MESI_L = exports.MESI = exports.utileVoce = exports.rimborsoVoce = exports.rimborsoProposto = exports.RIMBORSO_DEFAULT = exports.isProv = exports.ROLES = exports.PREF_DEFAULT = exports.reportDefault = exports.METRICHE = exports.SEZIONI_REPORT = exports.defConfig = exports.MODALITA_NON_INDICATA = exports.MODALITA_DEFAULT = exports.AGENTI_DEFAULT = exports.VOCI_DEFAULT = exports.TIPI = void 0;
exports.normalizzaReport = normalizzaReport;
exports.todayISO = todayISO;
exports.numIt = numIt;
exports.parseImporto = parseImporto;
exports.pill = pill;
exports.statoParte = statoParte;
exports.avvisoProvvigione = avvisoProvvigione;
exports.nextRif = nextRif;
exports.nextFattura = nextFattura;
exports.tutteLeVoci = tutteLeVoci;
exports.usoAgente = usoAgente;
exports.arretrati = arretrati;
exports.anniPresenti = anniPresenti;
exports.report = report;
exports.updParte = updParte;
exports.updVoce = updVoce;
exports.registraPagamento = registraPagamento;
exports.rinominaAgente = rinominaAgente;
exports.rinominaModalita = rinominaModalita;
exports.usoModalita = usoModalita;
exports.rinominaVoce = rinominaVoce;
exports.TIPI = ['Compravendita', 'Locazione', 'Perizia', 'Consulenza'];
exports.VOCI_DEFAULT = {
    Compravendita: ['Provvigione', 'APE', 'Accesso agli atti', 'Visure e planimetrie', 'Pratica edilizia / sanatoria', 'Altro'],
    Locazione: ['Provvigione', 'Imposta di registro', 'Marche da bollo', 'Registrazione contratto', 'APE', 'Altro'],
    Perizia: ['Onorario', 'Visure e planimetrie', 'Spese', 'Altro'],
    Consulenza: ['Onorario', 'Spese', 'Altro'],
};
exports.AGENTI_DEFAULT = ['M. Conti', 'L. Bertello', 'S. Giraudo'];
exports.MODALITA_DEFAULT = ['Bonifico', 'Contanti', 'Assegno', 'POS / carta'];
exports.MODALITA_NON_INDICATA = 'Non indicata';
const defConfig = () => ({
    agenti: [...exports.AGENTI_DEFAULT],
    modalita: [...exports.MODALITA_DEFAULT],
    voci: JSON.parse(JSON.stringify(exports.VOCI_DEFAULT)),
});
exports.defConfig = defConfig;
exports.SEZIONI_REPORT = [
    { id: 'grafico', titolo: 'Incassato per mese' },
    { id: 'modalita', titolo: 'Per modalità di pagamento' },
    { id: 'agente', titolo: 'Per agente' },
    { id: 'tipo', titolo: 'Per tipo di pratica' },
    { id: 'voce', titolo: 'Per voce' },
];
exports.METRICHE = [
    { id: 'separati', label: 'Utile e rimborsi' },
    { id: 'utile', label: 'Solo utile' },
    { id: 'rimborsi', label: 'Solo rimborsi' },
    { id: 'totale', label: 'Totale incassato' },
];
const reportDefault = () => ({
    grafico: { visibile: true, mostra: 'separati' },
    modalita: { visibile: true, mostra: 'utile' },
    agente: { visibile: true, mostra: 'separati' },
    tipo: { visibile: true, mostra: 'separati' },
    voce: { visibile: true, mostra: 'separati' },
});
exports.reportDefault = reportDefault;
/** Unisce preferenze salvate (anche parziali o di versioni precedenti) con i valori predefiniti. */
function normalizzaReport(x) {
    const def = (0, exports.reportDefault)();
    if (!x || typeof x !== 'object')
        return def;
    const src = x;
    Object.keys(def).forEach(k => {
        const v = src[k];
        if (!v)
            return;
        if (typeof v.visibile === 'boolean')
            def[k].visibile = v.visibile;
        if (exports.METRICHE.some(m => m.id === v.mostra))
            def[k].mostra = v.mostra;
    });
    return def;
}
exports.PREF_DEFAULT = { giorniAvviso: 30, nascondiConcluse: false, mostraAgente: true, usaFatture: false, report: (0, exports.reportDefault)() };
exports.ROLES = {
    Compravendita: ['Venditore', 'Acquirente'],
    Locazione: ['Locatore', 'Conduttore'],
    Perizia: ['Committente'],
    Consulenza: ['Committente'],
};
const isProv = (v) => v === 'Provvigione' || v === 'Onorario';
exports.isProv = isProv;
/** Categorie per cui, aggiungendo una voce, il rimborso viene proposto pari all'importo. */
exports.RIMBORSO_DEFAULT = ['Imposta di registro', 'Marche da bollo', 'Registrazione contratto', 'Visure e planimetrie', 'Accesso agli atti'];
const rimborsoProposto = (voce, importo) => (exports.RIMBORSO_DEFAULT.includes(voce) ? importo : 0);
exports.rimborsoProposto = rimborsoProposto;
/** Quota di rimborso di una voce, sempre tra 0 e l'importo. */
const rimborsoVoce = (r) => Math.min(r.importo, Math.max(0, r.rimborso || 0));
exports.rimborsoVoce = rimborsoVoce;
const utileVoce = (r) => r.importo - (0, exports.rimborsoVoce)(r);
exports.utileVoce = utileVoce;
exports.MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
exports.MESI_L = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
exports.PILL = {
    dafatturare: { label: 'Da fatturare', bg: '#F5E8C7', fg: '#7A5718' },
    ritardo: { label: 'Da fatturare', bg: '#F2DCD2', fg: '#A8412E' },
    fatturata: { label: 'Fatturata', bg: '#DDE4ED', fg: '#3E5870' },
    incassata: { label: 'Incassata', bg: '#E8EFE0', fg: '#4F7A3D' },
    vuota: { label: 'Nessuna rata', bg: '#EFE8D8', fg: '#5A5448' },
};
/** Data locale di sistema in formato ISO. */
function todayISO(d = new Date()) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const fmtE = (n) => '€ ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
exports.fmtE = fmtE;
/** Numero all'italiana con punto delle migliaia: 1.030,55 (decimali solo se servono, salvo `dec`). */
function numIt(n, dec) {
    const d = dec ?? (Math.round(n * 100) % 100 ? 2 : 0);
    const [i, f] = Math.abs(n).toFixed(d).split('.');
    return (n < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + f : '');
}
const fmtE2 = (n) => '€ ' + numIt(n, 2);
exports.fmtE2 = fmtE2;
const fmtD = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '—');
exports.fmtD = fmtD;
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
exports.days = days;
const oggiLabel = (today) => `${+today.slice(8, 10)} ${exports.MESI_L[+today.slice(5, 7) - 1]} ${today.slice(0, 4)}`;
exports.oggiLabel = oggiLabel;
const fmtPerc = (p) => (p ? ` (${String(p).replace('.', ',')}%)` : '');
exports.fmtPerc = fmtPerc;
/** Numero per un campo di input: 4500 → "4500", 4500.5 → "4500,5". */
const numInput = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
exports.numInput = numInput;
const uid = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2, 11);
exports.uid = uid;
/**
 * Converte un importo digitato: accetta "4500", "4.500", "4500,50", "€ 4.500,50".
 * Restituisce NaN se non valido.
 */
function parseImporto(v) {
    let s = String(v).replace(/[€\s]/g, '');
    if (!s)
        return NaN;
    if (s.includes(','))
        s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s))
        s = s.replace(/\./g, '');
    return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}
/** Etichette e colori della pill; senza fatture gli stati sono solo "Da pagare" e "Pagata". */
function pill(st, usaFatture) {
    const p = exports.PILL[st];
    if (usaFatture)
        return p;
    if (st === 'dafatturare' || st === 'ritardo')
        return { ...p, label: 'Da pagare' };
    if (st === 'incassata')
        return { ...p, label: 'Pagata' };
    return p;
}
/**
 * Stato calcolato di una voce. Con usaFatture = false il passaggio "Fatturata" non esiste:
 * una voce è da pagare (eventualmente scaduta) finché non viene registrato il pagamento.
 */
const statoVoce = (r, today, usaFatture = true) => r.incasso ? 'incassata' : usaFatture && r.fattura ? 'fatturata' : r.scadenza < today ? 'ritardo' : 'dafatturare';
exports.statoVoce = statoVoce;
function statoParte(pt, today, usaFatture = true) {
    if (!pt.rate.length)
        return 'vuota';
    const s = pt.rate.map(r => (0, exports.statoVoce)(r, today, usaFatture));
    if (s.includes('ritardo'))
        return 'ritardo';
    if (s.includes('dafatturare'))
        return 'dafatturare';
    if (s.includes('fatturata'))
        return 'fatturata';
    return 'incassata';
}
/** prov − Σ voci principali: > 0 resta da pianificare, < 0 eccedenza. */
const diffProvvigione = (pt) => pt.prov - pt.rate.filter(r => (0, exports.isProv)(r.voce)).reduce((t, r) => t + r.importo, 0);
exports.diffProvvigione = diffProvvigione;
function avvisoProvvigione(pt) {
    const diff = (0, exports.diffProvvigione)(pt);
    if (Math.abs(diff) < 0.005)
        return null;
    return diff > 0
        ? `Restano ${(0, exports.fmtE)(diff)} di provvigione da pianificare`
        : `Le rate di provvigione superano l'importo concordato di ${(0, exports.fmtE)(-diff)}`;
}
function nextRif(pratiche, today) {
    const y = today.slice(0, 4);
    let m = 0;
    pratiche.forEach(p => {
        if (p.rif.startsWith(y + '/'))
            m = Math.max(m, parseInt(p.rif.slice(5)) || 0);
    });
    return y + '/' + String(m + 1).padStart(3, '0');
}
function nextFattura(pratiche, today) {
    const y = today.slice(0, 4);
    let m = 0;
    pratiche.forEach(p => p.parti.forEach(pt => pt.rate.forEach(r => {
        if (r.fattura && r.fattura.data.startsWith(y))
            m = Math.max(m, parseInt(r.fattura.n) || 0);
    })));
    return String(m + 1);
}
function tutteLeVoci(pratiche, today, usaFatture = true) {
    const all = [];
    pratiche.forEach(p => p.parti.forEach((pt, pi) => pt.rate.forEach(r => all.push({ p, pt, pi, r, st: (0, exports.statoVoce)(r, today, usaFatture) }))));
    return all;
}
/** Agente che ha generato il pagamento: quello della voce, altrimenti quello della pratica. */
const agenteVoce = (p, r) => r.agente || p.agente;
exports.agenteVoce = agenteVoce;
/** Numero di pratiche e di pagamenti attribuiti a un agente. */
function usoAgente(pratiche, a) {
    let pr = 0, pag = 0;
    pratiche.forEach(p => {
        if (p.agente === a)
            pr++;
        p.parti.forEach(pt => pt.rate.forEach(r => { if (r.agente === a)
            pag++; }));
    });
    return { pr, pag };
}
const somma = (a) => a.reduce((t, x) => t + x.r.importo, 0);
exports.somma = somma;
/** Anni presenti nei dati (fatture, incassi, aperture) più l'anno corrente, in ordine crescente. */
/** Anno a cui appartiene una pratica: quello del Rif. ("2026/041"), altrimenti quello di apertura. */
const annoPratica = (p) => (/^\d{4}\//.test(p.rif) ? +p.rif.slice(0, 4) : +p.aperta.slice(0, 4));
exports.annoPratica = annoPratica;
const praticheAnno = (pratiche, anno) => pratiche.filter(p => (0, exports.annoPratica)(p) === anno);
exports.praticheAnno = praticheAnno;
/** Rate non ancora pagate di pratiche degli anni precedenti, raggruppate per anno (dal più recente). */
function arretrati(pratiche, anno, today, usaFatture) {
    const g = new Map();
    tutteLeVoci(pratiche.filter(p => (0, exports.annoPratica)(p) < anno), today, usaFatture)
        .filter(x => !x.r.incasso)
        .forEach(x => {
        const y = (0, exports.annoPratica)(x.p);
        const e = g.get(y) || { anno: y, importo: 0, n: 0 };
        e.importo += x.r.importo;
        e.n++;
        g.set(y, e);
    });
    return [...g.values()].sort((a, b) => b.anno - a.anno);
}
function anniPresenti(pratiche, today) {
    const ys = new Set([+today.slice(0, 4)]);
    pratiche.forEach(p => {
        ys.add((0, exports.annoPratica)(p));
        ys.add(+p.aperta.slice(0, 4));
        p.parti.forEach(pt => pt.rate.forEach(r => {
            if (r.fattura)
                ys.add(+r.fattura.data.slice(0, 4));
            if (r.incasso)
                ys.add(+r.incasso.slice(0, 4));
        }));
    });
    return [...ys].filter(y => y > 1900).sort((a, b) => a - b);
}
function report(pratiche, anno, today) {
    const Y = String(anno);
    const all = tutteLeVoci(pratiche, today);
    const fm = Array(12).fill(0);
    const im = Array(12).fill(0);
    const um = Array(12).fill(0);
    const rm = Array(12).fill(0);
    let fatt = 0, inc = 0, aperto = 0, daIncassare = 0, incU = 0, incR = 0;
    all.forEach(x => {
        if (x.r.fattura && x.r.fattura.data.startsWith(Y)) {
            fm[+x.r.fattura.data.slice(5, 7) - 1] += x.r.importo;
            fatt += x.r.importo;
            if (!x.r.incasso)
                aperto += x.r.importo;
        }
        if (!x.r.incasso && x.r.scadenza.startsWith(Y))
            daIncassare += x.r.importo;
        if (x.r.incasso && x.r.incasso.startsWith(Y)) {
            const mi = +x.r.incasso.slice(5, 7) - 1;
            im[mi] += x.r.importo;
            um[mi] += (0, exports.utileVoce)(x.r);
            rm[mi] += (0, exports.rimborsoVoce)(x.r);
            inc += x.r.importo;
            incU += (0, exports.utileVoce)(x.r);
            incR += (0, exports.rimborsoVoce)(x.r);
        }
    });
    const grp = (keyFn) => {
        const g = {};
        all.forEach(x => {
            const k = keyFn(x);
            g[k] = g[k] || { f: 0, i: 0, u: 0, r: 0, n: 0, nU: 0, nR: 0 };
            if (x.r.fattura && x.r.fattura.data.startsWith(Y))
                g[k].f += x.r.importo;
            if (x.r.incasso && x.r.incasso.startsWith(Y)) {
                g[k].i += x.r.importo;
                g[k].n++;
                if ((0, exports.utileVoce)(x.r) > 0)
                    g[k].nU++;
                if ((0, exports.rimborsoVoce)(x.r) > 0)
                    g[k].nR++;
                g[k].u += (0, exports.utileVoce)(x.r);
                g[k].r += (0, exports.rimborsoVoce)(x.r);
            }
        });
        const mx = Math.max(1, ...Object.values(g).map(v => v.f));
        const mxI = Math.max(1, ...Object.values(g).map(v => v.i));
        const mxU = Math.max(1, ...Object.values(g).map(v => v.u));
        return Object.entries(g)
            .filter(([, v]) => v.f || v.i)
            .sort((a, b) => b[1].f - a[1].f || b[1].i - a[1].i)
            .map(([k, v]) => ({ label: k, ...v, w: (v.f / mx) * 100, wI: (v.i / mxI) * 100, wU: (v.u / mxU) * 100 }));
    };
    const mx = Math.max(1, ...fm, ...im);
    return {
        fatt, inc, aperto, daIncassare, incU, incR,
        bars: exports.MESI.map((m, i) => ({ m, f: fm[i], i: im[i], u: um[i], r: rm[i], hF: (fm[i] / mx) * 100, hI: (im[i] / mx) * 100 })),
        perTipo: grp(x => x.p.tipo),
        perAgente: grp(x => (0, exports.agenteVoce)(x.p, x.r)),
        perVoce: grp(x => x.r.voce),
        perModalita: grp(x => x.r.modalita || exports.MODALITA_NON_INDICATA),
    };
}
// ---------- Aggiornamenti immutabili ----------
function updParte(pratiche, pid, pi, fn) {
    return pratiche.map(p => (p.id !== pid ? p : { ...p, parti: p.parti.map((pt, i) => (i !== pi ? pt : fn(pt))) }));
}
function updVoce(pratiche, pid, pi, rid, fn) {
    return updParte(pratiche, pid, pi, pt => ({ ...pt, rate: pt.rate.map(r => (r.id !== rid ? r : fn(r))) }));
}
/**
 * Registra un pagamento su una voce. Se l'importo pagato è inferiore a quello della voce, la voce
 * si divide in due: la parte pagata e il residuo ancora da pagare (con la scadenza indicata).
 * Il rimborso spese si ripartisce in proporzione.
 */
function registraPagamento(r, pagato, dati, scadenzaResiduo) {
    const cent = (n) => Math.round(n * 100) / 100;
    const pag = cent(Math.min(pagato, r.importo));
    const paid = { ...r, incasso: dati.data, modalita: dati.modalita, agente: dati.agente || r.agente };
    if (pag >= r.importo - 0.005)
        return [paid];
    const rimb = (0, exports.rimborsoVoce)(r);
    const rimbPag = cent(rimb * (pag / r.importo));
    return [
        { ...paid, importo: pag, rimborso: rimbPag },
        { ...r, id: (0, exports.uid)(), importo: cent(r.importo - pag), rimborso: cent(rimb - rimbPag), scadenza: scadenzaResiduo, incasso: null, modalita: null },
    ];
}
/** Annulla un passo: incassata → fatturata, fatturata → da fatturare. */
const annullaVoce = (r) => (r.incasso ? { ...r, incasso: null, modalita: null } : { ...r, fattura: null });
exports.annullaVoce = annullaVoce;
function rinominaAgente(pratiche, vecchio, nuovo) {
    return pratiche.map(p => ({
        ...p,
        agente: p.agente === vecchio ? nuovo : p.agente,
        parti: p.parti.map(pt => ({ ...pt, rate: pt.rate.map(r => (r.agente === vecchio ? { ...r, agente: nuovo } : r)) })),
    }));
}
function rinominaModalita(pratiche, vecchio, nuovo) {
    return pratiche.map(p => ({
        ...p,
        parti: p.parti.map(pt => ({ ...pt, rate: pt.rate.map(r => (r.modalita === vecchio ? { ...r, modalita: nuovo } : r)) })),
    }));
}
function usoModalita(pratiche, m) {
    let n = 0;
    pratiche.forEach(p => p.parti.forEach(pt => pt.rate.forEach(r => { if (r.incasso && r.modalita === m)
        n++; })));
    return n;
}
function rinominaVoce(pratiche, tipo, vecchio, nuovo) {
    return pratiche.map(p => p.tipo !== tipo
        ? p
        : { ...p, parti: p.parti.map(pt => ({ ...pt, rate: pt.rate.map(r => (r.voce === vecchio ? { ...r, voce: nuovo } : r)) })) });
}
