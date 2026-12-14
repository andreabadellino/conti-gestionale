import { describe, expect, it } from 'vitest';
import { estrai, cfCoerente } from '../src/importa';
import { applica, leggiContatti, nomeDaCartella, pianifica, raggruppa, rigaDa, ruoloFile, type FileCartella } from '../src/importaMassa';
import { normalizzaDati } from '../src/api';
import type { DocumentoLetto } from '../src/pdftesto';

// Persone e codici fiscali inventati
const ROSSI = 'RSSMRA60A01A001V';
const BIANCHI = 'BNCLRA62B41A001R';
const VERDI = 'VRDPLA90C10A001U';
const NERI = 'NREGLI95D50A001D';

const doc = (nome: string, testo: string): DocumentoLetto => ({ nome, pagine: [{ testo, ocr: false, confidenza: null }], testo, ocr: false, confidenza: null });

const contratto = (inq: string, cfInq: string, dal: string, al: string, euro = '450,00') => doc('Contratto di locazione.docx', `CONTRATTO DI LOCAZIONE PER IMMOBILE AD USO ABITAZIONE
I Locatori Sig. Rossi Mario nato a Abano (PD) il 01/01/1960 C.F. ${ROSSI} e la Sig.ra Bianchi Laura nata a Abano (PD) il 01/02/1962 C.F. ${BIANCHI} entrambi residenti in Abano via Roma n. 1 dichiarano di concedere in locazione, come infatti concedono, al Sig. ${inq} nato a Abano (PD) il 10/03/1990 C.F. ${cfInq} che accetta, l'unità immobiliare sita nel comune di Abano Terme (PD), via Verdi n. 5 così descritta: appartamento al piano primo.
Dati catastali:
Appartamento Fg. 6 Part. 806 Sub. 11 Cat. A/2 Cl. 1 vani 4 R.C. 194,19
Posto auto Fg. 6 Part. 806 Sub. 17 Cat. C/7 Cl. 1 mq. 39 R.C. 11,28
1) DURATA . la locazione avrà la durata di anni quattro con inizio dal ${dal} e scadenza al ${al}. il contratto è prorogato di diritto di anni quattro.
2) CANONE . canone annuo di Euro 5.400,00 da pagarsi in rate mensili anticipate di Euro ${euro} ciascuna. IBAN : IT60X0542811101000000123456
4) DEPOSITO CAUZIONALE. il Conduttore ha corrisposto ai Locatori la somma di Euro 900,00 non imputabile.
Per il seguente contratto i Locatori intendono esercitare l'opzione per la tassazione dei canoni di locazione con l'imposta sostitutiva "Cedolare Secca".
Letto, approvato e sottoscritto in Abano, li 01/06/2022`);

const ricevuta = (cfInq: string, dal: string, al: string, id: string) => doc('Registrazione.pdf', `RICEVUTA DI AVVENUTA REGISTRAZIONE CONTRATTI DI LOCAZIONE (mod.RLI12)
Il contratto e' stato registrato il 15/06/2022 al n. 003336-serie 3T
e codice identificativo ${id}.
Durata dal ${dal} al ${al} Data di stipula 01/06/2022
Importo del canone 5.400,00 n.fogli 1 n.copie 2
SOGGETTI DESTINATARI DEGLI EFFETTI GIURIDICI DEL CONTRATTO
001 ${ROSSI} A 001 ${cfInq} B
002 ${BIANCHI} A
Risulta contestualmente esercitata l'opzione/revoca per la cedolare secca
-N.progr. 001 Categoria cat. A2 Rendita cat. 194,19
Ubicato nel comune di ABANO TERME Prov. PD
VIA VERDI 5`);

const risoluzione = (id: string, il: string) => doc('Risoluzione.pdf', `RICEVUTA DI PRESENTAZIONE ADEMPIMENTI SUCCESSIVI
In data 05/07/2024 il sistema informativo dell'Agenzia delle Entrate ha
acquisito con protocollo 123 la comunicazione di
risoluzione (codice 4) di un contratto di locazione in data ${il}
Codice identificativo del contratto registrato: ${id}.`);

