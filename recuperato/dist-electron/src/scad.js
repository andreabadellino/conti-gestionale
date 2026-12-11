"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GRUPPI_LISTA = exports.sottoLabel = exports.ordina = exports.dd = exports.dataBreve = exports.giorno = exports.meseBreve = exports.oggiEsteso = exports.dataEstesa = exports.dataLunga = exports.STATI = exports.REM_KEYS = exports.REM = exports.PRIO_KEYS = exports.PRIO = exports.PALETTE_KEYS = exports.PALETTE = void 0;
exports.scadDefault = scadDefault;
exports.normalizzaScad = normalizzaScad;
exports.addDays = addDays;
exports.relativa = relativa;
exports.promemoriaAttivo = promemoriaAttivo;
exports.categoria = categoria;
exports.conStato = conStato;
exports.nuovaAttivita = nuovaAttivita;
exports.daNotificare = daNotificare;
exports.riferimentoPratica = riferimentoPratica;
exports.esportaJson = esportaJson;
exports.importaJson = importaJson;
exports.seedAttivita = seedAttivita;
// Scadenziario: regole ricavate dal prototipo "Scadenziario CONTI" (classe Component).
const logic_1 = require("./logic");
exports.PALETTE = {
    bosco: { label: 'Bosco', color: '#243A20', bg: '#EEF2EC', dot: '#2E4A28' },
    terracotta: { label: 'Terracotta', color: '#7D3D29', bg: '#FAEEE6', dot: '#B8634A' },
    ardesia: { label: 'Ardesia', color: '#3E5870', bg: '#DDE4ED', dot: '#3E5870' },
    ocra: { label: 'Ocra', color: '#7A5718', bg: '#F5E8C7', dot: '#B3812A' },
    vigna: { label: 'Vigna', color: '#4F7A3D', bg: '#E8EFE0', dot: '#819D74' },
    pietra: { label: 'Pietra', color: '#2E2A24', bg: '#EFE8D8', dot: '#B8A982' },
};
exports.PALETTE_KEYS = Object.keys(exports.PALETTE);
exports.PRIO = {
    alta: { label: 'Alta', color: '#A8412E', rank: 0 },
    media: { label: 'Media', color: '#B3812A', rank: 1 },
    bassa: { label: 'Bassa', color: '#9E9789', rank: 2 },
};
exports.PRIO_KEYS = ['alta', 'media', 'bassa'];
/** Promemoria → giorni di anticipo (null = nessuno). */
exports.REM = {
    Nessuno: null,
    'Il giorno stesso': 0,
    '1 giorno prima': 1,
    '3 giorni prima': 3,
    '1 settimana prima': 7,
};
exports.REM_KEYS = Object.keys(exports.REM);
exports.STATI = [['todo', 'Da fare'], ['doing', 'In corso'], ['done', 'Completata']];
const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function scadDefault() {
    return {
        cats: [
            { id: 'rogito', label: 'Rogiti', palette: 'bosco' },
            { id: 'lavoro', label: 'Lavoro', palette: 'terracotta' },
            { id: 'amministrazione', label: 'Amministrazione', palette: 'ardesia' },
            { id: 'personale', label: 'Personale', palette: 'pietra' },
        ],
        defaultCat: 'lavoro',
        pratCat: 'rogito',
        defaultPrio: 'media',
        defaultReminder: 'Il giorno stesso',
        pratDays: 7,
        showDone: false,
        notifiche: true,
        avvioAutomatico: true,
    };
}
/** Unisce impostazioni salvate (anche parziali) con i valori predefiniti, garantendo almeno una categoria. */
function normalizzaScad(x) {
    const d = scadDefault();
    if (!x || typeof x !== 'object')
        return d;
    const s = x;
    const cats = Array.isArray(s.cats)
        ? s.cats.filter(c => c && typeof c.id === 'string').map(c => ({
            id: c.id, label: String(c.label ?? ''), palette: (exports.PALETTE_KEYS.includes(c.palette) ? c.palette : 'pietra'),
        }))
        : d.cats;
    const out = {
        cats: cats.length ? cats : d.cats,
        defaultCat: typeof s.defaultCat === 'string' ? s.defaultCat : d.defaultCat,
        pratCat: typeof s.pratCat === 'string' ? s.pratCat : d.pratCat,
        defaultPrio: s.defaultPrio && s.defaultPrio in exports.PRIO ? s.defaultPrio : d.defaultPrio,
        defaultReminder: s.defaultReminder && s.defaultReminder in exports.REM ? s.defaultReminder : d.defaultReminder,
        pratDays: Number.isFinite(s.pratDays) ? Math.max(0, Math.min(365, Number(s.pratDays))) : d.pratDays,
        showDone: typeof s.showDone === 'boolean' ? s.showDone : d.showDone,
        notifiche: typeof s.notifiche === 'boolean' ? s.notifiche : d.notifiche,
        avvioAutomatico: typeof s.avvioAutomatico === 'boolean' ? s.avvioAutomatico : d.avvioAutomatico,
    };
    const ids = out.cats.map(c => c.id);
    if (!ids.includes(out.defaultCat))
        out.defaultCat = ids[0];
    if (!ids.includes(out.pratCat))
        out.pratCat = out.defaultCat;
    return out;
}
function addDays(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + n);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
const parse = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
};
const dataLunga = (iso) => {
    const d = parse(iso);
    return `${d.getDate()} ${logic_1.MESI_L[d.getMonth()]} ${d.getFullYear()}`;
};
exports.dataLunga = dataLunga;
const dataEstesa = (iso) => cap(GIORNI[parse(iso).getDay()]) + ' ' + (0, exports.dataLunga)(iso);
exports.dataEstesa = dataEstesa;
const oggiEsteso = (iso) => GIORNI[parse(iso).getDay()] + ' ' + (0, exports.dataLunga)(iso);
exports.oggiEsteso = oggiEsteso;
const meseBreve = (iso) => logic_1.MESI_L[+iso.slice(5, 7) - 1].slice(0, 3);
exports.meseBreve = meseBreve;
const giorno = (iso) => +iso.slice(8, 10);
exports.giorno = giorno;
const dataBreve = (iso) => `${(0, exports.giorno)(iso)} ${(0, exports.meseBreve)(iso)}`;
exports.dataBreve = dataBreve;
/** Giorni tra oggi e la scadenza (negativo = scaduta). */
const dd = (a, today) => (0, logic_1.days)(today, a.date);
exports.dd = dd;
function relativa(a, today) {
    if (a.status === 'done')
        return { label: 'Completata', color: 'var(--success)' };
    const n = (0, exports.dd)(a, today);
    if (n < -1)
        return { label: `Scaduta da ${-n} giorni`, color: 'var(--danger)' };
    if (n === -1)
        return { label: 'Scaduta ieri', color: 'var(--danger)' };
    if (n === 0)
        return { label: 'Oggi', color: 'var(--terracotta-600)' };
    if (n === 1)
        return { label: 'Domani', color: 'var(--warning)' };
    return { label: `Tra ${n} giorni`, color: n <= 3 ? 'var(--warning)' : 'var(--ink-500)' };
}
/** Promemoria attivo: non completata, con promemoria, 0 < giorni alla scadenza ≤ anticipo. */
function promemoriaAttivo(a, today) {
    const off = exports.REM[a.reminder];
    const n = (0, exports.dd)(a, today);
    return a.status !== 'done' && off != null && n > 0 && n <= off;
}
const ordina = (a, b) => a.date.localeCompare(b.date) || exports.PRIO[a.prio].rank - exports.PRIO[b.prio].rank;
exports.ordina = ordina;
function categoria(cfg, id) {
    const c = cfg.cats.find(x => x.id === id);
    return c ? { ...exports.PALETTE[c.palette], ...c } : { ...exports.PALETTE.pietra, id, label: 'Senza categoria', palette: 'pietra' };
}
const sottoLabel = (a) => (a.subs.length ? `${a.subs.filter(s => s.done).length}/${a.subs.length}` : '');
exports.sottoLabel = sottoLabel;
/** Cambia stato aggiornando completedAt come da specifica. */
function conStato(a, status, today) {
    if (status === a.status)
        return a;
    return { ...a, status, completedAt: status === 'done' ? today : null };
}
function nuovaAttivita(cfg, today, extra = {}) {
    return {
        id: (0, logic_1.uid)(), title: '', date: today, cat: cfg.defaultCat, prio: cfg.defaultPrio, status: 'todo',
        reminder: cfg.defaultReminder, notes: '', subs: [], praticaId: '', progettoId: '', contrattoId: '', compravenditaId: '', completedAt: null, ...extra,
    };
}
exports.GRUPPI_LISTA = [
    { label: 'Scadute', color: 'var(--danger)', test: (a, n) => a.status !== 'done' && n < 0 },
    { label: 'Oggi', color: 'var(--terracotta-600)', test: (a, n) => a.status !== 'done' && n === 0 },
    { label: 'Questa settimana', color: 'var(--ink-900)', test: (a, n) => a.status !== 'done' && n >= 1 && n <= 7 },
    { label: 'Entro 30 giorni', color: 'var(--ink-900)', test: (a, n) => a.status !== 'done' && n > 7 && n <= 30 },
    { label: 'Più avanti', color: 'var(--ink-900)', test: (a, n) => a.status !== 'done' && n > 30 },
    { label: 'Completate', color: 'var(--ink-500)', test: a => a.status === 'done' },
];
/** Attività che richiedono una notifica oggi: in scadenza oggi o con promemoria attivo. */
function daNotificare(attivita, today) {
    return attivita
        .filter(a => a.status !== 'done' && a.title.trim() && ((0, exports.dd)(a, today) === 0 || promemoriaAttivo(a, today)))
        .map(a => {
        const n = (0, exports.dd)(a, today);
        return { id: a.id, titolo: n === 0 ? 'Scade oggi' : n === 1 ? 'Promemoria: scade domani' : `Promemoria: scade tra ${n} giorni`, testo: a.title };
    });
}
function riferimentoPratica(p) {
    return p ? `Rif. ${p.rif}` : '';
}
// ---------- Import / export JSON (formato del prototipo) ----------
function esportaJson(attivita, pratiche, cfg) {
    return {
        app: 'conti-scadenziario', version: 1, exportedAt: new Date().toISOString(),
        tasks: attivita,
        pratiche: pratiche.map(p => ({ id: p.id, name: p.immobile, ref: p.rif, cliente: p.parti.map(pt => pt.nome).join(', '), notes: '' })),
        settings: cfg,
    };
}
/**
 * Legge un file esportato dal prototipo o da questa app. Le attività collegate a pratiche che non
 * esistono in archivio restano senza pratica, con il riferimento annotato nelle note.
 */
