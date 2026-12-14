import { describe, expect, it } from 'vitest';
import { normalizzaDati } from '../src/api';
import { normalizza, normalizzaLoc } from '../src/locazioni';
import { normalizzaCv } from '../src/compravendite';
import { aggiornaPersona, cambiaTipo, codiceFiscaleValido, mancanze, partitaIvaValida, chiaveDoc, chiaveNome, chiavePersona, cognomeNome, daRubrica, dividiNome, pulisciAnagrafica, rubrica, ruoliPersona, separaEmail, separaTelefoni, senzaScheda, suggerisci, unisciTelefoni } from '../src/rubrica';
import { cercaTutto, punteggio } from '../src/ricerca';
import type { AppData, Pratica } from '../src/types';
import { impostaRuolo, normalizzaRubricaCfg, nuovaPersona, ruoliDi } from '../src/contatti';

// dati sintetici
const CF_ROSSI = 'RSSMRA70A01B111X';
const pratica = (id: string, nomi: string[]): Pratica => ({
  id, rif: `P ${id}`, tipo: 'Compravendita', immobile: 'Via Garibaldi 3, Bra', agente: '', aperta: '2026-01-10',
  parti: nomi.map((nome, i) => ({ ruolo: i ? 'Acquirente' : 'Venditore', nome, prov: 1000, perc: null, rate: [] })),
});
const archivio = (): AppData => normalizzaDati({
  loc: {
    ...normalizzaLoc({}),
    proprietari: [normalizza.soggetto({ id: 'p1', nome: 'Rossi Mario', doc: CF_ROSSI, tel: '333 1111111' })],
    inquilini: [normalizza.soggetto({ id: 'i1', nome: 'Verdi Laura', email: 'laura@example.com' })],
    immobili: [normalizza.immobile({ id: 'm1', indirizzo: 'Via Vittorio Emanuele', civico: '12', comune: 'Bra', proprietari: [{ id: 'p1', quota: 100 }] })],
    contratti: [normalizza.contratto({ id: 'c1', rif: 'Rif. 7', immobileId: 'm1', inquilini: ['i1'], stato: 'attivo', inizio: '2026-01-01', scadenza: '2029-12-31' })],
  },
  cv: [normalizzaCv({
    id: 'v1', rif: 'CV 003', immobile: { indirizzo: 'Via Garibaldi', civico: '3', comune: 'Bra' },
    parti: [
      { id: 'x1', ruolo: 'venditore', nome: 'Mario Rossi', tipo: 'Persona fisica', doc: '', tel: '', email: 'mario@example.com', residenza: '', quota: 100 },
      { id: 'x2', ruolo: 'acquirente', nome: 'Neri Paolo', tipo: 'Persona fisica', doc: 'NRIPLA80B02B111Y', tel: '', email: '', residenza: 'Alba', quota: null },
    ],
  })],
  pratiche: [pratica('1', ['Rossi Mario', 'Neri Paolo'])],
});

