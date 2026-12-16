import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { normalizza, normalizzaLoc } from '../src/locazioni';
import { cfValido, cognomeNome, comunePerNome, datiDaCf } from '../src/rli/cf';
import { RLI_DEFAULT, categoriaRli, dividiIndirizzo, generaRli, impostaCanone, pulisciNomeFile, ufficioAttivo } from '../src/rli/rli';
import type { OpzioniRli } from '../src/rli/rli';
import type { Locazioni } from '../src/types';

// Persone e codici fiscali inventati (cifra di controllo corretta, nessuna persona reale)
const CF = { rossi: 'RSSMRA70A01B111A', bianchi: 'BNCLRA75D45A124Q', verdi: 'VRDGPP80M10D205O', neri: 'NREPLA90T50Z404T', galli: 'GLLFNC85B12B111L' };
const IBAN = 'IT60X0542811101000000123456';
// RLI_OGGI: per far girare il modulo di controllo dell'Agenzia sui file salvati con RLI_DUMP (scarta date di invio passate)
const OGGI = process.env.RLI_OGGI || '2026-12-14';

const loc = (extra: Record<string, unknown> = {}): Locazioni => normalizzaLoc({
  proprietari: [
    normalizza.soggetto({ id: 'p1', nome: 'Rossi Mario', doc: CF.rossi, email: 'mario@example.com' }),
    normalizza.soggetto({ id: 'p2', nome: 'Laura Bianchi', doc: CF.bianchi }),
  ],
  inquilini: [
    normalizza.soggetto({ id: 'i1', nome: 'Neri Paola', doc: CF.neri, email: 'paola@example.com' }),
    normalizza.soggetto({ id: 'i2', nome: 'Galli Francesco', doc: CF.galli }),
  ],
  immobili: [normalizza.immobile({
    id: 'm1', indirizzo: 'Via Vittorio Emanuele II', civico: '12', comune: 'Bra', categoria: 'A/2', rc: 650.74, foglio: '25', particella: '310', sub: '7',
    proprietari: [{ id: 'p1', quota: 50 }, { id: 'p2', quota: 50 }],
    pertinenze: [{ descrizione: 'Box auto', categoria: 'C/6', rc: 80.5, foglio: '25', particella: '310', sub: '21' }],
  })],
  contratti: [{
    id: 'c1', rif: 'Rif. 7', immobileId: 'm1', inquilini: ['i1'], canone: 600, inizio: '2026-12-01', scadenza: '2030-11-30', cedolare: false,
    identificativo: 'TSE26T001234000AB', codiceReg: '3T/001234/2026',
    variazioni: [{ id: 'v1', data: '2026-12-10', tipo: 'cessione', parte: 'conduttore', causa: null, uscenti: ['i2'], entranti: ['i1'], corrispettivo: 0 }],
  }],
  ...extra,
});
const cfg = { ...RLI_DEFAULT, cfFornitore: CF.verdi, ufficio: 'TSE', iban: IBAN, cfTitolareIban: CF.rossi, email: 'agenzia@example.com' };
const opz = (o: Partial<OpzioniRli>): OpzioniRli => ({
  tipo: 'registrazione', tipologia: 'L1', dataInvio: OGGI, dataStipula: '2026-11-28', fogli: 2, copie: 2, richiedente: 'p1', iban: IBAN, cfTitolareIban: CF.rossi, ...o,
});
const genera = (o: Partial<OpzioniRli>, L = loc()) => {
  const c = L.contratti[0];
  return generaRli({ loc: L, c, imm: L.immobili.find(m => m.id === c.immobileId), cfg, o: opz(o), oggi: OGGI });
};

