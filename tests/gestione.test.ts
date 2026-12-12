import { describe, expect, it } from 'vitest';
import { adempimentiIniziali, allineaLocazioni, periodiConguaglio, applicaIstat, canoneAl, locCfgDefault, normalizza, normalizzaLoc, regolaContratto, rinnovaContratto, terminiDisdetta } from '../src/locazioni';
import {
  accontiDovuti, annullaIncasso, compensoMese, conguagliSpese, daVersare, importoRestituzione, interessiDeposito, meseSucc, morosita, nuovaGestione,
  pianoCanoni, registraIncasso, registraRestituzione, registraSollecito, rendiconto, riepilogoAnnuale, salvaConguaglio, avvisiAvvio, segnaInteressi, segnaVersati, testoSollecito,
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
  it('nessun promemoria di disdetta con il termine già passato', () => {
    // scade il 16/03/2027: preavviso di 6 mesi già passato l'11/12/2026
    const c = contratto({ inizio: '2023-03-17', scadenza: '2027-03-16' });
    expect(adempimentiIniziali(c, cfg, TODAY).some(a => a.tipo === 'disdetta')).toBe(false);
    expect(allineaLocazioni(archivio(c), cfg, TODAY).loc.contratti[0].adempimenti.some(a => a.tipo === 'disdetta')).toBe(false);
    // quelli creati dalla 2.12.0 vengono tolti, se mai toccati
    const vecchio = { id: 'd1', tipo: 'disdetta', etichetta: '', scadenza: '2026-09-16', stato: 'da_fare' as const, completatoIl: null, note: '6 mesi di preavviso. Lettera raccomandata.' };
    const r = allineaLocazioni(archivio({ ...c, adempimenti: [vecchio, { ...vecchio, id: 'd2', stato: 'in_corso' }] }), cfg, TODAY);
    expect(r.loc.contratti[0].adempimenti.map(a => a.id)).toEqual(['d2']);
  });
  it('storico dei canoni con l\'ISTAT', () => {
    const c = applicaIstat(contratto(), { c: contratto(), ann: '2027-01-01', mese: '2026-12', variazione: 2, pct: 75, nuovo: null }, cfg, '2027-01-02');
    expect(c.canone).toBe(609);
    expect([canoneAl(c, '2026-06'), canoneAl(c, '2027-01')]).toEqual([600, 609]);
  });
});

