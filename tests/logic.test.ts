import { describe, expect, it } from 'vitest';
import { normalizzaContatto } from '../src/contatti';
import { createRequire } from 'node:module';
import { days, fmtD, fmtE, fmtE2, numIt, parseImporto, statoVoce, todayISO, defConfig, PREF_DEFAULT } from '../src/logic';
import { nuovaAttivita, scadDefault, seedAttivita } from '../src/scad';
import { metriche, progCfgDefault, seedProgetti } from '../src/progetti';
import {
  adempimentiIniziali, cambiaStato, canoneAdeguato, impostaAdempimento, locCfgDefault, normalizza, normalizzaLoc, proposteIstat, prossimaAnnualita,
  registroContratto, seedLocazioni, applicaIstat,
} from '../src/locazioni';
import {
  costiAcquirente, cvCfgDefault, impostaFase, nuovaCompravendita, scadenzeCv, seedCompravendite, valoriUnioneCv,
} from '../src/compravendite';
import { applicaProposta, inputValido, leggi, promptSistema, STRUMENTI, verificaProposta } from '../src/assistente';
import { parametriDefault } from '../src/calcoli/parametri';
import { seed } from '../src/seed';
import type { AppData, Contratto } from '../src/types';

const TODAY = '2026-10-23';
const cfg = locCfgDefault();

const dati = (): AppData => {
  const pratiche = seed();
  return {
    cv: seedCompravendite(TODAY), cvCfg: cvCfgDefault(), pratiche, progetti: seedProgetti(), config: defConfig(), preferenze: PREF_DEFAULT,
    attivita: seedAttivita(pratiche, TODAY), scad: scadDefault(), progCfg: progCfgDefault(), loc: seedLocazioni(TODAY), locCfg: locCfgDefault(), fisco: parametriDefault(),
    contatti: [normalizzaContatto({ id: 'k1', nome: 'Gallo Piero', tel: '333 9999999', categorie: ['Notaio'] })], rubricaCfg: { categorie: ['Notaio', 'Geometra'] },
  };
};
const contratto = (x: Partial<Contratto> = {}): Contratto => normalizza.contratto({
  id: 'c1', rif: 'Rif. 1', immobileId: '', inquilini: [], tipo: 'Residenziale 4+4', canone: 800, deposito: null, cedolare: false,
  inizio: '2026-10-01', scadenza: '2030-09-30', codiceReg: '', stato: 'attivo', praticaId: '', note: '', adempimenti: [], storico: [], ...x,
});

