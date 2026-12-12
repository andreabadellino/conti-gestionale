// Rubrica: indice delle persone che compaiono nelle varie sezioni (anagrafiche delle locazioni,
// parti delle compravendite, parti delle pratiche). Non è un archivio a parte: si ricostruisce
// ogni volta dai dati, e le modifiche ai contatti vengono scritte in tutte le schede collegate.
import type { AppData, TipoSoggetto } from './types';

/** Dove compare una persona. */
export type Fonte =
  | { k: 'proprietario'; id: string }
  | { k: 'inquilino'; id: string }
  | { k: 'cv'; cvId: string; parteId: string; ruolo: string }
  | { k: 'pratica'; praticaId: string; idx: number; ruolo: string };

export interface Persona {
  /** Chiave stabile: 'd:' + codice fiscale/P. IVA, altrimenti 'n:' + nome normalizzato. */
  chiave: string;
  nome: string;
  tipo: TipoSoggetto;
  doc: string;
  tel: string;
  email: string;
  residenza: string;
  note: string;
  fonti: Fonte[];
}

/** Campi che si possono modificare dalla rubrica. */
export type DatiPersona = Pick<Persona, 'nome' | 'tipo' | 'doc' | 'tel' | 'email' | 'residenza' | 'note'>;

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

interface Grezza extends DatiPersona { fonte: Fonte; peso: number }

/** Tutte le occorrenze di persone nell'archivio. */
function occorrenze(d: AppData): Grezza[] {
  const out: Grezza[] = [];
  for (const s of d.loc.proprietari)
    out.push({ ...s, fonte: { k: 'proprietario', id: s.id }, peso: 3 });
  for (const s of d.loc.inquilini)
    out.push({ ...s, fonte: { k: 'inquilino', id: s.id }, peso: 3 });
  for (const c of d.cv) {
    for (const p of c.parti) {
      if (p.nome.trim())
        out.push({ nome: p.nome, tipo: p.tipo, doc: p.doc, tel: p.tel, email: p.email, residenza: p.residenza, note: '', fonte: { k: 'cv', cvId: c.id, parteId: p.id, ruolo: p.ruolo }, peso: 2 });
    }
  }
  for (const p of d.pratiche) {
    p.parti.forEach((pt, idx) => {
      if (pt.nome.trim())
        out.push({ nome: pt.nome, tipo: 'Persona fisica', doc: '', tel: '', email: '', residenza: '', note: '', fonte: { k: 'pratica', praticaId: p.id, idx, ruolo: pt.ruolo }, peso: 1 });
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
    const primo = <K extends keyof DatiPersona>(k: K) => (ord.find(g => String(g[k] || '').trim())?.[k] ?? '') as DatiPersona[K];
    persone.push({
      chiave,
      nome: primo('nome'),
      tipo: (ord.find(g => g.peso > 1)?.tipo) || 'Persona fisica',
      doc: primo('doc'),
      tel: primo('tel'),
      email: primo('email'),
      residenza: primo('residenza'),
      note: primo('note'),
      fonti: gs.map(g => g.fonte),
    });
  }
  return persone.sort((a, b) => a.nome.localeCompare(b.nome, 'it', { sensitivity: 'base' }));
}

/** Chiave che avrà la persona con questi dati (dopo una modifica del codice fiscale o del nome). */
export const chiavePersona = (x: Pick<DatiPersona, 'nome' | 'doc'>) => chiaveDoc(x.doc) ? 'd:' + chiaveDoc(x.doc) : 'n:' + chiaveNome(x.nome);

const stessa = (a: Fonte, b: Fonte) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Scrive i dati della persona in tutte le schede in cui compare. Le pratiche ricevono solo il nome
 * (non hanno altri campi).
 */
export function aggiornaPersona(d: AppData, fonti: Fonte[], x: DatiPersona): AppData {
  const ha = (f: Fonte) => fonti.some(g => stessa(f, g));
  const sogg = <T extends { id: string }>(s: T, k: 'proprietario' | 'inquilino'): T => ha({ k, id: s.id }) ? { ...s, ...x } : s;
  return {
    ...d,
    loc: {
      ...d.loc,
      proprietari: d.loc.proprietari.map(s => sogg(s, 'proprietario')),
      inquilini: d.loc.inquilini.map(s => sogg(s, 'inquilino')),
    },
    cv: d.cv.map(c => c.parti.some(p => ha({ k: 'cv', cvId: c.id, parteId: p.id, ruolo: p.ruolo }))
      ? { ...c, parti: c.parti.map(p => ha({ k: 'cv', cvId: c.id, parteId: p.id, ruolo: p.ruolo }) ? { ...p, nome: x.nome, tipo: x.tipo, doc: x.doc, tel: x.tel, email: x.email, residenza: x.residenza } : p) }
      : c),
    pratiche: d.pratiche.map(p => p.parti.some((pt, idx) => ha({ k: 'pratica', praticaId: p.id, idx, ruolo: pt.ruolo }))
      ? { ...p, parti: p.parti.map((pt, idx) => ha({ k: 'pratica', praticaId: p.id, idx, ruolo: pt.ruolo }) ? { ...pt, nome: x.nome } : pt) }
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
