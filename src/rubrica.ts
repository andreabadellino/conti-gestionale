// Rubrica: indice delle persone che compaiono nelle varie sezioni (anagrafiche delle locazioni,
// parti delle compravendite, parti delle pratiche). Non è un archivio a parte: si ricostruisce
// ogni volta dai dati, e le modifiche ai contatti vengono scritte in tutte le schede collegate.
import type { AppData, ContattiExtra, TipoSoggetto } from './types';

/** Dove compare una persona. */
export type Fonte =
  | { k: 'proprietario'; id: string }
  | { k: 'inquilino'; id: string }
  | { k: 'contatto'; id: string }
  | { k: 'cv'; cvId: string; parteId: string; ruolo: string }
  | { k: 'visita'; cvId: string; visitaId: string }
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
  /** Sottocategorie dei contatti «Altro» (tecnico, notaio…). */
  categorie: string[];
  /**
   * Nominativi diversi uniti dallo stesso codice fiscale (più di uno = probabile codice copiato
   * per errore in una scheda: le schede vanno corrette una per una).
   */
  nomi: string[];
}

const testo = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const elenco = (v: unknown) => (Array.isArray(v) ? v.map(testo).filter(Boolean) : []);

/**
 * Telefoni scritti nella stessa casella («335 1111111 / 347 2222222», «0172 41234; 333 55555»):
 * si separano solo se ogni parte sembra un numero (almeno 6 cifre), altrimenti il testo resta intero.
 */
export function separaTelefoni(t: string): string[] {
  const s = t.trim();
  if (!s)
    return [];
  const parti = s.split(/\s*[;,/|]\s*|\s+-\s+|\s+e\s+/i).map(x => x.trim()).filter(Boolean);
  return parti.length > 1 && parti.every(x => (x.match(/\d/g) || []).length >= 6) ? parti : [s];
}
/** Email scritte nella stessa casella («a@x.it; b@y.it»): si separano solo se ogni parte è un indirizzo. */
export function separaEmail(t: string): string[] {
  const s = t.trim();
  if (!s)
    return [];
  const parti = s.split(/[\s;,]+/).filter(Boolean);
  return parti.length > 1 && parti.every(x => /^[^@\s]+@[^@\s]+$/.test(x)) ? parti : [s];
}

/**
 * Recapiti e campi aggiuntivi di un soggetto letti dall'archivio. Migrazione dei dati delle versioni
 * precedenti: più numeri o indirizzi scritti nella stessa casella diventano recapiti separati
 * (il primo resta in `tel`/`email`, gli altri in `altriTel`/`altreEmail`).
 */