describe('formati', () => {
  it('importi, date e numeri all\'italiana', () => {
    expect(fmtE(1234567)).toBe('€ 1.234.567');
    expect(fmtE2(1030.55)).toBe('€ 1.030,55');
    expect(numIt(1500)).toBe('1.500');
    expect(numIt(161.39, 2)).toBe('161,39');
    expect(fmtD('2026-10-23')).toBe('23/10/2026');
    expect(days('2026-10-01', '2026-10-23')).toBe(22);
    expect(todayISO(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('importi digitati', () => {
    expect(parseImporto('4.500')).toBe(4500);
    expect(parseImporto('€ 4.500,50')).toBe(4500.5);
    expect(parseImporto('161.39')).toBe(161.39);
    expect(parseImporto('abc')).toBeNaN();
  });
  it('stato delle voci con e senza fatture', () => {
    const v = { id: 'v', voce: 'Provvigione', descr: '', importo: 100, scadenza: '2026-10-01', fattura: null, incasso: null, agente: null, rimborso: 0, modalita: null };
    expect(statoVoce(v, TODAY)).toBe('ritardo');
    expect(statoVoce({ ...v, fattura: { n: '1', data: '2026-10-02' } }, TODAY)).toBe('fatturata');
    expect(statoVoce({ ...v, fattura: { n: '1', data: '2026-10-02' } }, TODAY, false)).toBe('ritardo');
    expect(statoVoce({ ...v, incasso: '2026-10-05' }, TODAY)).toBe('incassata');
  });
});

describe('locazioni', () => {
  it('adempimenti iniziali con termini che slittano', () => {
    const c = contratto();
    const ad = adempimentiIniziali(c, cfg, TODAY);
    expect(ad.map(a => a.tipo)).toEqual(['registrazione', 'imposta', 'disdetta', 'scadenza']);
    // 31/10/2026 è sabato (e l'1/11 festivo): slitta al 2/11; l'annualità 2027 scade 30 giorni dopo l'anniversario
    expect(ad[0].scadenza).toBe('2026-11-02');
    expect(ad[1].scadenza).toBe('2027-11-02');
    expect(adempimentiIniziali({ ...c, registro: { tipo: 'abitativo', concordato: false, unica: true } }, cfg, TODAY).map(a => a.tipo)).toEqual(['registrazione', 'disdetta', 'scadenza']);
    expect(adempimentiIniziali({ ...c, cedolare: true, codiceReg: '3T/1/2026' }, cfg, TODAY).map(a => [a.tipo, a.stato])).toEqual([['registrazione', 'completato'], ['disdetta', 'da_fare'], ['scadenza', 'da_fare']]);
  });
  it('ciclo di stato e annualità successiva', () => {
    const c0 = contratto({ inizio: '2025-03-10', scadenza: '2029-03-09', adempimenti: [{ id: 'x', tipo: 'imposta', etichetta: '', scadenza: '2026-03-10', stato: 'da_fare', completatoIl: null, note: '' }] });
    const c1 = cambiaStato(c0, 'x', cfg, TODAY);
    expect(c1.adempimenti[0].stato).toBe('in_corso');
    const c2 = cambiaStato(c1, 'x', cfg, TODAY);
    expect(c2.adempimenti.length).toBe(2);
    expect(c2.adempimenti[1].scadenza).toBe('2027-04-09');
    expect(prossimaAnnualita({ inizio: '2025-03-10', scadenza: '2027-03-09' }, '2026-12-01')).toBeNull();
  });
  it('imposta di registro per adempimento', () => {
    const c = contratto();
    const reg = { tipo: 'registrazione', scadenza: '2026-10-31' }, ann2 = { tipo: 'imposta', scadenza: '2027-11-02' };
    expect(impostaAdempimento({ ...c, canone: 100 }, reg)).toBe(67);
    expect(impostaAdempimento({ ...c, canone: 100 }, ann2)).toBe(24);
    expect(impostaAdempimento({ ...c, canone: 800 }, reg)).toBe(192);
    expect(impostaAdempimento({ ...c, canone: 800, tipo: 'Residenziale 3+2' }, reg)).toBe(134);
    expect(impostaAdempimento({ ...c, canone: 800, cedolare: true }, reg)).toBeNull();
    expect(registroContratto({ tipo: 'Commerciale 6+6' }, { categoria: 'C/1', tipologia: 'Negozio' }).tipo).toBe('non_abitativo');
  });
  it('adeguamento ISTAT', () => {
    expect(canoneAdeguato(650, 1.6, 75)).toBe(657.8);
    expect(canoneAdeguato(650, 1.6, 100)).toBe(660.4);
    expect(canoneAdeguato(1000, -1, 100)).toBe(1000);
    expect(canoneAdeguato(1000, -1, 100, true)).toBe(990);
    const L = { ...normalizzaLoc({}), contratti: [contratto({ inizio: '2024-11-01', scadenza: '2028-10-31', canone: 650 })] };
    const cfgIstat = { ...cfg, indiciIstat: [{ mese: '2026-10', variazione: 1.6 }] };
    const [p] = proposteIstat(L, cfgIstat, TODAY);
    expect([p.ann, p.mese, p.nuovo]).toEqual(['2026-11-01', '2026-10', 657.8]);
    const c = applicaIstat(L.contratti[0], p, cfgIstat, TODAY);
    expect([c.canone, c.ultimoIstat]).toEqual([657.8, '2026-11-01']);
    expect(proposteIstat({ ...L, contratti: [c] }, cfgIstat, TODAY)).toEqual([]);
  });
});

describe('compravendite', () => {
  it('nuova trattativa, fasi e scadenza della registrazione del compromesso', () => {
    const cvCfg = cvCfgDefault();
    const c = nuovaCompravendita(cvCfg, [], TODAY);
    expect(c.rif).toBe('CV 001');
    const c2 = impostaFase(c, cvCfg, 'compromesso', TODAY);
    expect(c2.fase).toBe('compromesso');
    const s = scadenzeCv([{ ...c2, compromesso: { ...c2.compromesso, data: '2026-10-02' } }], cvCfg, TODAY);
    expect(s.find(x => x.tipo === 'registrazione')?.data).toBe('2026-11-02');
  });
  it('costi per l\'acquirente con scomputo del compromesso', () => {
    const c = { ...nuovaCompravendita(cvCfgDefault(), [], TODAY), prezzoTrattato: 200000, immobile: { ...nuovaCompravendita(cvCfgDefault(), [], TODAY).immobile, categoria: 'A/2', rc: 600 } };
    const k = costiAcquirente({ ...c, compromesso: { ...c.compromesso, caparra: 20000 } });
    // 600 × 1,05 × 110 × 2% = 1386, meno 0,5% di 20.000
    expect(k.imposte?.registro).toBe(1386);
    expect(k.scomputo).toBe(100);
    expect(k.totale).toBe(1386 + 100 - 100);
  });
  it('stampa unione', () => {
    const v = valoriUnioneCv(seedCompravendite(TODAY)[1], TODAY);
    expect(v['prezzo.richiesto']).toBe('265.000,00');
    expect(v.oggi).toBe('23/10/2026');
  });
});

describe('scadenziario e progetti', () => {
  it('nuova attività con i valori predefiniti', () => {
    const a = nuovaAttivita(scadDefault(), TODAY, { title: 'Prova' });
    expect([a.title, a.date, a.prio, a.status]).toEqual(['Prova', TODAY, 'media', 'todo']);
  });
  it('metriche dei progetti', () => {
    for (const p of seedProgetti()) {
      const m = metriche(p);
      expect(Number.isFinite(m.costoInvestito)).toBe(true);
    }
  });
});

describe('assistente AI', () => {
  it('strumenti e lettura dei dati', () => {
    const d = dati();
    expect(STRUMENTI.every(t => t.input_schema.required.length === Object.keys(t.input_schema.properties).length)).toBe(true);
    expect(inputValido('leggi_locazioni', { solo_attivi: true })).toBeNull();
    expect(inputValido('leggi_locazioni', {})).toMatch(/Manca/);
    const loc = leggi('leggi_locazioni', { solo_attivi: true }, d, TODAY) as unknown[];
    expect(loc.length).toBe(d.loc.contratti.filter(c => c.stato === 'attivo').length);
    expect(promptSistema(d, TODAY)).toContain('23/10/2026');
  });
  it('strumenti di calcolo', () => {
    const d = dati();
    expect(leggi('calcola_ravvedimento', { caso: 'tardiva_registrazione', imposta: 168, data_riferimento: '2026-01-12', data_versamento: '2026-04-20', cedolare_secca: false }, d, TODAY)).toMatchObject({ sanzione_ridotta: '€ 27,78', totale: '€ 196,28' });
    expect(leggi('calcola_imposte_acquisto', { prezzo: 150000, categoria: 'A/2', rendita: 500, prima_casa: true, venditore: 'privato', mutuo: 100000 }, d, TODAY)).toMatchObject({ registro: '€ 1.155,00', imposta_sostitutiva_mutuo: '€ 250,00', totale: '€ 1.505,00' });
    expect(leggi('calcola_compromesso', { caparra: 20000, acconti: 0, data_firma: '2026-09-01', data_registrazione: '2026-10-20', vendita_con_iva: false }, d, TODAY)).toMatchObject({ imposta_registro: '€ 300,00', registrare_entro: '01/10/2026', ravvedimento: { giorni_di_ritardo: 19 } });
    expect(leggi('calcola_mutuo', { importo: 100000, tan: 3, anni: 20 }, d, TODAY)).toMatchObject({ rata_mensile: '€ 554,60' });
  });
  it('proposte: verifica e applicazione', () => {
    const d = dati();
    const c = d.loc.contratti.find(x => x.stato === 'attivo')!;
    const p = { id: 'p1', tipo: 'proponi_attivita', dati: { titolo: 'Chiamare il notaio', data: '2026-10-30', priorita: 'alta', note: '', collegamento: c.rif } } as const;
    expect(verificaProposta(p, d)).toBeNull();
    const d1 = applicaProposta(d, p, TODAY);
    expect(d1.attivita.at(-1)).toMatchObject({ title: 'Chiamare il notaio', date: '2026-10-30', prio: 'alta', contrattoId: c.id });
  });
});

describe('archivio SQLite', () => {
  it('scrive e rilegge tutto', async () => {
    const require = createRequire(import.meta.url);
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const { Store } = require('../dist-electron/electron/store.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conti-'));
    const s1 = new Store(path.join(dir, 'archivio.db'));
    await s1.open();
    const d = dati();
    s1.write(d);
    // riapre il file da zero
    const s2 = new Store(path.join(dir, 'archivio.db'));
    await s2.open();
    expect(s2.read()).toEqual(JSON.parse(JSON.stringify(d)));
  });
  it('salva una copia al primo avvio di una nuova versione', async () => {
    const require = createRequire(import.meta.url);
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const { Store } = require('../dist-electron/electron/store.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conti-'));
    const file = path.join(dir, 'archivio.db');
    const agg = path.join(dir, 'backup', 'aggiornamenti');
    const s1 = new Store(file);
    await s1.open('2.11.1'); // archivio nuovo: niente da copiare
    s1.write(dati());
    expect(fs.existsSync(agg)).toBe(false);
    await new Store(file).open('2.11.1'); // stessa versione: nessuna copia
    expect(fs.existsSync(agg)).toBe(false);
    await new Store(file).open('2.13.0');
    const copie = fs.readdirSync(agg);
    expect(copie).toHaveLength(1);
    expect(copie[0]).toMatch(/prima della 2\.13\.0 \(da 2\.11\.1\)\.db$/);
    expect(fs.readFileSync(path.join(agg, copie[0])).length).toBeGreaterThan(0);
    await new Store(file).open('2.13.0');
    expect(fs.readdirSync(agg)).toHaveLength(1);
  });
});
