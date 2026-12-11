import { describe, expect, it } from 'vitest';
import { aggiungiDaTesto, analizza, applicaModello, bozza, completa, controllaRitardi, importaTodo, prossimaData, soddisfa } from '../src/attivita';
import { normalizzaAttivita, normalizzaScad, nuovaAttivita, ordina, scadDefault } from '../src/scad';
import type { Attivita } from '../src/types';

const OGGI = '2026-12-11'; // venerdì
const cfg = scadDefault();

describe('inserimento rapido', () => {
  it('riconosce data, ora, priorità, lista ed etichette', () => {
    const p = analizza('Chiamare Rossi domani alle 9 p1 @telefonate #lavoro', cfg, OGGI);
    expect(p.title).toBe('Chiamare Rossi');
    expect(p.date).toBe('2026-12-12');
    expect(p.time).toBe('09:00');
    expect(p.prio).toBe('alta');
    expect(p.cat).toBe('lavoro');
    expect(p.labels).toEqual(['telefonate']);
  });
  it('date in parole e numeri', () => {
    expect(analizza('x dopodomani', cfg, OGGI).date).toBe('2026-12-13');
    expect(analizza('x tra 3 giorni', cfg, OGGI).date).toBe('2026-12-14');
    expect(analizza('x lunedì', cfg, OGGI).date).toBe('2026-12-14');
    expect(analizza('x venerdì', cfg, OGGI).date).toBe('2026-12-18');
    expect(analizza('x 15 marzo', cfg, OGGI).date).toBe('2027-03-15');
    expect(analizza('x 20/12', cfg, OGGI).date).toBe('2026-12-20');
    expect(analizza('x 15:30', cfg, OGGI)).toMatchObject({ date: OGGI, time: '15:30', title: 'x' });
    expect(analizza('Senza nulla', cfg, OGGI)).toMatchObject({ date: null, title: 'Senza nulla' });
  });
  it('ricorrenze ed etichette nuove', () => {
    const p = analizza('Palestra ogni lunedì @sport', cfg, OGGI);
    expect(p.recur).toEqual({ type: 'dow', dow: 1 });
    expect(p.date).toBe('2026-12-14');
    expect(p.nuoveEtichette).toEqual(['sport']);
  });
});

describe('ricorrenze e completamento', () => {
  it('prossima data', () => {
    expect(prossimaData({ type: 'month' }, '2026-01-31', '2026-01-31')).toBe('2026-02-28');
    expect(prossimaData({ type: 'weekdays' }, OGGI, OGGI)).toBe('2026-12-14');
    expect(prossimaData({ type: 'day' }, '2026-12-01', OGGI)).toBe('2026-12-12');
  });
  it('un\'attività ricorrente passa alla prossima scadenza', () => {
    const a = nuovaAttivita(cfg, OGGI, { title: 'Report', recur: { type: 'week' }, subs: [{ id: 's', text: 'a', done: true }] });
    const r = completa({ attivita: [a], scad: cfg }, a.id, OGGI)!;
    expect(r.b.attivita[0]).toMatchObject({ status: 'todo', date: '2026-12-18' });
    expect(r.b.attivita[0].subs[0].done).toBe(false);
  });
  it('senza data in fondo', () => {
    const x = [nuovaAttivita(cfg, OGGI, { date: '' }), nuovaAttivita(cfg, OGGI, { date: '2027-01-01' })].sort(ordina);
    expect(x[1].date).toBe('');
  });
});

