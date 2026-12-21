import { describe, expect, it } from 'vitest';
import { normalizza, normalizzaLoc } from '../src/locazioni';
import { normalizzaCv } from '../src/compravendite';
import { mancanzeContratto, mancanzeCv, mancanzeImmobile } from '../src/completezza';

describe('schede da completare: locazioni e compravendite', () => {
  it('immobile', () => {
    const completo = normalizza.immobile({ id: 'm1', indirizzo: 'Via Roma', civico: '1', comune: 'Bra', foglio: '12', particella: '345', sub: '6', categoria: 'A/2', rc: 512.3, classe: 'D', mq: 80, proprietari: [{ id: 'p1', quota: 100 }] });
    expect(mancanzeImmobile(completo)).toEqual([]);
    const vuoto = normalizza.immobile({ id: 'm2', indirizzo: 'Via Roma', comune: 'Bra' });
    expect(mancanzeImmobile(vuoto)).toEqual(['mancano foglio e particella', 'manca categoria catastale', 'manca rendita', 'manca classe energetica', 'mancano i m²', 'manca proprietario']);
  });
  it('contratto attivo: registrazione e dati essenziali; i cessati non si controllano', () => {
    const loc = { ...normalizzaLoc({}), immobili: [normalizza.immobile({ id: 'm1' })], inquilini: [normalizza.soggetto({ id: 'i1', nome: 'Verdi' })] };
    const base = { id: 'c1', immobileId: 'm1', inquilini: ['i1'], tipo: '4+4', canone: 600, deposito: 1200, inizio: '2026-01-01', scadenza: '2029-12-31', stato: 'attivo' };
    expect(mancanzeContratto(normalizza.contratto({ ...base, codiceReg: 'TSE26T' }), loc)).toEqual([]);
    expect(mancanzeContratto(normalizza.contratto({ ...base, identificativo: 'TSE26T002552000BB' }), loc)).toEqual([]);
    expect(mancanzeContratto(normalizza.contratto({ ...base, inquilini: [], canone: 0 }), loc)).toEqual(['manca inquilino', 'manca canone', 'mancano gli estremi di registrazione']);
    expect(mancanzeContratto(normalizza.contratto({ ...base, stato: 'cessato' }), loc)).toEqual([]);
  });
  it('compravendita in corso: immobile, prezzo, incarico e CF delle parti', () => {
    const c = normalizzaCv({
      id: 'v1', stato: 'attiva', prezzoRichiesto: 200000, incarico: { scadenza: '2027-06-30', esclusiva: true },
      immobile: { indirizzo: 'Via Garibaldi', comune: 'Bra', foglio: '1', particella: '2', categoria: 'A/3', rc: 400, classe: 'E', mq: 90 },
      parti: [
        { id: 'x1', ruolo: 'venditore', nome: 'Rossi Mario', doc: 'RSSMRA80A01H501U' },
        { id: 'x2', ruolo: 'acquirente', nome: 'Neri Paolo', doc: '' },
        { id: 'x3', ruolo: 'acquirente', nome: 'Neri Anna', doc: 'NRINNA80A41H501X' },
      ],
    });
    expect(mancanzeCv(c)).toEqual(['Neri Paolo: manca CF', 'Neri Anna: CF da controllare']);
    expect(mancanzeCv({ ...c, stato: 'conclusa' })).toEqual([]);
    expect(mancanzeCv({ ...c, prezzoRichiesto: null, incarico: { scadenza: '', esclusiva: false }, parti: [] })).toEqual(['manca prezzo richiesto', 'manca scadenza incarico', 'manca venditore']);
  });
});
