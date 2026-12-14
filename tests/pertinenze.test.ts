import { describe, expect, it } from 'vitest';
import { imuImmobile, locCfgDefault, normalizza, normalizzaLoc, testoPertinenze } from '../src/locazioni';
import { calcolaImposte, normalizzaModelliLoc, modelliDefault, unisci, valoriUnione } from '../src/documenti';
import type { Locazioni } from '../src/types';

const imm = normalizza.immobile({
  id: 'm1', indirizzo: 'Via Roma', civico: '1', comune: 'Bra', categoria: 'A/2', rc: 500, foglio: '10', particella: '120', sub: '5',
  pertinenze: [
    { descrizione: 'Box auto', categoria: 'C/6', rc: 80, sub: '12' },
    { descrizione: 'Cantina', categoria: 'C/2', rc: 20, foglio: '11', particella: '300', sub: '3' },
  ],
});

describe('pertinenze dell\'immobile', () => {
  it('si normalizzano e mancano nei dati vecchi', () => {
    expect(imm.pertinenze).toHaveLength(2);
    expect(imm.pertinenze[0]).toMatchObject({ descrizione: 'Box auto', categoria: 'C/6', rc: 80, foglio: '', sub: '12' });
    expect(imm.pertinenze[0].id).toBeTruthy();
    expect(normalizzaLoc({ immobili: [{ id: 'x', indirizzo: 'Via' }] }).immobili[0].pertinenze).toEqual([]);
  });

  it('testo per il contratto, con foglio e particella solo se diversi', () => {
    expect(testoPertinenze(imm)).toBe(', unitamente alle pertinenze: box auto (subalterno 12, categoria C/6) e cantina (subalterno 3, foglio 11 particella 300, categoria C/2)');
    expect(testoPertinenze({ ...imm, pertinenze: [] })).toBe('');
  });

  it('IMU sommata su immobile e pertinenze', () => {
    const cfg = { ...locCfgDefault(), aliquoteImu: [{ comune: 'Bra', anno: 2026, aliquota: 10, concordato: null }] };
    const r = imuImmobile(imm, cfg)!;
    expect(r.imu).toBeCloseTo((500 + 80 + 20) * 1.05 * 160 * 10 / 1000, 2);
    expect(r.pertinenze).toBe(2);
    const c = calcolaImposte({ rc: 500, categoria: 'A/2', aliquota: 10, canoneAnnuo: 0, regime: 'cedolare', cedolareAliq: 21, copie: 2, pagine: 4, pertinenze: [{ descrizione: 'Box', categoria: 'C/6', rc: 80 }] });
    expect(c.base).toBeCloseTo(580 * 1.05 * 160, 2);
    expect(c.unita).toHaveLength(2);
  });

  it('nei modelli il campo pertinenze sparisce se vuoto', () => {
    const loc: Locazioni = { proprietari: [], inquilini: [], immobili: [imm], contratti: [] };
    const c = normalizza.contratto({ id: 'c1', immobileId: 'm1', inquilini: [], inizio: '2026-01-01' });
    const testo = modelliDefault()[0].sezioni.find(z => z.testo.includes('{{immobile.pertinenze}}'))!.testo;
    expect(unisci(testo, valoriUnione(loc, c, '2026-12-14'))).toContain('unitamente alle pertinenze: box auto');
    const senza: Locazioni = { ...loc, immobili: [{ ...imm, pertinenze: [] }] };
    const unito = unisci(testo, valoriUnione(senza, c, '2026-12-14'));
    expect(unito).not.toContain('pertinenz');
    expect(unito).toMatch(/\{\{immobile\.classe\}\}\.$/);
  });

  it('i modelli salvati prima della 2.18 ricevono il campo', () => {
    const vecchio = modelliDefault().map(m => ({ ...m, sezioni: m.sezioni.map(z => ({ ...z, testo: z.testo.replace('{{immobile.pertinenze}}', '') })) }));
    const n = normalizzaModelliLoc(JSON.parse(JSON.stringify(vecchio)));
    expect(n.map(m => m.sezioni.filter(z => z.testo.includes('{{immobile.pertinenze}}')).length)).toEqual([1, 1]);
    expect(normalizzaModelliLoc(n)[0].sezioni.map(z => z.testo)).toEqual(n[0].sezioni.map(z => z.testo));
  });
});
