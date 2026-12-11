"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DESCR_CATEGORIE = exports.mancanti = exports.unisci = exports.CAMPI = exports.modelliDefault = void 0;
exports.normalizzaModelli = normalizzaModelli;
exports.valoriUnione = valoriUnione;
exports.calcolaImposte = calcolaImposte;
exports.ripartisciImposte = ripartisciImposte;
// Stampa unione dei contratti e calcolatrice imposte (dal prototipo "Scadenziario Contratti").
const calcoli_1 = require("./calcoli");
const logic_1 = require("./logic");
const locazioni_1 = require("./locazioni");
// ---------- Modelli di contratto ----------
// id fissi per i modelli predefiniti (confrontabili tra un avvio e l'altro)
let nSez = 0;
const s = (label, testo, attiva = true) => ({ id: `s${++nSez}`, label, attiva, testo });
// testo delle parti fino alla 2.5 (un solo locatore e conduttore): nei modelli salvati viene sostituito da PARTI
const PARTI_V1 = 'Il/La sig./società {{proprietario.nome}} (C.F./P. IVA {{proprietario.cf}}), residente/con sede in {{proprietario.residenza}}, di seguito "Locatore", e {{inquilino.nome}} (C.F./P. IVA {{inquilino.cf}}), residente/con sede in {{inquilino.residenza}}, di seguito "Conduttore".';
const PARTI = '{{locatori}}, di seguito "Locatore", e {{conduttori}}, di seguito "Conduttore".';
const modelliDefault = () => {
    nSez = 0;
    return [
        {
            id: 'abitativo', nome: 'Locazione ad uso abitativo (4+4)', titolo: 'Contratto di locazione ad uso abitativo',
            intro: 'Con la presente scrittura privata si conviene e si stipula quanto segue tra le parti di seguito indicate.',
            sezioni: [
                s('Parti contraenti', PARTI),
                s('Oggetto della locazione', 'Il Locatore concede in locazione al Conduttore l\'immobile sito in {{immobile.indirizzo}} {{immobile.civico}} — {{immobile.comune}}, {{immobile.piano}}, subalterno {{immobile.sub}}, censito al catasto al foglio {{immobile.foglio}} particella {{immobile.particella}}, categoria {{immobile.categoria}}, di superficie pari a {{immobile.mq}} m², classe energetica {{immobile.classe}}.'),
                s('Durata', 'La locazione, di tipologia {{contratto.tipo}}, ha decorrenza dal {{contratto.dataInizio}} e scadenza il {{contratto.dataScadenza}}, rinnovabile nei termini di legge.'),
                s('Canone', 'Il canone annuo è stabilito in € {{contratto.canoneAnnuo}}, corrisposto in dodici rate mensili anticipate di € {{contratto.canoneMensile}} ciascuna.'),
                s('Regime fiscale', 'Opzione per la cedolare secca: {{contratto.cedolare}}. Il contratto è registrato con codice {{contratto.codiceReg}}.'),
                s('Deposito cauzionale', 'A garanzia delle obbligazioni assunte, il Conduttore versa un deposito cauzionale di € {{contratto.deposito}}, non imputabile in conto pigioni.'),
                s('Spese accessorie e condominiali', 'Le spese condominiali ordinarie e per i servizi comuni sono a carico del Conduttore secondo le tabelle millesimali vigenti.', false),
                s('Detenzione di animali', 'È consentita la detenzione di animali domestici, nel rispetto del decoro e della quiete condominiale.', false),
            ],
        },
        {
            id: 'commerciale', nome: 'Locazione ad uso commerciale (6+6)', titolo: 'Contratto di locazione ad uso diverso dall\'abitativo',
            intro: 'Con la presente scrittura privata si conviene e si stipula quanto segue tra le parti di seguito indicate.',
            sezioni: [
                s('Parti contraenti', PARTI),
                s('Oggetto della locazione', 'Il Locatore concede in locazione ad uso diverso dall\'abitativo l\'immobile sito in {{immobile.indirizzo}} {{immobile.civico}} — {{immobile.comune}}, {{immobile.piano}}, subalterno {{immobile.sub}}, foglio {{immobile.foglio}} particella {{immobile.particella}}, categoria {{immobile.categoria}}, superficie {{immobile.mq}} m².'),
                s('Destinazione d\'uso', 'L\'immobile è destinato esclusivamente all\'attività del Conduttore; è vietato mutarne la destinazione senza il consenso scritto del Locatore.'),
                s('Durata', 'La locazione ha decorrenza dal {{contratto.dataInizio}} e scadenza il {{contratto.dataScadenza}}, ai sensi della L. 392/1978.'),
                s('Canone', 'Il canone annuo è di € {{contratto.canoneAnnuo}}, in dodici rate mensili di € {{contratto.canoneMensile}}, aggiornato annualmente secondo l\'indice ISTAT.'),
                s('Deposito cauzionale', 'Il Conduttore versa un deposito cauzionale di € {{contratto.deposito}}.'),
            ],
        },
    ];
};
exports.modelliDefault = modelliDefault;
function normalizzaModelli(x) {
    if (!Array.isArray(x))
        return (0, exports.modelliDefault)();
    const str = (v) => (typeof v === 'string' ? v : '');
    return x.filter(m => m && typeof m === 'object').map(m0 => {
        const m = m0;
        return {
            id: str(m.id) || (0, logic_1.uid)(), nome: str(m.nome) || 'Modello', titolo: str(m.titolo), intro: str(m.intro),
            sezioni: Array.isArray(m.sezioni) ? m.sezioni.map(z => ({ id: str(z.id) || (0, logic_1.uid)(), label: str(z.label), attiva: z.attiva !== false, testo: str(z.testo).replace(PARTI_V1, PARTI) })) : [],
        };
    });
}
/** Campi uniti disponibili nei modelli, con descrizione. */
exports.CAMPI = [
    { k: 'locatori', d: 'Tutti i locatori con C.F., residenza e quota' }, { k: 'conduttori', d: 'Tutti i conduttori con C.F. e residenza' },
    { k: 'proprietario.nome', d: 'Nome del (primo) locatore' }, { k: 'proprietario.cf', d: 'C.F. / P. IVA del (primo) locatore' }, { k: 'proprietario.residenza', d: 'Residenza / sede del (primo) locatore' },
    { k: 'inquilino.nome', d: 'Nome del (primo) conduttore' }, { k: 'inquilino.cf', d: 'C.F. / P. IVA del (primo) conduttore' }, { k: 'inquilino.residenza', d: 'Residenza / sede del (primo) conduttore' },
    { k: 'immobile.indirizzo', d: 'Via' }, { k: 'immobile.civico', d: 'Civico' }, { k: 'immobile.comune', d: 'Comune' }, { k: 'immobile.piano', d: 'Piano' },
    { k: 'immobile.sub', d: 'Subalterno' }, { k: 'immobile.foglio', d: 'Foglio' }, { k: 'immobile.particella', d: 'Particella' }, { k: 'immobile.categoria', d: 'Categoria catastale' },
    { k: 'immobile.rendita', d: 'Rendita catastale' }, { k: 'immobile.mq', d: 'Superficie (mq)' }, { k: 'immobile.vani', d: 'Vani' }, { k: 'immobile.classe', d: 'Classe energetica' },
    { k: 'contratto.tipo', d: 'Tipologia di contratto' }, { k: 'contratto.dataInizio', d: 'Data di inizio' }, { k: 'contratto.dataScadenza', d: 'Data di scadenza' },
    { k: 'contratto.canoneMensile', d: 'Canone mensile' }, { k: 'contratto.canoneAnnuo', d: 'Canone annuo' }, { k: 'contratto.deposito', d: 'Deposito cauzionale' },
    { k: 'contratto.cedolare', d: 'Cedolare secca (Sì/No)' }, { k: 'contratto.codiceReg', d: 'Codice di registrazione' }, { k: 'contratto.rif', d: 'Riferimento interno' },
    { k: 'oggi', d: 'Data odierna' },
];
const cf = (doc) => doc.replace(/^\s*(C\.F\.|P\.?\s*IVA)\s*/i, '').trim();
const euro = (n) => (0, logic_1.numIt)(n);
/** "Rossi Mario (C.F. …), residente in …" — i dati mancanti vengono omessi. */
function descriviParte(x, quota) {
    const soc = x.tipo === 'Società';
    const doc = cf(x.doc);
    return [
        x.nome || 'Senza nome',
        doc ? ` (${soc ? 'P. IVA' : 'C.F.'} ${doc})` : '',
        x.residenza ? `, ${soc ? 'con sede in' : 'residente in'} ${x.residenza}` : '',
        quota != null ? `, titolare della quota del ${(0, locazioni_1.fmtQuota)(quota)}` : '',
    ].join('');
}
const elencoParti = (xs) => (xs.length <= 1 ? xs[0] || '' : `${xs.slice(0, -1).join('; ')} e ${xs[xs.length - 1]}`);
/** Valori dei campi uniti per un contratto; i dati mancanti restano vuoti (''). */
function valoriUnione(loc, c, today) {
    const { imm, prop, inq, inqs } = (0, locazioni_1.contesto)(loc, c);
    const quote = (0, locazioni_1.proprietariDi)(loc, imm);
    return {
        locatori: elencoParti(quote.map(q => descriviParte(q.s, quote.length > 1 ? q.quota : undefined))),
        conduttori: elencoParti(inqs.map(t => descriviParte(t))),
        'proprietario.nome': prop?.nome || '', 'proprietario.cf': cf(prop?.doc || ''), 'proprietario.residenza': prop?.residenza || '',
        'inquilino.nome': inq?.nome || '', 'inquilino.cf': cf(inq?.doc || ''), 'inquilino.residenza': inq?.residenza || '',
        'immobile.indirizzo': imm?.indirizzo || '', 'immobile.civico': imm?.civico || '', 'immobile.comune': imm?.comune || '', 'immobile.piano': (imm?.piano || '').toLowerCase(),
        'immobile.sub': imm?.sub || '', 'immobile.foglio': imm?.foglio || '', 'immobile.particella': imm?.particella || '', 'immobile.categoria': imm?.categoria || '',
        'immobile.rendita': imm?.rc != null ? euro(imm.rc) : '', 'immobile.mq': imm?.mq != null ? String(imm.mq) : '', 'immobile.vani': imm?.vani || '', 'immobile.classe': imm?.classe || '',
        'contratto.tipo': c.tipo, 'contratto.dataInizio': c.inizio ? (0, logic_1.fmtD)(c.inizio) : '', 'contratto.dataScadenza': c.scadenza ? (0, logic_1.fmtD)(c.scadenza) : '',
        'contratto.canoneMensile': euro(c.canone), 'contratto.canoneAnnuo': euro(c.canone * 12), 'contratto.deposito': c.deposito != null ? euro(c.deposito) : '',
        'contratto.cedolare': c.cedolare ? 'Sì' : 'No', 'contratto.codiceReg': c.codiceReg, 'contratto.rif': c.rif, oggi: (0, logic_1.fmtD)(today),
    };
}
/** Sostituisce i campi {{…}}; quelli senza valore restano visibili (da completare). */
const unisci = (testo, v) => testo.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k) => (v[k] ? v[k] : m));
exports.unisci = unisci;
/** Campi rimasti da completare in un testo già unito. */
const mancanti = (testo) => [...new Set([...testo.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map(x => x[1]))];
exports.mancanti = mancanti;
// ---------- Calcolatrice imposte ----------
exports.DESCR_CATEGORIE = {
    'A/1': 'Abitazione signorile', 'A/2': 'Abitazione civile', 'A/3': 'Abitazione economica', 'A/4': 'Abitazione popolare', 'A/5': 'Abitazione ultrapopolare',
    'A/6': 'Abitazione rurale', 'A/7': 'Villini', 'A/8': 'Ville', 'A/9': 'Castelli, palazzi storici', 'A/10': 'Uffici e studi privati', 'A/11': 'Abitazioni tipiche dei luoghi',
    'B/1': 'Collegi, scuole, uffici pubblici', 'C/1': 'Negozi e botteghe', 'C/2': 'Magazzini e depositi', 'C/3': 'Laboratori', 'C/4': 'Fabbricati per esercizi sportivi',
    'C/5': 'Stabilimenti balneari', 'C/6': 'Box e autorimesse', 'C/7': 'Tettoie', 'D': 'Opifici, alberghi, capannoni', 'D/5': 'Istituti di credito',
};
/** IMU (rendita × 1,05 × moltiplicatore × aliquota ‰) e imposte sulla locazione. */
function calcolaImposte(d, P = calcoli_1.PARAMETRI_DEFAULT) {
    const molt = (0, locazioni_1.moltiplicatore)(d.categoria) ?? 160;
    const base = d.rc * 1.05 * molt;
    const imu = (base * d.aliquota) / 1000;
    const cedolare = (d.canoneAnnuo * d.cedolareAliq) / 100;
    // prima annualità: arrotondata all'euro, con il minimo
    const registro = d.canoneAnnuo > 0 ? Math.max((0, calcoli_1.euro)((d.canoneAnnuo * P.registro.abitativo) / 100), P.registro.minimo) : 0;
    const bollo = P.registro.bolloFoglio * Math.max(0, Math.round(d.copie)) * Math.max(1, Math.ceil(Math.max(0, d.pagine) / P.registro.facciateFoglio));
    const locazione = d.regime === 'cedolare' ? cedolare : registro + bollo;
    return { molt, base, imu, cedolare, registro, bollo, locazione, totale: imu + locazione };
}
/** Ripartizione per comproprietario: IMU, canone imputato e cedolare in proporzione alla quota. */
function ripartisciImposte(quote, d) {
    const r = calcolaImposte(d);
    return quote.map(q => ({
        nome: q.nome, quota: q.quota, imu: (r.imu * q.quota) / 100, canone: (d.canoneAnnuo * q.quota) / 100,
        cedolare: d.regime === 'cedolare' ? (r.cedolare * q.quota) / 100 : 0,
    }));
}