describe('incassi dei canoni', () => {
  const gestito = (x: Partial<Contratto> = {}) => contratto({ accontoSpese: 50, gestione: nuovaGestione(cfg, '2026-09-01'), ...x });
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
  it('avviso all\'avvio: canoni non pagati, disdette entro 30 giorni, imposte entro 7', () => {
    const ad = (tipo: string, scadenza: string, stato: 'da_fare' | 'completato' = 'da_fare') => ({ id: `${tipo}-${scadenza}`, tipo, etichetta: '', scadenza, stato, completatoIl: null, note: '' });
    const c = gestito({ adempimenti: [
      ad('disdetta', '2027-01-05'), ad('disdetta', '2027-03-01'), ad('imposta', '2026-12-15'), ad('imposta', '2026-12-30'),
      ad('registrazione', '2026-11-20'), ad('registrazione', '2026-10-01', 'completato'), ad('istat', '2026-12-12'),
    ] });
    const av = avvisiAvvio(archivio(c), TODAY);
    expect(av.morosi).toHaveLength(1); // set-dic non pagati
    expect(av.disdette.map(r => r.a.scadenza)).toEqual(['2027-01-05']);
    expect(av.fiscali.map(r => r.a.id)).toEqual(['registrazione-2026-11-20', 'imposta-2026-12-15']);
    expect(av.totale).toBe(4);
    expect(avvisiAvvio(archivio({ ...c, stato: 'cessato' }), TODAY).fiscali).toEqual([]);
  });
  it('riepilogo annuale per il proprietario', () => {
    // contratto iniziato il 16/03/2026, canone 600: 16 giorni su 31 di marzo, poi aprile-dicembre
    const c = contratto({ inizio: '2026-03-16', cedolare: true });
    const r = riepilogoAnnuale(archivio(c), 'p1', 2026, TODAY);
    expect(r.righe).toHaveLength(1);
    expect(r.righe[0]).toMatchObject({ dal: '2026-03-16', al: '2026-12-31', giorni: 291, quota: 50, cedolare: true, mesiSeguiti: 0 });
    expect(r.competenza).toBe(Math.round((600 * 16 / 31 + 600 * 9) / 2 * 100) / 100);
    expect([r.competenzaCedolare, r.competenzaOrdinaria]).toEqual([r.competenza, 0]);
    // cessato a metà anno successivo, con ISTAT da luglio
    const c2 = { ...contratto({ inizio: '2025-01-01', canoni: [{ dal: '2027-01', canone: 600 }, { dal: '2027-03', canone: 620 }] }), stato: 'cessato' as const, storico: [{ data: '2027-04-15', testo: 'Contratto segnato come cessato' }] };
    const r2 = riepilogoAnnuale(archivio(c2), 'p2', 2027, '2027-12-31');
    expect(r2.righe[0]).toMatchObject({ dal: '2027-01-01', al: '2027-04-15' });
    expect(r2.competenzaOrdinaria).toBe(Math.round((600 * 2 + 620 + 620 * 15 / 30) / 2 * 100) / 100);
    expect(riepilogoAnnuale(archivio(c2), 'p2', 2028, '2028-12-31').righe).toHaveLength(0);
    // seguito: incassato e non incassato dei mesi seguiti
    let g = gestito();
    g = registraIncasso(g, { mese: '2026-09', importo: 650, data: '2026-09-04', modalita: 'Bonifico' });
    const r3 = riepilogoAnnuale(archivio(g), 'p1', 2026, TODAY);
    expect(r3.righe[0].mesiSeguiti).toBe(4);
    expect([r3.incassato, r3.nonIncassato, r3.compenso]).toEqual([300, 900, 24]);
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
  it('acconto spese spostato dalla gestione al contratto', () => {
    const vecchio = normalizza.contratto({ ...contratto(), gestione: { attiva: true, incassa: 'agenzia', compensoTipo: 'percentuale', compenso: 8, giorno: 5, accontoSpese: 70, dal: '2026-09' } });
    expect(vecchio.accontoSpese).toBe(70);
    expect(pianoCanoni(vecchio, TODAY)[0].dovuto).toBe(670);
  });
});

describe('spese accessorie e conguaglio', () => {
  it('annualità di conguaglio: 12 mesi dall\'inizio o data scelta', () => {
    const c = contratto({ inizio: '2024-03-16', scadenza: '2028-03-15', accontoSpese: 50 });
    expect(periodiConguaglio(c, TODAY)).toEqual([
      { anno: 2025, data: '2025-03-16', dal: '2024-03-16', al: '2025-03-15' },
      { anno: 2026, data: '2026-03-16', dal: '2025-03-16', al: '2026-03-15' },
      { anno: 2027, data: '2027-03-16', dal: '2026-03-16', al: '2027-03-15' },
    ]);
    // primo conguaglio a fine anno: il primo periodo parte comunque dall'inizio del contratto
    const d = periodiConguaglio({ ...c, conguaglioDal: '2024-12-31' }, TODAY);
    expect(d[0]).toMatchObject({ data: '2024-12-31', dal: '2024-03-16', al: '2024-12-30' });
    expect(d.at(-1)).toMatchObject({ data: '2026-12-31', dal: '2025-12-31', al: '2026-12-30' });
    // contratto cessato prima: l'ultimo periodo si ferma alla fine
    const e = periodiConguaglio({ ...c, stato: 'cessato', storico: [{ data: '2026-09-30', testo: 'Contratto segnato come cessato' }] }, TODAY);
    expect(e.at(-1)).toMatchObject({ anno: 2027, dal: '2026-03-16', al: '2026-09-30' });
  });
  it('conguaglio: acconti, voci, data, saldo e promemoria', () => {
    let c = contratto({ inizio: '2026-03-16', accontoSpese: 50 });
    const [r0] = conguagliSpese(c, TODAY);
    expect(r0).toMatchObject({ anno: 2027, prevista: '2027-03-16', data: '2027-03-16', dal: '2026-03-16', al: '2027-03-15', acconti: 600, consuntivo: null });
    expect(accontiDovuti(c, '2026-03-16', '2026-12-31')).toBe(Math.round((50 * 16 / 31 + 450) * 100) / 100);
    c = salvaConguaglio(c, 2027, { voci: [{ voce: 'Spese condominiali', importo: 380 }, { voce: 'Rifiuti (TARI)', importo: 120.5 }], note: 'Rendiconto approvato', data: '2027-03-20' });
    expect(conguagliSpese(c, TODAY)[0]).toMatchObject({ data: '2027-03-20', consuntivo: 500.5, acconti: 600, differenza: -99.5, accontiManuali: false });
    c = salvaConguaglio(c, 2027, { acconti: 450 });
    expect(conguagliSpese(c, TODAY)[0]).toMatchObject({ acconti: 450, accontiManuali: true, differenza: 50.5, data: '2027-03-20' });
    // promemoria alla data del conguaglio, completato quando è regolato
    const al = allineaLocazioni(archivio(c), cfg, TODAY).loc.contratti[0];
    expect(al.adempimenti.filter(a => a.tipo === 'conguaglio').map(a => a.scadenza)).toEqual(['2027-03-16']);
    expect(allineaLocazioni(archivio(al), cfg, TODAY).modifiche).toBe(0);
    const reg = salvaConguaglio(al, 2027, { regolatoIl: '2027-03-25' });
    expect(reg.adempimenti.find(a => a.tipo === 'conguaglio')).toMatchObject({ stato: 'completato', completatoIl: '2027-03-25' });
    // annualità successiva: nuovo promemoria
    expect(allineaLocazioni(archivio(reg), cfg, '2027-04-01').loc.contratti[0].adempimenti.filter(a => a.tipo === 'conguaglio').map(a => a.scadenza)).toEqual(['2027-03-16', '2028-03-16']);
    expect(allineaLocazioni(archivio(contratto()), cfg, TODAY).loc.contratti[0].adempimenti.some(a => a.tipo === 'conguaglio')).toBe(false);
  });
  it('conguagli della 2.12.2 (anno solare) diventano quelli dell\'anno dopo', () => {
    const c = normalizza.contratto({ ...contratto({ inizio: '2024-03-16', accontoSpese: 50 }), conguagli: [{ anno: 2025, consuntivo: 700, regolatoIl: null, note: '' }] });
    expect(c.conguagli![0]).toMatchObject({ anno: 2026, data: undefined });
    expect(conguagliSpese(c, TODAY).find(r => r.anno === 2026)).toMatchObject({ consuntivo: 700, dal: '2025-03-16', al: '2026-03-15' });
  });
  it('con la gestione incassi l\'acconto entra nella rata', () => {
    const c = contratto({ accontoSpese: 50, gestione: nuovaGestione(cfg, '2026-09-01') });
    expect(pianoCanoni(c, TODAY)[0]).toMatchObject({ canone: 600, spese: 50, dovuto: 650 });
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

describe('aliquote IMU', () => {
  it('aggiorna per comune e anno senza toccare le altre righe', async () => {
    const { aggiornaAliquote, ALIQUOTE_IMU_ZONA, aliquotaComune, locCfgDefault } = await import('../src/locazioni');
    const attuali = [{ comune: 'bra', anno: 2026, aliquota: 10.6, concordato: null }, { comune: 'Bra', anno: 2025, aliquota: 9.4, concordato: null }, { comune: 'Pollenzo', anno: 2026, aliquota: 7, concordato: null }];
    const r = aggiornaAliquote(attuali, ALIQUOTE_IMU_ZONA);
    expect(r.cambiate).toBe(1);
    expect(r.aggiunte).toBe(ALIQUOTE_IMU_ZONA.length - 1);
    expect(r.aliquote.slice(0, 3)).toEqual([{ comune: 'bra', anno: 2026, aliquota: 10, concordato: 5.5 }, attuali[1], attuali[2]]);
    expect(aggiornaAliquote(r.aliquote, ALIQUOTE_IMU_ZONA)).toMatchObject({ cambiate: 0, aggiunte: 0 });
    const cfg = { ...locCfgDefault(), aliquoteImu: r.aliquote };
    expect(aliquotaComune(cfg, 'Bra')).toBe(10);
    expect(aliquotaComune(cfg, 'Alba')).toBe(9.4);
    expect(aliquotaComune(cfg, 'Alba', true)).toBe(5.3);
    expect(aliquotaComune(cfg, 'Cherasco', true)).toBe(9.5);
  });
  it('canone concordato: aliquota agevolata e riduzione del 25%', async () => {
    const { imuImmobile, locCfgDefault } = await import('../src/locazioni');
    const { calcolaImposte } = await import('../src/documenti');
    const cfg = locCfgDefault();
    const imm = { id: 'i1', comune: 'Bra', categoria: 'A/2', tipologia: 'Appartamento', rc: 500 } as never;
    const contratto = (concordato: boolean, stato = 'attivo') => ({ id: 'c1', immobileId: 'i1', stato, tipo: '4+4', registro: { tipo: 'abitativo', concordato, unica: false } }) as never;
    const base = 500 * 1.05 * 160;
    expect(imuImmobile(imm, cfg)!.imu).toBeCloseTo(base * 10 / 1000, 2);
    expect(imuImmobile(imm, cfg, contratto(false))!.concordato).toBe(false);
    const c = imuImmobile(imm, cfg, contratto(true))!;
    expect(c).toMatchObject({ aliquota: 5.5, concordato: true });
    expect(c.imu).toBeCloseTo(base * 5.5 / 1000 * 0.75, 2);
    expect(imuImmobile(imm, cfg, contratto(true, 'cessato'))!.aliquota).toBe(10);
    const d = { rc: 500, categoria: 'A/2', aliquota: 5.5, canoneAnnuo: 0, regime: 'cedolare' as const, cedolareAliq: 10, copie: 2, pagine: 4 };
    const r = calcolaImposte({ ...d, concordato: true });
    expect(r.imuPiena).toBeCloseTo(base * 5.5 / 1000, 2);
    expect(r.imu).toBeCloseTo(r.imuPiena * 0.75, 2);
    expect(calcolaImposte(d).riduzione).toBe(0);
  });
});
