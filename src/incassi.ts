// Locazioni · gestione degli incassi: piano mensile dei canoni, pagamenti, morosità, solleciti,
// rendiconto per proprietario con il compenso dell'agenzia, deposito cauzionale e conguaglio delle spese.
import { interessiLegali, PARAMETRI_DEFAULT, type ParametriFiscali } from './calcoli';
import { days, fmtD, numIt, uid } from './logic';
import { canoneAl, contesto, etichettaImmobile, fmtIban, intestatarioIban, fineContratto, periodiConguaglio, primoConguaglio, promemoriaDi, proprietariDi, registroContratto, tuttiAdempimenti, type AdRef, type PeriodoConguaglio } from './locazioni';
import { aggiungiGiorni, aggiungiMesi } from './calcoli';
export { fineContratto };
import type { Contratto, GestioneContratto, Immobile, IncassoCanone, Locazioni, LocazioniCfg, Soggetto } from './types';

export const meseDi = (iso: string) => iso.slice(0, 7);
/** Mese successivo (o precedente con n < 0) in formato AAAA-MM. */
export function meseSucc(mese: string, n = 1) {
  const [y, m] = mese.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
export const nomeMeseBreve = (mese: string) => {
  const [y, m] = mese.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('it-IT', { month: 'short', year: 'numeric' });
};
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Valori iniziali della gestione per un contratto (dalle impostazioni). */
export function nuovaGestione(cfg: LocazioniCfg, today: string, extra: Partial<GestioneContratto> = {}): GestioneContratto {
  const d = cfg.gestioneDefault;
  return { attiva: true, incassa: 'agenzia', compensoTipo: d.compensoTipo, compenso: d.compenso, giorno: d.giorno, dal: meseDi(today), ...extra };
}

export const gestito = (c: Contratto) => !!c.gestione?.attiva;

export type StatoRata = 'pagata' | 'parziale' | 'da_pagare' | 'scaduta';
export const STATO_RATA: Record<StatoRata, { label: string; color: string; bg: string }> = {
  pagata: { label: 'Pagata', color: 'var(--success)', bg: 'var(--success-bg)' },
  parziale: { label: 'Parziale', color: 'var(--warning)', bg: 'var(--warning-bg)' },
  da_pagare: { label: 'Da pagare', color: 'var(--ink-500)', bg: 'var(--paper-100)' },
  scaduta: { label: 'Scaduta', color: 'var(--danger)', bg: 'var(--danger-bg, #F6E3DE)' },
};

export interface Rata {
  mese: string;
  scadenza: string;
  canone: number;
  spese: number;
  dovuto: number;
  pagato: number;
  residuo: number;
  stato: StatoRata;
  incassi: IncassoCanone[];
}

/** Ultimo mese del piano: il mese della scadenza del contratto, o il mese corrente se è prima. */
function ultimoMese(c: Contratto, today: string) {
  const oggi = meseDi(today);
  return c.scadenza && meseDi(c.scadenza) < oggi ? meseDi(c.scadenza) : oggi;
}

/** Piano dei canoni dal primo mese seguito fino al mese corrente (o fino alla scadenza del contratto). */
export function pianoCanoni(c: Contratto, today: string, finoA?: string): Rata[] {
  const g = c.gestione;
  if (!g?.attiva)
    return [];
  const fine = finoA ?? ultimoMese(c, today);
  const inizio = c.inizio && meseDi(c.inizio) > g.dal ? meseDi(c.inizio) : g.dal;
  const out: Rata[] = [];
  for (let m = inizio; m <= fine && out.length < 600; m = meseSucc(m)) {
    const [y, mm] = m.split('-').map(Number);
    const giorno = Math.min(g.giorno, new Date(y, mm, 0).getDate());
    const scadenza = `${m}-${String(giorno).padStart(2, '0')}`;
    const canone = canoneAl(c, m), spese = c.accontoSpese || 0;
    const dovuto = r2(canone + spese);
    const incassi = (c.incassi || []).filter(i => i.mese === m);
    const pagato = r2(incassi.reduce((t, i) => t + i.importo, 0));
    const residuo = r2(Math.max(0, dovuto - pagato));
    const stato: StatoRata = residuo <= 0 ? 'pagata' : pagato > 0 ? 'parziale' : scadenza < today ? 'scaduta' : 'da_pagare';
    out.push({ mese: m, scadenza, canone, spese, dovuto, pagato, residuo, stato, incassi });
  }
  return out;
}

/** Rata di un mese (anche futuro, purché entro la scadenza del contratto). */
export function rataDi(c: Contratto, mese: string, today: string) {
  if (c.scadenza && mese > meseDi(c.scadenza))
    return null;
  return pianoCanoni(c, today, mese).find(r => r.mese === mese) ?? null;
}

/** Registra un pagamento (il versamento al proprietario è da fare se incassa l'agenzia). */
export function registraIncasso(c: Contratto, p: { mese: string; importo: number; data: string; modalita: string; note?: string }): Contratto {
  const inc: IncassoCanone = { id: uid(), mese: p.mese, data: p.data, importo: r2(p.importo), modalita: p.modalita, note: p.note || '', versatoIl: null };
  return {
    ...c, incassi: [...(c.incassi || []), inc],
    storico: [...c.storico, { data: p.data, testo: `Canone ${nomeMeseBreve(p.mese)}: incassati € ${numIt(inc.importo, 2)}${p.modalita ? ` (${p.modalita})` : ''}` }],
  };
}
export function annullaIncasso(c: Contratto, id: string, today: string): Contratto {
  const inc = (c.incassi || []).find(i => i.id === id);
  if (!inc)
    return c;
  return {
    ...c, incassi: (c.incassi || []).filter(i => i.id !== id),
    storico: [...c.storico, { data: today, testo: `Annullato il pagamento di € ${numIt(inc.importo, 2)} del canone ${nomeMeseBreve(inc.mese)}` }],
  };
}

// ---------- Morosità e solleciti ----------

export interface Morosita {
  c: Contratto;
  rate: Rata[];
  totale: number;
  /** Giorni di ritardo della rata più vecchia. */
  giorni: number;
  ultimoSollecito: string | null;
}

/** Contratti seguiti con rate scadute e non saldate, dal ritardo più grave. */
export function morosita(loc: Locazioni, today: string): Morosita[] {
  return loc.contratti.filter(gestito).map(c => {
    const rate = pianoCanoni(c, today).filter(r => r.residuo > 0 && r.scadenza < today);
    const sol = [...(c.solleciti || [])].sort((a, b) => b.data.localeCompare(a.data))[0];
    return { c, rate, totale: r2(rate.reduce((t, r) => t + r.residuo, 0)), giorni: rate.length ? days(rate[0].scadenza, today) : 0, ultimoSollecito: sol?.data ?? null };
  }).filter(m => m.rate.length).sort((a, b) => b.giorni - a.giorni);
}

export function registraSollecito(c: Contratto, mesi: string[], today: string, note = ''): Contratto {
  return {
    ...c, solleciti: [...(c.solleciti || []), { data: today, mesi, note }],
    storico: [...c.storico, { data: today, testo: `Sollecito di pagamento: ${mesi.map(nomeMeseBreve).join(', ')}` }],
  };
}

/** Testo del sollecito da inviare all'inquilino (lettera o email). */
export function testoSollecito(loc: Locazioni, m: Morosita, today: string) {
  const cx = contesto(loc, m.c);
  return [
    `Bra, ${fmtD(today)}`,
    '',
    `Gentile ${cx.inqNomi},`,
    '',
    `in riferimento al contratto di locazione dell'immobile in ${etichettaImmobile(cx.imm)} (${m.c.rif}), non risultano ancora pervenuti i seguenti pagamenti:`,
    '',
    ...m.rate.map(r => `- ${nomeMeseBreve(r.mese)}, scaduto il ${fmtD(r.scadenza)}: € ${numIt(r.residuo, 2)}`),
    '',
    `per un totale di € ${numIt(m.totale, 2)}.`,
    '',
    m.c.iban
      ? `La invitiamo a provvedere al pagamento quanto prima con bonifico sul conto IBAN ${fmtIban(m.c.iban)}${intestatarioIban(loc, m.c) ? ` intestato a ${intestatarioIban(loc, m.c)}` : ''}. Se ha già effettuato il versamento, la preghiamo di non considerare questa comunicazione e di inviarci la ricevuta.`
      : 'La invitiamo a provvedere al pagamento quanto prima. Se ha già effettuato il versamento, la preghiamo di non considerare questa comunicazione e di inviarci la ricevuta.',
    '',
    'Cordiali saluti',
    'Conti Immobiliare',
  ].join('\n');
}

// ---------- Rendiconto per proprietario ----------

/** Compenso dell'agenzia su un incasso: percentuale sulla parte di canone, oppure importo fisso per ogni mese incassato. */
export function compensoMese(c: Contratto, r: Rata) {
  const g = c.gestione;
  if (!g || r.pagato <= 0)
    return 0;
  if (g.compensoTipo === 'fisso')
    return g.compenso;
  const quotaCanone = r.dovuto > 0 ? Math.min(r.pagato, r.dovuto) * (r.canone / r.dovuto) : r.pagato;
  return r2(quotaCanone * g.compenso / 100);
}

export interface RigaRendiconto {
  c: Contratto;
  mese: string;
  quota: number;
  incassato: number;
  compenso: number;
  netto: number;
  versato: number;
  /** true se incassa l'agenzia (l'importo netto va versato al proprietario). */
  agenzia: boolean;
}

/** Rendiconto di un proprietario tra due mesi (inclusi), in proporzione alla sua quota di ciascun immobile. */
export function rendiconto(loc: Locazioni, proprietarioId: string, dal: string, al: string, today: string) {
  const righe: RigaRendiconto[] = [];
  loc.contratti.filter(gestito).forEach(c => {
    const imm = loc.immobili.find(m => m.id === c.immobileId);
    const q = imm?.proprietari.find(p => p.id === proprietarioId);
    if (!q)
      return;
    const f = q.quota / 100;
    pianoCanoni(c, today, al).filter(r => r.mese >= dal && r.mese <= al && r.pagato > 0).forEach(r => {
      const compenso = compensoMese(c, r);
      const agenzia = c.gestione!.incassa === 'agenzia';
      const versato = r.incassi.filter(i => i.versatoIl).reduce((t, i) => t + i.importo, 0);
      righe.push({
        c, mese: r.mese, quota: q.quota, incassato: r2(r.pagato * f), compenso: r2(compenso * f),
        netto: agenzia ? r2((r.pagato - compenso) * f) : 0, versato: agenzia ? r2(Math.max(0, versato - compenso) * f) : 0, agenzia,
      });
    });
  });
  righe.sort((a, b) => a.mese.localeCompare(b.mese) || a.c.rif.localeCompare(b.c.rif));
  const somma = (k: 'incassato' | 'compenso' | 'netto' | 'versato') => r2(righe.reduce((t, x) => t + x[k], 0));
  return { righe, incassato: somma('incassato'), compenso: somma('compenso'), netto: somma('netto'), versato: somma('versato'), daVersare: r2(somma('netto') - somma('versato')) };
}

/** Incassi dell'agenzia non ancora versati ai proprietari. */
export function daVersare(loc: Locazioni, today: string) {
  return loc.contratti.filter(c => gestito(c) && c.gestione!.incassa === 'agenzia').flatMap(c => {
    const piano = pianoCanoni(c, today);
    return (c.incassi || []).filter(i => !i.versatoIl).map(i => {
      const r = piano.find(x => x.mese === i.mese);
      const compenso = r && r.pagato > 0 ? r2(compensoMese(c, r) * i.importo / r.pagato) : 0;
      return { c, i, compenso, netto: r2(i.importo - compenso), proprietari: proprietariDi(loc, loc.immobili.find(m => m.id === c.immobileId)) };
    });
  }).sort((a, b) => a.i.data.localeCompare(b.i.data));
}

export function segnaVersati(c: Contratto, ids: string[], data: string): Contratto {
  return { ...c, incassi: (c.incassi || []).map(i => (ids.includes(i.id) ? { ...i, versatoIl: data } : i)), storico: [...c.storico, { data, testo: `Versati al proprietario ${ids.length === 1 ? '1 incasso' : `${ids.length} incassi`}` }] };
}

// ---------- Deposito cauzionale ----------

export interface InteressiAnno { anno: number; dal: string; al: string; importo: number; corrisposti: { importo: number; data: string } | null }

/**
 * Interessi legali sul deposito cauzionale per anno solare (art. 11 L. 392/1978), dall'inizio del contratto
 * fino alla restituzione, alla scadenza o a oggi.
 */
export function interessiDeposito(c: Contratto, today: string, P: ParametriFiscali = PARAMETRI_DEFAULT): InteressiAnno[] {
  if (!c.deposito || !/^\d{4}-\d{2}-\d{2}$/.test(c.inizio))
    return [];
  const fine = [c.depositoInfo?.restituzione?.data, today].filter((x): x is string => !!x).sort()[0];
  const out: InteressiAnno[] = [];
  for (let anno = +c.inizio.slice(0, 4); anno <= +fine.slice(0, 4); anno++) {
    const dal = anno === +c.inizio.slice(0, 4) ? c.inizio : `${anno - 1}-12-31`;
    const al = `${anno}-12-31` < fine ? `${anno}-12-31` : fine;
    if (al <= dal)
      continue;
    const importo = interessiLegali({ capitale: c.deposito, dal, al }, P).interessi;
    const pag = c.depositoInfo?.interessi.find(x => x.anno === anno);
    out.push({ anno, dal, al, importo, corrisposti: pag ? { importo: pag.importo, data: pag.data } : null });
  }
  return out;
}

export function segnaInteressi(c: Contratto, anno: number, importo: number, data: string): Contratto {
  const info = c.depositoInfo || { interessi: [], restituzione: null };
  return {
    ...c, depositoInfo: { ...info, interessi: [...info.interessi.filter(x => x.anno !== anno), { anno, importo, data }].sort((a, b) => a.anno - b.anno) },
    storico: [...c.storico, { data, testo: `Interessi sul deposito ${anno} corrisposti all'inquilino: € ${numIt(importo, 2)}` }],
  };
}

/** Importo da restituire: deposito + interessi non ancora corrisposti − trattenute. */
export function importoRestituzione(c: Contratto, trattenute: { importo: number }[], data: string, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const interessi = interessiDeposito({ ...c, depositoInfo: { ...(c.depositoInfo || { interessi: [] }), restituzione: { data, trattenute: [], importo: 0 } } }, data, P)
    .filter(x => !x.corrisposti).reduce((t, x) => t + x.importo, 0);
  const tratt = trattenute.reduce((t, x) => t + (+x.importo || 0), 0);
  return { interessi: r2(interessi), trattenute: r2(tratt), importo: r2((c.deposito || 0) + interessi - tratt) };
}

export function registraRestituzione(c: Contratto, data: string, trattenute: { nome: string; importo: number }[], P: ParametriFiscali = PARAMETRI_DEFAULT): Contratto {
  const r = importoRestituzione(c, trattenute, data, P);
  return {
    ...c, depositoInfo: { interessi: c.depositoInfo?.interessi || [], restituzione: { data, trattenute, importo: r.importo } },
    storico: [...c.storico, { data, testo: `Deposito cauzionale restituito: € ${numIt(r.importo, 2)}${r.trattenute ? ` (trattenute € ${numIt(r.trattenute, 2)})` : ''}` }],
  };
}

// ---------- Spese accessorie: conguaglio annuale ----------

/** Acconti spese incassati nell'anno (quota delle spese su ciascun pagamento). */
/** Acconti spese dovuti nel periodo: mesi di contratto × acconto mensile (a giorni nei mesi parziali). */
export function accontiDovuti(c: Contratto, dal: string, al: string) {
  return c.accontoSpese && al >= dal ? r2(proRata(dal, al, () => c.accontoSpese!)) : 0;
}

export interface Conguaglio {
  /** Anno della data del conguaglio (chiave dell'annualità). */
  anno: number;
  /** Data prevista e data effettiva del conguaglio. */
  prevista: string;
  data: string;
  /** Periodo coperto. */
  dal: string;
  al: string;
  /** Acconti calcolati (dovuti = versati) e acconti considerati (eventualmente corretti a mano). */
  accontiCalcolati: number;
  acconti: number;
  accontiManuali: boolean;
  voci: { voce: string; importo: number }[];
  consuntivo: number | null;
  /** Positiva = l'inquilino deve versare, negativa = va rimborsato. */
  differenza: number | null;
  regolatoIl: string | null;
  note: string;
}

/** Periodo di un conguaglio salvato fuori dal calendario attuale (es. data del primo conguaglio cambiata). */
const periodoDaData = (c: Contratto, anno: number, data?: string): PeriodoConguaglio => {
  const d = data || `${anno}-${(primoConguaglio(c) || '0000-01-01').slice(5)}`;
  const dal = aggiungiMesi(d, -12);
  return { anno, data: d, dal: c.inizio > dal ? c.inizio : dal, al: aggiungiGiorni(d, -1) };
};

/** Conguagli per annualità del contratto, dal più recente (ultime 6 fino a oggi, più quelli salvati). */
export function conguagliSpese(c: Contratto, today: string): Conguaglio[] {
  const periodi = periodiConguaglio(c, today).slice(-6);
  (c.conguagli || []).forEach(k => {
    if (!periodi.some(p => p.anno === k.anno))
      periodi.push(periodoDaData(c, k.anno, k.data));
  });
  return periodi.sort((a, b) => b.anno - a.anno).map(p => {
    const k = (c.conguagli || []).find(x => x.anno === p.anno);
    const accontiCalcolati = accontiDovuti(c, p.dal, p.al);
    const acconti = k?.acconti ?? accontiCalcolati;
    const consuntivo = k ? k.consuntivo : null;
    return {
      anno: p.anno, prevista: p.data, data: k?.data || p.data, dal: p.dal, al: p.al, accontiCalcolati, acconti, accontiManuali: k?.acconti != null,
      voci: k?.voci ?? (k && k.consuntivo ? [{ voce: 'Spese effettive', importo: k.consuntivo }] : []),
      consuntivo, differenza: consuntivo == null ? null : r2(consuntivo - acconti), regolatoIl: k?.regolatoIl ?? null, note: k?.note ?? '',
    };
  });
}

/**
 * Salva il conguaglio di un'annualità (voci → spese effettive). Segnandolo regolato si completa
 * il promemoria «Conguaglio spese» dello stesso periodo.
 */
export function salvaConguaglio(c: Contratto, anno: number, patch: { voci?: { voce: string; importo: number }[]; acconti?: number | null; regolatoIl?: string | null; note?: string; data?: string }): Contratto {
  const lista = c.conguagli || [];
  const p = periodiConguaglio(c, '9999-12-31').find(x => x.anno === anno) ?? periodoDaData(c, anno, lista.find(x => x.anno === anno)?.data);
  const v = lista.find(x => x.anno === anno) || { anno, consuntivo: 0, regolatoIl: null, note: '' };
  const nuovo = { ...v, ...patch, data: patch.data || v.data || p.data };
  if (patch.voci)
    nuovo.consuntivo = r2(patch.voci.reduce((t, x) => t + x.importo, 0));
  let adempimenti = c.adempimenti;
  if (patch.regolatoIl !== undefined)
    adempimenti = adempimenti.map(a => (promemoriaDi(a, p)
      ? (patch.regolatoIl ? { ...a, stato: 'completato' as const, completatoIl: patch.regolatoIl } : { ...a, stato: 'da_fare' as const, completatoIl: null })
      : a));
  const storico = patch.regolatoIl ? [...c.storico, { data: patch.regolatoIl, testo: `Conguaglio spese dal ${fmtD(p.dal)} al ${fmtD(p.al)} regolato` }] : c.storico;
  return { ...c, adempimenti, storico, conguagli: [...lista.filter(x => x.anno !== anno), nuovo].sort((a, b) => a.anno - b.anno) };
}

export function eliminaConguaglio(c: Contratto, anno: number): Contratto {
  return { ...c, conguagli: (c.conguagli || []).filter(x => x.anno !== anno) };
}

// ---------- Riepilogo ----------

/** Totali del mese per la pagina Incassi. */
export function riepilogoMese(loc: Locazioni, mese: string, today: string) {
  const rate = loc.contratti.filter(gestito).map(c => ({ c, r: rataDi(c, mese, today) })).filter((x): x is { c: Contratto; r: Rata } => !!x.r);
  const somma = (f: (r: Rata) => number) => r2(rate.reduce((t, x) => t + f(x.r), 0));
  return { rate, dovuto: somma(r => r.dovuto), incassato: somma(r => r.pagato), residuo: somma(r => r.residuo) };
}

export const nomeSoggetti = (xs: Soggetto[]) => xs.map(s => s.nome).join(', ');

// ---------- Riepilogo annuale per il proprietario (dichiarazione dei redditi) ----------

export interface RigaAnnuale {
  c: Contratto;
  imm: Immobile | undefined;
  /** Quota di proprietà (%). */
  quota: number;
  /** Periodo di locazione dentro l'anno. */
  dal: string;
  al: string;
  giorni: number;
  cedolare: boolean;
  concordato: boolean;
  /** Canoni di competenza dell'anno (pro rata giornaliero sul mese), per la quota del proprietario. */
  competenza: number;
  /** Mesi dell'anno seguiti con la gestione incassi (0 = incassi non registrati nel programma). */
  mesiSeguiti: number;
  /** Canoni incassati e non incassati dei mesi seguiti (quota), compenso dell'agenzia (quota). */
  incassato: number;
  nonIncassato: number;
  compenso: number;
  /** Interessi sul deposito cauzionale maturati nell'anno (a carico del proprietario, quota). */
  interessiDeposito: number;
}

const giorniMese = (mese: string) => { const [y, m] = mese.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };

/** Periodo di contratto dentro l'anno solare (null se il contratto non lo tocca). */
export function periodoAnno(c: Contratto, anno: number): { dal: string; al: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.inizio))
    return null;
  const inizioAnno = `${anno}-01-01`, fineAnno = `${anno}-12-31`;
  const fine = fineContratto(c) || fineAnno;
  const dal = c.inizio > inizioAnno ? c.inizio : inizioAnno;
  const al = fine < fineAnno ? fine : fineAnno;
  return al < dal ? null : { dal, al };
}