/** Valida l'XML con lo schema ufficiale dell'Agenzia (fornituraRLI12_v1.xsd) se xmllint è installato. */
let dump = 0;
function valida(xml: string) {
  let xmllint = true;
  try { execFileSync('xmllint', ['--version'], { stdio: 'ignore' }); } catch { xmllint = false; }
  if (!xmllint) return;
  const dir = mkdtempSync(path.join(tmpdir(), 'rli-'));
  const f = path.join(dir, 'rli.xml');
  writeFileSync(f, xml);
  if (process.env.RLI_DUMP) writeFileSync(path.join(process.env.RLI_DUMP, `rli-${++dump}.xml`), xml);
  const xsd = path.join(__dirname, 'fixtures/rli-xsd/RLI/xsd/fornituraRLI12_v1.xsd');
  try {
    execFileSync('xmllint', ['--noout', '--schema', xsd, f], { stdio: 'pipe' });
  } catch (e) {
    throw new Error(String((e as { stderr?: Buffer }).stderr || e));
  }
}

describe('codice fiscale', () => {
  it('controllo formale e dati anagrafici', () => {
    expect(cfValido(CF.rossi)).toBe(true);
    expect(cfValido('RSSMRA70A01B111B')).toBe(false);
    expect(datiDaCf(CF.bianchi)).toMatchObject({ sesso: 'F', nascita: '1975-04-05', codiceComune: 'A124', comune: { nome: 'ALBA', prov: 'CN' } });
    expect(datiDaCf(CF.neri)?.comune).toMatchObject({ prov: 'EE' });
    // omocodia: la cifra 0 del giorno sostituita da L
    const omo = 'RSSMRA70A0MB111';
    expect(datiDaCf(omo + 'X')).toBeNull();
  });
  it('cognome e nome dal nome completo in entrambi gli ordini', () => {
    expect(cognomeNome({ nome: 'Rossi Mario', doc: CF.rossi })).toEqual({ cognome: 'ROSSI', nome: 'MARIO' });
    expect(cognomeNome({ nome: 'Laura Bianchi', doc: CF.bianchi })).toEqual({ cognome: 'BIANCHI', nome: 'LAURA' });
    expect(cognomeNome({ nome: 'X', cognome: 'De Rossi', nomeProprio: 'Anna', doc: '' })).toEqual({ cognome: 'DE ROSSI', nome: 'ANNA' });
    expect(cognomeNome({ nome: 'Mario Rossi', doc: CF.verdi })).toBeNull();
    // cognome e nome salvati male (ultima parola = nome): vince la divisione coerente con il codice fiscale
    expect(cognomeNome({ nome: 'Rossi Mario', cognome: 'Mario', nomeProprio: 'Rossi', doc: CF.rossi })).toEqual({ cognome: 'ROSSI', nome: 'MARIO' });
  });
  it('comuni per nome e provincia', () => {
    expect(comunePerNome('Bra').comune?.codice).toBe('B111');
    expect(comunePerNome('Santa Vittoria d\'Alba').comune?.prov).toBe('CN');
    expect(comunePerNome('Peglio').comune).toBeNull();
    expect(comunePerNome('Peglio (PU)').comune?.prov).toBe('PU');
  });
  it('indirizzo e categoria', () => {
    expect(dividiIndirizzo('Via Vittorio Emanuele II')).toEqual({ tipo: 'VIA', nome: 'VITTORIO EMANUELE II' });
    expect(dividiIndirizzo('C.so Garibaldi')).toEqual({ tipo: 'CORSO', nome: 'GARIBALDI' });
    expect(dividiIndirizzo('Strada Crivallo')).toEqual({ tipo: 'STRADA', nome: 'CRIVALLO' });
    expect(categoriaRli('A/2')).toBe('A2');
    expect(categoriaRli('C/06')).toBe('C6');
  });
});