describe('rubrica', () => {
  it('chiavi normalizzate', () => {
    expect(chiaveNome('Rossi  Mario')).toBe(chiaveNome('mario rossi'));
    expect(chiaveNome('Nicolò D\'Amico')).toBe('amico d nicolo');
    expect(chiaveDoc(' rssmra70a01b111x ')).toBe(CF_ROSSI);
    expect(chiaveDoc('IT01234567890')).toBe('01234567890');
    expect(chiaveDoc('123')).toBe('');
    expect(chiaveDoc('C.F. ' + CF_ROSSI)).toBe(CF_ROSSI);
    expect(chiaveDoc('P. IVA 01234567890')).toBe('01234567890');
    expect(chiaveDoc('Codice fiscale: ' + CF_ROSSI)).toBe(CF_ROSSI);
  });

  it('unisce la stessa persona dalle varie sezioni', () => {
    const r = rubrica(archivio());
    const rossi = r.find(p => p.nome === 'Rossi Mario');
    expect(rossi?.chiave).toBe('d:' + CF_ROSSI);
    // anagrafica (con CF) + parte della compravendita (solo nome) + parte della pratica
    expect(rossi?.fonti.map(f => f.k).sort()).toEqual(['cv', 'pratica', 'proprietario']);
    // i dati mancanti nell'anagrafica vengono dalle altre schede
    expect(rossi?.tel).toBe('333 1111111');
    expect(rossi?.email).toBe('mario@example.com');
    const neri = r.find(p => p.nome === 'Neri Paolo');
    expect(neri?.fonti.length).toBe(2);
    expect(r.length).toBe(3);
  });

  it('non unisce omonimi con codici fiscali diversi', () => {
    const d = archivio();
    d.loc.inquilini.push(normalizza.soggetto({ id: 'i2', nome: 'Mario Rossi', doc: 'RSSMRA90C03B111Z' }));
    const r = rubrica(d).filter(p => chiaveNome(p.nome) === chiaveNome('Mario Rossi'));
    // due persone con CF diversi; le occorrenze senza CF restano a parte (nome ambiguo)
    expect(r.map(p => p.chiave).sort()).toEqual(['d:' + CF_ROSSI, 'd:RSSMRA90C03B111Z', 'n:mario rossi']);
  });

  it('propaga le modifiche in tutte le schede', () => {
    const d = archivio();
    const rossi = rubrica(d).find(p => p.chiave === 'd:' + CF_ROSSI)!;
    const nuovo = { nome: '', cognome: 'Rossi', nomeProprio: 'Mario', tipo: rossi.tipo, doc: CF_ROSSI, telefoni: ['340 2222222'], emails: ['m.rossi@example.com'], residenza: 'Bra, via Roma 1', note: 'cliente storico' };
    const x = aggiornaPersona(d, rossi.fonti, nuovo);
    expect(x.loc.proprietari[0]).toMatchObject({ tel: '340 2222222', email: 'm.rossi@example.com', note: 'cliente storico' });
    expect(x.cv[0].parti[0]).toMatchObject({ nome: 'Rossi Mario', doc: CF_ROSSI, tel: '340 2222222', residenza: 'Bra, via Roma 1' });
    expect(x.cv[0].parti[1].nome).toBe('Neri Paolo');
    expect(x.pratiche[0].parti.map(p => p.nome)).toEqual(['Rossi Mario', 'Neri Paolo']);
    expect(x.loc.inquilini).toEqual(d.loc.inquilini);
    // dopo la modifica resta una sola persona
    expect(rubrica(x).filter(p => p.nome === 'Rossi Mario').length).toBe(1);
    expect(chiavePersona({ nome: 'Rossi Mario', doc: nuovo.doc })).toBe('d:' + CF_ROSSI);
  });

  it('rinomina anche nelle pratiche', () => {
    const d = archivio();
    const neri = rubrica(d).find(p => p.nome === 'Neri Paolo')!;
    const x = aggiornaPersona(d, neri.fonti, { ...neri, nomeProprio: 'Paolo Giovanni' });
    expect(x.pratiche[0].parti[1].nome).toBe('Neri Paolo Giovanni');
    expect(x.cv[0].parti[1].nome).toBe('Neri Paolo Giovanni');
  });

  it('cognome e nome separati, più telefoni ed email', () => {
    const d = archivio();
    const rossi = rubrica(d).find(p => p.chiave === 'd:' + CF_ROSSI)!;
    // senza dati salvati si stima: ultima parola = nome
    expect(rossi).toMatchObject({ cognome: 'Rossi', nomeProprio: 'Mario', telefoni: ['333 1111111'], emails: ['mario@example.com'] });
    const x = aggiornaPersona(d, rossi.fonti, { ...rossi, cognome: 'De Rossi', nomeProprio: 'Mario Luigi', telefoni: ['340 2222222', '', '+39 340 2222222', '0172 123456'], emails: ['a@example.com', 'b@example.com'] });
    expect(x.loc.proprietari[0]).toMatchObject({ nome: 'De Rossi Mario Luigi', cognome: 'De Rossi', nomeProprio: 'Mario Luigi', tel: '340 2222222', altriTel: ['0172 123456'], email: 'a@example.com', altreEmail: ['b@example.com'] });
    expect(x.cv[0].parti[0]).toMatchObject({ nome: 'De Rossi Mario Luigi', cognome: 'De Rossi', altriTel: ['0172 123456'] });
    expect(x.pratiche[0].parti[0].nome).toBe('De Rossi Mario Luigi');
    const dopo = rubrica(x).find(p => p.chiave === 'd:' + CF_ROSSI)!;
    expect(dopo).toMatchObject({ cognome: 'De Rossi', nomeProprio: 'Mario Luigi', telefoni: ['340 2222222', '0172 123456'], emails: ['a@example.com', 'b@example.com'] });
    // i campi sopravvivono alla rilettura dell'archivio
    expect(normalizza.soggetto(JSON.parse(JSON.stringify(x.loc.proprietari[0])))).toMatchObject({ cognome: 'De Rossi', altriTel: ['0172 123456'], altreEmail: ['b@example.com'] });
    // tornando a un solo recapito i campi aggiuntivi spariscono
    const y = aggiornaPersona(x, dopo.fonti, { ...dopo, telefoni: ['340 2222222'], emails: [] });
    expect(y.loc.proprietari[0].altriTel).toBeUndefined();
    expect(y.loc.proprietari[0].email).toBe('');
    // società: nominativo e P. IVA, niente cognome/nome
    const z = aggiornaPersona(y, dopo.fonti, { ...dopo, tipo: 'Società', nome: 'Rossi Immobiliare S.r.l.', doc: '01234567890' });
    expect(z.loc.proprietari[0]).toMatchObject({ nome: 'Rossi Immobiliare S.r.l.', tipo: 'Società' });
    expect(z.loc.proprietari[0].cognome).toBeUndefined();
  });

  it('stima di cognome e nome e confronto dei telefoni', () => {
    expect(dividiNome('De Luca Anna')).toEqual({ cognome: 'De Luca', nomeProprio: 'Anna' });
    expect(dividiNome('Bianchi')).toEqual({ cognome: 'Bianchi', nomeProprio: '' });
    // dati salvati non più coerenti con il nominativo (rinominato altrove): si torna alla stima
    expect(dividiNome('Verdi Carla', 'Rossi', 'Mario')).toEqual({ cognome: 'Verdi', nomeProprio: 'Carla' });
    expect(dividiNome('Mario Rossi', 'Rossi', 'Mario')).toEqual({ cognome: 'Rossi', nomeProprio: 'Mario' });
    expect(unisciTelefoni(['333 111 2222', '+39 3331112222', '0039 333-111-2222', ' '])).toEqual(['333 111 2222']);
  });

  it('suggerimenti per nome o codice fiscale', () => {
    const r = rubrica(archivio());
    expect(suggerisci(r, 'ro').map(p => p.nome)).toEqual(['Rossi Mario']);
    expect(suggerisci(r, 'paolo ner').map(p => p.nome)).toEqual(['Neri Paolo']);
    expect(suggerisci(r, 'NRIPLA').length).toBe(1);
    expect(suggerisci(r, 'r')).toEqual([]);
  });
});

