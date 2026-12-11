import { describe, expect, it } from 'vitest';
import {
  aggiornamentoIstat, avvisoTassoLegale, capitaleDaRata, imposteCompravendita, imposteCompromesso, ravvedimentoCompromesso, scadenzaRegistrazioneAtto,
  interessiLegali, normalizzaParametri, parametriDefault, pianoMutuo,
  ravvedimentoRegistrazione, ravvedimentoVersamento, registroLocazione, registroProroga, scadenzaAnnualita, scadenzeRegistro, slittaAlLavorativo,
  sostitutivaMutuo, tassoLegale, valoreCatastale, variazioneFoi,
} from '../src/calcoli';

describe('calcoli: ISTAT', () => {
  it('cambio base 2015 → 2025', () => expect(variazioneFoi({ valore: 121.7, base: 2015 }, { valore: 104.3, base: 2025 })).toBe(4));
  it('75% della variazione', () => {
    const r = aggiornamentoIstat({ canone: 800, variazione: 4 });
    expect([r.applicata, r.aumento, r.nuovoCanone]).toEqual([3, 24, 824]);
    expect(aggiornamentoIstat({ canone: 800, variazione: 2.4 }).nuovoCanone).toBe(814.4);
  });
  it('cedolare e variazione negativa', () => {
    expect(aggiornamentoIstat({ canone: 800, variazione: 4, cedolare: true }).nuovoCanone).toBe(800);
    expect(aggiornamentoIstat({ canone: 1000, variazione: -0.5 }).nuovoCanone).toBe(1000);
    expect(aggiornamentoIstat({ canone: 1000, variazione: -0.4, quota: 100 }, { ...parametriDefault(), istatNegativo: true }).nuovoCanone).toBe(996);
  });
});

describe('calcoli: registro locazioni', () => {
  it('annuale e unica soluzione', () => {
    const r = registroLocazione({ canoneAnnuo: 8400, durataMesi: 48, dataRegistrazione: '2026-01-20' });
    expect(r.annualita.map(a => a.imposta)).toEqual([168, 168, 168, 168]);
    const u = registroLocazione({ canoneAnnuo: 8400, durataMesi: 48, unica: true, dataRegistrazione: '2026-01-20' });
    expect(u.unicaSoluzione).toMatchObject({ lorda: 672, scontoPct: 3.2, imposta: 650 });
    expect(u.impostaRegistrazione).toBe(650);
  });
  it('concordato, minimo solo sulla prima annualità, bollo, cedolare', () => {
    expect(registroLocazione({ canoneAnnuo: 9000, durataMesi: 36, concordato: true, dataRegistrazione: '2026-03-01' }).annualita[0].imposta).toBe(126);
    const m = registroLocazione({ canoneAnnuo: 1200, durataMesi: 24, dataRegistrazione: '2026-03-01' });
    expect(m.annualita.map(a => a.imposta)).toEqual([67, 24]);
    const b = registroLocazione({ canoneAnnuo: 7200, durataMesi: 48, facciate: 8, dataRegistrazione: '2026-03-01' });
    expect([b.bollo, b.totaleRegistrazione]).toEqual([32, 176]);
    expect(registroLocazione({ canoneAnnuo: 9000, durataMesi: 48, cedolare: true, facciate: 8 }).totaleRegistrazione).toBe(0);
    expect(registroProroga({ canoneAnnuo: 7200, mesi: 12 }).imposta).toBe(144);
  });
  it('scadenze con slittamento', () => {
    const s = scadenzeRegistro({ stipula: '2026-01-12', decorrenza: '2026-01-12', durataMesi: 48 });
    expect(s.scadenze.map(x => x.scadenza)).toEqual(['2026-02-11', '2027-02-11', '2028-02-11', '2029-02-12']);
    expect(s.fineContratto).toBe('2030-01-11');
    expect(slittaAlLavorativo('2026-10-31')).toBe('2026-11-02');
    expect(slittaAlLavorativo('2026-04-06')).toBe('2026-04-07');
    expect(slittaAlLavorativo('2027-10-04')).toBe('2027-10-05');
    expect(scadenzaAnnualita('2026-11-01')).toBe('2026-12-01');
  });
});

