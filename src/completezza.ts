// Schede da completare: dati mancanti di immobili, contratti di locazione e compravendite.
// Ogni funzione restituisce brevi etichette («manca …»); elenco vuoto = scheda completa.
import type { Compravendita, Contratto, Immobile, Locazioni } from './types';
import { chiaveDoc, codiceFiscaleValido, partitaIvaValida } from './rubrica';

const vuoto = (s: string | null | undefined) => !s || !String(s).trim();

/** Dati catastali e dell'immobile mancanti (comuni a locazioni e compravendite). */
function datiImmobile(m: Pick<Immobile, 'indirizzo' | 'comune' | 'foglio' | 'particella' | 'categoria' | 'rc' | 'classe' | 'mq'>): string[] {
  const out: string[] = [];
  if (vuoto(m.indirizzo) || vuoto(m.comune))
    out.push('manca indirizzo');
  if (vuoto(m.foglio) || vuoto(m.particella))
    out.push('mancano foglio e particella');
  if (vuoto(m.categoria))
    out.push('manca categoria catastale');
  if (m.rc == null || m.rc <= 0)
    out.push('manca rendita');
  if (vuoto(m.classe))
    out.push('manca classe energetica');
  if (m.mq == null || m.mq <= 0)
    out.push('mancano i m²');
  return out;
}

export function mancanzeImmobile(m: Immobile): string[] {
  const out = datiImmobile(m);
  // per gli immobili solo in vendita i proprietari sono i venditori della trattativa
  if (!m.proprietari.length && (m.destinazione?.locazione ?? true))
    out.push('manca proprietario');
  return out;
}

/** Contratti: dati essenziali e registrazione (i cessati non si controllano). */
export function mancanzeContratto(c: Contratto, loc: Locazioni): string[] {
  if (c.stato !== 'attivo')
    return [];
  const out: string[] = [];
  if (!loc.immobili.some(m => m.id === c.immobileId))
    out.push('manca immobile');
  if (!c.inquilini.some(id => loc.inquilini.some(s => s.id === id)))
    out.push('manca inquilino');
  if (!(c.canone > 0))
    out.push('manca canone');
  if (vuoto(c.tipo))
    out.push('manca tipologia');
  if (vuoto(c.inizio) || vuoto(c.scadenza))
    out.push('mancano le date');
  if (vuoto(c.codiceReg) && vuoto(c.identificativo))
    out.push('mancano gli estremi di registrazione');
  if (c.deposito == null)
    out.push('manca deposito cauzionale');
  return out;
}

const docValido = (doc: string) => {
  const d = chiaveDoc(doc) || doc.trim().toUpperCase().replace(/\s+/g, '');
  return codiceFiscaleValido(d) || partitaIvaValida(d);
};

/** Compravendite in corso: immobile, prezzo, incarico e documenti delle parti. */
export function mancanzeCv(c: Compravendita): string[] {
  if (c.stato !== 'attiva')
    return [];
  const out = datiImmobile(c.immobile);
  if (c.prezzoRichiesto == null || c.prezzoRichiesto <= 0)
    out.push('manca prezzo richiesto');
  if (vuoto(c.incarico.scadenza))
    out.push('manca scadenza incarico');
  const venditori = c.parti.filter(p => p.ruolo === 'venditore' && p.nome.trim());
  if (!venditori.length)
    out.push('manca venditore');
  for (const p of c.parti.filter(x => x.nome.trim())) {
    if (vuoto(p.doc))
      out.push(`${p.nome.trim()}: manca CF`);
    else if (!docValido(p.doc))
      out.push(`${p.nome.trim()}: CF da controllare`);
  }
  return out;
}
