import { describe, expect, it } from 'vitest';
import { fmtIban, ibanValido, normalizza, normalizzaLoc, testoPagamento, testoUtenze } from '../src/locazioni';
import { modelliDefault, normalizzaModelliLoc, unisci, valoriUnione } from '../src/documenti';
import { testoSollecito } from '../src/incassi';
import type { Locazioni } from '../src/types';

// IBAN di esempio con cifre di controllo corrette (non un conto reale)
const IBAN = 'IT60X0542811101000000123456';
const loc = (): Locazioni => normalizzaLoc({
  proprietari: [normalizza.soggetto({ id: 'p1', nome: 'Rossi Mario' })],
  inquilini: [normalizza.soggetto({ id: 'i1', nome: 'Verdi Laura' })],
  immobili: [normalizza.immobile({
    id: 'm1', indirizzo: 'Via Roma', civico: '1', comune: 'Bra', proprietari: [{ id: 'p1', quota: 100 }],
    utenze: [
      { tipo: 'luce', codice: 'IT001E12345678', fornitore: 'Enel' },
      { tipo: 'gas', codice: '00881234567890' },
      { tipo: 'acqua', codice: '' },
      { tipo: 'boh', descrizione: 'Teleriscaldamento', codice: 'TR-55' },
    ],
  })],
  contratti: [{ id: 'c1', rif: 'Rif. 1', immobileId: 'm1', inquilini: ['i1'], canone: 500, inizio: '2026-01-01', scadenza: '2029-12-31', iban: 'it60 x054 2811 1010 0000 0123 456' }],
});

describe('utenze dell\'immobile', () => {
  it('si normalizzano e mancano nei dati vecchi', () => {
    const u = loc().immobili[0].utenze;
    expect(u).toHaveLength(4);
    expect(u[3]).toMatchObject({ tipo: 'altro', descrizione: 'Teleriscaldamento' });
    expect(normalizzaLoc({ immobili: [{ id: 'x', indirizzo: 'Via' }] }).immobili[0].utenze).toEqual([]);
  });
  it('testo per i contratti, solo quelle con il codice', () => {
    expect(testoUtenze(loc().immobili[0])).toBe('luce (POD IT001E12345678), gas (PDR 00881234567890) e teleriscaldamento (codice TR-55)');
    expect(testoUtenze({ utenze: [] })).toBe('');
  });
});

describe('IBAN del contratto', () => {
  it('si salva senza spazi e si controlla', () => {
    const c = loc().contratti[0];
    expect(c.iban).toBe(IBAN);
    expect(ibanValido(IBAN)).toBe(true);
    expect(ibanValido('IT60X0542811101000000123457')).toBe(false);
    expect(ibanValido('IT60X05428')).toBe(false);
    expect(fmtIban(IBAN)).toBe('IT60 X054 2811 1010 0000 0123 456');
  });
  it('nel contratto generato: bonifico con intestatario, oppure niente', () => {
    const L = loc();
    const c = L.contratti[0];
    expect(testoPagamento(L, c)).toBe(', mediante bonifico bancario sul conto IBAN IT60 X054 2811 1010 0000 0123 456 intestato a Rossi Mario');
    expect(testoPagamento(L, { ...c, ibanIntestatario: 'Studio Conti srl' })).toContain('intestato a Studio Conti srl');
    const canone = modelliDefault()[0].sezioni.find(z => z.label === 'Canone')!.testo;
    expect(unisci(canone, valoriUnione(L, c, '2026-12-14'))).toContain('ciascuna, mediante bonifico bancario sul conto IBAN IT60');
    expect(unisci(canone, valoriUnione(L, { ...c, iban: undefined }, '2026-12-14'))).toMatch(/ciascuna\.$/);
  });
  it('si aggiunge ai modelli predefiniti già salvati', () => {
    const vecchio = [{ id: 'a', nome: 'X', sezioni: [{ label: 'Canone', testo: 'Il canone annuo è stabilito in € {{contratto.canoneAnnuo}}, corrisposto in dodici rate mensili anticipate di € {{contratto.canoneMensile}} ciascuna.' }] }];
    expect(normalizzaModelliLoc(vecchio)[0].sezioni[0].testo).toContain('ciascuna{{contratto.pagamento}}.');
  });
  it('compare nel sollecito', () => {
    const L = loc();
    const t = testoSollecito(L, { c: L.contratti[0], rate: [], totale: 0 } as never, '2026-12-14');
    expect(t).toContain('bonifico sul conto IBAN IT60 X054 2811 1010 0000 0123 456 intestato a Rossi Mario');
  });
});