describe('calcoli: ravvedimento', () => {
  const base = { stipula: '2026-01-12', decorrenza: '2026-01-12' };
  it('tardiva registrazione oltre 30 giorni (minimo 250 × 1/9)', () => {
    const r = ravvedimentoRegistrazione({ ...base, versamento: '2026-04-20', imposta: 168 });
    expect([r.scadenza, r.giorni, r.sanzionePiena, r.sanzione, r.interessi, r.totale]).toEqual(['2026-02-11', 68, 250, 27.78, 0.5, 196.28]);
    expect(r.righe.map(x => x.codice)).toEqual(['1500', '1507', '1508']);
  });
  it('entro 30 giorni (minimo 150 × 1/10) e divisore modificabile', () => {
    expect(ravvedimentoRegistrazione({ ...base, versamento: '2026-02-20', imposta: 168 }).sanzione).toBe(15);
    expect(ravvedimentoRegistrazione({ ...base, versamento: '2026-02-20', imposta: 168 }, { ...parametriDefault(), sanzioni: { ...parametriDefault().sanzioni, divisoreRegistrazione30: 9 } }).sanzione).toBe(16.67);
  });
  it('cedolare secca: solo sanzione fissa', () => {
    const r = ravvedimentoRegistrazione({ ...base, versamento: '2026-04-20', imposta: 168, cedolare: true });
    expect([r.imposta, r.totale]).toEqual([0, 27.78]);
  });
  it('versamento tardivo di annualità', () => {
    const r = ravvedimentoVersamento({ imposta: 168, scadenza: '2026-04-02', versamento: '2026-05-20' });
    expect([r.giorni, r.sanzione, r.interessi, r.totale]).toEqual([48, 2.33, 0.35, 170.68]);
    expect(ravvedimentoVersamento({ imposta: 600, scadenza: '2026-04-02', versamento: '2026-04-07' }).sanzione).toBe(2.5);
    expect(() => ravvedimentoVersamento({ imposta: 100, scadenza: '2024-05-01', versamento: '2024-06-01' })).toThrow();
  });
});

describe('calcoli: compromesso', () => {
  it('imposte: fissa, 0,5% su caparra e acconti, IVA, bollo', () => {
    const r = imposteCompromesso({ caparra: 20000, acconti: 10000, facciate: 6 });
    expect([r.fissa, r.suCaparra, r.suAcconti, r.registro, r.bollo, r.totale, r.scomputabile]).toEqual([200, 100, 50, 350, 32, 382, 150]);
    expect(imposteCompromesso({ caparra: 20000, acconti: 10000, iva: true }).registro).toBe(300);
    expect(imposteCompromesso({ attoPubblico: true }).bollo).toBe(155);
    expect(scadenzaRegistrazioneAtto('2026-10-02')).toBe('2026-11-02'); // 1/11 domenica e festivo
  });
  it('ravvedimento: nei termini, entro 30 e oltre 90 giorni', () => {
    expect(ravvedimentoCompromesso({ firma: '2026-03-02', versamento: '2026-03-20', registro: 300, bollo: 16 }).inRitardo).toBe(false);
    // scadenza 01/04/2026, versamento 21/04 = 20 giorni: 45% di 300 = 135 < minimo 150 → 150/10 = 15
    const a = ravvedimentoCompromesso({ firma: '2026-03-02', versamento: '2026-04-21', registro: 300, bollo: 16 });
    expect([a.scadenza, a.giorni, a.sanzionePiena, a.sanzioneRegistro]).toEqual(['2026-04-01', 20, 150, 15]);
    expect(a.righe.map(z => z.codice)).toEqual(['1550', '1552', '1551', '1553', '1554']);
    // bollo: 20 giorni > 15 → 12,5% di 16 = 2 → 1/10 = 0,20
    expect(a.sanzioneBollo).toBe(0.2);
    // oltre 90 giorni: 120% di 1200 = 1440 / 8
    const b = ravvedimentoCompromesso({ firma: '2026-01-05', versamento: '2026-06-30', registro: 1200, bollo: 16 });
    expect([b.sanzionePiena, b.sanzioneRegistro]).toEqual([1440, 180]);
    expect(b.totale).toBe(Math.round((1216 + 180 + b.sanzioneBollo + b.interessi) * 100) / 100);
  });
});

describe('calcoli: interessi legali', () => {
  it('tassi e periodi', () => {
    expect([tassoLegale('2023-06-01'), tassoLegale('2025-12-31'), tassoLegale('2026-01-01')]).toEqual([5, 2, 1.6]);
    expect(interessiLegali({ capitale: 2000, dal: '2025-12-31', al: '2026-12-31' }).interessi).toBe(32);
    const r = interessiLegali({ capitale: 10000, dal: '2025-06-30', al: '2026-06-30' });
    expect(r.periodi.length).toBe(2);
    expect(r.interessi).toBe(Math.round(((10000 * 2 * 184) / 36500 + (10000 * 1.6 * 181) / 36500) * 100) / 100);
  });
  it('capitalizzazione annuale', () => {
    expect(interessiLegali({ capitale: 10000, dal: '2022-12-31', al: '2025-12-31' }).interessi).toBe(950.68);
    const c = interessiLegali({ capitale: 10000, dal: '2022-12-31', al: '2025-12-31', capitalizzazione: true });
    expect(c.interessi).toBe(Math.round((10000 * 1.05 * (1 + (0.025 * 366) / 365) * 1.02 - 10000) * 100) / 100);
  });
  it('avviso tasso mancante', () => {
    expect(avvisoTassoLegale(parametriDefault(), '2026-10-30')).toBeNull();
    expect(avvisoTassoLegale(parametriDefault(), '2027-01-05')).toContain('2027');
  });
});

