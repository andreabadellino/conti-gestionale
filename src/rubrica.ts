// Rubrica: indice delle persone che compaiono nelle varie sezioni (anagrafiche delle locazioni,
// parti delle compravendite, parti delle pratiche). Non è un archivio a parte: si ricostruisce
// ogni volta dai dati, e le modifiche ai contatti vengono scritte in tutte le schede collegate.
import type { AppData, ContattiExtra, TipoSoggetto } from './types';

/** Dove compare una persona. */
export type Fonte =
  | { k: 'proprietario'; id: string }
  | { k: 'inquilino'; id: string }
  | { k: 'cv'; cvId: string; parteId: string; ruolo: string }
  | { k: 'pratica'; praticaId: string; idx: number; ruolo: string };

/** Campi che si possono modificare dalla rubrica. */
export interface DatiPersona {
  tipo: TipoSoggetto;
  /** Nominativo completo: «Cognome Nome» per le persone fisiche, ragione sociale per le società. */
  nome: string;
  /** Solo persone fisiche. */
  cognome: string;
  nomeProprio: string;
  /** Codice fiscale o P. IVA. */
  doc: string;
  telefoni: string[];
  emails: string[];
  residenza: string;
  note: string;
}

export interface Persona extends DatiPersona {
  /** Chiave stabile: 'd:' + codice fiscale/P. IVA, altrimenti 'n:' + nome normalizzato. */
  chiave: string;
  /** Primo telefono e prima email (comodi per elenchi e ricerca). */
  tel: string;
  email: string;
  fonti: Fonte[];
}

const testo = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const elenco = (v: unknown) => (Array.isArray(v) ? v.map(testo).filter(Boolean) : []);

/** Campi aggiuntivi di un soggetto letti dall'archivio: presenti solo se valorizzati. */
export function normalizzaContattiExtra(x: Record<string, unknown>): ContattiExtra {
  const out: ContattiExtra = {};
  if (testo(x.cognome))
    out.cognome = testo(x.cognome);
  if (testo(x.nomeProprio))
    out.nomeProprio = testo(x.nomeProprio);
  if (elenco(x.altriTel).length)
    out.altriTel = elenco(x.altriTel);
  if (elenco(x.altreEmail).length)
    out.altreEmail = elenco(x.altreEmail);
  return out;
}

/** «Cognome Nome» per le persone fisiche (se indicati), altrimenti il nominativo così com'è. */
export function nominativo(x: Pick<DatiPersona, 'tipo' | 'nome' | 'cognome' | 'nomeProprio'>) {
  if (x.tipo === 'Persona fisica' && (x.cognome.trim() || x.nomeProprio.trim()))
    return `${x.cognome.trim()} ${x.nomeProprio.trim()}`.trim();
  return x.nome.trim();
}

/**
 * Cognome e nome di una persona fisica: quelli salvati se corrispondono ancora al nominativo,
 * altrimenti una stima (l'ultima parola è il nome, le altre il cognome: «De Luca Anna»).
 */
export function dividiNome(nome: string, cognome = '', nomeProprio = ''): { cognome: string; nomeProprio: string } {
  if ((cognome || nomeProprio) && chiaveNome(`${cognome} ${nomeProprio}`) === chiaveNome(nome))
    return { cognome, nomeProprio };
  const parole = nome.trim().split(/\s+/).filter(Boolean);
  if (parole.length < 2)
    return { cognome: parole[0] || '', nomeProprio: '' };
  return { cognome: parole.slice(0, -1).join(' '), nomeProprio: parole[parole.length - 1] };
}

/** Telefono confrontabile (solo cifre, senza prefisso internazionale italiano). */
const chiaveTel = (t: string) => t.replace(/[^0-9+]/g, '').replace(/^(\+|00)39(?=\d{6})/, '');
/** Unisce elenchi di recapiti togliendo vuoti e doppioni (mantiene l'ordine). */
export function unisciRecapiti(xs: string[], chiave: (s: string) => string = s => s.toLowerCase()) {
  const visti = new Set<string>();
  const out: string[] = [];
  for (const x of xs.map(s => s.trim()).filter(Boolean)) {
    const k = chiave(x);
    if (!visti.has(k)) {
      visti.add(k);
      out.push(x);
    }
  }
  return out;
}
export const unisciTelefoni = (xs: string[]) => unisciRecapiti(xs, chiaveTel);

const semplifica = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Nome confrontabile: senza accenti, punteggiatura e ordine delle parole ("Rossi Mario" = "Mario Rossi"). */
export function chiaveNome(nome: string) {
  return semplifica(nome).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).sort().join(' ');
}