/** Somma di un importo mensile sul periodo, a giorni nei mesi parziali. */
export function proRata(dal: string, al: string, valoreMese: (mese: string) => number) {
  let t = 0;
  for (let m = dal.slice(0, 7); m <= al.slice(0, 7); m = meseSucc(m)) {
    const gm = giorniMese(m);
    const da = dal.slice(0, 7) === m ? +dal.slice(8) : 1;
    const a = al.slice(0, 7) === m ? +al.slice(8) : gm;
    t += valoreMese(m) * (a - da + 1) / gm;
  }
  return t;
}

/**
 * Riepilogo dell'anno per un proprietario: per ogni contratto sui suoi immobili, periodo locato, regime
 * (cedolare secca o ordinario), canoni di competenza e, per i contratti seguiti, incassato e non incassato.
 * È un documento di supporto per il commercialista, non un calcolo delle imposte.
 */
export function riepilogoAnnuale(loc: Locazioni, proprietarioId: string, anno: number, today: string, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const righe: RigaAnnuale[] = [];
  loc.contratti.forEach(c => {
    const imm = loc.immobili.find(m => m.id === c.immobileId);
    const q = imm?.proprietari.find(p => p.id === proprietarioId);
    if (!q)
      return;
    const per = periodoAnno(c, anno);
    if (!per)
      return;
    const { dal, al } = per;
    const f = q.quota / 100;
    const competenza = proRata(dal, al, m => canoneAl(c, m));
    let incassato = 0, nonIncassato = 0, compenso = 0, mesiSeguiti = 0;
    if (gestito(c)) {
      pianoCanoni(c, today, `${anno}-12`).filter(r => r.mese.startsWith(`${anno}-`)).forEach(r => {
        mesiSeguiti++;
        const sulCanone = Math.min(r.pagato, r.canone);
        incassato += sulCanone;
        if (r.scadenza < today)
          nonIncassato += r.canone - sulCanone;
        if (r.pagato > 0)
          compenso += compensoMese(c, r);
      });
    }
    const intDep = interessiDeposito(c, today, P).find(x => x.anno === anno)?.importo ?? 0;
    righe.push({
      c, imm, quota: q.quota, dal, al, giorni: days(dal, al) + 1,
      cedolare: c.cedolare, concordato: registroContratto(c, imm).concordato,
      competenza: r2(competenza * f), mesiSeguiti, incassato: r2(incassato * f), nonIncassato: r2(nonIncassato * f), compenso: r2(compenso * f),
      interessiDeposito: r2(intDep * f),
    });
  });
  righe.sort((a, b) => etichettaImmobile(a.imm).localeCompare(etichettaImmobile(b.imm)) || a.dal.localeCompare(b.dal));
  const somma = (xs: RigaAnnuale[], k: 'competenza' | 'incassato' | 'nonIncassato' | 'compenso' | 'interessiDeposito') => r2(xs.reduce((t, x) => t + x[k], 0));
  const ced = righe.filter(r => r.cedolare), ord = righe.filter(r => !r.cedolare);
  return {
    righe,
    competenza: somma(righe, 'competenza'), competenzaCedolare: somma(ced, 'competenza'), competenzaOrdinaria: somma(ord, 'competenza'),
    incassato: somma(righe, 'incassato'), nonIncassato: somma(righe, 'nonIncassato'), compenso: somma(righe, 'compenso'),
    interessiDeposito: somma(righe, 'interessiDeposito'),
  };
}

