import { describe, expect, it } from 'vitest';
import { normalizzaDati } from '../src/api';
import { normalizza, normalizzaLoc } from '../src/locazioni';
import { cvCfgDefault, normalizzaCv, nuovaCompravendita } from '../src/compravendite';
import { allineaDestinazioni, allineaImmobili, bloccoDestinazione, collegaImmobiliCv, destinazioneDi, immobiliCandidati, inVendita, salvaCvConImmobile, sincronizzaImmobiliCv, venditoriDa } from '../src/cvImmobili';
import { mancanzeImmobile } from '../src/completezza';
import { aggiornaPersona, mancanze, rubrica, ruoliPersona } from '../src/rubrica';
import type { AppData, Compravendita } from '../src/types';

const OGGI = '2026-12-17';
const cvVecchia = (id: string, immobile: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ id, rif: `CV ${id}`, fase: 'incarico', parti: [{ id: 'v' + id, ruolo: 'venditore', nome: 'Gallo Renata' }], immobile, ...extra });

const archivio = (cv: unknown[] = []): AppData => normalizzaDati({
  loc: {
    ...normalizzaLoc({}),
    proprietari: [normalizza.soggetto({ id: 'p1', nome: 'Rossi Mario', doc: 'RSSMRA80A01B111X', tel: '333 1111111' }), normalizza.soggetto({ id: 'p2', nome: 'Rossi Anna' })],
    immobili: [
      normalizza.immobile({ id: 'm1', indirizzo: 'Via Roma', civico: '3', comune: 'Bra', sub: '4', foglio: '12', particella: '200', proprietari: [{ id: 'p1', quota: 50 }, { id: 'p2', quota: 50 }] }),
      normalizza.immobile({ id: 'm2', indirizzo: 'Corso Garibaldi', civico: '7', comune: 'Bra', sub: '1' }),
      normalizza.immobile({ id: 'm3', indirizzo: 'Corso Garibaldi', civico: '7', comune: 'Bra', sub: '2' }),
    ],
  },
  cv: cv as AppData['cv'],
});

describe('trattative delle versioni precedenti', () => {
  it('non hanno immobileId finché non si collegano; le nuove sì', () => {
    expect(normalizzaCv(cvVecchia('1', { indirizzo: 'Via Roma' })).immobileId).toBeUndefined();
    expect(nuovaCompravendita(cvCfgDefault(), [], OGGI).immobileId).toBe('');
  });

  it('si collegano allo stesso immobile, si creano quelli mancanti, i dubbi restano scollegati', () => {
    const d = archivio([
      cvVecchia('1', { indirizzo: 'via Roma', civico: '3', comune: 'Bra', classe: 'D' }),
      cvVecchia('2', { indirizzo: 'C.so Garibaldi', civico: '7', comune: 'Bra' }),
      cvVecchia('3', { indirizzo: 'Via Cuneo', civico: '33', comune: 'Alba', mq: 150 }),
      cvVecchia('4', { indirizzo: 'Via Cuneo', civico: '33', comune: 'Alba' }),
      cvVecchia('5', { indirizzo: '' }),
    ]);
    const r = collegaImmobiliCv(d, OGGI);
    expect(r).toMatchObject({ collegate: 2, create: 1, dubbie: 1 });
    const [c1, c2, c3, c4, c5] = r.data.cv;
    expect(c1.immobileId).toBe('m1');
    // i dati mancanti nell'archivio vengono dalla trattativa, poi la trattativa riprende quelli dell'archivio
    expect(r.data.loc.immobili.find(m => m.id === 'm1')?.classe).toBe('D');
    expect(c1.immobile).toMatchObject({ indirizzo: 'Via Roma', sub: '4', classe: 'D' });
    expect(c1.storico.at(-1)?.testo).toMatch(/archivio Immobili/);
    expect(c2.immobileId).toBe(''); // due subalterni allo stesso civico
    expect(c3.immobileId).toBeTruthy();
    expect(c4.immobileId).toBe(c3.immobileId); // stesso indirizzo: lo stesso immobile appena creato
    expect(r.data.loc.immobili).toHaveLength(4);
    expect(c5.immobileId).toBe('');
    // già fatto: la seconda volta non cambia nulla
    expect(collegaImmobiliCv(r.data, OGGI).data).toBe(r.data);
  });

  it('a parità di dati catastali vale il catasto anche se l\'indirizzo è scritto diverso', () => {
    const d = archivio();
    expect(immobiliCandidati(d.loc.immobili, { ...cvVecchia('x', {}).immobile, indirizzo: 'V. Roma', civico: '3/A', comune: 'Bra', foglio: '12', particella: '200', sub: '4' } as never).map(m => m.id)).toEqual(['m1']);
  });
});