/** Codice fiscale o partita IVA normalizzati ('' se troppo corti per essere affidabili). */
export function chiaveDoc(doc: string) {
  // toglie eventuali diciture davanti al codice ("C.F.", "P. IVA", "Cod. fisc.")
  const d = (doc || '').toUpperCase().replace(/^\s*(C\.?\s*F\.?|COD(ICE)?\.?\s*FISC(ALE)?\.?|P\.?\s*IVA)\s*[:.]?\s*/, '')
    .replace(/[^A-Z0-9]/g, '').replace(/^IT(?=\d{11}$)/, '');
  return d.length >= 11 ? d : '';
}

interface Grezza { nome: string; tipo: TipoSoggetto; cognome: string; nomeProprio: string; doc: string; telefoni: string[]; emails: string[]; residenza: string; note: string; fonte: Fonte; peso: number }
type Anagrafica = { nome: string; tipo: TipoSoggetto; doc: string; tel: string; email: string; residenza: string } & ContattiExtra;
const grezza = (s: Anagrafica, note: string, fonte: Fonte, peso: number): Grezza => ({
  nome: s.nome, tipo: s.tipo, cognome: s.cognome || '', nomeProprio: s.nomeProprio || '', doc: s.doc,
  telefoni: [s.tel, ...(s.altriTel || [])], emails: [s.email, ...(s.altreEmail || [])], residenza: s.residenza, note, fonte, peso,
});

/** Tutte le occorrenze di persone nell'archivio. */
function occorrenze(d: AppData): Grezza[] {
  const out: Grezza[] = [];
  for (const s of d.loc.proprietari)
    out.push(grezza(s, s.note, { k: 'proprietario', id: s.id }, 3));
  for (const s of d.loc.inquilini)
    out.push(grezza(s, s.note, { k: 'inquilino', id: s.id }, 3));
  for (const c of d.cv) {
    for (const p of c.parti) {
      if (p.nome.trim())
        out.push(grezza(p, '', { k: 'cv', cvId: c.id, parteId: p.id, ruolo: p.ruolo }, 2));
    }
  }
  for (const p of d.pratiche) {
    p.parti.forEach((pt, idx) => {
      if (pt.nome.trim())
        out.push(grezza({ nome: pt.nome, tipo: 'Persona fisica', doc: '', tel: '', email: '', residenza: '' }, '', { k: 'pratica', praticaId: p.id, idx, ruolo: pt.ruolo }, 1));
    });
  }
  return out;
}

/**
 * Raggruppa le occorrenze: stesso codice fiscale = stessa persona; senza codice fiscale si
 * unisce per nome, ma solo se quel nome non appartiene a più persone con codici diversi.
 */
export function rubrica(d: AppData): Persona[] {
  const occ = occorrenze(d);
  const gruppi = new Map<string, Grezza[]>();
  const aggiungi = (k: string, g: Grezza) => {
    const l = gruppi.get(k);
    if (l)
      l.push(g);
    else
      gruppi.set(k, [g]);
  };
  // nome → codici fiscali con cui compare
  const docPerNome = new Map<string, Set<string>>();
  for (const g of occ) {
    const doc = chiaveDoc(g.doc);
    const n = chiaveNome(g.nome);
    if (doc && n) {
      const s = docPerNome.get(n) || new Set<string>();
      s.add(doc);
      docPerNome.set(n, s);
    }
  }
  for (const g of occ) {
    const doc = chiaveDoc(g.doc);
    const n = chiaveNome(g.nome);
    if (doc)
      aggiungi('d:' + doc, g);
    else if (!n)
      continue;
    else {
      const docs = docPerNome.get(n);
      aggiungi(docs && docs.size === 1 ? 'd:' + [...docs][0] : 'n:' + n, g);
    }
  }
  const persone: Persona[] = [];
  for (const [chiave, gs] of gruppi) {
    // i dati più completi vengono dalle anagrafiche, poi dalle compravendite, poi dalle pratiche
    const ord = [...gs].sort((a, b) => b.peso - a.peso);
    const primo = (k: 'nome' | 'doc' | 'residenza' | 'note') => ord.find(g => g[k].trim())?.[k] ?? '';
    const nome = primo('nome');
    const tipo = (ord.find(g => g.peso > 1)?.tipo) || 'Persona fisica';
    const diviso = ord.find(g => (g.cognome || g.nomeProprio) && chiaveNome(`${g.cognome} ${g.nomeProprio}`) === chiaveNome(nome));
    const telefoni = unisciTelefoni(ord.flatMap(g => g.telefoni));
    const emails = unisciRecapiti(ord.flatMap(g => g.emails));
    persone.push({
      chiave,
      nome,
      tipo,
      ...(tipo === 'Società' ? { cognome: '', nomeProprio: '' } : dividiNome(nome, diviso?.cognome, diviso?.nomeProprio)),
      doc: primo('doc'),
      telefoni,
      emails,
      tel: telefoni[0] || '',
      email: emails[0] || '',
      residenza: primo('residenza'),
      note: primo('note'),
      fonti: gs.map(g => g.fonte),
    });
  }
  return persone.sort((a, b) => a.nome.localeCompare(b.nome, 'it', { sensitivity: 'base' }));
}