describe('lettura dei contratti', () => {
  it('due locatori prima di «concedono», il conduttore dopo; pertinenze e IBAN', () => {
    const e = estrai([contratto('Verdi Paolo', VERDI, '01/07/2022', '30/06/2026')]);
    expect(e.campi['loc.nome'].v).toBe('Rossi Mario');
    expect(e.campi['inq.nome'].v).toBe('Verdi Paolo');
    expect(e.altri).toEqual([expect.objectContaining({ ruolo: 'loc', nome: 'Bianchi Laura', cf: BIANCHI })]);
    expect(e.pertinenze).toEqual([{ descrizione: 'Posto auto', categoria: 'C/7', rc: 11.28, foglio: '6', particella: '806', sub: '17' }]);
    expect(e.campi['imm.sub'].v).toBe('11');
    expect(e.campi['con.iban'].v).toBe('IT60X0542811101000000123456');
  });

  it('ricevuta di risoluzione: data e codice, non è una proroga', () => {
    const e = estrai([risoluzione('TSE22T003336000PG', '30/06/2024')]);
    expect(e.documenti[0].tipi).toEqual(['risoluzione']);
    expect(e.campi['con.risoluzioneIl'].v).toBe('2024-06-30');
    expect(e.campi['con.risoluzioneComunicataIl'].v).toBe('2024-07-05');
    expect(e.campi['con.prorogaIl']).toBeUndefined();
  });

  it('contratto di altre persone rispetto alla ricevuta: scartato', () => {
    const e = estrai([ricevuta(NERI, '01/07/2022', '30/06/2026', 'TSE22T003336000PG'), contratto('Verdi Paolo', VERDI, '01/01/2022', '31/12/2025')]);
    expect(e.contrattoDiverso).toBe(true);
    expect(e.campi['inq.nome']).toBeUndefined();
    expect(e.campi['inq.cf'].v).toBe(NERI);
    expect(e.campi['con.inizio'].v).toBe('2022-07-01');
  });

  it('codice fiscale e nome', () => {
    expect(cfCoerente('Rossi Mario', ROSSI)).toBe(true);
    expect(cfCoerente('Mario Rossi', ROSSI)).toBe(true);
    expect(cfCoerente('Ronco Mario', ROSSI)).toBe(false);
    expect(cfCoerente('Verdi Paolo', ROSSI)).toBe(false);
  });
});