describe('trattativa e archivio Immobili', () => {
  const base = (): { d: AppData; c: Compravendita } => {
    const d = archivio();
    return { d, c: nuovaCompravendita(d.cvCfg, d.cv, OGGI) };
  };

  it('salvando senza immobile collegato ne aggiunge uno all\'archivio', () => {
    const { d, c } = base();
    const x = salvaCvConImmobile(d, { ...c, immobile: { ...c.immobile, indirizzo: 'Via Nuova', civico: '1', comune: 'Pollenzo' } });
    expect(x.loc.immobili).toHaveLength(4);
    const m = x.loc.immobili[3];
    expect(m).toMatchObject({ indirizzo: 'Via Nuova', comune: 'Pollenzo', proprietari: [] });
    expect(x.cv[0].immobileId).toBe(m.id);
    expect(inVendita(x, m.id)).toBe(true);
  });

  it('le modifiche dal modulo della trattativa valgono per la scheda immobile, e viceversa', () => {
    const { d, c } = base();
    let x = salvaCvConImmobile(d, { ...c, immobileId: 'm1', immobile: { ...x0(d), classe: 'B' } });
    expect(x.loc.immobili.find(m => m.id === 'm1')?.classe).toBe('B');
    x = sincronizzaImmobiliCv({ ...x, loc: { ...x.loc, immobili: x.loc.immobili.map(m => (m.id === 'm1' ? { ...m, mq: 88 } : m)) } });
    expect(x.cv[0].immobile.mq).toBe(88);
    // immobile eliminato dall'archivio: la trattativa tiene i dati e si scollega
    x = sincronizzaImmobiliCv({ ...x, loc: { ...x.loc, immobili: x.loc.immobili.filter(m => m.id !== 'm1') } });
    expect(x.cv[0]).toMatchObject({ immobileId: '', immobile: { mq: 88, classe: 'B' } });
  });

  it('i proprietari dell\'immobile diventano i venditori, con le quote', () => {
    const d = archivio();
    const v = venditoriDa(d, d.loc.immobili[0]);
    expect(v.map(p => [p.nome, p.ruolo, p.quota, p.doc])).toEqual([['Rossi Mario', 'venditore', 50, 'RSSMRA80A01B111X'], ['Rossi Anna', 'venditore', 50, '']]);
  });
});

describe('visite nella rubrica', () => {
  it('chi ha visitato compare in rubrica, senza schede da completare, e si aggiorna da lì', () => {
    const d = archivio();
    const c = { ...nuovaCompravendita(d.cvCfg, [], OGGI), visite: [{ id: 'vi1', data: OGGI, cliente: 'Ferrero Davide', tel: '340 1234567', esito: 'interessato' as const, note: '' }] };
    const x = { ...d, cv: [c] };
    const p = rubrica(x).find(q => q.nome === 'Ferrero Davide')!;
    expect(ruoliPersona(p)).toEqual(['Cliente (visite)']);
    expect(p.tel).toBe('340 1234567');
    expect(mancanze(p)).toEqual([]);
    const y = aggiornaPersona(x, p.fonti, { tipo: 'Persona fisica', nome: 'Ferrero Davide', cognome: 'Ferrero', nomeProprio: 'Davide', doc: '', telefoni: ['347 7654321'], emails: [''], residenza: '', note: '' });
    expect(y.cv[0].visite[0]).toMatchObject({ cliente: 'Ferrero Davide', tel: '347 7654321' });
  });
});

describe('destinazione degli immobili', () => {
  it('si ricava da contratti e trattative per gli immobili già in archivio', () => {
    const d0 = archivio([cvVecchia('1', { indirizzo: 'Via Roma', civico: '3', comune: 'Bra' })]);
    const d = allineaImmobili(collegaImmobiliCv(d0, OGGI).data);
    expect(destinazioneDi(d.loc.immobili.find(m => m.id === 'm1')!)).toEqual({ locazione: false, vendita: true });
    expect(destinazioneDi(d.loc.immobili.find(m => m.id === 'm2')!)).toEqual({ locazione: true, vendita: false });
    // un immobile solo in vendita senza proprietari non è «da completare»
    expect(mancanzeImmobile({ ...d.loc.immobili.find(m => m.id === 'm1')!, proprietari: [] })).not.toContain('manca proprietario');
    expect(allineaDestinazioni(d)).toBe(d);
  });

  it('un contratto attivo aggiunge «Locazione», una trattativa in corso «Vendita», e non si possono togliere', () => {
    const d0 = archivio();
    const conDest = { ...d0, loc: { ...d0.loc, immobili: d0.loc.immobili.map(m => ({ ...m, destinazione: { locazione: false, vendita: false } })) } };
    const c = { ...nuovaCompravendita(conDest.cvCfg, [], OGGI), immobileId: 'm2' };
    const contratto = normalizza.contratto({ id: 'k1', immobileId: 'm3', inquilini: ['i1'], inizio: '2026-01-01', scadenza: '2030-01-01', stato: 'attivo' });
    const d = allineaDestinazioni({ ...conDest, cv: [c], loc: { ...conDest.loc, contratti: [contratto] } });
    expect(d.loc.immobili.find(m => m.id === 'm2')!.destinazione).toEqual({ locazione: false, vendita: true });
    expect(d.loc.immobili.find(m => m.id === 'm3')!.destinazione).toEqual({ locazione: true, vendita: false });
    expect(d.loc.immobili.find(m => m.id === 'm1')!.destinazione).toEqual({ locazione: false, vendita: false });
    expect(bloccoDestinazione(d, { id: 'm2' }, 'vendita')).toMatch(/trattativa/);
    expect(bloccoDestinazione(d, { id: 'm3' }, 'locazione')).toMatch(/contratto/);
    expect(bloccoDestinazione(d, { id: 'm1' }, 'locazione')).toBe('');
  });
});

function x0(d: AppData) {
  const m = d.loc.immobili[0];
  return { indirizzo: m.indirizzo, civico: m.civico, comune: m.comune, tipologia: m.tipologia, piano: m.piano, mq: m.mq, vani: m.vani, classe: m.classe, categoria: m.categoria, rc: m.rc, foglio: m.foglio, particella: m.particella, sub: m.sub };
}