/** Chiave che avrà la persona con questi dati (dopo una modifica del codice fiscale o del nome). */
export const chiavePersona = (x: Pick<DatiPersona, 'nome' | 'doc'>) => chiaveDoc(x.doc) ? 'd:' + chiaveDoc(x.doc) : 'n:' + chiaveNome(x.nome);

/** Campi da scrivere in un soggetto (anagrafica o parte di compravendita) con i dati della rubrica. */
export function campiSoggetto(x: DatiPersona) {
  const telefoni = unisciTelefoni(x.telefoni);
  const emails = unisciRecapiti(x.emails);
  const pf = x.tipo === 'Persona fisica';
  return {
    nome: nominativo(x), tipo: x.tipo, doc: x.doc.trim(), residenza: x.residenza.trim(),
    tel: telefoni[0] || '', email: emails[0] || '',
    cognome: pf && x.cognome.trim() ? x.cognome.trim() : undefined,
    nomeProprio: pf && x.nomeProprio.trim() ? x.nomeProprio.trim() : undefined,
    altriTel: telefoni.length > 1 ? telefoni.slice(1) : undefined,
    altreEmail: emails.length > 1 ? emails.slice(1) : undefined,
  };
}
/** Campi aggiuntivi (cognome e nome, recapiti oltre al primo) da copiare quando si sceglie una persona della rubrica. */
export function extraDa(p: Persona): ContattiExtra {
  return {
    cognome: p.tipo === 'Persona fisica' && p.cognome ? p.cognome : undefined,
    nomeProprio: p.tipo === 'Persona fisica' && p.nomeProprio ? p.nomeProprio : undefined,
    altriTel: p.telefoni.length > 1 ? p.telefoni.slice(1) : undefined,
    altreEmail: p.emails.length > 1 ? p.emails.slice(1) : undefined,
  };
}
/** Toglie le chiavi undefined (così i campi vuoti non restano nell'archivio). */
function pulito<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

const stessa = (a: Fonte, b: Fonte) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Scrive i dati della persona in tutte le schede in cui compare. Le pratiche ricevono solo il nome
 * (non hanno altri campi).
 */
export function aggiornaPersona(d: AppData, fonti: Fonte[], x: DatiPersona): AppData {
  const ha = (f: Fonte) => fonti.some(g => stessa(f, g));
  const campi = campiSoggetto(x);
  const sogg = <T extends { id: string }>(s: T, k: 'proprietario' | 'inquilino'): T => ha({ k, id: s.id }) ? pulito({ ...s, ...campi, note: x.note }) : s;
  return {
    ...d,
    loc: {
      ...d.loc,
      proprietari: d.loc.proprietari.map(s => sogg(s, 'proprietario')),
      inquilini: d.loc.inquilini.map(s => sogg(s, 'inquilino')),
    },
    cv: d.cv.map(c => c.parti.some(p => ha({ k: 'cv', cvId: c.id, parteId: p.id, ruolo: p.ruolo }))
      ? { ...c, parti: c.parti.map(p => ha({ k: 'cv', cvId: c.id, parteId: p.id, ruolo: p.ruolo }) ? pulito({ ...p, ...campi }) : p) }
      : c),
    pratiche: d.pratiche.map(p => p.parti.some((pt, idx) => ha({ k: 'pratica', praticaId: p.id, idx, ruolo: pt.ruolo }))
      ? { ...p, parti: p.parti.map((pt, idx) => ha({ k: 'pratica', praticaId: p.id, idx, ruolo: pt.ruolo }) ? { ...pt, nome: campi.nome } : pt) }
      : p),
  };
}

/** Persone il cui nome (o codice fiscale) contiene tutte le parole cercate. */
export function suggerisci(persone: Persona[], q: string, max = 6): Persona[] {
  const parole = semplifica(q).split(/\s+/).filter(Boolean);
  if (!parole.length || q.trim().length < 2)
    return [];
  return persone.filter(p => {
    const t = semplifica(`${p.nome} ${p.doc}`);
    return parole.every(w => t.includes(w));
  }).slice(0, max);
}

/** Descrizione breve delle sezioni in cui compare. */
export function ruoliPersona(p: Persona): string[] {
  const r = new Set<string>();
  for (const f of p.fonti) {
    if (f.k === 'proprietario')
      r.add('Proprietario');
    else if (f.k === 'inquilino')
      r.add('Inquilino');
    else if (f.k === 'cv')
      r.add(f.ruolo === 'venditore' ? 'Venditore' : 'Acquirente');
    else
      r.add(f.ruolo.charAt(0).toUpperCase() + f.ruolo.slice(1));
  }
  return [...r];
}