describe('calcoli: compravendita', () => {
  it('prezzo-valore prima e seconda casa', () => {
    const r = imposteCompravendita({ venditore: 'privato', prezzo: 150000, primaCasa: true, unita: [{ categoria: 'A/2', rendita: 500 }] });
    expect([r.base, r.registro, r.totale]).toEqual([57750, 1155, 1255]);
    expect(imposteCompravendita({ venditore: 'privato', prezzo: 60000, primaCasa: true, unita: [{ categoria: 'A/3', rendita: 300 }] }).registro).toBe(1000);
    const s = imposteCompravendita({ venditore: 'privato', prezzo: 200000, unita: [{ categoria: 'A/2', rendita: 850 }] });
    expect([s.base, s.registro]).toEqual([107100, 9639]);
    const nr = imposteCompravendita({ venditore: 'privato', prezzo: 200000, unita: [{ categoria: 'A/2', rendita: null }] });
    expect([nr.base, nr.registro, nr.note[0]]).toEqual([200000, 18000, expect.stringContaining('Rendita catastale mancante')]);
  });
  it('pertinenze: una per categoria agevolata', () => {
    const r = imposteCompravendita({ venditore: 'privato', prezzo: 200000, primaCasa: true, unita: [{ categoria: 'A/2', rendita: 600 }, { categoria: 'C/6', rendita: 100 }, { categoria: 'C/6', rendita: 100 }] });
    expect(r.dettaglio.map(d => d.agevolata)).toEqual([true, true, false]);
    expect(r.registro).toBe(1386 + 231 + 1134);
  });
  it('IVA, lusso, strumentali, valore catastale, sostitutiva', () => {
    const iva = imposteCompravendita({ venditore: 'impresa_iva', prezzo: 250000, primaCasa: true, unita: [{ categoria: 'A/2' }] });
    expect([iva.iva, iva.totale]).toEqual([10000, 10600]);
    const lusso = imposteCompravendita({ venditore: 'privato', prezzo: 900000, primaCasa: true, unita: [{ categoria: 'A/8', rendita: 3000 }] });
    expect(lusso.dettaglio[0].aliquota).toBe(9);
    const neg = imposteCompravendita({ venditore: 'impresa_iva', prezzo: 100000, unita: [{ categoria: 'C/1' }] });
    expect([neg.iva, neg.ipotecaria, neg.catastale]).toEqual([22000, 3000, 1000]);
    expect(valoreCatastale(1500, 'A/10').valore).toBe(94500);
    expect([sostitutivaMutuo(150000, true), sostitutivaMutuo(150000, false)]).toEqual([375, 3000]);
  });
});

describe('calcoli: mutuo', () => {
  it('francese, italiano, tasso zero, inverso, TAEG', () => {
    const r = pianoMutuo({ capitale: 100000, tan: 3, anni: 20 });
    expect([r.rata, r.rate, r.piano[239].residuo]).toEqual([554.6, 240, 0]);
    const it2 = pianoMutuo({ capitale: 120000, tan: 3, anni: 10, metodo: 'italiano' });
    expect([it2.piano[0].capitale, it2.piano[0].rata]).toEqual([1000, 1300]);
    expect(pianoMutuo({ capitale: 12000, tan: 0, anni: 1 }).rata).toBe(1000);
    expect(Math.abs(capitaleDaRata(554.6, 3, 20) - 100000)).toBeLessThan(1);
    expect(pianoMutuo({ capitale: 100000, tan: 3, anni: 20, spese: 1500 }).taeg).toBeGreaterThan(3.04);
  });
});

describe('calcoli: parametri', () => {
  it('normalizza valori salvati parziali o non validi', () => {
    const p = normalizzaParametri({ registro: { minimo: 70, abitativo: 'x' }, tassiLegali: [{ dal: '2027-01-01', tasso: 1.4 }, { dal: 'bad', tasso: 1 }], sanzioni: { ravvedimento: [{ fino: null, divisore: 6 }, { fino: 30, divisore: 10 }] } });
    expect(p.registro.minimo).toBe(70);
    expect(p.registro.abitativo).toBe(2);
    expect(p.tassiLegali).toEqual([{ dal: '2027-01-01', tasso: 1.4 }]);
    expect(p.sanzioni.ravvedimento).toEqual([{ fino: 30, divisore: 10 }, { fino: null, divisore: 6 }]);
    expect(p.sanzioni.omessoPct).toBe(25);
    expect(normalizzaParametri(null)).toEqual(parametriDefault());
  });
});