describe('regole e modelli', () => {
  it('telefonate in evidenza quando si aggiunge', () => {
    const r = aggiungiDaTesto({ attivita: [], scad: cfg }, 'Chiamare Bianchi @telefonate', OGGI)!;
    expect(r.a.prio).toBe('media');
    expect(r.msg).toContain('Telefonate in evidenza');
  });
  it('dopo il sopralluogo crea il richiamo, collegato alla stessa pratica', () => {
    const a = nuovaAttivita(cfg, OGGI, { title: 'Sopralluogo Via Roma', praticaId: 'p1' });
    const r = completa({ attivita: [a], scad: cfg }, a.id, OGGI)!;
    const nuova = r.b.attivita.find(x => x.title.startsWith('Chiamare il proprietario'))!;
    expect(nuova).toMatchObject({ date: '2026-12-13', praticaId: 'p1', labels: ['telefonate'] });
  });
  it('il modello post-rogito non riparte completando i suoi passi', () => {
    const a = nuovaAttivita(cfg, OGGI, { title: 'Rogito Via Cavour', compravenditaId: 'cv1' });
    const r = completa({ attivita: [a], scad: cfg }, a.id, OGGI)!;
    const passi = r.b.attivita.filter(x => x.auto.modello === 'tpl-rogito');
    expect(passi).toHaveLength(4);
    expect(passi[0]).toMatchObject({ title: 'Emettere fattura provvigione — Rogito Via Cavour', date: '2026-12-12', compravenditaId: 'cv1' });
    const r2 = completa(r.b, passi[0].id, OGGI)!;
    expect(r2.b.attivita).toHaveLength(5);
  });
  it('applica un modello con le scadenze dei passi', () => {
    const b = bozza({ attivita: [], scad: cfg });
    const n = applicaModello(b, cfg.modelli[0], 'Via Roma 12, Bra', OGGI, { praticaId: 'p9' });
    expect(n.map(x => x.date)).toEqual(['2026-12-11', '2026-12-13', '2026-12-14', '2026-12-16', '2026-12-25']);
    expect(b.scad.modelli[0].usi).toBe(1);
  });
  it('condizioni', () => {
    const a = nuovaAttivita(cfg, OGGI, { title: 'Chiamare', prio: 'alta', labels: ['telefonate'], date: '2026-12-01' });
    expect(soddisfa(a, 'p1 & @telefonate', cfg, OGGI)).toBe(true);
    expect(soddisfa(a, 'in ritardo & !chiamare', cfg, OGGI)).toBe(false);
    expect(soddisfa(a, 'p3 | #lavoro', cfg, OGGI)).toBe(true);
  });
  it('regola "in ritardo" una sola volta per scadenza', () => {
    const scad = { ...cfg, regole: cfg.regole.map(r => (r.id === 'r-ritardo' ? { ...r, on: true } : r)) };
    const a = nuovaAttivita(scad, OGGI, { title: 'x', prio: 'bassa', date: '2026-12-05' });
    const r = controllaRitardi({ attivita: [a], scad }, OGGI)!;
    expect(r.b.attivita[0].prio).toBe('alta');
    expect(controllaRitardi(r.b, OGGI)).toBeNull();
  });
});