describe('importazione da una cartella', () => {
  const f = (rel: string): FileCartella => ({ percorso: `C:/Contratti/${rel}`, rel, nome: rel.split('/').pop()!, dimensione: 1 });

  it('riconosce i file e raggruppa per cartella', () => {
    expect(ruoloFile('(non firmato) Contratto di locazione ROSSI_VERDI.doc')).toBe('contratto');
    expect(ruoloFile('Contratto ACQUA (firmato) - Verdi.pdf')).toBe('altro');
    expect(ruoloFile('Registrazione - ROSSI_VERDI.pdf')).toBe('registrazione');
    expect(ruoloFile('Cessazione TARI - Verdi.pdf')).toBe('altro');
    expect(ruoloFile('Risoluzione Verdi.pdf')).toBe('risoluzione');
    expect(ruoloFile('Contatti di entrambe le parti.docx')).toBe('contatti');
    const g = raggruppa([
      f('PALAZZINA A/BILOCALE (DX)/VERDI/(firmato) Contratto di locazione.pdf'),
      f('PALAZZINA A/BILOCALE (DX)/VERDI/(non firmato) Contratto di locazione.docx'),
      f('PALAZZINA A/BILOCALE (DX)/VERDI/Registrazione.pdf'),
      f('PALAZZINA A/BILOCALE (DX)/VERDI/DOC - Verdi.pdf'),
      f('PALAZZINA A/BILOCALE (DX)/APE.pdf'),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].unita).toBe('PALAZZINA A/BILOCALE (DX)');
    expect(g[0].contratti.map((x) => x.nome)).toEqual(['(non firmato) Contratto di locazione.docx', '(firmato) Contratto di locazione.pdf']);
    expect(nomeDaCartella(g[0].unita)).toBe('Palazzina a · Bilocale (DX)');
  });

  it('contatti del conduttore', () => {
    expect(leggiContatti('LOCATORI\n- COGNOME: ROSSI\nCONDUTTORE\nI.\n- COGNOME: NERI\n- NOME: GIULIA\n- CELL.: 333/1234567\n- E-MAIL: giulia@example.com')).toEqual([{ cognome: 'NERI', nome: 'GIULIA', tel: '333/1234567', email: 'giulia@example.com' }]);
  });

  it('un immobile e due proprietari per più contratti; risoluzione e fine presunta', () => {
    const g1 = { cartella: 'A/BILO/VERDI', unita: 'A/BILO', files: [f('A/BILO/VERDI/Contratto di locazione.docx')], ricevute: [], contratti: [], contatti: [] };
    const g2 = { cartella: 'A/BILO/NERI', unita: 'A/BILO', files: [f('A/BILO/NERI/Contratto di locazione.docx')], ricevute: [], contratti: [], contatti: [] };
    const g3 = { cartella: 'A/BILO/ALTRO', unita: 'A/BILO', files: [], ricevute: [], contratti: [], contatti: [] };
    const r1 = rigaDa(g1, estrai([contratto('Verdi Paolo', VERDI, '01/07/2018', '30/06/2022', '400,00')]), ['Contratto di locazione.docx'], []);
    const r2 = rigaDa(g2, estrai([ricevuta(NERI, '01/07/2022', '30/06/2026', 'TSE22T003336000PG'), contratto('Neri Giulia', NERI, '01/07/2022', '30/06/2026'), risoluzione('TSE22T003336000PG', '30/06/2024')]), ['Registrazione.pdf'], []);
    // solo la ricevuta, senza nome: il nome viene dal foglio dei contatti
    const r3 = rigaDa(g3, estrai([ricevuta('BNCGLC80A01A001P', '01/09/2024', '31/08/2028', 'TSE24T000001000AA')]), [], [{ cognome: 'BIANCO', nome: 'GIANLUCA', tel: '', email: '' }]);
    const data = normalizzaDati({});
    const p = pianifica(data, [r1, r2, r3], '2026-12-14');
    expect(p.immobiliNuovi).toHaveLength(1);
    expect(p.immobiliNuovi[0]).toMatchObject({ nome: 'A · Bilo', sub: '11', pertinenze: [expect.objectContaining({ descrizione: 'Posto auto', sub: '17', foglio: '' })] });
    expect(p.immobiliNuovi[0].proprietari.map((q) => q.quota)).toEqual([50, 50]);
    expect(p.proprietariNuovi.map((s) => s.nome)).toEqual(['Rossi Mario', 'Bianchi Laura']);
    const [e1, e2, e3] = p.righe;
    expect(e1.contratto).toMatchObject({ stato: 'cessato', cessatoIl: '2022-06-30', inizio: '2018-07-01', canone: 400 });
    expect(e1.finePresunta).toBe(true);
    expect(e2.contratto).toMatchObject({ stato: 'cessato', cessatoIl: '2024-06-30', risolto: true, identificativo: 'TSE22T003336000PG', iban: 'IT60X0542811101000000123456' });
    expect(e2.contratto!.adempimenti.find((a) => a.tipo === 'risoluzione')).toMatchObject({ stato: 'completato', completatoIl: '2024-07-05' });
    expect(e2.contratto!.adempimenti.some((a) => a.stato === 'da_fare')).toBe(false);
    expect(e3.inquilini[0].nome).toBe('Bianco Gianluca');
    expect(e3.avvisi.join(' ')).toMatch(/foglio dei contatti/);
    expect(e3.contratto).toMatchObject({ stato: 'attivo', canone: 450, immobileId: p.immobiliNuovi[0].id });
    const d = applica(data, p, [r1, r2, r3]);
    expect(d.loc.contratti.map((c) => c.rif)).toEqual(['Rif. 1', 'Rif. 2', 'Rif. 3']);
    expect(d.loc.proprietari).toHaveLength(2);
    expect(d.loc.inquilini).toHaveLength(3);
    // seconda importazione degli stessi documenti: tutto già presente, schede riusate
    const p2 = pianifica(d, [r2], '2026-12-14');
    expect(p2.righe[0].stato).toBe('presente');
  });

  it('stesso codice fiscale con nomi diversi e codice che non corrisponde al nome', () => {
    const g = (c: string) => ({ cartella: c, unita: '', files: [], ricevute: [], contratti: [], contatti: [] });
    const r1 = rigaDa(g('X'), estrai([contratto('Verdi Paolo', VERDI, '01/07/2022', '30/06/2026')]), [], []);
    const r2 = rigaDa(g('Y'), estrai([contratto('Gialli Anna', VERDI, '01/07/2020', '30/06/2024')]), [], []);
    r2.val['imm.sub'] = '12';
    const p = pianifica(normalizzaDati({}), [r1, r2], '2026-12-14');
    expect(p.righe[1].avvisi.join(' ')).toMatch(/stesso codice fiscale .* nomi diversi/i);
    // archivio con lo stesso C.F. sotto un altro nome
    const data = normalizzaDati({ loc: { proprietari: [], inquilini: [{ id: 'q', nome: 'Gialli Anna', doc: `C.F. ${VERDI}` }], immobili: [], contratti: [] } as never });
    const p2 = pianifica(data, [r1], '2026-12-14');
    expect(p2.righe[0].avvisi.join(' ')).toMatch(/in archivio è di «Gialli Anna»/);
    expect(p2.inquiliniNuovi).toHaveLength(0);
  });
});