describe('ricerca globale', () => {
  it('punteggio: tutte le parole devono comparire', () => {
    expect(punteggio(['via', 'roma'], 'Via Roma 1', '')).toBe(6);
    expect(punteggio(['roma'], 'Piazza', 'via roma')).toBe(1);
    expect(punteggio(['roma', 'milano'], 'Via Roma', '')).toBe(0);
  });

  it('trova in tutte le sezioni', () => {
    const d = archivio();
    d.attivita.push({ ...d.attivita[0], ...normalizzaDati({ attivita: [{ id: 'a1', title: 'Chiamare Rossi per il rogito', date: '2026-12-20' } as never] }).attivita[0] });
    const tipi = cercaTutto(d, 'rossi').map(r => r.tipo);
    expect(tipi).toEqual(expect.arrayContaining(['persona', 'cv', 'contratto', 'immobile', 'pratica', 'attivita']));
    // per riferimento
    expect(cercaTutto(d, 'cv 003')[0]).toMatchObject({ tipo: 'cv', id: 'v1' });
    expect(cercaTutto(d, 'rif. 7')[0]).toMatchObject({ tipo: 'contratto', id: 'c1' });
    // per codice fiscale
    expect(cercaTutto(d, CF_ROSSI.toLowerCase())[0]).toMatchObject({ tipo: 'persona' });
    // senza accenti e per via
    expect(cercaTutto(d, 'vittorio').some(r => r.tipo === 'immobile')).toBe(true);
    expect(cercaTutto(d, '   ')).toEqual([]);
    expect(cercaTutto(d, 'inesistente')).toEqual([]);
  });

  it('limita i risultati per gruppo', () => {
    const d = archivio();
    for (let i = 0; i < 9; i++)
      d.pratiche.push(pratica('x' + i, ['Bianchi Carla']));
    expect(cercaTutto(d, 'bianchi').filter(r => r.tipo === 'pratica').length).toBe(5);
    expect(cercaTutto(d, 'bianchi', 20).filter(r => r.tipo === 'pratica').length).toBe(9);
  });
});

