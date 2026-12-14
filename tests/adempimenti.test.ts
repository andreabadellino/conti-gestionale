import { describe, expect, it } from 'vitest';
import {
  adempimentiIniziali, cessaContratto, fineContratto, impostaAdempimento, locCfgDefault, normalizza, normalizzaLoc, normalizzaLocCfg, nuovoAdempimento,
  quoteDopoSubentro, riattivaContratto, rinnovaContratto, variaParti,
} from '../src/locazioni';
import { registroCessione } from '../src/calcoli';
import type { Contratto, Locazioni } from '../src/types';
import { dataPlausibile } from '../src/logic';

const cfg = locCfgDefault();
const contratto = (x: Partial<Contratto> = {}): Contratto => normalizza.contratto({
  id: 'c1', rif: 'Rif. 1', immobileId: 'm1', inquilini: ['i1', 'i2'], tipo: 'Residenziale 4+4', canone: 600, deposito: 1200, cedolare: false,
  inizio: '2026-01-01', scadenza: '2029-12-31', codiceReg: '3T/1/2026', stato: 'attivo', praticaId: '', note: '', adempimenti: [], storico: [], ...x,
});
const archivio = (c: Contratto): Locazioni => ({
  ...normalizzaLoc({}),
  proprietari: [normalizza.soggetto({ id: 'p1', nome: 'Rossi Anna' }), normalizza.soggetto({ id: 'p2', nome: 'Rossi Luca' }), normalizza.soggetto({ id: 'p3', nome: 'Verdi Carla' }), normalizza.soggetto({ id: 'p4', nome: 'Verdi Paolo' })],
  inquilini: [normalizza.soggetto({ id: 'i1', nome: 'Bianchi Marco' }), normalizza.soggetto({ id: 'i2', nome: 'Neri Giulia' }), normalizza.soggetto({ id: 'i3', nome: 'Gialli Sara' })],
  immobili: [normalizza.immobile({ id: 'm1', indirizzo: 'Via Roma', civico: '1', comune: 'Bra', proprietari: [{ id: 'p1', quota: 50 }, { id: 'p2', quota: 50 }] })],
  contratti: [c],
});

describe('cessione del contratto', () => {
  it('imposta fissa o 2% del corrispettivo con il minimo', () => {
    expect(registroCessione().imposta).toBe(67);
    expect(registroCessione({ corrispettivo: 1000 }).imposta).toBe(67);
    expect(registroCessione({ corrispettivo: 10000 }).imposta).toBe(200);
  });
  it('cambia il conduttore, crea l\'adempimento con l\'imposta anche con la cedolare', () => {
    const loc = variaParti(archivio(contratto({ cedolare: true })), 'c1', { data: '2026-12-14', tipo: 'cessione', parte: 'conduttore', causa: null, uscenti: ['i1'], entranti: ['i3'], corrispettivo: null }, cfg, '2026-12-14');
    const c = loc.contratti[0];
    expect(c.inquilini).toEqual(['i3', 'i2']);
    const a = c.adempimenti.find(x => x.tipo === 'cessione')!;
    expect(a.scadenza).toBe('2027-01-13');
    expect(a.importo).toBe(67);
    expect(impostaAdempimento(c, a, loc.immobili[0])).toBe(67);
    expect(a.note).toContain('codice 1502');
    expect(c.variazioni?.[0]).toMatchObject({ tipo: 'cessione', uscenti: ['i1'], entranti: ['i3'] });
    expect(c.storico.at(-1)?.testo).toBe('Cessione del contratto (conduttore) dal 14/12/2026: da Bianchi Marco a Gialli Sara, senza corrispettivo');
  });
});

describe('subentro', () => {
  it('del conduttore: nessuna imposta, tipologia RLI', () => {
    const loc = variaParti(archivio(contratto()), 'c1', { data: '2026-12-01', tipo: 'subentro', parte: 'conduttore', causa: 'separazione', uscenti: ['i1'], entranti: ['i2'], corrispettivo: 500 }, cfg, '2026-12-14');
    const c = loc.contratti[0];
    expect(c.inquilini).toEqual(['i2']);
    const a = c.adempimenti.find(x => x.tipo === 'subentro')!;
    expect(a.scadenza).toBe('2026-12-31');
    expect(a.note).toContain('tipologia 6');
    expect(impostaAdempimento(c, a, loc.immobili[0])).toBeNull();
    expect(c.variazioni?.[0].corrispettivo).toBeNull();
    expect(c.adempimenti.some(x => x.tipo === 'cedolare')).toBe(false);
  });
  it('del locatore per vendita: quote ai nuovi proprietari e promemoria cedolare', () => {
    const loc = variaParti(archivio(contratto()), 'c1', { data: '2026-11-20', tipo: 'subentro', parte: 'locatore', causa: 'vendita', uscenti: ['p2'], entranti: ['p3', 'p4'], corrispettivo: null }, cfg, '2026-12-14');
    expect(loc.immobili[0].proprietari).toEqual([{ id: 'p1', quota: 50 }, { id: 'p3', quota: 25 }, { id: 'p4', quota: 25 }]);
    const c = loc.contratti[0];
    expect(c.inquilini).toEqual(['i1', 'i2']);
    expect(c.adempimenti.find(x => x.tipo === 'subentro')?.note).toContain('tipologia 2');
    expect(c.adempimenti.find(x => x.tipo === 'cedolare')?.scadenza).toBe('2026-12-21');
  });
  it('quote: divisione con resto e erede già proprietario', () => {
    expect(quoteDopoSubentro([{ id: 'a', quota: 100 }], ['a'], ['b', 'c', 'd'])).toEqual([{ id: 'b', quota: 33.33 }, { id: 'c', quota: 33.33 }, { id: 'd', quota: 33.34 }]);
    expect(quoteDopoSubentro([{ id: 'a', quota: 50 }, { id: 'b', quota: 50 }], ['a'], ['b'])).toEqual([{ id: 'b', quota: 100 }]);
  });
});

