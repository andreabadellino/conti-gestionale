import { days, fmtD, nextRif, numIt, uid } from './logic';
import { addDays } from './scad';
import { normalizzaModelli } from './documenti';
import { PARAMETRI_DEFAULT, imposteCompravendita, imposteCompromesso, scadenzaRegistrazioneAtto, sostitutivaMutuo } from './calcoli';
import type { ParametriFiscali, RisultatoAcquisto, Venditore } from './calcoli';
import type { AppData, Compravendita, CompravenditeCfg, DocumentoCv, ImmobileCv, ModelloContratto, Parte, ParteCv, Pratica, PropostaCv, StatoCv, StatoDoc, VisitaCv, Voce } from './types';

/** Dati grezzi letti dall'archivio (forma non verificata). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Grezzo = any;
type FaseCv = CompravenditeCfg['fasi'][number];
// Compravendite: trattative di vendita con fasi, documenti, visite, proposte e scadenze.
// ---------- Impostazioni ----------
export const FASI_DEFAULT: FaseCv[] = [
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
export function gruppiFasi(cfg: CompravenditeCfg) {
  const out: { nome: string; fasi: FaseCv[] }[] = [];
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
const D = (gruppo: string, nome: string, fornitore: string, perFase: string) => ({ gruppo, nome, fornitore, perFase });
export const DOCUMENTI_DEFAULT: CompravenditeCfg['documenti'] = [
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
export const FORNITORI = ['venditore', 'acquirente', 'agenzia', 'tecnico', 'amministratore', 'notaio', 'banca'];
export const STATO_DOC: Record<StatoDoc, { label: string; color: string; bg: string }> = {
  mancante: { label: 'Mancante', color: 'var(--danger)', bg: 'var(--danger-bg, #F6E3DE)' },
  richiesto: { label: 'Richiesto', color: 'var(--warning)', bg: 'var(--warning-bg)' },
  ricevuto: { label: 'Ricevuto', color: 'var(--success)', bg: 'var(--success-bg)' },
  non_necessario: { label: 'Non necessario', color: 'var(--ink-500)', bg: 'var(--paper-100)' },
};
export const ESITO_VISITA: Record<VisitaCv['esito'], string> = { interessato: 'Interessato', da_ricontattare: 'Da ricontattare', non_interessato: 'Non interessato' };
export const ESITO_PROPOSTA: Record<PropostaCv['esito'], string> = { in_attesa: 'In attesa', accettata: 'Accettata', rifiutata: 'Rifiutata', controproposta: 'Controproposta', scaduta: 'Scaduta' };
export const cvCfgDefault = (): CompravenditeCfg => ({
  fasi: FASI_DEFAULT.map(f => ({ ...f })),
  documenti: DOCUMENTI_DEFAULT.map(d => ({ ...d })),
  tipologie: ['Appartamento', 'Villetta', 'Casa indipendente', 'Rustico', 'Negozio', 'Ufficio', 'Box auto', 'Terreno'],
  giorniSollecito: 10,
  provvigionePct: 3,
  faseProvvigioni: 'compromesso',
  notifiche: true,
  modelli: modelliCvDefault(),
});
const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const numN = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(+(v as number)) ? null : +(v as number));
const arr = <T>(v: unknown, f: (x: Grezzo) => T): T[] => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object').map(x => f(x)) : []);
export function normalizzaCvCfg(x: unknown): CompravenditeCfg {
  const d = cvCfgDefault();
  if (!x || typeof x !== 'object')
    return d;
  const o = x as Grezzo;
  // fino alla 2.9.0 le fasi non avevano un gruppo: predefinito per quelle note, altrimenti quello della fase precedente
  let prec = '';
  const fasi = arr(o.fasi, f => ({ key: str(f.key), label: str(f.label), gruppo: str(f.gruppo) })).filter(f => f.key && f.label)
    .map(f => {
      const g = f.gruppo.trim() || FASI_DEFAULT.find(x => x.key === f.key)?.gruppo || prec || f.label;
      prec = g;
      return { ...f, gruppo: g };
    });
  return {
    fasi: fasi.length ? fasi : d.fasi,
    documenti: Array.isArray(o.documenti) ? arr(o.documenti, z => ({ gruppo: str(z.gruppo) || 'Altro', nome: str(z.nome), fornitore: str(z.fornitore), perFase: str(z.perFase) })).filter(z => z.nome.trim()) : d.documenti,
    tipologie: Array.isArray(o.tipologie) ? (o.tipologie as unknown[]).filter((t): t is string => typeof t === 'string' && !!t.trim()) : d.tipologie,
    giorniSollecito: Math.max(1, Math.min(120, Math.round(numN(o.giorniSollecito) ?? d.giorniSollecito))),
    provvigionePct: Math.max(0, Math.min(20, numN(o.provvigionePct) ?? d.provvigionePct)),
    faseProvvigioni: typeof o.faseProvvigioni === 'string' ? o.faseProvvigioni : d.faseProvvigioni,
    notifiche: typeof o.notifiche === 'boolean' ? o.notifiche : d.notifiche,
    modelli: o.modelli === undefined ? d.modelli : normalizzaModelli(o.modelli),
  };
}
// ---------- Nuova compravendita e normalizzazione ----------
export const immobileVuoto = (): ImmobileCv => ({ indirizzo: '', civico: '', comune: '', tipologia: '', piano: '', mq: null, vani: '', classe: '', categoria: '', rc: null, foglio: '', particella: '', sub: '' });
export const nuovaParte = (ruolo: ParteCv['ruolo'], extra: Partial<ParteCv> = {}): ParteCv => ({ id: uid(), ruolo, nome: '', tipo: 'Persona fisica', doc: '', tel: '', email: '', residenza: '', quota: null, ...extra });
export const nuovaVisita = (today: string): VisitaCv => ({ id: uid(), data: today, cliente: '', tel: '', esito: 'interessato', note: '' });
export const nuovaPropostaCv = (today: string): PropostaCv => ({ id: uid(), data: today, acquirente: '', importo: 0, deposito: null, validaFino: addDays(today, 7), condizioni: '', esito: 'in_attesa', controproposta: null, note: '' });
export const documentiDa = (cfg: CompravenditeCfg): DocumentoCv[] => cfg.documenti.map(d => ({ id: uid(), ...d, stato: 'mancante', richiestoIl: null, ricevutoIl: null, note: '' }));
export function nextRifCv(cv: Compravendita[]) {
  const n = Math.max(0, ...cv.map(c => +(c.rif.match(/(\d+)\s*$/)?.[1] || 0)));
  return `CV ${String(n + 1).padStart(3, '0')}`;
}
export function nuovaCompravendita(cfg: CompravenditeCfg, all: Compravendita[], today: string, extra: Partial<Compravendita> = {}): Compravendita {
  const f0 = cfg.fasi[0]?.key || 'incarico';
  return {
    id: uid(), rif: nextRifCv(all), praticaId: '', agente: '', immobile: { ...immobileVuoto(), tipologia: cfg.tipologie[0] || '' },
    parti: [nuovaParte('venditore')], prezzoRichiesto: null, prezzoTrattato: null, provvigioneVenditore: null, provvigioneAcquirente: null,
    fase: f0, date: { [f0]: today }, stato: 'attiva', motivo: '',
    incarico: { scadenza: addDays(today, 180), esclusiva: true }, compromesso: { data: '', caparra: null, acconti: null, rogitoEntro: '', registratoIl: '' }, rogito: { data: '', ora: '', notaio: '' },
    mutuo: { necessario: false, banca: '', importo: null, scadenzaDelibera: '' },
    visite: [], proposte: [], documenti: documentiDa(cfg), provvigioniCreate: false, note: '', storico: [{ data: today, testo: 'Trattativa aperta' }],
    ...extra,
  };
}
const STATI_CV: StatoCv[] = ['attiva', 'conclusa', 'persa', 'ritirata'];
const STATI_DOC = Object.keys(STATO_DOC) as StatoDoc[];
export function normalizzaCv(x: Grezzo): Compravendita {
  const im: Grezzo = (x.immobile && typeof x.immobile === 'object' ? x.immobile : {});
  const o = (k: string): Grezzo => (x[k] && typeof x[k] === 'object' ? x[k] : {});
  const v = immobileVuoto();
  return {
    id: str(x.id) || uid(), rif: str(x.rif), praticaId: str(x.praticaId), agente: str(x.agente),
    immobile: { ...v, ...Object.fromEntries(Object.entries(im).filter(([k, val]) => k in v && typeof val === 'string')), mq: numN(im.mq), rc: numN(im.rc) },
    parti: arr(x.parti, p => ({ id: str(p.id) || uid(), ruolo: p.ruolo === 'acquirente' ? 'acquirente' : 'venditore', nome: str(p.nome), tipo: p.tipo === 'Società' ? 'Società' : 'Persona fisica', doc: str(p.doc), tel: str(p.tel), email: str(p.email), residenza: str(p.residenza), quota: numN(p.quota) })),
    prezzoRichiesto: numN(x.prezzoRichiesto), prezzoTrattato: numN(x.prezzoTrattato),
    provvigioneVenditore: numN(x.provvigioneVenditore), provvigioneAcquirente: numN(x.provvigioneAcquirente),
    fase: str(x.fase) || 'incarico',
    date: Object.fromEntries(Object.entries(o('date') as Record<string, unknown>).filter(([, d]) => typeof d === 'string' && d)) as Record<string, string>,
    stato: (STATI_CV.includes(str(x.stato) as StatoCv) ? x.stato : 'attiva'), motivo: str(x.motivo),
    incarico: { scadenza: str(o('incarico').scadenza), esclusiva: o('incarico').esclusiva !== false },
    compromesso: { data: str(o('compromesso').data), caparra: numN(o('compromesso').caparra), acconti: numN(o('compromesso').acconti), rogitoEntro: str(o('compromesso').rogitoEntro), registratoIl: str(o('compromesso').registratoIl) },
    rogito: { data: str(o('rogito').data), ora: str(o('rogito').ora), notaio: str(o('rogito').notaio) },
    mutuo: { necessario: !!o('mutuo').necessario, banca: str(o('mutuo').banca), importo: numN(o('mutuo').importo), scadenzaDelibera: str(o('mutuo').scadenzaDelibera) },
    visite: arr(x.visite, z => ({ id: str(z.id) || uid(), data: str(z.data), cliente: str(z.cliente), tel: str(z.tel), esito: (['interessato', 'da_ricontattare', 'non_interessato'].includes(str(z.esito)) ? z.esito : 'interessato'), note: str(z.note) })),
    proposte: arr(x.proposte, z => ({
      id: str(z.id) || uid(), data: str(z.data), acquirente: str(z.acquirente), importo: numN(z.importo) ?? 0, deposito: numN(z.deposito), validaFino: str(z.validaFino), condizioni: str(z.condizioni),
      esito: (Object.keys(ESITO_PROPOSTA).includes(str(z.esito)) ? z.esito : 'in_attesa'), controproposta: numN(z.controproposta), note: str(z.note),
    })),
    documenti: arr(x.documenti, z => ({
      id: str(z.id) || uid(), gruppo: str(z.gruppo) || 'Altro', nome: str(z.nome), stato: (STATI_DOC.includes(str(z.stato) as StatoDoc) ? z.stato : 'mancante'),
      fornitore: str(z.fornitore), perFase: str(z.perFase), richiestoIl: z.richiestoIl ? str(z.richiestoIl) : null, ricevutoIl: z.ricevutoIl ? str(z.ricevutoIl) : null, note: str(z.note),
      ...(z.allegato && typeof z.allegato === 'object' && z.allegato.file ? { allegato: { nome: str(z.allegato.nome), file: str(z.allegato.file) } } : {}),
    })),
    fiscale: x.fiscale && typeof x.fiscale === 'object' ? ((f: Grezzo) => ({
      venditore: (['privato', 'impresa_esente', 'impresa_iva'].includes(str(f.venditore)) ? f.venditore : 'privato') as Venditore,
      primaCasa: f.primaCasa !== false, prezzoValore: f.prezzoValore !== false,
      pertinenze: arr(f.pertinenze, z => ({ categoria: str(z.categoria) || 'C/6', rendita: numN(z.rendita) })),
      notaio: numN(f.notaio),
    }))(x.fiscale) : undefined,
    provvigioniCreate: !!x.provvigioniCreate, note: str(x.note),
    storico: arr(x.storico, z => ({ data: str(z.data), testo: str(z.testo) })),
  };
}
export const normalizzaCompravendite = (x: unknown) => arr(x, normalizzaCv);
// ---------- Fasi ----------
export const labelFase = (cfg: CompravenditeCfg, key: string) => cfg.fasi.find(f => f.key === key)?.label || FASI_DEFAULT.find(f => f.key === key)?.label || key;
export const indiceFase = (cfg: CompravenditeCfg, key: string) => {
  const i = cfg.fasi.findIndex(f => f.key === key);
  return i < 0 ? cfg.fasi.length : i;
};
export const prossimaFase = (cfg: CompravenditeCfg, c: Compravendita): FaseCv | undefined => cfg.fasi[indiceFase(cfg, c.fase) + 1];
/** Porta la trattativa a una fase: data di raggiungimento, storico, stato concluso all'ultima fase. */
export function impostaFase(c: Compravendita, cfg: CompravenditeCfg, key: string, today: string): Compravendita {
  if (key === c.fase)
    return c;
  const ultima = cfg.fasi[cfg.fasi.length - 1]?.key;
  const avanti = indiceFase(cfg, key) > indiceFase(cfg, c.fase);
  return {
    ...c, fase: key, date: { ...c.date, [key]: c.date[key] && !avanti ? c.date[key] : today },
    stato: key === ultima ? 'conclusa' : c.stato === 'conclusa' ? 'attiva' : c.stato,
    storico: [...c.storico, { data: today, testo: `${avanti ? 'Fase' : 'Riportata alla fase'}: ${labelFase(cfg, key)}` }],
  };
}
// ---------- Documenti ----------
export const docOk = (d: DocumentoCv) => d.stato === 'ricevuto' || d.stato === 'non_necessario';
/** Documenti ancora da avere entro la fase indicata (compresi quelli delle fasi precedenti). */
export function docMancantiPer(c: Compravendita, cfg: CompravenditeCfg, fase: string) {
  const lim = indiceFase(cfg, fase);
  return c.documenti.filter(d => !docOk(d) && (!d.perFase || indiceFase(cfg, d.perFase) <= lim));
}
/** Documenti mancanti per arrivare alla prossima fase (o per la fase attuale se è l'ultima). */
export const docMancantiProssima = (c: Compravendita, cfg: CompravenditeCfg) => docMancantiPer(c, cfg, prossimaFase(cfg, c)?.key || c.fase);
export const docDaSollecitare = (c: Compravendita, cfg: CompravenditeCfg, today: string) => c.documenti.filter(d => d.stato === 'richiesto' && d.richiestoIl && days(d.richiestoIl, today) >= cfg.giorniSollecito);
/** Nuovo stato di un documento, con le date di richiesta e ricevimento. */
export function statoDocumento(d: DocumentoCv, stato: StatoDoc, today: string): DocumentoCv {
  return { ...d, stato, richiestoIl: stato === 'richiesto' ? d.richiestoIl || today : stato === 'mancante' ? null : d.richiestoIl, ricevutoIl: stato === 'ricevuto' ? d.ricevutoIl || today : null };
}
// ---------- Etichette ----------
export const indirizzoCv = (c: Compravendita) => [c.immobile.indirizzo, c.immobile.civico].filter(Boolean).join(' ') || 'Immobile senza indirizzo';
export const etichettaCv = (c: Compravendita) => `${indirizzoCv(c)}${c.immobile.comune ? ', ' + c.immobile.comune : ''}`;
export const partiCv = (c: Compravendita, r: ParteCv['ruolo']) => c.parti.filter(p => p.ruolo === r && p.nome.trim());
export const nomiParti = (c: Compravendita, r: ParteCv['ruolo'], vuoto = '—') => {
  const n = partiCv(c, r).map(p => p.nome);
  return !n.length ? vuoto : n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
};
export const prezzoCv = (c: Compravendita) => c.prezzoTrattato ?? c.prezzoRichiesto;
export const STATO_CV: Record<StatoCv, { label: string; color: string; bg: string }> = {
  attiva: { label: 'In corso', color: 'var(--info)', bg: 'var(--info-bg)' },
  conclusa: { label: 'Rogitata', color: 'var(--success)', bg: 'var(--success-bg)' },
  persa: { label: 'Persa', color: 'var(--danger)', bg: 'var(--paper-100)' },
  ritirata: { label: 'Ritirata', color: 'var(--ink-500)', bg: 'var(--paper-100)' },
};
/** Scadenze delle trattative in corso (incarico, proposte, rogito, mutuo, solleciti dei documenti). */
/** Scadenza di una trattativa (vista Scadenziario e notifiche). */
export interface ScadenzaCv {
  c: Compravendita;
  data: string;
  titolo: string;
  tipo: 'incarico' | 'proposta' | 'registrazione' | 'rogitoEntro' | 'rogito' | 'mutuo' | 'sollecito';
}
export function scadenzeCv(cv: Compravendita[], cfg: CompravenditeCfg, today: string): ScadenzaCv[] {
  const out: ScadenzaCv[] = [];
  cv.filter(c => c.stato === 'attiva').forEach(c => {
    const prima = (k: string) => indiceFase(cfg, c.fase) < indiceFase(cfg, k);
    if (c.incarico.scadenza && prima('accettazione'))
      out.push({ c, data: c.incarico.scadenza, titolo: `Scadenza incarico${c.incarico.esclusiva ? ' in esclusiva' : ''}`, tipo: 'incarico' });
    c.proposte.filter(p => p.esito === 'in_attesa' && p.validaFino).forEach(p => out.push({ c, data: p.validaFino, titolo: `Validità proposta${p.acquirente ? ' di ' + p.acquirente : ''} (€ ${numIt(p.importo)})`, tipo: 'proposta' }));
    if (/^\d{4}-\d{2}-\d{2}$/.test(c.compromesso.data) && !c.compromesso.registratoIl)
      out.push({ c, data: scadenzaRegistrazioneAtto(c.compromesso.data), titolo: 'Registrazione del compromesso', tipo: 'registrazione' });
    if (c.compromesso.rogitoEntro && !c.rogito.data)
      out.push({ c, data: c.compromesso.rogitoEntro, titolo: 'Termine per il rogito (da compromesso)', tipo: 'rogitoEntro' });
    if (c.rogito.data)
      out.push({ c, data: c.rogito.data, titolo: `Rogito${c.rogito.ora ? ' ore ' + c.rogito.ora : ''}${c.rogito.notaio ? ' — notaio ' + c.rogito.notaio : ''}`, tipo: 'rogito' });
    if (c.mutuo.necessario && c.mutuo.scadenzaDelibera)
      out.push({ c, data: c.mutuo.scadenzaDelibera, titolo: `Delibera del mutuo${c.mutuo.banca ? ' — ' + c.mutuo.banca : ''}`, tipo: 'mutuo' });
    const sol = docDaSollecitare(c, cfg, today);
    if (sol.length)
      out.push({ c, data: addDays(sol.map(d => d.richiestoIl as string).sort()[0], cfg.giorniSollecito), titolo: `Sollecitare ${sol.length === 1 ? sol[0].nome.toLowerCase() : `${sol.length} documenti richiesti`}`, tipo: 'sollecito' });
  });
  return out.sort((a, b) => a.data.localeCompare(b.data));
}
/** Notifiche: scadenze di oggi e tra 7 giorni (solleciti solo il giorno stesso). */
export function daNotificareCv(cv: Compravendita[], cfg: CompravenditeCfg, today: string) {
  return scadenzeCv(cv, cfg, today)
    .map(s => ({ s, n: days(today, s.data) }))
    .filter(x => x.n === 0 || (x.n === 7 && x.s.tipo !== 'sollecito'))
    .map(({ s, n }) => ({
    id: `cv:${s.c.id}:${s.tipo}:${s.data}:${n}`, compravenditaId: s.c.id,
    titolo: n === 0 ? 'Compravendita: scadenza oggi' : 'Compravendita: scadenza tra 7 giorni',
    testo: `${s.titolo} — ${s.c.rif}, ${etichettaCv(s.c)}`,
  }));
}
// ---------- Provvigioni ----------
/** Voci di provvigione da proporre nella pratica collegata (una per parte con importo). */
export function vociProvvigione(c: Compravendita) {
  return ([['Venditore', c.provvigioneVenditore, 'venditore'], ['Acquirente', c.provvigioneAcquirente, 'acquirente']] as [string, number | null, ParteCv['ruolo']][])
    .filter(([, imp]) => (imp || 0) > 0)
    .map(([ruolo, imp, r]) => ({ ruolo, importo: imp as number, nome: nomiParti(c, r, '') }));
}
export const provvigioneProposta = (c: Compravendita, cfg: CompravenditeCfg) => {
  const p = prezzoCv(c);
  return p ? Math.round((p * cfg.provvigionePct) / 100) : null;
};
// ---------- Stampa unione ----------
export const CAMPI_CV: { k: string; d: string }[] = [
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
const cf = (doc: string) => doc.replace(/^\s*(C\.F\.|P\.?\s*IVA)\s*/i, '').trim();
const parte = (p: ParteCv) => [p.nome, cf(p.doc) ? ` (${p.tipo === 'Società' ? 'P. IVA' : 'C.F.'} ${cf(p.doc)})` : '', p.residenza ? `, ${p.tipo === 'Società' ? 'con sede in' : 'residente in'} ${p.residenza}` : '', p.quota != null ? `, per la quota del ${numIt(p.quota)}%` : ''].join('');
const elenco = (xs: string[]) => (xs.length <= 1 ? xs[0] || '' : `${xs.slice(0, -1).join('; ')} e ${xs[xs.length - 1]}`);
const eur = (n: number | null | undefined) => (n == null ? '' : numIt(n, 2));
export function valoriUnioneCv(c: Compravendita, today: string, P: ParametriFiscali = PARAMETRI_DEFAULT): Record<string, string> {
  const im = c.immobile;
  const costi = costiAcquirente(c, P);
  const ult = [...c.proposte].sort((a, b) => b.data.localeCompare(a.data))[0];
  const manc = c.documenti.filter(d => !docOk(d));
  return {
    venditori: elenco(partiCv(c, 'venditore').map(parte)), acquirenti: elenco(partiCv(c, 'acquirente').map(parte)),
    'venditore.nome': partiCv(c, 'venditore')[0]?.nome || '', 'acquirente.nome': partiCv(c, 'acquirente')[0]?.nome || ult?.acquirente || '',
    'immobile.indirizzo': im.indirizzo, 'immobile.civico': im.civico, 'immobile.comune': im.comune, 'immobile.tipologia': im.tipologia.toLowerCase(), 'immobile.piano': im.piano.toLowerCase(),
    'immobile.mq': im.mq != null ? String(im.mq) : '', 'immobile.vani': im.vani, 'immobile.classe': im.classe, 'immobile.foglio': im.foglio, 'immobile.particella': im.particella,
    'immobile.sub': im.sub, 'immobile.categoria': im.categoria, 'immobile.rendita': eur(im.rc),
    'prezzo.richiesto': eur(c.prezzoRichiesto), 'prezzo.trattato': eur(c.prezzoTrattato),
    'provvigione.venditore': eur(c.provvigioneVenditore), 'provvigione.acquirente': eur(c.provvigioneAcquirente),
    'incarico.scadenza': c.incarico.scadenza ? fmtD(c.incarico.scadenza) : '', 'incarico.esclusiva': c.incarico.esclusiva ? 'Sì' : 'No',
    'proposta.importo': ult ? eur(ult.importo) : '', 'proposta.deposito': ult ? eur(ult.deposito) : '', 'proposta.validaFino': ult?.validaFino ? fmtD(ult.validaFino) : '', 'proposta.condizioni': ult?.condizioni || '',
    'compromesso.caparra': eur(c.compromesso.caparra), 'compromesso.rogitoEntro': c.compromesso.rogitoEntro ? fmtD(c.compromesso.rogitoEntro) : '',
    'rogito.data': c.rogito.data ? fmtD(c.rogito.data) : '', 'rogito.notaio': c.rogito.notaio,
    'costi.imposte': costi.imposte ? eur(costi.imposte.totale) : '', 'costi.totale': costi.imposte ? eur(costi.totale) : '',
    'documenti.mancanti': manc.map(d => `- ${d.nome}`).join('\n'), agente: c.agente, rif: c.rif, oggi: fmtD(today),
  };
}
let nSez = 0;
const sz = (label: string, testo: string, attiva = true) => ({ id: `c${++nSez}`, label, attiva, testo });
export function modelliCvDefault(): ModelloContratto[] {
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
export function seedCompravendite(today: string, cfg: CompravenditeCfg = cvCfgDefault()): Compravendita[] {
  const base: [string, string, string, string, number, number, string, number, string[]][] = [
    ['Via Vittorio Emanuele', '84', 'Bra', 'Appartamento', 95, 189000, 'incarico', -5, ['Gallo Renata']],
    ['Strada Montenera', '12', 'Pocapaglia', 'Casa indipendente', 180, 265000, 'visite', -40, ['Bertola Mauro', 'Bertola Lucia']],
    ['Corso Garibaldi', '7', 'Bra', 'Appartamento', 72, 128000, 'proposta', -60, ['Cravero Paolo']],
    ['Via Cuneo', '33', 'Alba', 'Villetta', 150, 349000, 'compromesso', -110, ['Saglietti Anna']],
    ['Via Marconi', '5', 'Cherasco', 'Appartamento', 64, 99000, 'rogito', -150, ['Fissore Giorgio']],
    ['Piazza Caduti', '2', 'Bra', 'Negozio', 48, 85000, 'pubblicazione', -20, ['Immobiliare Roero S.r.l.']],
  ];
  const acquirenti = ['Ferrero Davide', 'Marengo Chiara', 'Rinaldi Luca'];
  return base.map(([via, civ, com, tip, mq, prezzo, fase, off, venditori], i) => {
    const ini = addDays(today, off);
    const c = nuovaCompravendita(cfg, [], ini, {
      rif: `CV ${String(i + 1).padStart(3, '0')}`, agente: i % 2 ? 'Marco' : 'Giulia',
      immobile: { ...immobileVuoto(), indirizzo: via, civico: civ, comune: com, tipologia: tip, mq, piano: tip === 'Appartamento' ? 'Piano secondo' : '', vani: `${2 + (i % 4)} vani`, classe: ['C', 'E', 'D', 'B', 'F', 'G'][i], categoria: tip === 'Negozio' ? 'C/1' : 'A/2', foglio: String(20 + i), particella: String(300 + i * 17), sub: String(1 + i) },
      parti: venditori.map(n => nuovaParte('venditore', { nome: n, tipo: /S\.r\.l\./.test(n) ? 'Società' : 'Persona fisica', tel: `335 ${1100000 + i * 4321}`, quota: venditori.length > 1 ? 50 : null })),
      prezzoRichiesto: prezzo, provvigioneVenditore: Math.round(prezzo * 0.03),
      incarico: { scadenza: addDays(ini, 180), esclusiva: i !== 5 },
    });
    let x = c;
    const idx = indiceFase(cfg, fase);
    cfg.fasi.slice(1, idx + 1).forEach((f, k) => {
      x = impostaFase(x, cfg, f.key, addDays(ini, 10 * (k + 1)));
    });
    // documenti: quelli delle fasi già superate ricevuti, uno richiesto da tempo
    x.documenti = x.documenti.map((d, k) => (indiceFase(cfg, d.perFase) <= idx - 1 || (k % 3 === 0 && indiceFase(cfg, d.perFase) <= idx) ? statoDocumento(d, 'ricevuto', addDays(ini, 5)) : k % 4 === 1 ? statoDocumento(d, 'richiesto', addDays(today, -14)) : d));
    if (idx >= indiceFase(cfg, 'visite'))
      x.visite = [0, 1, 2].slice(0, 1 + (i % 3)).map(k => ({ ...nuovaVisita(addDays(today, -30 + k * 6)), cliente: acquirenti[k], tel: `347 ${2200000 + k * 1111}`, esito: (['interessato', 'da_ricontattare', 'non_interessato'] as const)[(i + k) % 3], note: k === 0 ? 'Chiede margine sul prezzo' : '' }));
    if (idx >= indiceFase(cfg, 'proposta')) {
      const acc = idx >= indiceFase(cfg, 'accettazione');
      x.proposte = [{ ...nuovaPropostaCv(addDays(today, -12)), acquirente: acquirenti[i % 3], importo: Math.round(prezzo * 0.94), deposito: 5000, validaFino: acc ? addDays(today, -5) : addDays(today, 3), condizioni: 'Subordinata alla concessione del mutuo', esito: acc ? 'accettata' : 'in_attesa' }];
      if (acc) {
        x.prezzoTrattato = Math.round(prezzo * 0.94);
        x.parti = [...x.parti, nuovaParte('acquirente', { nome: acquirenti[i % 3], tel: '347 5550000' })];
        x.provvigioneAcquirente = Math.round(prezzo * 0.94 * 0.03);
      }
    }
    if (idx >= indiceFase(cfg, 'compromesso'))
      x.compromesso = { data: x.date.compromesso || addDays(today, -10 - i), caparra: 20000, acconti: null, rogitoEntro: addDays(today, 45 - i * 5), registratoIl: i % 2 ? '' : addDays(today, -5) };
    if (idx >= indiceFase(cfg, 'rogito'))
      x.rogito = { data: addDays(today, 6), ora: '10:30', notaio: 'Dott. Rossi' };
    if (i === 3)
      x.mutuo = { necessario: true, banca: 'Banca d\'Alba', importo: 200000, scadenzaDelibera: addDays(today, 12) };
    return x;
  });
}
/** Aggiunge le provvigioni pattuite alla pratica collegata (creandola se manca) e la collega alla compravendita. */
export function aggiungiProvvigioni(d: AppData, id: string, today: string): AppData {
  const c = d.cv.find(x => x.id === id);
  if (!c)
    return d;
  const voci = vociProvvigione(c);
  const scadenza = c.rogito.data || c.compromesso.rogitoEntro || addDays(today, 30);
  const voce = (importo: number): Voce => ({ id: uid(), voce: 'Provvigione', descr: `Compravendita ${c.rif} — ${etichettaCv(c)}`, importo, scadenza, fattura: null, incasso: null, rimborso: 0, modalita: null, agente: null });
  let pratiche = d.pratiche;
  let praticaId = c.praticaId;
  const esistente = d.pratiche.find(p => p.id === c.praticaId);
  if (esistente) {
    let parti: Parte[] = [...esistente.parti];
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
    const p: Pratica = {
      id: uid(), rif: nextRif(d.pratiche, today), tipo: 'Compravendita', immobile: etichettaCv(c), agente: c.agente || d.config.agenti[0] || '', aperta: today,
      parti: voci.map(v => ({ ruolo: v.ruolo, nome: v.nome, prov: v.importo, perc: null, rate: [voce(v.importo)] })),
    };
    pratiche = [...d.pratiche, p];
    praticaId = p.id;
  }
  const rif = pratiche.find(p => p.id === praticaId)!.rif;
  return {
    ...d, pratiche,
    cv: d.cv.map(x => (x.id === id ? { ...x, praticaId, provvigioniCreate: true, storico: [...x.storico, { data: today, testo: `Provvigioni aggiunte nella pratica ${rif}: ${voci.map(v => `${v.ruolo.toLowerCase()} € ${numIt(v.importo)}`).join(', ')}` }] } : x)),
  };
}
// ---------- Costi per l'acquirente ----------
export const fiscaleCv = (c: Compravendita): NonNullable<Compravendita['fiscale']> => c.fiscale || { venditore: 'privato', primaCasa: true, prezzoValore: true, pertinenze: [], notaio: null };
/** Imposte d'acquisto, imposta sostitutiva sul mutuo, provvigione e notaio della trattativa. */
export function costiAcquirente(c: Compravendita, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const f = fiscaleCv(c);
  const prezzo = prezzoCv(c);
  let imposte: RisultatoAcquisto | null = null, errore = '';
  if (!prezzo)
    errore = 'Manca il prezzo.';
  else if (!c.immobile.categoria)
    errore = 'Manca la categoria catastale dell\'immobile.';
  else {
    try {
      imposte = imposteCompravendita({ venditore: f.venditore, prezzo, primaCasa: f.primaCasa, prezzoValore: f.prezzoValore, unita: [{ categoria: c.immobile.categoria, rendita: c.immobile.rc }, ...f.pertinenze] }, P);
    }
    catch (e) {
      errore = (e as Error).message;
    }
  }
  const sostitutiva = c.mutuo.necessario && c.mutuo.importo ? sostitutivaMutuo(c.mutuo.importo, f.primaCasa, P) : 0;
  const provvigione = c.provvigioneAcquirente ?? 0, notaio = f.notaio ?? 0;
  // imposta proporzionale pagata sul compromesso: si scomputa dal registro del rogito (fino a concorrenza)
  const pagata = c.compromesso.caparra || c.compromesso.acconti ? imposteCompromesso({ caparra: c.compromesso.caparra, acconti: c.compromesso.acconti, iva: f.venditore === 'impresa_iva' }, P).scomputabile : 0;
  const scomputo = imposte && imposte.iva === 0 ? Math.min(pagata, imposte.registro) : 0;
  return { imposte, errore, sostitutiva, provvigione, notaio, scomputo, totale: (imposte?.totale ?? 0) - scomputo + sostitutiva + provvigione + notaio };
}