describe('anagrafiche nei moduli (2.15)', () => {
  it('migrazione: più recapiti nella stessa casella diventano recapiti separati', () => {
    const s = normalizza.soggetto({ id: 'a', nome: 'Bianchi Anna', tel: '335 1111111 / 0172 412345', email: 'anna@x.it; anna.b@y.it' });
    expect(s.tel).toBe('335 1111111');
    expect(s.altriTel).toEqual(['0172 412345']);
    expect(s.email).toBe('anna@x.it');
    expect(s.altreEmail).toEqual(['anna.b@y.it']);
    // testo che non è un elenco di numeri resta com'è
    expect(separaTelefoni('335 1111111 (ore pasti)')).toEqual(['335 1111111 (ore pasti)']);
    expect(separaTelefoni('0172/412345')).toEqual(['0172/412345']);
    expect(separaEmail('anna@x.it (lavoro)')).toEqual(['anna@x.it (lavoro)']);
    const p = normalizzaCv({ id: 'v', parti: [{ id: 'q', ruolo: 'venditore', nome: 'Gialli Luca', tel: '333 1234567, 347 7654321' }] }).parti[0];
    expect([p.tel, ...(p.altriTel || [])]).toEqual(['333 1234567', '347 7654321']);
  });
  it('salvataggio: cognome e nome per le persone fisiche, nominativo per le società', () => {
    const base = { nome: 'De Luca Anna', tipo: 'Persona fisica' as const, doc: '', tel: '', email: '', residenza: '' };
    // scheda delle versioni precedenti: la divisione proposta viene salvata
    expect(cognomeNome(base)).toEqual({ cognome: 'De Luca', nomeProprio: 'Anna' });
    const pf = pulisciAnagrafica({ ...base, nome: 'Rossi Maria Teresa', cognome: 'Rossi', nomeProprio: 'Maria Teresa', tel: '', altriTel: ['333 1', '', '333 1'] });
    expect(pf).toMatchObject({ nome: 'Rossi Maria Teresa', cognome: 'Rossi', nomeProprio: 'Maria Teresa', tel: '333 1' });
    expect(pf.altriTel).toBeUndefined();
    const soc = pulisciAnagrafica({ ...base, ...cambiaTipo(base, 'Società'), nome: ' Immobiliare Srl ' });
    expect(soc).toMatchObject({ nome: 'Immobiliare Srl', tipo: 'Società' });
    expect('cognome' in soc).toBe(false);
    expect(cambiaTipo({ ...base, nome: 'Verdi Laura', tipo: 'Società' }, 'Persona fisica')).toMatchObject({ cognome: 'Verdi', nomeProprio: 'Laura' });
  });
  it('scelta dalla rubrica: copia cognome, nome e tutti i recapiti', () => {
    const d = archivio();
    const d2 = aggiornaPersona(d, rubrica(d).find(p => p.nome === 'Rossi Mario')!.fonti, {
      tipo: 'Persona fisica', nome: '', cognome: 'Rossi', nomeProprio: 'Mario', doc: CF_ROSSI,
      telefoni: ['333 1111111', '0172 999999'], emails: ['mario@example.com', 'm.rossi@lavoro.it'], residenza: 'Bra', note: '',
    });
    const rossi = rubrica(d2).find(p => p.chiave === 'd:' + CF_ROSSI)!;
    const scheda = { nome: 'Ross', tipo: 'Persona fisica' as const, doc: '', tel: '', email: '', residenza: 'Alba' };
    const patch = daRubrica(rossi, scheda);
    expect(patch).toMatchObject({ nome: 'Rossi Mario', cognome: 'Rossi', nomeProprio: 'Mario', doc: CF_ROSSI, tel: '333 1111111', altriTel: ['0172 999999'], email: 'mario@example.com', altreEmail: ['m.rossi@lavoro.it'], residenza: 'Bra' });
  });
});

