// Ricerca globale (Ctrl+K): un unico indice su pratiche, compravendite, contratti, immobili,
// persone, progetti e attività.
import type { AppData } from './types';
import { etichettaCv } from './compravendite';
import { etichettaImmobile, inquiliniDi, proprietariDi } from './locazioni';
import { rubrica, ruoliPersona } from './rubrica';
import { fmtD } from './logic';

export type TipoRisultato = 'persona' | 'pratica' | 'cv' | 'contratto' | 'immobile' | 'progetto' | 'attivita';

export interface Risultato {
  tipo: TipoRisultato;
  /** Id della scheda (per le persone: la chiave della rubrica). */
  id: string;
  titolo: string;
  sotto: string;
  punteggio: number;
}

export const GRUPPI_RICERCA: { tipo: TipoRisultato; label: string }[] = [
  { tipo: 'persona', label: 'Persone' },
  { tipo: 'cv', label: 'Compravendite' },
  { tipo: 'contratto', label: 'Contratti di locazione' },
  { tipo: 'immobile', label: 'Immobili' },
  { tipo: 'pratica', label: 'Pratiche' },
  { tipo: 'progetto', label: 'Progetti' },
  { tipo: 'attivita', label: 'Attività' },
];

const semplifica = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Punteggio di una voce: 0 se manca anche una sola parola cercata; più alto se le parole
 * compaiono nel titolo, e ancora di più se il titolo (o una sua parola) inizia con la ricerca.
 */
export function punteggio(parole: string[], titolo: string, altro: string): number {
  const t = semplifica(titolo);
  const a = semplifica(altro);
  let p = 0;
  for (const w of parole) {
    if (t.includes(w))
      p += (t.startsWith(w) || t.includes(' ' + w)) ? 3 : 2;
    else if (a.includes(w))
      p += 1;
    else
      return 0;
  }
  return p;
}

/** Cerca in tutto l'archivio; massimo `perGruppo` risultati per tipo, i migliori per primi. */
export function cercaTutto(d: AppData, q: string, perGruppo = 5): Risultato[] {
  const parole = semplifica(q).split(/\s+/).filter(Boolean);
  if (!parole.length)
    return [];
  const out: Risultato[] = [];
  const prova = (tipo: TipoRisultato, id: string, titolo: string, sotto: string, ...altro: (string | null | undefined)[]) => {
    const s = punteggio(parole, titolo, [sotto, ...altro].filter(Boolean).join(' '));
    if (s)
      out.push({ tipo, id, titolo, sotto, punteggio: s });
  };
  const L = d.loc;
  for (const p of rubrica(d))
    prova('persona', p.chiave, p.nome, [ruoliPersona(p).join(', '), p.tel].filter(Boolean).join(' · '), p.doc, ...p.telefoni, ...p.emails, p.residenza, ...p.categorie);
  for (const c of d.cv)
    prova('cv', c.id, `${c.rif} · ${etichettaCv(c)}`, c.parti.map(x => x.nome).filter(Boolean).join(', ') || 'Parti da indicare', c.agente, c.rogito.notaio, c.immobile.tipologia);
  for (const c of L.contratti) {
    const m = L.immobili.find(x => x.id === c.immobileId);
    prova('contratto', c.id, `${c.rif} · ${etichettaImmobile(m)}`,
      `${inquiliniDi(L, c).map(s => s.nome).join(', ') || 'Senza inquilino'}${c.stato === 'cessato' ? ' · cessato' : ''}`,
      proprietariDi(L, m).map(x => x.s.nome).join(' '), m?.nome, c.codiceReg, c.identificativo, c.tipo);
  }
  for (const m of L.immobili)
    prova('immobile', m.id, [etichettaImmobile(m), m.nome].filter(Boolean).join(' · '), [proprietariDi(L, m).map(x => x.s.nome).join(', '), m.tipologia].filter(Boolean).join(' · '), m.categoria, m.foglio && `foglio ${m.foglio}`, m.particella, ...m.pertinenze.map(p => `${p.descrizione} sub ${p.sub}`), d.contatti.find(c => c.id === m.amministratoreId)?.nome, ...m.utenze.map(u => `${u.codice} ${u.fornitore}`));
  for (const p of d.pratiche)
    prova('pratica', p.id, `${p.rif} · ${p.immobile}`, `${p.tipo} · ${p.parti.map(x => x.nome).filter(Boolean).join(', ')}`, p.agente);
  for (const p of d.progetti)
    prova('progetto', p.id, `${p.indirizzo}${p.comune ? ', ' + p.comune : ''}`, [p.ref, p.tipo].filter(Boolean).join(' · '));
  for (const a of d.attivita) {
    prova('attivita', a.id, a.title, `${a.status === 'done' ? 'Completata' : a.date ? fmtD(a.date) : 'Senza data'}`, a.notes, ...a.subs.map(s => s.text));
    // le attività completate vengono dopo quelle aperte
    const r = out[out.length - 1];
    if (a.status === 'done' && r?.tipo === 'attivita' && r.id === a.id)
      r.punteggio -= 0.5;
  }
  const res: Risultato[] = [];
  for (const g of GRUPPI_RICERCA) {
    const xs = out.filter(r => r.tipo === g.tipo).sort((a, b) => b.punteggio - a.punteggio || a.titolo.localeCompare(b.titolo, 'it'));
    res.push(...xs.slice(0, perGruppo));
  }
  return res;
}