export function normalizzaContatti(x: Record<string, unknown>): { tel: string; email: string } & ContattiExtra {
  const telefoni = unisciTelefoni([...separaTelefoni(testo(x.tel)), ...elenco(x.altriTel).flatMap(separaTelefoni)]);
  const emails = unisciRecapiti([...separaEmail(testo(x.email)), ...elenco(x.altreEmail).flatMap(separaEmail)]);
  const out: { tel: string; email: string } & ContattiExtra = { tel: telefoni[0] || '', email: emails[0] || '' };
  if (testo(x.cognome))
    out.cognome = testo(x.cognome);
  if (testo(x.nomeProprio))
    out.nomeProprio = testo(x.nomeProprio);
  if (telefoni.length > 1)
    out.altriTel = telefoni.slice(1);
  if (emails.length > 1)
    out.altreEmail = emails.slice(1);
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

interface Grezza { nome: string; tipo: TipoSoggetto; cognome: string; nomeProprio: string; doc: string; telefoni: string[]; emails: string[]; residenza: string; note: string; fonte: Fonte; peso: number; categorie: string[] }
const grezza = (s: Anagrafica, note: string, fonte: Fonte, peso: number, categorie: string[] = []): Grezza => ({
  nome: s.nome, tipo: s.tipo, cognome: s.cognome || '', nomeProprio: s.nomeProprio || '', doc: s.doc,
  telefoni: [s.tel, ...(s.altriTel || [])], emails: [s.email, ...(s.altreEmail || [])], residenza: s.residenza, note, fonte, peso, categorie,
});

/** Tutte le occorrenze di persone nell'archivio. */
function occorrenze(d: AppData): Grezza[] {
  const out: Grezza[] = [];
  for (const s of d.loc.proprietari)
    out.push(grezza(s, s.note, { k: 'proprietario', id: s.id }, 3));
  for (const s of d.loc.inquilini)
    out.push(grezza(s, s.note, { k: 'inquilino', id: s.id }, 3));
  for (const s of d.contatti || [])
    out.push(grezza(s, s.note, { k: 'contatto', id: s.id }, 3, s.categorie));
  for (const c of d.cv) {
    for (const p of c.parti) {
      if (p.nome.trim())
        out.push(grezza(p, '', { k: 'cv', cvId: c.id, parteId: p.id, ruolo: p.ruolo }, 2));
    }
    // chi ha visitato l'immobile (nome e telefono)
    for (const v of c.visite) {
      if (v.cliente.trim())
        out.push(grezza({ nome: v.cliente, tipo: 'Persona fisica', doc: '', tel: v.tel, email: '', residenza: '' }, '', { k: 'visita', cvId: c.id, visitaId: v.id }, 1));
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
      categorie: [...new Set(gs.flatMap(g => g.categorie))],
      nomi: [...new Map(gs.filter(g => chiaveNome(g.nome)).map(g => [chiaveNome(g.nome), g.nome.trim()] as const)).values()],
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
/** Dati anagrafici di una scheda (proprietario, inquilino, parte di compravendita) modificati nei moduli. */
export type Anagrafica = { nome: string; tipo: TipoSoggetto; doc: string; tel: string; email: string; residenza: string } & ContattiExtra;

/**
 * Cognome e nome da mostrare nel modulo: quelli salvati o, per le schede delle versioni precedenti
 * che hanno solo il nominativo, la divisione proposta (l'ultima parola è il nome).
 */
export function cognomeNome(s: Pick<Anagrafica, 'nome' | 'cognome' | 'nomeProprio'>) {
  return dividiNome(s.nome, s.cognome || '', s.nomeProprio || '');
}

/** Modifica che porta una scheda al tipo indicato, convertendo nominativo e cognome/nome. */
export function cambiaTipo(s: Anagrafica, tipo: TipoSoggetto): Partial<Anagrafica> {
  if (tipo === s.tipo)
    return {};
  if (tipo === 'Società')
    return { tipo, cognome: undefined, nomeProprio: undefined };
  return { tipo, ...cognomeNome(s) };
}

/** Campi da copiare in una scheda quando si sceglie una persona della rubrica (i dati mancanti restano quelli scritti). */
export function daRubrica(x: Persona, s: Anagrafica): Partial<Anagrafica> {
  const pf = x.tipo === 'Persona fisica';
  return {
    nome: x.nome, tipo: x.tipo,
    cognome: pf ? x.cognome || undefined : undefined,
    nomeProprio: pf ? x.nomeProprio || undefined : undefined,
    doc: x.doc || s.doc,
    residenza: x.residenza || s.residenza,
    ...(x.telefoni.length ? { tel: x.telefoni[0], altriTel: x.telefoni.length > 1 ? x.telefoni.slice(1) : undefined } : {}),
    ...(x.emails.length ? { email: x.emails[0], altreEmail: x.emails.length > 1 ? x.emails.slice(1) : undefined } : {}),
  };
}

/**
 * Scheda pronta da salvare: per le persone fisiche il nominativo diventa «Cognome Nome» e cognome e
 * nome vengono salvati (così le schede delle versioni precedenti passano ai nuovi campi alla prima
 * modifica); per le società restano solo nominativo e P. IVA. Recapiti senza vuoti né doppioni.
 */
export function pulisciAnagrafica<T extends Anagrafica>(s: T): T {
  const telefoni = unisciTelefoni([s.tel, ...(s.altriTel || [])]);
  const emails = unisciRecapiti([s.email, ...(s.altreEmail || [])]);
  const pf = s.tipo === 'Persona fisica';
  const cn = pf ? cognomeNome(s) : { cognome: '', nomeProprio: '' };
  return pulito({
    ...s,
    nome: pf ? nominativo({ tipo: s.tipo, nome: s.nome, cognome: cn.cognome, nomeProprio: cn.nomeProprio }) : s.nome.trim(),
    doc: s.doc.trim(), residenza: s.residenza.trim(),
    cognome: cn.cognome.trim() || undefined, nomeProprio: cn.nomeProprio.trim() || undefined,
    tel: telefoni[0] || '', email: emails[0] || '',
    altriTel: telefoni.length > 1 ? telefoni.slice(1) : undefined,
    altreEmail: emails.length > 1 ? emails.slice(1) : undefined,
  });
}

/** Toglie le chiavi undefined (così i campi vuoti non restano nell'archivio). */
function pulito<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

const stessa = (a: Fonte, b: Fonte) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Scrive i dati della persona in tutte le schede in cui compare. Le pratiche ricevono solo il nome
 * (non hanno altri campi), le visite nome e telefono.
 */
export function aggiornaPersona(d: AppData, fonti: Fonte[], x: DatiPersona): AppData {
  const ha = (f: Fonte) => fonti.some(g => stessa(f, g));
  const campi = campiSoggetto(x);
  const sogg = <T extends { id: string }>(s: T, k: 'proprietario' | 'inquilino' | 'contatto'): T => ha({ k, id: s.id }) ? pulito({ ...s, ...campi, note: x.note }) : s;
  return {
    ...d,
    loc: {
      ...d.loc,
      proprietari: d.loc.proprietari.map(s => sogg(s, 'proprietario')),
      inquilini: d.loc.inquilini.map(s => sogg(s, 'inquilino')),
    },
    contatti: (d.contatti || []).map(s => sogg(s, 'contatto')),
    cv: d.cv.map(c => {
      const parte = (p: { id: string; ruolo: string }) => ha({ k: 'cv', cvId: c.id, parteId: p.id, ruolo: p.ruolo });
      const visita = (v: { id: string }) => ha({ k: 'visita', cvId: c.id, visitaId: v.id });
      if (!c.parti.some(parte) && !c.visite.some(visita))
        return c;
      return {
        ...c,
        parti: c.parti.map(p => parte(p) ? pulito({ ...p, ...campi }) : p),
        visite: c.visite.map(v => visita(v) ? { ...v, cliente: campi.nome, tel: campi.tel || v.tel } : v),
      };
    }),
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
    else if (f.k === 'contatto')
      (p.categorie.length ? p.categorie : ['Altro']).forEach(c => r.add(c));
    else if (f.k === 'cv')
      r.add(f.ruolo === 'venditore' ? 'Venditore' : 'Acquirente');
    else if (f.k === 'visita')
      r.add('Cliente (visite)');
    else
      r.add(f.ruolo.charAt(0).toUpperCase() + f.ruolo.slice(1));
  }
  return [...r];
}

/**
 * Persone della rubrica che non hanno ancora una scheda del tipo indicato (es. un inquilino da
 * scegliere come proprietario): nei moduli si propongono per crearla già compilata.
 */
export function senzaScheda(persone: Persona[], k: 'proprietario' | 'inquilino'): Persona[] {
  return persone.filter(p => p.nome.trim() && !p.fonti.some(f => f.k === k));
}

// ---------- Schede da completare ----------

/** Dato mancante o da controllare in una scheda della rubrica. */
export type Mancanza = 'doc' | 'docErrato' | 'docCondiviso' | 'tel' | 'email' | 'residenza';
export const MANCANZE: Mancanza[] = ['doc', 'docErrato', 'docCondiviso', 'tel', 'email', 'residenza'];
/** Etichetta breve («manca …») per persone fisiche e società. */
export function etichettaMancanza(m: Mancanza, societa: boolean): string {
  switch (m) {
    case 'doc': return societa ? 'manca P. IVA' : 'manca codice fiscale';
    case 'docErrato': return societa ? 'P. IVA da controllare' : 'codice fiscale da controllare';
    case 'docCondiviso': return societa ? 'P. IVA usata per nomi diversi' : 'codice fiscale usato per nomi diversi';
    case 'tel': return 'manca telefono';
    case 'email': return 'manca email';
    case 'residenza': return societa ? 'manca sede' : 'manca residenza';
  }
}

const DISPARI = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
/** Vero se il codice fiscale di 16 caratteri ha il carattere di controllo corretto (omocodie comprese). */
export function codiceFiscaleValido(cf: string): boolean {
  const s = cf.toUpperCase();
  if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-EHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(s))
    return false;
  let somma = 0;
  for (let i = 0; i < 15; i++) {
    const c = s.charCodeAt(i);
    const v = c <= 57 ? c - 48 : c - 65; // cifre e lettere valgono uguale (0-9 = A-J)
    somma += i % 2 === 0 ? DISPARI[v] : v;
  }
  return String.fromCharCode(65 + (somma % 26)) === s[15];
}
/** Vero se la partita IVA di 11 cifre ha la cifra di controllo corretta. */
export function partitaIvaValida(pi: string): boolean {
  if (!/^\d{11}$/.test(pi))
    return false;
  let somma = 0;
  for (let i = 0; i < 10; i++) {
    let n = Number(pi[i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9)
        n -= 9;
    }
    somma += n;
  }
  return (10 - (somma % 10)) % 10 === Number(pi[10]);
}

/**
 * Dati mancanti o da controllare. Le persone che compaiono solo nelle pratiche dei pagamenti o tra
 * le visite non si controllano: lì si salvano soltanto nominativo (e telefono). Le società possono avere P. IVA o codice fiscale numerico.
 */
export function mancanze(p: Persona): Mancanza[] {
  if (!p.fonti.some(f => f.k !== 'pratica' && f.k !== 'visita'))
    return [];
  const out: Mancanza[] = [];
  const doc = chiaveDoc(p.doc) || p.doc.trim().toUpperCase().replace(/\s+/g, '');
  if (!doc)
    out.push('doc');
  else if (!(codiceFiscaleValido(doc) || partitaIvaValida(doc)))
    out.push('docErrato');
  if (p.nomi.length > 1)
    out.push('docCondiviso');
  if (!p.telefoni.some(t => t.trim()))
    out.push('tel');
  if (!p.emails.some(e => e.trim()))
    out.push('email');
  if (!p.residenza.trim())
    out.push('residenza');
  return out;
}