describe('imposta di registro secondo le specifiche', () => {
  it('annuale, minimo 67, agevolato al 70%', () => {
    expect(impostaCanone({ tipologia: 'L1', canoneAnnuo: 7200, dal: '2026-12-01', al: '2030-11-30', interaDurata: false, dataRegistrazione: OGGI })).toBe(144);
    expect(impostaCanone({ tipologia: 'L2', canoneAnnuo: 4000, dal: '2026-12-01', al: '2029-11-30', interaDurata: false, dataRegistrazione: OGGI })).toBe(67);
    expect(impostaCanone({ tipologia: 'L2', canoneAnnuo: 7200, dal: '2026-12-01', al: '2029-11-30', interaDurata: false, dataRegistrazione: OGGI })).toBe(101);
  });
  it('intera durata con lo sconto di metà del tasso legale per anno', () => {
    // 2% × 7200/12 × 48 = 576; sconto 576 × 1,6/200 × 4 = 18,43 → 557,57 → 558
    expect(impostaCanone({ tipologia: 'L1', canoneAnnuo: 7200, dal: '2026-12-01', al: '2030-11-30', interaDurata: true, dataRegistrazione: OGGI })).toBe(558);
  });
});

describe('file RLI', () => {
  it('prima registrazione conforme allo schema, senza allegato per un abitativo semplice', () => {
    const e = genera({});
    expect(e.errori).toEqual([]);
    valida(e.xml!);
    expect(e.importi).toMatchObject({ registro: 144, bollo: 64, totale: 208, ritardo: 0 });
    const x = e.xml!;
    expect(x).toContain('<loc:UfficioTerritoriale>TSE</loc:UfficioTerritoriale>');
    expect(x).toContain('<loc:ImportoDaVersare>208,00</loc:ImportoDaVersare>');
    expect(x).toContain('<loc:ContrattoNonAllegato>1</loc:ContrattoNonAllegato>');
    expect(x).toContain('<sc:Cognome>BIANCHI</sc:Cognome>');
    expect(x).toContain('<loc:CodiceComuneCatastale>B111</loc:CodiceComuneCatastale>');
    expect(x).toContain('<loc:CategoriaCatastale>C6</loc:CategoriaCatastale>');
    expect(x).toContain('<loc:ImpegnoATrasmettere><reg:CFintermediario>' + CF.verdi);
    expect((x.match(/<loc:LocazioneUsoAbitativo>/g) || []).length).toBe(4);
    expect(e.nomeFile).toBe('RLI prima registrazione - Neri Paola - Via Vittorio Emanuele II 12.xml');
    expect(pulisciNomeFile(' Rossi: contratto/2026? ')).toBe('Rossi contratto 2026.xml');
    expect(pulisciNomeFile('mio file.XML')).toBe('mio file.xml');
  });
  it('cedolare secca: nessuna imposta, relazioni con S e dichiarazioni dei locatori', () => {
    const L = loc();
    L.contratti[0].cedolare = true;
    const e = genera({}, L);
    expect(e.errori).toEqual([]);
    expect(e.importi.totale).toBe(0);
    expect(e.xml).not.toContain('<loc:Versamento>');
    expect(e.xml).toContain('<loc:Cedolare>S</loc:Cedolare>');
    expect((e.xml!.match(/<loc:Dichiarazioni>/g) || []).length).toBe(2);
    valida(e.xml!);
  });
  it('registrazione in ritardo: sanzioni e interessi', () => {
    const e = genera({ dataStipula: '2026-10-01' }, loc());
    // termine 31/10/2026, invio 14/12/2026: 44 giorni → 12% (minimo 25) e interessi all'1,6%
    expect(e.errori).toEqual([]);
    valida(e.xml!);
    if (process.env.RLI_OGGI) return;
    expect(e.importi.ritardo).toBe(44);
    expect(e.importi.sanzioneRegistro).toBe(25);
    expect(e.importi.sanzioneBollo).toBeCloseTo(5.68, 2);
    expect(e.importi.interessiRegistro).toBeCloseTo(144 * 0.016 * 44 / 365, 2);
  });
  it('mancanze bloccanti spiegate', () => {
    const L = loc();
    L.immobili[0].rc = null;
    L.immobili[0].comune = 'Peglio';
    L.inquilini[0].doc = '';
    const e = generaRli({ loc: L, c: L.contratti[0], imm: L.immobili[0], cfg: { ...cfg, ufficio: '' }, o: opz({ fogli: 0 }), oggi: OGGI });
    expect(e.xml).toBeNull();
    expect(e.errori.join('\n')).toMatch(/ufficio territoriale/);
    expect(e.errori.join('\n')).toMatch(/fogli/);
    expect(e.errori.join('\n')).toMatch(/Neri Paola: manca il codice fiscale/);
  });
  it('ufficio soppresso scartato dal controllo dell\'Agenzia', () => {
    const L = loc();
    const e = generaRli({ loc: L, c: L.contratti[0], imm: L.immobili[0], cfg: { ...cfg, ufficio: 'TSM' }, o: opz({}), oggi: OGGI });
    expect(e.xml).toBeNull();
    expect(e.errori.join('\n')).toMatch(/ufficio di Bra \(TSM\) è stato soppresso il 21\/09\/2014.*Alba, Cuneo/);
    expect(ufficioAttivo('TSE', OGGI)).toBe(true);
    expect(ufficioAttivo('TSM', '2014-09-21')).toBe(true);
    expect(ufficioAttivo('TSM', '2014-09-22')).toBe(false);
  });
  it('adempimenti successivi conformi allo schema', () => {
    const casi: Partial<OpzioniRli>[] = [
      { tipo: 'annualita', annualita: 2027, dataInvio: OGGI },
      { tipo: 'proroga', data: '2032-11-30' },
      { tipo: 'cessione', variazioneId: 'v1' },
      { tipo: 'risoluzione', data: '2026-12-12' },
    ];
    for (const o of casi) {
      const e = genera(o);
      expect(e.errori, o.tipo).toEqual([]);
      expect(e.xml).toContain('<loc:IDTelematico>TSE26T001234000AB</loc:IDTelematico>');
      expect(e.xml).not.toContain('<loc:UfficioCompetente>');
      valida(e.xml!);
    }
    expect(genera({ tipo: 'cessione', variazioneId: 'v1' }).xml).toContain('<loc:Cedente>1</loc:Cedente>');
    expect(genera({ tipo: 'risoluzione', data: '2026-12-12' }).importi.registro).toBe(67);
    const L = loc();
    L.contratti[0].cedolare = true;
    const pr = genera({ tipo: 'proroga', data: '2032-11-30' }, L);
    expect(pr.importi.totale).toBe(0);
    expect(pr.xml).toContain('<loc:TipologiaProroga>2</loc:TipologiaProroga>');
    valida(pr.xml!);
  });
  it('subentro senza imposta', () => {
    const L = loc();
    L.contratti[0].variazioni = [{ id: 'v2', data: '2026-12-10', tipo: 'subentro', parte: 'conduttore', causa: 'decesso', uscenti: ['i2'], entranti: ['i1'], corrispettivo: null }];
    const e = genera({ tipo: 'subentro', variazioneId: 'v2', richiedente: 'i1' }, L);
    expect(e.errori).toEqual([]);
    expect(e.importi.totale).toBe(0);
    expect(e.xml).toContain('<loc:TipologiaSubentro>1</loc:TipologiaSubentro>');
    valida(e.xml!);
  });
  it('allegato PDF e codice di registrazione senza identificativo', () => {
    const L = loc();
    L.contratti[0].identificativo = '';
    const e = genera({ tipo: 'risoluzione', data: '2026-12-12' }, L);
    expect(e.xml).toContain('<loc:Registrazione><loc:UfficioDiRegistrazione>TSE</loc:UfficioDiRegistrazione><loc:Anno>2026</loc:Anno><loc:Serie>3T</loc:Serie><loc:NumeroRegistrazione>1234</loc:NumeroRegistrazione>');
    valida(e.xml!);
    const a = genera({ allegato: { nome: 'contratto.pdf', dati: new TextEncoder().encode('%PDF-1.4 prova') } });
    expect(a.xml).toContain('<reg:FileType>application/pdf</reg:FileType>');
    expect(a.xml).not.toContain('ContrattoNonAllegato');
    valida(a.xml!);
  });
});