describe('risoluzione anticipata', () => {
  const base = () => {
    const c = contratto();
    return { ...c, adempimenti: adempimentiIniziali(c, cfg, '2026-01-01') };
  };
  it('crea la comunicazione RLI con 67 € e toglie i promemoria futuri', () => {
    const c = cessaContratto(base(), cfg, '2026-12-14', { data: '2026-12-10', anticipata: true });
    expect(c.stato).toBe('cessato');
    expect(fineContratto(c)).toBe('2026-12-10');
    const r = c.adempimenti.find(a => a.tipo === 'risoluzione')!;
    expect(r.scadenza).toBe('2027-01-11');
    expect(impostaAdempimento(c, r, null)).toBe(67);
    expect(c.adempimenti.some(a => ['imposta', 'disdetta', 'scadenza'].includes(a.tipo))).toBe(false);
    expect(c.adempimenti.find(a => a.tipo === 'registrazione')).toBeTruthy();
    expect(riattivaContratto(c, '2026-12-15')).toMatchObject({ stato: 'attivo', cessatoIl: undefined });
  });
  it('con la cedolare nessuna imposta; alla scadenza nessun RLI', () => {
    const c = cessaContratto({ ...base(), cedolare: true }, cfg, '2026-12-14', { data: '2026-12-10', anticipata: true });
    expect(c.adempimenti.find(a => a.tipo === 'risoluzione')?.importo).toBe(0);
    const s = cessaContratto(base(), cfg, '2030-01-02', { data: '2029-12-31', anticipata: false });
    expect(s.adempimenti.some(a => a.tipo === 'risoluzione')).toBe(false);
  });
});

describe('proroga', () => {
  it('imposta della prima annualità e annualità successiva senza doppione', () => {
    const c0 = contratto({ inizio: '2022-01-01', scadenza: '2025-12-31' });
    const r = rinnovaContratto(c0, cfg, '2025-12-20', { al: '2029-12-31', tipo: 'rinnovo' });
    const p = r.adempimenti.find(a => a.tipo === 'proroga')!;
    expect(p.importo).toBe(144);
    expect(p.note).toContain('codice 1504');
    expect(impostaAdempimento(r, p, null)).toBe(144);
    // l'annualità 2026 è pagata con la proroga: la prossima è quella del 2027
    expect(r.adempimenti.filter(a => a.tipo === 'imposta').map(a => a.scadenza)).toEqual(['2027-02-01']);
    // proroghe vecchie senza importo: calcolata dal rinnovo
    expect(impostaAdempimento(r, { ...p, importo: undefined }, null)).toBe(144);
    const ced = rinnovaContratto({ ...c0, cedolare: true }, cfg, '2025-12-20', { al: '2029-12-31', tipo: 'rinnovo' });
    expect(ced.adempimenti.find(a => a.tipo === 'proroga')?.importo).toBe(0);
  });
});

describe('tipi di adempimento', () => {
  it('nuovi tipi in coda e vecchia etichetta della proroga aggiornata', () => {
    const c = normalizzaLocCfg({ adempimenti: [{ key: 'proroga', label: 'Proroga / Rinnovo / Disdetta' }, { key: 'registrazione', label: 'Registrazione' }] });
    expect(c.adempimenti.find(a => a.key === 'proroga')?.label).toBe('Proroga o rinnovo (RLI)');
    expect(c.adempimenti.find(a => a.key === 'registrazione')?.label).toBe('Registrazione');
    expect(['cessione', 'subentro', 'risoluzione'].every(k => c.adempimenti.some(a => a.key === k))).toBe(true);
    expect(normalizza.contratto({ adempimenti: [{ ...nuovoAdempimento({ tipo: 'cessione' }), importo: 120 }] }).adempimenti[0].importo).toBe(120);
  });
});

describe('data di fine dei contratti cessati', () => {
  it('etichetta con la data scelta, la data in cui è stato segnato o la scadenza', async () => {
    const { etichettaCessato, statoContratto } = await import('../src/locazioni');
    const c = contratto();
    expect(statoContratto(cessaContratto(c, cfg, '2026-12-14', { data: '2026-12-10', anticipata: true }), '2026-12-14').label).toBe('Risolto il 10/12/2026');
    expect(etichettaCessato(cessaContratto(c, cfg, '2030-01-05', { data: '2029-12-31', anticipata: false }))).toBe('Cessato il 31/12/2029');
    expect(etichettaCessato({ ...c, stato: 'cessato', storico: [{ data: '2027-03-01', testo: 'Contratto segnato come cessato' }] })).toBe('Cessato il 01/03/2027');
    expect(etichettaCessato({ ...c, stato: 'cessato' })).toBe('Cessato il 31/12/2029');
  });
});

describe('date scritte a metà nel modulo del contratto', () => {
  it('un anno di 3 cifre (0202, mentre si scrive) non manda in errore gli adempimenti', () => {
    expect(() => adempimentiIniziali(contratto({ inizio: '0202-01-01', codiceReg: '' }), cfg, '2026-12-14')).not.toThrow();
  });
  it('dataPlausibile scarta gli anni incompleti o a 5 cifre', () => {
    expect(dataPlausibile('2026-12-31')).toBe(true);
    expect(dataPlausibile('0202-12-31')).toBe(false);
    expect(dataPlausibile('20291-12-31')).toBe(false);
    expect(dataPlausibile('')).toBe(false);
  });
});
