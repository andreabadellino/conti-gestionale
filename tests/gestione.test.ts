import { describe, expect, it } from 'vitest';
import { adempimentiIniziali, allineaLocazioni, applicaIstat, canoneAl, locCfgDefault, normalizza, normalizzaLoc, regolaContratto, rinnovaContratto, terminiDisdetta } from '../src/locazioni';
import {
  accontiSpeseAnno, annullaIncasso, compensoMese, conguagliSpese, daVersare, importoRestituzione, interessiDeposito, meseSucc, morosita, nuovaGestione,
  pianoCanoni, registraIncasso, registraRestituzione, registraSollecito, rendiconto, salvaConguaglio, segnaInteressi, segnaVersati, testoSollecito,
} from '../src/incassi';
import type { Contratto, Locazioni } from '../src/types';

const TODAY = '2026-12-11';
const cfg = locCfgDefault();
const contratto = (x: Partial<Contratto> = {}): Contratto => normalizza.contratto({
  id: 'c1', rif: 'Rif. 1', immobileId: 'm1', inquilini: ['i1'], tipo: 'Residenziale 4+4', canone: 600, deposito: 1200, cedolare: false,
  inizio: '2026-01-01', scadenza: '2029-12-31', codiceReg: '3T/1/2026', stato: 'attivo', praticaId: '', note: '', adempimenti: [], storico: [], ...x,
});
const archivio = (c: Contratto): Locazioni => ({
  ...normalizzaLoc({}),
  proprietari: [normalizza.soggetto({ id: 'p1', nome: 'Rossi Anna' }), normalizza.soggetto({ id: 'p2', nome: 'Rossi Luca' })],
  inquilini: [normalizza.soggetto({ id: 'i1', nome: 'Bianchi Marco' })],
  immobili: [normalizza.immobile({ id: 'm1', indirizzo: 'Via Roma', civico: '1', comune: 'Bra', proprietari: [{ id: 'p1', quota: 50 }, { id: 'p2', quota: 50 }] })],
  contratti: [c],
});

describe('disdetta, rinnovi, allineamento', () => {
  it('regole per tipo di contratto', () => {
    expect(regolaContratto(cfg, 'Residenziale 4+4')?.mesi).toBe(6);
    expect(regolaContratto(cfg, 'Abitativo 4 + 4 arredato')?.rinnovoAnni).toBe(4);
    expect(regolaContratto(cfg, 'Commerciale 6+6')?.mesi).toBe(12);
    expect(regolaContratto(cfg, 'Uso diverso (negozio)')?.mesi).toBe(12);
    expect(regolaContratto(cfg, 'Canone concordato 3+2')?.rinnovoAnni).toBe(2);
    expect(regolaContratto(cfg, 'Altro')).toBeNull();
  });
  it('termine della disdetta e promemoria nei nuovi contratti', () => {
    const c = contratto();
    expect(terminiDisdetta(c, cfg)).toMatchObject({ termine: '2029-06-30', prima: true });
    expect(terminiDisdetta({ ...c, tipo: 'Commerciale 6+6' }, cfg)?.termine).toBe('2028-12-31');
    const ad = adempimentiIniziali(c, cfg, '2026-01-01');
    expect(ad.map(a => a.tipo)).toEqual(['registrazione', 'imposta', 'disdetta', 'scadenza']);
    expect(ad[2].note).toContain('art. 3 L. 431/1998');
  });
  it('rinnovo: nuova scadenza, comunicazione all\'Agenzia e nuovi promemoria', () => {
    const c = { ...contratto(), adempimenti: adempimentiIniziali(contratto(), cfg, '2026-01-01') };
    const r = rinnovaContratto(c, cfg, '2030-01-05', { al: '2033-12-31', tipo: 'rinnovo' });
    expect(r.scadenza).toBe('2033-12-31');
    expect(r.rinnovi).toEqual([{ data: '2030-01-05', dal: '2030-01-01', al: '2033-12-31', tipo: 'rinnovo' }]);
    expect(r.adempimenti.filter(a => a.tipo === 'scadenza' && a.stato !== 'completato').map(a => a.scadenza)).toEqual(['2033-12-31']);
    const disdetta = r.adempimenti.find(a => a.tipo === 'disdetta' && a.stato !== 'completato')!;
    expect(disdetta.scadenza).toBe('2033-06-30');
    expect(disdetta.note).not.toContain('prima scadenza');
    expect(r.adempimenti.find(a => a.tipo === 'proroga')?.scadenza).toBe('2030-01-30');
    expect(r.storico.at(-1)?.testo).toBe('Rinnovo dal 01/01/2030 al 31/12/2033 (4 anni)');
  });
  it('allineamento dei dati precedenti alla 2.10', () => {
    const c = contratto({ adempimenti: [{ id: 'a', tipo: 'imposta', etichetta: '', scadenza: '2027-01-01', stato: 'da_fare', completatoIl: null, note: '' }] });
    const { loc, modifiche } = allineaLocazioni(archivio(c), cfg, TODAY);
    expect(modifiche).toBe(2);
    expect(loc.contratti[0].adempimenti.map(a => [a.tipo, a.scadenza])).toEqual([['imposta', '2027-02-01'], ['disdetta', '2029-06-30']]);
    expect(allineaLocazioni(loc, cfg, TODAY).modifiche).toBe(0);
  });
  it('storico dei canoni con l\'ISTAT', () => {
    const c = applicaIstat(contratto(), { c: contratto(), ann: '2027-01-01', mese: '2026-12', variazione: 2, pct: 75, nuovo: null }, cfg, '2027-01-02');
    expect(c.canone).toBe(609);
    expect([canoneAl(c, '2026-06'), canoneAl(c, '2027-01')]).toEqual([600, 609]);
  });
});