describe('schede da completare', () => {
  it('controlla codice fiscale e partita IVA', () => {
    expect(codiceFiscaleValido('RSSMRA80A01H501U')).toBe(true);
    expect(codiceFiscaleValido('rssmra80a01h501u')).toBe(true);
    expect(codiceFiscaleValido('RSSMRA80A01H501X')).toBe(false);
    expect(codiceFiscaleValido('RSSMRA80A01H50')).toBe(false);
    expect(partitaIvaValida('12345678903')).toBe(true);
    expect(partitaIvaValida('12345678901')).toBe(false);
  });
  it('elenca i dati mancanti, escluse le persone solo nelle pratiche', () => {
    const d = archivio();
    d.loc.proprietari[0].doc = 'RSSMRA80A01H501U';
    d.loc.proprietari[0].residenza = 'Bra';
    d.loc.proprietari[0].email = 'mario@example.com';
    d.pratiche.push(pratica('2', ['Solo Pratica']));
    const per = (nome: string) => mancanze(rubrica(d).find(p => p.nome === nome)!);
    expect(per('Rossi Mario')).toEqual([]);
    expect(per('Verdi Laura')).toEqual(['doc', 'tel', 'residenza']);
    expect(per('Neri Paolo')).toEqual(['docErrato', 'tel', 'email']);
    expect(per('Solo Pratica')).toEqual([]);
  });
});

describe('scelta dalla rubrica nei moduli (2.16.1)', () => {
  it("un inquilino si può proporre come proprietario, chi è già proprietario no", () => {
    const persone = rubrica(archivio());
    const comeProprietari = senzaScheda(persone, 'proprietario').map(p => p.nome);
    expect(comeProprietari).toContain('Verdi Laura');
    expect(comeProprietari).toContain('Neri Paolo');
    expect(comeProprietari).not.toContain('Rossi Mario');
    const comeInquilini = senzaScheda(persone, 'inquilino').map(p => p.nome);
    expect(comeInquilini).not.toContain('Verdi Laura');
    expect(comeInquilini).toContain('Rossi Mario');
  });
});