// ---------- Avviso all'avvio ----------

/** Tipi di adempimento con un versamento o una comunicazione all'Agenzia delle Entrate. */
const TIPI_FISCALI = ['registrazione', 'imposta', 'proroga'];
const addGiorni = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);

/**
 * Urgenze da mostrare all'apertura del programma: canoni non pagati dei contratti seguiti,
 * termini di disdetta nei prossimi 30 giorni, registrazioni e imposte scadute o in scadenza entro 7 giorni.
 */
export function avvisiAvvio(loc: Locazioni, today: string) {
  const aperti = tuttiAdempimenti(loc).filter(r => r.a.stato !== 'completato' && r.c.stato === 'attivo');
  const ord = (a: AdRef, b: AdRef) => a.a.scadenza.localeCompare(b.a.scadenza);
  const morosi = morosita(loc, today);
  const disdette = aperti.filter(r => r.a.tipo === 'disdetta' && r.a.scadenza >= today && r.a.scadenza <= addGiorni(today, 30)).sort(ord);
  // 'proroga' è anche il promemoria generico «valutare rinnovo o disdetta»: conta solo la comunicazione RLI
  const fiscali = aperti.filter(r => TIPI_FISCALI.includes(r.a.tipo) && (r.a.tipo !== 'proroga' || /RLI/.test(r.a.note)) && r.a.scadenza && r.a.scadenza <= addGiorni(today, 7)).sort(ord);
  return { morosi, disdette, fiscali, totale: morosi.length + disdette.length + fiscali.length };
}