describe('incassi dei canoni', () => {
  const gestito = (x: Partial<Contratto> = {}) => contratto({ gestione: nuovaGestione(cfg, '2026-09-01', { accontoSpese: 50 }), ...x });
  it('piano mensile, pagamenti e morosità', () => {
    let c = gestito();
    expect(pianoCanoni(c, TODAY).map(r => [r.mese, r.dovuto, r.stato])).toEqual([
      ['2026-09', 650, 'scaduta'], ['2026-10', 650, 'scaduta'], ['2026-11', 650, 'scaduta'], ['2026-12', 650, 'scaduta'],
    ]);
    c = registraIncasso(c, { mese: '2026-09', importo: 650, data: '2026-09-04', modalita: 'Bonifico' });
    c = registraIncasso(c, { mese: '2026-10', importo: 300, data: '2026-10-05', modalita: 'Bonifico' });
    const p = pianoCanoni(c, '2026-12-03');
    expect(p.map(r => r.stato)).toEqual(['pagata', 'parziale', 'scaduta', 'da_pagare']);
    const m = morosita(archivio(c), '2026-12-03');
    expect(m[0]).toMatchObject({ totale: 1000 });
    expect(m[0].rate.map(r => r.mese)).toEqual(['2026-10', '2026-11']);
    expect(testoSollecito(archivio(c), m[0], '2026-12-03')).toContain('per un totale di € 1.000,00');
    const s = registraSollecito(c, ['2026-10', '2026-11'], '2026-12-03');
    expect(morosita(archivio(s), '2026-12-03')[0].ultimoSollecito).toBe('2026-12-03');
    const id = c.incassi![1].id;
    expect(pianoCanoni(annullaIncasso(c, id, TODAY), TODAY)[1].pagato).toBe(0);
    expect(meseSucc('2026-12')).toBe('2027-01');
  });
  it('compenso, rendiconto e versamenti al proprietario', () => {
    let c = gestito();
    c = registraIncasso(c, { mese: '2026-09', importo: 650, data: '2026-09-04', modalita: 'Bonifico' });
    const r = pianoCanoni(c, TODAY)[0];
    expect(compensoMese(c, r)).toBe(48); // 8% del canone (600), non delle spese
    expect(compensoMese({ ...c, gestione: { ...c.gestione!, compensoTipo: 'fisso', compenso: 40 } }, r)).toBe(40);
    const rend = rendiconto(archivio(c), 'p1', '2026-09', '2026-12', TODAY);
    expect([rend.incassato, rend.compenso, rend.netto, rend.daVersare]).toEqual([325, 24, 301, 301]);
    const dv = daVersare(archivio(c), TODAY);
    expect(dv[0]).toMatchObject({ compenso: 48, netto: 602 });
    const v = segnaVersati(c, [c.incassi![0].id], '2026-09-10');
    expect(rendiconto(archivio(v), 'p1', '2026-09', '2026-12', TODAY).daVersare).toBe(0);
    expect(daVersare(archivio(v), TODAY)).toEqual([]);
    // incassa il proprietario: nessun importo da versare
    const p = { ...c, gestione: { ...c.gestione!, incassa: 'proprietario' as const } };
    expect(rendiconto(archivio(p), 'p1', '2026-09', '2026-12', TODAY)).toMatchObject({ compenso: 24, netto: 0, daVersare: 0 });
  });
  it('conguaglio delle spese', () => {
    let c = gestito();
    for (const m of ['2026-09', '2026-10', '2026-11', '2026-12'])
      c = registraIncasso(c, { mese: m, importo: 650, data: `${m}-03`, modalita: '' });
    expect(accontiSpeseAnno(c, 2026, TODAY)).toBe(200);
    c = salvaConguaglio(c, 2026, { consuntivo: 260 });
    expect(conguagliSpese(c, TODAY)[0]).toMatchObject({ anno: 2026, acconti: 200, consuntivo: 260, differenza: 60, regolatoIl: null });
  });
});

describe('deposito cauzionale', () => {
  it('interessi per anno e restituzione', () => {
    const c = contratto({ inizio: '2025-07-01' });
    const anni = interessiDeposito(c, TODAY);
    expect(anni.map(a => a.anno)).toEqual([2025, 2026]);
    // 1.200 € al 2% per 183 giorni nel 2025 (dal giorno successivo all'inizio)
    expect(anni[0].importo).toBe(Math.round(1200 * 2 * 183 / 36500 * 100) / 100);
    const c2 = segnaInteressi(c, 2025, anni[0].importo, '2026-01-10');
    expect(interessiDeposito(c2, TODAY)[0].corrisposti?.data).toBe('2026-01-10');
    const r = importoRestituzione(c2, [{ importo: 150 }], '2026-12-31');
    expect(r.importo).toBe(Math.round((1200 + interessiDeposito(c2, '2026-12-31')[1].importo - 150) * 100) / 100);
    const c3 = registraRestituzione(c2, '2026-12-31', [{ nome: 'Pulizie', importo: 150 }]);
    expect(c3.depositoInfo?.restituzione?.importo).toBe(r.importo);
  });
});
