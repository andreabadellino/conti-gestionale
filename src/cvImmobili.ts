// Compravendite e archivio Immobili: ogni trattativa è collegata a un immobile dell'archivio (lo stesso
// delle locazioni). I dati dell'immobile nella trattativa sono una copia, riallineata a ogni modifica.
import { nuovoImmobile } from './locazioni';
import { nuovaParte } from './compravendite';
import { chiaveNome } from './rubrica';
import type { AppData, Compravendita, Destinazione, Immobile, ImmobileCv, ParteCv } from './types';

const CAMPI = ['indirizzo', 'civico', 'comune', 'tipologia', 'piano', 'mq', 'vani', 'classe', 'categoria', 'rc', 'foglio', 'particella', 'sub'] as const;

/** Dati della trattativa presi dall'immobile dell'archivio. */
export const immobileCvDa = (m: Immobile): ImmobileCv => Object.fromEntries(CAMPI.map(k => [k, m[k]])) as unknown as ImmobileCv;
const uguali = (a: ImmobileCv, b: ImmobileCv) => CAMPI.every(k => a[k] === b[k]);
const vuoto = (v: unknown) => v == null || (typeof v === 'string' && !v.trim());

/** Trattative collegate a un immobile: prima quelle in corso, poi le più recenti. */
export const trattativeImmobile = (d: AppData, immobileId: string) =>
  d.cv.filter(c => c.immobileId === immobileId).sort((a, b) => Number(b.stato === 'attiva') - Number(a.stato === 'attiva') || b.rif.localeCompare(a.rif, 'it', { numeric: true }));

/** Vero se l'immobile ha una trattativa di vendita in corso. */
export const inVendita = (d: AppData, immobileId: string) => d.cv.some(c => c.immobileId === immobileId && c.stato === 'attiva');

/**
 * Riallinea i dati dell'immobile delle trattative collegate a quelli dell'archivio. Se l'immobile non
 * c'è più (eliminato), la trattativa tiene i dati che aveva e resta scollegata.
 */
export function sincronizzaImmobiliCv(d: AppData): AppData {
  if (!d.cv.some(c => c.immobileId))
    return d;
  const per = new Map(d.loc.immobili.map(m => [m.id, m]));
  let cambiato = false;
  const cv = d.cv.map(c => {
    if (!c.immobileId)
      return c;
    const m = per.get(c.immobileId);
    if (!m) {
      cambiato = true;
      return { ...c, immobileId: '' };
    }
    const im = immobileCvDa(m);
    if (uguali(im, c.immobile))
      return c;
    cambiato = true;
    return { ...c, immobile: im };
  });
  return cambiato ? { ...d, cv } : d;
}

/**
 * Salva la trattativa e il suo immobile: i dati scritti nel modulo aggiornano l'immobile dell'archivio
 * collegato o, se non è collegata, ne creano uno nuovo.
 */
export function salvaCvConImmobile(d: AppData, c: Compravendita): AppData {
  let immobili = d.loc.immobili;
  let id = c.immobileId || '';
  if (id && immobili.some(m => m.id === id))
    immobili = immobili.map(m => (m.id === id ? { ...m, ...c.immobile } : m));
  else {
    const n = nuovoImmobile({ ...c.immobile });
    id = n.id;
    immobili = [...immobili, n];
  }
  const cc: Compravendita = { ...c, immobileId: id };
  return {
    ...d,
    loc: { ...d.loc, immobili },
    cv: d.cv.some(x => x.id === c.id) ? d.cv.map(x => (x.id === c.id ? cc : x)) : [...d.cv, cc],
  };
}

// ---------- Ricerca dello stesso immobile ----------

const norm = (s: string) => chiaveNome(s.replace(/\bc\.?\s*so\b/gi, 'corso').replace(/\bp\.?\s*za\b/gi, 'piazza').replace(/\bv\.\s*/gi, 'via '));
const normCivico = (s: string) => s.toLowerCase().replace(/[^0-9a-z]/g, '');
const stessoIndirizzo = (a: ImmobileCv | Immobile, b: ImmobileCv | Immobile) =>
  !!a.indirizzo.trim() && norm(a.indirizzo) === norm(b.indirizzo) && normCivico(a.civico) === normCivico(b.civico) && norm(a.comune) === norm(b.comune);
const conCatasto = (a: ImmobileCv | Immobile) => !!(a.particella.trim() && a.sub.trim());
const stessoCatasto = (a: ImmobileCv | Immobile, b: ImmobileCv | Immobile) =>
  conCatasto(a) && conCatasto(b) && norm(a.comune) === norm(b.comune) && normCivico(a.foglio) === normCivico(b.foglio)
  && normCivico(a.particella) === normCivico(b.particella) && normCivico(a.sub) === normCivico(b.sub);

/**
 * Immobili dell'archivio che possono essere quello della trattativa: stessi dati catastali (comune,
 * foglio, particella, subalterno) oppure stesso indirizzo e civico, purché i subalterni, se indicati
 * in entrambi, coincidano.
 */
