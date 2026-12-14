import { describe, expect, it } from 'vitest';
import { normalizzaDati } from '../src/api';
import { indirizzoConNome, normalizza, normalizzaLoc } from '../src/locazioni';
import { CATEGORIA_AMMINISTRATORE, PREFISSO_AMM_NUOVO, PREFISSO_AMM_RUBRICA, amministratoreDi, collegaAmministratore } from '../src/contatti';
import { rubrica } from '../src/rubrica';
import { cercaTutto } from '../src/ricerca';
import type { AppData } from '../src/types';

const archivio = (): AppData => normalizzaDati({
  loc: {
    ...normalizzaLoc({}),
    proprietari: [normalizza.soggetto({ id: 'p1', nome: 'Rossi Mario', tel: '333 1111111' })],
    immobili: [normalizza.immobile({ id: 'm1', nome: 'Scala A a destra', indirizzo: 'Via Roma', civico: '3', comune: 'Bra', proprietari: [{ id: 'p1', quota: 100 }] })],
  },
  contatti: [{ id: 'k1', nome: 'Bianchi Studio', tel: '0172 1234', categorie: ['Tecnico'] }],
  rubricaCfg: { categorie: ['Tecnico'] },
});

describe("nome dell'immobile", () => {
  it('si conserva, manca nei dati vecchi e compare accanto all\'indirizzo', () => {
    const d = archivio();
    expect(d.loc.immobili[0].nome).toBe('Scala A a destra');
    expect(normalizzaLoc({ immobili: [{ id: 'x', indirizzo: 'Via' }] }).immobili[0]).toMatchObject({ nome: '', amministratoreId: '' });
    expect(indirizzoConNome(d.loc.immobili[0])).toBe('Via Roma 3 · Scala A a destra');
    expect(indirizzoConNome({ ...d.loc.immobili[0], nome: '' })).toBe('Via Roma 3');
  });
  it('si trova con la ricerca generale', () => {
    const r = cercaTutto(archivio(), 'scala a destra');
    expect(r.find(x => x.tipo === 'immobile')?.id).toBe('m1');
  });
});

describe('amministratore di condominio', () => {
  it('un nome nuovo diventa un contatto «Altro» con la sottocategoria', () => {
    const { d, id } = collegaAmministratore(archivio(), PREFISSO_AMM_NUOVO + 'Gialli Franco');
    const c = d.contatti.find(x => x.id === id)!;
    expect(c.nome).toBe('Gialli Franco');
    expect(c.categorie).toEqual([CATEGORIA_AMMINISTRATORE]);
    expect(d.rubricaCfg.categorie).toContain(CATEGORIA_AMMINISTRATORE);
    expect(amministratoreDi(d, { amministratoreId: id })?.nome).toBe('Gialli Franco');
  });
  it('un contatto esistente riceve la sottocategoria senza duplicarsi', () => {
    const { d, id } = collegaAmministratore(archivio(), 'k1');
    expect(id).toBe('k1');
    expect(d.contatti).toHaveLength(1);
    expect(d.contatti[0].categorie).toEqual(['Tecnico', CATEGORIA_AMMINISTRATORE]);
    expect(collegaAmministratore(d, 'k1').d.contatti[0].categorie).toHaveLength(2);
  });
  it('una persona della rubrica senza contatto lo ottiene con i suoi recapiti', () => {
    const d0 = archivio();
    const rossi = rubrica(d0).find(p => p.nome === 'Rossi Mario')!;
    const { d, id } = collegaAmministratore(d0, PREFISSO_AMM_RUBRICA + rossi.chiave);
    expect(d.contatti.find(x => x.id === id)).toMatchObject({ nome: 'Rossi Mario', tel: '333 1111111', categorie: [CATEGORIA_AMMINISTRATORE] });
    // in rubrica resta una sola persona, con entrambi i ruoli
    expect(rubrica(d).filter(p => p.nome === 'Rossi Mario')).toHaveLength(1);
  });
  it('vuoto o non trovato = nessuno', () => {
    expect(collegaAmministratore(archivio(), '').id).toBe('');
    expect(collegaAmministratore(archivio(), 'inesistente').id).toBe('');
    expect(amministratoreDi(archivio(), { amministratoreId: 'inesistente' })).toBeNull();
  });
});