describe('ruoli nella scheda della rubrica (2.17)', () => {
  it('Altro con sottocategorie: contatto in rubrica, filtrabile e nella ricerca globale', () => {
    const d = archivio();
    const dati = { tipo: 'Persona fisica' as const, nome: 'Gallo Piero', cognome: 'Gallo', nomeProprio: 'Piero', doc: '', telefoni: ['333 9999999'], emails: [''], residenza: '', note: '' };
    const d2 = nuovaPersona(d, dati, new Set(['altro']), ['Notaio']);
    expect(d2.contatti).toHaveLength(1);
    const p = rubrica(d2).find(x => x.nome === 'Gallo Piero')!;
    expect(p.categorie).toEqual(['Notaio']);
    expect(ruoliPersona(p)).toEqual(['Notaio']);
    expect(cercaTutto(d2, 'notaio').some(r => r.id === p.chiave)).toBe(true);
    // le modifiche dalla rubrica arrivano anche al contatto
    const d3 = aggiornaPersona(d2, p.fonti, { ...dati, residenza: 'Bra' });
    expect(d3.contatti[0].residenza).toBe('Bra');
  });
  it('spuntare Proprietario a un inquilino crea la scheda proprietario con gli stessi dati', () => {
    const d = archivio();
    const p = rubrica(d).find(x => x.nome === 'Verdi Laura')!;
    const dati = { tipo: p.tipo, nome: p.nome, cognome: p.cognome, nomeProprio: p.nomeProprio, doc: p.doc, telefoni: p.telefoni, emails: p.emails, residenza: p.residenza, note: p.note };
    const d2 = impostaRuolo(d, p, dati, 'proprietario', true) as AppData;
    const nuovo = d2.loc.proprietari.find(s => s.nome === 'Verdi Laura')!;
    expect(nuovo.email).toBe('laura@example.com');
    const p2 = rubrica(d2).find(x => x.nome === 'Verdi Laura')!;
    expect([...ruoliDi(p2)].sort()).toEqual(['inquilino', 'proprietario']);
    // l'inquilino ha un contratto: il ruolo non si toglie
    expect(impostaRuolo(d2, p2, dati, 'inquilino', false)).toMatch(/nel contratto Rif\. 7/);
    // cambiato l'inquilino nel contratto, il ruolo si toglie
    const d2b = { ...d2, loc: { ...d2.loc, contratti: d2.loc.contratti.map(c => ({ ...c, inquilini: ['altro'] })) } };
    expect(typeof impostaRuolo(d2b, p2, dati, 'inquilino', false)).toBe('object');
    // il proprietario appena creato non ha immobili: si toglie
    const d3 = impostaRuolo(d2, p2, dati, 'proprietario', false) as AppData;
    expect(d3.loc.proprietari.some(s => s.nome === 'Verdi Laura')).toBe(false);
  });
  it('categorie: sottocategorie modificabili, valori predefiniti negli archivi precedenti', () => {
    expect(normalizzaRubricaCfg(undefined).categorie).toContain('Notaio');
    expect(normalizzaRubricaCfg({ categorie: ['Geometra', ' ', 'Geometra'] }).categorie).toEqual(['Geometra']);
    const d = archivio();
    const p = rubrica(nuovaPersona(d, { tipo: 'Società', nome: 'Edil Srl', cognome: '', nomeProprio: '', doc: '', telefoni: [''], emails: [''], residenza: '', note: '' }, new Set(['altro']), []))
      .find(x => x.nome === 'Edil Srl')!;
    expect(ruoliPersona(p)).toEqual(['Altro']);
  });
});

describe('stesso codice fiscale per nomi diversi (2.17.2)', () => {
  it('viene segnalato e il blocco della spunta dice con quale nome compare nel contratto', () => {
    const d = archivio();
    // codice di Verdi Laura copiato per errore in una nuova scheda di Bianco Anna
    const cf = 'VRDLRA80A41B111Z';
    const d1 = {
      ...d, loc: {
        ...d.loc,
        inquilini: [...d.loc.inquilini.map(s => (s.id === 'i1' ? { ...s, doc: cf } : s)), normalizza.soggetto({ id: 'i9', nome: 'Bianco Anna', doc: cf })],
      },
    };
    const p = rubrica(d1).find(x => x.doc === cf)!;
    expect(p.nomi.sort()).toEqual(['Bianco Anna', 'Verdi Laura']);
    expect(mancanze(p)).toContain('docCondiviso');
    const dati = { tipo: p.tipo, nome: 'Bianco Anna', cognome: '', nomeProprio: '', doc: cf, telefoni: [''], emails: [''], residenza: '', note: '' };
    expect(impostaRuolo(d1, p, dati, 'inquilino', false)).toMatch(/Rif\. 7 come Verdi Laura/);
    // una persona normale non è segnalata
    expect(rubrica(d).find(x => x.nome === 'Neri Paolo')!.nomi).toHaveLength(1);
  });
});
