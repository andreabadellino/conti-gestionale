// Ruoli di una persona della rubrica: Proprietario, Inquilino e Altro (con sottocategorie).
// Proprietari e inquilini restano le anagrafiche delle locazioni; «Altro» sono i contatti della rubrica.
import { normalizza } from './locazioni';
import { uid } from './logic';
import { campiSoggetto } from './rubrica';
import type { DatiPersona, Persona } from './rubrica';
import type { AppData, Contatto, RubricaCfg, Soggetto } from './types';

export const CATEGORIE_DEFAULT = ['Tecnico', 'Notaio', 'Fornitore', 'Potenziale acquirente'];
export const rubricaCfgDefault = (): RubricaCfg => ({ categorie: [...CATEGORIE_DEFAULT] });

const testi = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(x => (typeof x === 'string' ? x.trim() : '')).filter(Boolean))] : []);

export function normalizzaRubricaCfg(x: unknown): RubricaCfg {
  const g = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return { categorie: Array.isArray(g.categorie) ? testi(g.categorie) : [...CATEGORIE_DEFAULT] };
}
export function normalizzaContatto(x: unknown): Contatto {
  const g = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  return { ...normalizza.soggetto(g), categorie: testi(g.categorie) };
}
export const normalizzaContattiRubrica = (x: unknown): Contatto[] => (Array.isArray(x) ? x.map(normalizzaContatto) : []);

export type Ruolo = 'proprietario' | 'inquilino' | 'altro';
export const RUOLI: [Ruolo, string][] = [['proprietario', 'Proprietario'], ['inquilino', 'Inquilino'], ['altro', 'Altro']];

/** Ruoli attivi di una persona (una scheda proprietario, inquilino o contatto). */
export function ruoliDi(p: Pick<Persona, 'fonti'>): Set<Ruolo> {
  const r = new Set<Ruolo>();
  for (const f of p.fonti) {
    if (f.k === 'proprietario')
      r.add('proprietario');
    else if (f.k === 'inquilino')
      r.add('inquilino');
    else if (f.k === 'contatto')
      r.add('altro');
  }
  return r;
}

/** Scheda nuova con i dati della persona. */
function scheda(x: DatiPersona): Soggetto {
  return normalizza.soggetto({ ...campiSoggetto(x), note: x.note, id: uid() });
}

const ids = (p: Pick<Persona, 'fonti'>, k: 'proprietario' | 'inquilino' | 'contatto') =>
  new Set(p.fonti.flatMap(f => (f.k === k ? [f.id] : [])));

/**
 * Attiva o toglie un ruolo. Togliere Proprietario o Inquilino è possibile solo se la scheda non è
 * intestataria di immobili o contratti (altrimenti si restituisce il motivo).
 */
export function impostaRuolo(d: AppData, p: Pick<Persona, 'fonti'>, dati: DatiPersona, ruolo: Ruolo, attivo: boolean, categorie: string[] = []): AppData | string {
  if (ruolo === 'altro') {
    if (attivo)
      return ruoliDi(p).has('altro') ? d : { ...d, contatti: [...d.contatti, { ...scheda(dati), categorie }] };
    const mie = ids(p, 'contatto');
    return { ...d, contatti: d.contatti.filter(c => !mie.has(c.id)) };
  }
  const prop = ruolo === 'proprietario';
  const chiave = prop ? 'proprietari' : 'inquilini';
  if (attivo)
    return ruoliDi(p).has(ruolo) ? d : { ...d, loc: { ...d.loc, [chiave]: [...d.loc[chiave], scheda(dati)] } };
  const mie = ids(p, ruolo);
  if (prop) {
    const immobili = d.loc.immobili.filter(m => m.proprietari.some(q => mie.has(q.id)));
    if (immobili.length)
      return `Non si può togliere: risulta ancora proprietario di ${elenco(immobili.map(m => [m.indirizzo, m.civico].filter(Boolean).join(' ') + (m.comune ? `, ${m.comune}` : '')))}. Cambiare prima il proprietario ${immobili.length === 1 ? "nell'immobile" : 'negli immobili'} (sono elencati più sotto in questa scheda).`;
  }
  else {
    // nome della scheda nel contratto, se diverso (stesso codice fiscale usato per persone diverse)
    const nomeP = (dati.nome || '').trim().toLowerCase();
    const comeNome = (inq: string[]) => {
      const n = inq.filter(t => mie.has(t)).map(t => d.loc.inquilini.find(x => x.id === t)?.nome || '').filter(x => x && x.trim().toLowerCase() !== nomeP);
      return n.length ? ` come ${n.join(', ')}` : '';
    };
    const contratti = d.loc.contratti.filter(c => c.inquilini.some(t => mie.has(t)));
    if (contratti.length)
      return `Non si può togliere: risulta ancora inquilino ${contratti.length === 1 ? 'nel contratto' : 'nei contratti'} ${elenco(contratti.map(c => `${c.rif}${c.stato === 'cessato' ? ' (cessato)' : ''}${comeNome(c.inquilini)}`))}. Anche i contratti cessati conservano l'inquilino: cambiarlo prima nel contratto (sono elencati più sotto in questa scheda).`;
  }
  return { ...d, loc: { ...d.loc, [chiave]: d.loc[chiave].filter(s => !mie.has(s.id)) } };
}

const elenco = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}` : xs[0] || '');

/** Sottocategorie dei contatti «Altro» della persona. */
export function impostaCategorie(d: AppData, p: Pick<Persona, 'fonti'>, categorie: string[]): AppData {
  const mie = ids(p, 'contatto');
  return { ...d, contatti: d.contatti.map(c => (mie.has(c.id) ? { ...c, categorie } : c)) };
}

/** Nuova persona inserita dalla rubrica con i ruoli scelti (almeno uno). */
export function nuovaPersona(d: AppData, dati: DatiPersona, ruoli: Set<Ruolo>, categorie: string[]): AppData {
  let out = d;
  for (const r of ruoli) {
    const x = impostaRuolo(out, { fonti: [] }, dati, r, true, categorie);
    if (typeof x !== 'string')
      out = x;
  }
  return out;
}