function importaJson(json, pratiche, cfg, progettiIds = [], contrattiIds = []) {
    const d = json;
    if (!d || !Array.isArray(d.tasks))
        throw new Error('Il file selezionato non è valido.');
    const nuovoCfg = d.settings ? normalizzaScad({ ...cfg, ...d.settings, notifiche: cfg.notifiche, avvioAutomatico: cfg.avvioAutomatico }) : cfg;
    const pratEst = Array.isArray(d.pratiche) ? d.pratiche : [];
    const ids = new Set(pratiche.map(p => p.id));
    const catIds = new Set(nuovoCfg.cats.map(c => c.id));
    const attivita = d.tasks.map(t => {
        const pid = String(t.praticaId ?? '');
        let notes = String(t.notes ?? '');
        let praticaId = '';
        if (pid && ids.has(pid))
            praticaId = pid;
        else if (pid) {
            const pe = pratEst.find(x => x.id === pid);
            if (pe)
                notes = [`Pratica: ${pe.ref ? 'Rif. ' + pe.ref + ' — ' : ''}${pe.name || ''}`.trim(), notes].filter(Boolean).join('\n');
        }
        const status = (['todo', 'doing', 'done'].includes(t.status) ? t.status : 'todo');
        const date = /^\d{4}-\d{2}-\d{2}$/.test(String(t.date)) ? String(t.date) : new Date().toISOString().slice(0, 10);
        return {
            id: String(t.id || (0, logic_1.uid)()),
            title: String(t.title ?? ''),
            date,
            cat: catIds.has(String(t.cat)) ? String(t.cat) : nuovoCfg.defaultCat,
            prio: (String(t.prio) in exports.PRIO ? t.prio : 'media'),
            status,
            reminder: (String(t.reminder) in exports.REM ? t.reminder : 'Nessuno'),
            notes,
            subs: Array.isArray(t.subs) ? t.subs.map(s => ({ id: String(s.id || (0, logic_1.uid)()), text: String(s.text ?? ''), done: !!s.done })) : [],
            praticaId,
            progettoId: progettiIds.includes(String(t.progettoId ?? '')) ? String(t.progettoId) : '',
            contrattoId: contrattiIds.includes(String(t.contrattoId ?? '')) ? String(t.contrattoId) : '',
            compravenditaId: String(t.compravenditaId ?? ''), // un collegamento non più valido viene semplicemente ignorato
            completedAt: status === 'done' ? String(t.completedAt || date) : null,
        };
    });
    return { attivita, cfg: nuovoCfg };
}
// ---------- Dati di esempio ----------
function seedAttivita(pratiche, today) {
    const byRif = (r) => pratiche.find(p => p.rif === r)?.id || '';
    const rows = [
        [-3, 'Inviare al notaio la bozza dell’atto per il trilocale di Via Vittorio Emanuele', 'rogito', 'alta', 'doing', '1 giorno prima', 'Verificare la corrispondenza dei dati catastali.', [['Visura catastale aggiornata', true], ['Planimetria depositata', true], ['Bozza atto rivista dal cliente', false]], '2026/041'],
        [-1, 'Richiedere l’APE aggiornato per il quadrilocale di Via Cavour', 'lavoro', 'media', 'todo', 'Il giorno stesso', 'Certificato attuale scaduto.', [], '2026/046'],
        [0, 'Visita con la sig.ra Ferrero, ore 15:30', 'lavoro', 'media', 'todo', 'Il giorno stesso', '', [], '2026/041'],
        [0, 'Rinnovo assicurazione auto', 'personale', 'bassa', 'todo', '3 giorni prima', '', [], ''],
        [2, 'Raccolta documenti per rogito — casa indipendente a Pollenzo', 'rogito', 'alta', 'doing', '3 giorni prima', '', [['Certificato di agibilità', true], ['Conformità impianti', false], ['Atto di provenienza', false]], '2026/038'],
        [4, 'Preparare la relazione di stima del capannone di Alba', 'lavoro', 'media', 'todo', '1 giorno prima', 'Sopralluogo già effettuato, mancano i comparabili di zona.', [['Comparabili di zona', false], ['Relazione fotografica', false]], '2026/045'],
        [6, 'Pagamento F24 acconto IRPEF', 'amministrazione', 'alta', 'todo', '3 giorni prima', '', [], ''],
        [8, 'Rogito trilocale Via Vittorio Emanuele — studio notarile, ore 10:00', 'rogito', 'alta', 'todo', '1 settimana prima', 'Confermare la presenza delle parti e l’assegno circolare per il saldo.', [['Conferma presenza parti', false], ['Verifica saldo e assegni', false], ['Consegna chiavi', false]], '2026/041'],
        [12, 'Aggiornare annunci sui portali con le nuove fotografie', 'lavoro', 'bassa', 'todo', 'Nessuno', '', [], ''],
        [-2, 'Servizio fotografico trilocale Via Vittorio Emanuele', 'lavoro', 'media', 'done', 'Nessuno', '', [], '2026/041'],
        [-12, 'Verifica conformità urbanistica e catastale — Via Vittorio Emanuele', 'rogito', 'media', 'done', 'Nessuno', '', [], '2026/041'],
    ];
    return rows.map(r => {
        const date = addDays(today, r[0]);
        return {
            id: (0, logic_1.uid)(), date, title: r[1], cat: r[2], prio: r[3], status: r[4], reminder: r[5], notes: r[6],
            subs: r[7].map(([text, done]) => ({ id: (0, logic_1.uid)(), text, done })), praticaId: byRif(r[8]), progettoId: '', contrattoId: '', compravenditaId: '',
            completedAt: r[4] === 'done' ? date : null,
        };
    });
}