describe('importazione dalla To-do Conti', () => {
  const todo = {
    projects: [
      { id: 'inbox', name: 'Posta in arrivo', color: '#5A5448', sections: [] },
      { id: 'agenzia', name: 'Agenzia', color: '#3E5870', sections: [{ id: 's1', name: 'In corso' }] },
      { id: 'lav', name: 'Lavoro', color: '#B8634A', sections: [] },
    ],
    labels: [{ id: 'telefonate', name: 'telefonate', color: '#3E5870' }, { id: 'x1', name: 'urgente', color: '#A8412E' }],
    tasks: [
      { id: 't1', title: 'Pratica Rossi', projectId: 'agenzia', sectionId: 's1', priority: 1, date: '2026-12-20', time: '10:00', labels: ['x1'], done: false, comments: [{ id: 'c', text: 'ciao', at: 1765000000000 }], desc: 'nota', order: 1 },
      { id: 't2', title: 'Visura', parentId: 't1', projectId: 'agenzia', priority: 4, date: '2026-12-15', done: false, order: 2 },
      { id: 't3', title: 'Leggere', projectId: 'lav', priority: 4, date: null, recur: { type: 'day' }, done: false, order: 3 },
      { id: 't4', title: 'Fatta', projectId: 'inbox', priority: 3, date: '2026-12-01', done: true, doneAt: 1764600000000, order: 4 },
    ],
    templates: [{ id: 'tp', name: 'Mio modello', projectId: 'agenzia', priority: 2, subs: [{ title: 'Passo', offset: 1 }] }],
    rules: [{ id: 'r', name: 'Sposta', on: true, trigger: 'add', cond: '@urgente', action: 'move', value: 'agenzia|s1' }],
    layouts: { 'project:agenzia': 'board' },
  };
  it('porta liste, sezioni, etichette, attività, modelli e regole', () => {
    const e = importaTodo({ attivita: [], scad: cfg }, todo, OGGI);
    expect(e).toMatchObject({ attivita: 3, liste: 2, etichette: 1, modelli: 1, regole: 1 });
    const ag = e.b.scad.cats.find(c => c.label === 'Agenzia')!;
    expect(ag).toMatchObject({ board: 'sezione', palette: 'ardesia' });
    const t1 = e.b.attivita.find(a => a.title === 'Pratica Rossi')!;
    expect(t1).toMatchObject({ cat: ag.id, sezioneId: ag.sezioni[0].id, prio: 'alta', date: '2026-12-20', time: '10:00', notes: 'nota' });
    expect(t1.subs).toEqual([{ id: expect.any(String), text: 'Visura (entro il 15/12)', done: false }]);
    expect(t1.commenti[0].testo).toBe('ciao');
    expect(e.b.attivita.find(a => a.title === 'Leggere')).toMatchObject({ cat: 'lavoro', recur: { type: 'day' }, date: '' });
    expect(e.b.attivita.find(a => a.title === 'Fatta')).toMatchObject({ status: 'done', prio: 'bassa' });
    expect(e.b.scad.regole.at(-1)).toMatchObject({ action: 'move', value: `${ag.id}|${ag.sezioni[0].id}` });
    expect(e.b.scad.todo).toBe('fatto');
  });
});

describe('compatibilità', () => {
  it('attività e impostazioni delle versioni precedenti', () => {
    const vecchia = { id: 'a', title: 't', date: '2026-01-01', cat: 'lavoro', prio: 'media', status: 'todo', reminder: 'Nessuno', notes: '', subs: [], praticaId: '', progettoId: '', contrattoId: '', compravenditaId: '', completedAt: null } as unknown as Attivita;
    expect(normalizzaAttivita(vecchia)).toMatchObject({ time: '', recur: null, labels: [], commenti: [], sezioneId: '', auto: {} });
    const s = normalizzaScad({ cats: [{ id: 'x', label: 'X', palette: 'bosco' }], defaultCat: 'x' });
    expect(s.cats[0]).toMatchObject({ sezioni: [], board: 'stato' });
    expect(s.modelli.length).toBe(3);
    expect(s.todo).toBe('proponi');
  });
});

describe('archivio', () => {
  it('salva e rilegge ora, ricorrenza, etichette, commenti, sezione e impostazioni', async () => {
    const { createRequire } = await import('node:module');
    const require = createRequire(import.meta.url);
    const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
    const { Store } = require('../dist-electron/electron/store.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conti-att-'));
    const s1 = new Store(path.join(dir, 'archivio.db'));
    await s1.open();
    const d = s1.read();
    const scad = { ...d.scad, cats: d.scad.cats.map((c: { id: string }, i: number) => (i ? c : { ...c, sezioni: [{ id: 'z1', nome: 'In corso' }], board: 'sezione' })) };
    const a = nuovaAttivita(scad, OGGI, { title: 'Ricorrente', date: '', time: '', recur: { type: 'dow', dow: 2 }, labels: ['telefonate'], commenti: [{ id: 'c1', testo: 'ok', at: '2026-12-11T10:00:00.000Z' }], sezioneId: 'z1', prio: 'nessuna' });
    const b = nuovaAttivita(scad, OGGI, { title: 'Con ora', time: '09:30' });
    s1.write({ ...d, scad, attivita: [a, b] });
    const s2 = new Store(path.join(dir, 'archivio.db'));
    await s2.open();
    const r = s2.read();
    expect(r.attivita).toEqual([a, b]);
    expect(r.scad.cats[0]).toMatchObject({ sezioni: [{ id: 'z1', nome: 'In corso' }], board: 'sezione' });
    expect(r.scad.modelli).toHaveLength(3);
  });
});