export function immobiliCandidati(immobili: Immobile[], im: ImmobileCv): Immobile[] {
  const cat = immobili.filter(m => stessoCatasto(m, im));
  if (cat.length)
    return cat;
  return immobili.filter(m => stessoIndirizzo(m, im) && (!m.sub.trim() || !im.sub.trim() || normCivico(m.sub) === normCivico(im.sub)));
}

/**
 * Collega all'archivio le trattative delle versioni precedenti (senza `immobileId`): se c'è un solo
 * immobile corrispondente lo usa, completandone i dati mancanti con quelli della trattativa; se non
 * ce n'è nessuno lo crea; se ce ne sono più di uno la lascia scollegata (si sceglie dal modulo).
 */
export function collegaImmobiliCv(d: AppData, today: string): { data: AppData; collegate: number; create: number; dubbie: number } {
  const daFare = d.cv.filter(c => c.immobileId === undefined);
  if (!daFare.length)
    return { data: d, collegate: 0, create: 0, dubbie: 0 };
  let immobili = [...d.loc.immobili];
  let collegate = 0, create = 0, dubbie = 0;
  const cv = d.cv.map(c => {
    if (c.immobileId !== undefined)
      return c;
    if (!c.immobile.indirizzo.trim())
      return { ...c, immobileId: '' };
    const cand = immobiliCandidati(immobili, c.immobile);
    if (cand.length > 1) {
      dubbie++;
      return { ...c, immobileId: '' };
    }
    let m = cand[0];
    if (m) {
      // completa i dati mancanti dell'archivio con quelli scritti nella trattativa
      const patch = Object.fromEntries(CAMPI.filter(k => vuoto(m![k]) && !vuoto(c.immobile[k])).map(k => [k, c.immobile[k]]));
      if (Object.keys(patch).length) {
        m = { ...m, ...patch };
        immobili = immobili.map(x => (x.id === m!.id ? m! : x));
      }
      collegate++;
    }
    else {
      m = nuovoImmobile({ ...c.immobile });
      immobili.push(m);
      create++;
    }
    return { ...c, immobileId: m.id, storico: [...c.storico, { data: today, testo: 'Collegata all\'archivio Immobili' }] };
  });
  return { data: sincronizzaImmobiliCv({ ...d, cv, loc: { ...d.loc, immobili } }), collegate, create, dubbie };
}

/** Venditori proposti scegliendo un immobile dell'archivio: i suoi proprietari, con le quote. */
export function venditoriDa(d: AppData, m: Immobile): ParteCv[] {
  return m.proprietari.map(q => {
    const s = d.loc.proprietari.find(x => x.id === q.id);
    if (!s)
      return null;
    const { id: _id, note: _note, ...dati } = s;
    return nuovaParte('venditore', { ...dati, quota: m.proprietari.length > 1 ? q.quota : null });
  }).filter((p): p is ParteCv => !!p);
}

// ---------- Destinazione: locazione, vendita o entrambe ----------

/** Sezioni dell'immobile (per quelli delle versioni precedenti: solo locazione, finché non si allineano). */
export const destinazioneDi = (m: Immobile): Destinazione => m.destinazione || { locazione: true, vendita: false };
export const inLocazione = (m: Immobile) => destinazioneDi(m).locazione;
export const perVendita = (m: Immobile) => destinazioneDi(m).vendita;

/** Perché una destinazione non si può togliere ('' = si può). */
export function bloccoDestinazione(d: AppData, m: Pick<Immobile, 'id'>, k: keyof Destinazione): string {
  if (k === 'locazione' && d.loc.contratti.some(c => c.immobileId === m.id && c.stato === 'attivo'))
    return 'C\'è un contratto di locazione attivo.';
  if (k === 'vendita' && d.cv.some(c => c.immobileId === m.id && c.stato === 'attiva'))
    return 'C\'è una trattativa di vendita in corso.';
  return '';
}

/**
 * Destinazioni coerenti con contratti e trattative: un contratto attivo vuole «Locazione», una
 * trattativa in corso «Vendita». Gli immobili delle versioni precedenti (senza destinazione) la
 * ricavano dalla loro storia: vendita se hanno trattative, locazione se hanno contratti o nessuna trattativa.
 */
export function allineaDestinazioni(d: AppData): AppData {
  let cambiato = false;
  const immobili = d.loc.immobili.map(m => {
    const contratti = d.loc.contratti.filter(c => c.immobileId === m.id);
    const trattative = d.cv.filter(c => c.immobileId === m.id);
    const prima = m.destinazione;
    const dest: Destinazione = prima
      ? { locazione: prima.locazione || contratti.some(c => c.stato === 'attivo'), vendita: prima.vendita || trattative.some(c => c.stato === 'attiva') }
      : { locazione: contratti.length > 0 || !trattative.length, vendita: trattative.length > 0 };
    if (prima && prima.locazione === dest.locazione && prima.vendita === dest.vendita)
      return m;
    cambiato = true;
    return { ...m, destinazione: dest };
  });
  return cambiato ? { ...d, loc: { ...d.loc, immobili } } : d;
}

/** Allineamenti da fare a ogni modifica dell'archivio. */
export const allineaImmobili = (d: AppData) => allineaDestinazioni(sincronizzaImmobiliCv(d));
