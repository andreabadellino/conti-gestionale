// Locazioni · moduli di inserimento e modifica (contratto, immobile, proprietario, inquilino, adempimento).
// I moduli formano una pila: da un modulo se ne può aprire un altro ("Nuovo proprietario" dal modulo dell'immobile…);
// salvando quello in cima, il nuovo elemento viene selezionato nel campo del modulo sottostante.
import { bloccoDestinazione, destinazioneDi } from '../cvImmobili';
import { useEffect, useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { Plus, Trash, X } from 'lucide-react';
import type { Ctx } from '../App';
import type { Adempimento, AppData, Contratto, Immobile, Pertinenza, QuotaProprieta, Soggetto, TipoUtenza, Utenza } from '../types';
import { TIPI_LOCAZIONE, aggiungiMesi as aggiungiMesiIso } from '../calcoli';
import type { TipoLocazione } from '../calcoli';
import { dataPlausibile, fmtD, fmtE2, todayISO, uid } from '../logic';
import { addDays } from '../scad';
import {
  CATEGORIE_CATASTALI, STATO_AD, adempimentiIniziali, categoriaPerTipologia, contesto, descrizionePerCategoria, elencoNomi, etichettaImmobile, fmtQuota,
  impostaAdempimento, indirizzoImmobile, labelAdempimento, nextRifContratto, normalizza, nuovaPertinenza, nuovoAdempimento, nuovoImmobile, nuovoSoggetto,
  proprietariDi, quoteUguali, registroContratto, sommaQuote, TIPI_UTENZA, fmtIban, ibanValido, normalizzaIban, nuovaUtenza, tipoUtenza,
} from '../locazioni';
import { Cerca } from './Cerca';
import { CampiAnagrafica } from './Anagrafica';
import { daRubrica, pulisciAnagrafica, rubrica, ruoliPersona, senzaScheda } from '../rubrica';
import { nuovaGestione } from '../incassi';
import { CATEGORIA_AMMINISTRATORE, PREFISSO_AMM_NUOVO, PREFISSO_AMM_RUBRICA, collegaAmministratore } from '../contatti';
import { Num } from './ProgettoEditor';

export type KindLoc = 'contratto' | 'immobile' | 'proprietario' | 'inquilino';
export type KindForm = KindLoc | 'adempimento';

interface FormBase {
  nuovo: boolean;
  /** Campo del modulo sottostante da valorizzare col nuovo elemento ('immobileId', 'proprietari.0', 'inquilini.1'…). */
  campo?: string;
  err?: string;
}

/** Un modulo aperto nella pila. */
export type FormLoc = FormBase & (
  | { kind: 'proprietario'; bozza: Soggetto }
  | { kind: 'inquilino'; bozza: Soggetto }
  | { kind: 'immobile'; bozza: Immobile }
  | { kind: 'contratto'; bozza: Contratto }
  | { kind: 'adempimento'; bozza: Adempimento; contrattoId: string }
);

/** Titoli dei moduli: [nuovo, modifica]. */
const TITOLI: Record<KindForm, [string, string]> = {
  contratto: ['Nuovo contratto', 'Modifica contratto'],
  immobile: ['Nuovo immobile', 'Modifica immobile'],
  proprietario: ['Nuovo proprietario', 'Modifica proprietario'],
  inquilino: ['Nuovo inquilino', 'Modifica inquilino'],
  adempimento: ['Nuovo adempimento', 'Modifica adempimento'],
};

/**
 * Prepara il modulo per un elemento: con `id` lo modifica, senza ne crea uno nuovo con i valori `extra`.
 * Per l'adempimento `extra.contrattoId` indica il contratto. Null se l'elemento non esiste.
 */
export function apriForm(data: AppData, kind: KindForm, id?: string, extra: Record<string, unknown> = {}, today = ''): FormLoc | null {
  const loc = data.loc;
  if (kind === 'proprietario' || kind === 'inquilino') {
    const s: Soggetto | undefined = id ? (kind === 'proprietario' ? loc.proprietari : loc.inquilini).find(x => x.id === id) : nuovoSoggetto(extra);
    if (s) return { kind, nuovo: !id, bozza: { ...s } };
    return null;
  }
  if (kind === 'immobile') {
    const m: Immobile | undefined = id ? loc.immobili.find(x => x.id === id) : nuovoImmobile({ tipologia: data.locCfg.tipologieImmobile[0] || '', ...extra });
    if (m) return { kind, nuovo: !id, bozza: { ...m } };
    return null;
  }
  if (kind === 'contratto') {
    if (id) {
      const c = loc.contratti.find(x => x.id === id);
      if (c) return { kind, nuovo: false, bozza: { ...c } };
      return null;
    }
    return {
      kind,
      nuovo: true,
      bozza: {
        id: uid(),
        rif: nextRifContratto(loc.contratti),
        immobileId: '',
        inquilini: [],
        tipo: data.locCfg.tipiContratto[0] ?? '',
        canone: 0,
        deposito: null,
        cedolare: true,
        inizio: today,
        scadenza: '',
        codiceReg: '',
        stato: 'attivo',
        praticaId: '',
        note: '',
        adempimenti: [],
        storico: [],
        ...extra,
      } as Contratto,
    };
  }
  const contrattoId = String(extra.contrattoId || '');
  const c = loc.contratti.find(x => x.id === contrattoId);
  if (!c) return null;
  const a: Adempimento | undefined = id
    ? c.adempimenti.find(x => x.id === id)
    : nuovoAdempimento({
      tipo: data.locCfg.adempimenti.find(t => t.key === 'comunicazione')?.key || data.locCfg.adempimenti[0]?.key || 'custom',
      scadenza: today,
    });
  if (a) return { kind, nuovo: !id, bozza: { ...a }, contrattoId };
  return null;
}

/** Durata in mesi ricavata dalla tipologia del contratto ("Transitorio 18 mesi" → 18, "Residenziale 4+4" → 48). */
function mesiDaTipo(tipo: string): number | null {
  const mesi = tipo.match(/(\d+)\s*mesi/i);
  if (mesi) return +mesi[1];
  const anni = tipo.match(/(\d+)\s*\+\s*\d+/);
  if (anni) return +anni[1] * 12;
  return null;
}

/** Scadenza del contratto: il giorno prima dello stesso giorno dopo `mesi` mesi. */
function scadenzaDopo(inizio: string, mesi: number) {
  const [y, m, d] = inizio.split('-').map(Number);
  const dt = new Date(y, m - 1 + mesi, d);
  return addDays(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`, -1);
}

interface Opzione { value: string; label: string; sub?: string; gruppo?: string; soloCercando?: boolean }

export function LocForms({ ctx, pila, setPila }: { ctx: Ctx; pila: FormLoc[]; setPila: (p: FormLoc[]) => void }) {
  const { data, today } = ctx;
  const locCfg = data.locCfg;
  const loc = data.loc;
  const s = pila[pila.length - 1];
  if (!s) return null;
  /** Vista generica della bozza, per i campi letti per nome. */
  const bozza = s.bozza as unknown as Record<string, unknown>;

  const aggiorna = (patch: Record<string, unknown>) => setPila([...pila.slice(0, -1), { ...s, bozza: { ...s.bozza, ...patch }, err: '' } as FormLoc]);
  const errore = (err: string) => setPila([...pila.slice(0, -1), { ...s, err }]);
  const chiudi = () => setPila(pila.slice(0, -1));
  const val = (k: string) => String(bozza[k] ?? '');
  const campo = (k: string, placeholder = '', props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="input" value={val(k)} placeholder={placeholder} onChange={e => aggiorna({ [k]: e.target.value })} {...props} />
  );
  /** Apre sopra a questo il modulo di un nuovo elemento, da selezionare in `campo` al salvataggio. */
  const apriFiglio = (kind: KindForm, campoDest: string, extra: Record<string, unknown>) => {
    const f = apriForm(data, kind, undefined, extra, today);
    if (f) setPila([...pila, { ...f, campo: campoDest }]);
  };

  const salva = () => {
    let idSalvato = String(bozza.id);
    let toast = '';
    let modifica: (d: AppData) => AppData;
    if (s.kind === 'proprietario' || s.kind === 'inquilino') {
      const sog: Soggetto = normalizza.soggetto(pulisciAnagrafica(s.bozza));
      if (!sog.nome) return errore(sog.tipo === 'Società' ? 'Indicare il nominativo.' : 'Indicare cognome e nome.');
      const chiave = s.kind === 'proprietario' ? 'proprietari' : 'inquilini';
      modifica = d => ({
        ...d,
        loc: { ...d.loc, [chiave]: s.nuovo ? [...d.loc[chiave], sog] : d.loc[chiave].map(x => (x.id === sog.id ? sog : x)) },
      });
      toast = s.nuovo ? `${s.kind === 'proprietario' ? 'Proprietario' : 'Inquilino'} aggiunto` : 'Anagrafica aggiornata';
    } else if (s.kind === 'immobile') {
      const imm: Immobile = normalizza.immobile({ ...s.bozza, indirizzo: val('indirizzo').trim(), comune: val('comune').trim() });
      const dest = destinazioneDi(imm);
      if (!dest.locazione && !dest.vendita) return errore('Scegliere se l\'immobile è per la locazione, per la vendita o per entrambe.');
      if (!imm.proprietari.length && dest.locazione) return errore('Selezionare il proprietario.');
      const ids = imm.proprietari.map(q => q.id);
      if (new Set(ids).size !== ids.length) return errore('Lo stesso proprietario è indicato più volte.');
      if (imm.proprietari.length === 1) {
        imm.proprietari = [{ ...imm.proprietari[0], quota: 100 }];
      } else if (Math.abs(sommaQuote(imm.proprietari) - 100) > 0.01) {
        return errore(`Le quote dei proprietari devono sommare 100% (ora ${fmtQuota(sommaQuote(imm.proprietari))}).`);
      }
      if (!imm.indirizzo) return errore("Indicare l'indirizzo.");
      imm.nome = imm.nome.trim();
      modifica = d0 => {
        // l'amministratore scelto dalla rubrica o scritto a mano diventa un contatto «Altro»
        const { d, id: amministratoreId } = collegaAmministratore(d0, imm.amministratoreId);
        const nuovoImm = { ...imm, amministratoreId };
        return { ...d, loc: { ...d.loc, immobili: s.nuovo ? [...d.loc.immobili, nuovoImm] : d.loc.immobili.map(x => (x.id === imm.id ? nuovoImm : x)) } };
      };
      toast = s.nuovo ? 'Immobile aggiunto' : 'Immobile aggiornato';
    } else if (s.kind === 'contratto') {
      const c: Contratto = normalizza.contratto(s.bozza);
      if (!c.immobileId || !c.inquilini.length) return errore('Selezionare immobile e inquilino.');
      if (!c.inizio || !c.scadenza) return errore('Indicare data di inizio e di scadenza.');
      if (!dataPlausibile(c.inizio) || !dataPlausibile(c.scadenza)) return errore('Controllare le date: anno non valido.');
      if (c.scadenza <= c.inizio) return errore("La scadenza deve essere successiva all'inizio.");
      if (c.iban && !ibanValido(c.iban)) return errore("L'IBAN non è valido: controllare le cifre o lasciarlo vuoto.");
      if (!c.rif.trim()) c.rif = nextRifContratto(loc.contratti);
      if (s.nuovo) {
        c.adempimenti = adempimentiIniziali(c, locCfg, today);
        c.storico = [{ data: today, testo: 'Contratto inserito in archivio' }];
      } else {
        const prima = loc.contratti.find(x => x.id === c.id);
        if (prima && prima.stato !== c.stato) {
          c.storico = [...c.storico, { data: today, testo: c.stato === 'cessato' ? 'Contratto segnato come cessato' : 'Contratto riattivato' }];
        }
      }
      modifica = d => ({
        ...d,
        loc: { ...d.loc, contratti: s.nuovo ? [...d.loc.contratti, c] : d.loc.contratti.map(x => (x.id === c.id ? c : x)) },
      });
      toast = s.nuovo ? `Contratto ${c.rif} aggiunto` : 'Contratto aggiornato';
    } else {
      const a: Adempimento = { ...s.bozza };
      if (a.tipo === 'custom' && !a.etichetta.trim()) return errore("Indicare la descrizione dell'adempimento.");
      if (!a.scadenza) return errore('Indicare la data di scadenza.');
      const c = loc.contratti.find(x => x.id === s.contrattoId);
      if (!c) return chiudi();
      const prima = c.adempimenti.find(x => x.id === a.id);
      a.etichetta = a.tipo === 'custom' ? a.etichetta.trim() : '';
      a.completatoIl = a.stato === 'completato' ? (prima?.stato === 'completato' ? prima.completatoIl : today) : null;
      const completatoOra = a.stato === 'completato' && prima?.stato !== 'completato';
      const nuovoC: Contratto = {
        ...c,
        adempimenti: prima ? c.adempimenti.map(x => (x.id === a.id ? a : x)) : [...c.adempimenti, a],
        storico: completatoOra ? [...c.storico, { data: today, testo: `${labelAdempimento(locCfg, a)} — completato` }] : c.storico,
      };
      modifica = d => ({ ...d, loc: { ...d.loc, contratti: d.loc.contratti.map(x => (x.id === nuovoC.id ? nuovoC : x)) } });
      toast = prima ? 'Adempimento aggiornato' : 'Adempimento aggiunto';
      idSalvato = a.id;
    }
    ctx.mutate(modifica, { toast });
    const sotto = pila.slice(0, -1);
    if (s.campo && sotto.length) {
      // seleziona il nuovo elemento nel campo del modulo sottostante
      const padre = sotto[sotto.length - 1];
      const [chiave, indice] = s.campo.split('.');
      let valore: unknown = idSalvato;
      if (indice != null) {
        const lista = [...((padre.bozza as unknown as Record<string, unknown[]>)[chiave] || [])];
        lista[+indice] = chiave === 'proprietari' ? { ...(lista[+indice] as QuotaProprieta), id: idSalvato } : idSalvato;
        valore = lista;
      }
      setPila([...sotto.slice(0, -1), { ...padre, bozza: { ...padre.bozza, [chiave]: valore } } as FormLoc]);
    } else {
      setPila(sotto);
    }
  };

  const eliminaAdempimento = () => {
    if (s.kind !== 'adempimento') return;
    const c = loc.contratti.find(x => x.id === s.contrattoId);
    if (!c) return chiudi();
    ctx.mutate(d => ({
      ...d,
      loc: { ...d.loc, contratti: d.loc.contratti.map(x => (x.id === c.id ? { ...x, adempimenti: x.adempimenti.filter(a => a.id !== s.bozza.id) } : x)) },
    }), { toast: 'Adempimento eliminato' });
    chiudi();
  };

  const opzProprietari: Opzione[] = loc.proprietari.map(p => ({ value: p.id, label: p.nome || 'Senza nome', sub: [p.doc, p.residenza].filter(Boolean).join(' · ') }));
  const opzInquilini: Opzione[] = loc.inquilini.map(p => ({ value: p.id, label: p.nome || 'Senza nome', sub: [p.doc, p.tel].filter(Boolean).join(' · ') }));
  // persone in rubrica con un altro ruolo (es. inserite come inquilino): sceglierle crea la scheda già compilata
  const persone = rubrica(data);
  const PREFISSO_RUBRICA = 'rubrica:';
  const opzRubrica = (k: 'proprietario' | 'inquilino'): Opzione[] => senzaScheda(persone, k).map(p => ({
    value: PREFISSO_RUBRICA + p.chiave,
    label: p.nome,
    sub: [ruoliPersona(p).join(', '), p.doc].filter(Boolean).join(' · '),
    gruppo: 'Dalla rubrica: crea la scheda',
    soloCercando: true,
  }));
  /** Amministratori: prima i contatti con quella sottocategoria, poi gli altri contatti e le persone della rubrica. */
  const opzAmministratori = (attuale: string): Opzione[] => {
    const amm = data.contatti.filter(c => c.categorie.includes(CATEGORIA_AMMINISTRATORE));
    const altri = data.contatti.filter(c => !c.categorie.includes(CATEGORIA_AMMINISTRATORE));
    const opz: Opzione[] = [
      ...amm.map(c => ({ value: c.id, label: c.nome || 'Senza nome', sub: [c.tel, c.email].filter(Boolean).join(' · '), gruppo: 'Amministratori di condominio' })),
      ...altri.map(c => ({ value: c.id, label: c.nome || 'Senza nome', sub: [c.categorie.join(', '), c.tel].filter(Boolean).join(' · '), gruppo: 'Altri contatti', soloCercando: true })),
      ...persone.filter(p => !p.fonti.some(f => f.k === 'contatto')).map(p => ({
        value: PREFISSO_AMM_RUBRICA + p.chiave, label: p.nome, sub: [ruoliPersona(p).join(', '), p.tel].filter(Boolean).join(' · '), gruppo: 'Dalla rubrica', soloCercando: true,
      })),
    ];
    if (attuale.startsWith(PREFISSO_AMM_NUOVO))
      opz.unshift({ value: attuale, label: attuale.slice(PREFISSO_AMM_NUOVO.length), sub: 'nuovo contatto' });
    return opz;
  };
  const opzImmobili: Opzione[] = loc.immobili.map(m => ({
    value: m.id,
    label: [indirizzoImmobile(m), m.nome, m.piano, m.sub ? `Sub ${m.sub}` : ''].filter(Boolean).join(' · '),
    sub: [m.comune, m.tipologia, elencoNomi(proprietariDi(loc, m).map(x => x.s), '')].filter(Boolean).join(' · '),
  }));
  /** Valori distinti in ordine alfabetico, come opzioni. */
  const distinti = (xs: string[]): Opzione[] => [...new Set(xs.map(x => x.trim()).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'it')).map(x => ({ value: x, label: x }));
  /** Aggiunge all'elenco il valore attuale se non c'è (es. tolto dalle impostazioni). */
  const conAttuale = (xs: string[], attuale: string) => (attuale && !xs.includes(attuale) ? [...xs, attuale] : xs);
  /** Scelta a pulsanti; 'true'/'false' diventano booleani. */
  const scelta = (k: string, opzioni: [string, string][]) => (
    <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
      {opzioni.map(([v, label]) => (
        <button key={v} type="button" className={String(bozza[k]) === v ? 'on' : ''} onClick={() => aggiorna({ [k]: v === 'true' || (v !== 'false' && v) })}>{label}</button>
      ))}
    </div>
  );

  /** Proprietari con quota (immobile) o inquilini (contratto), con più righe. */
  const intestatari = (k: 'proprietari' | 'inquilini') => {
    const prop = k === 'proprietari';
    const cosa = prop ? 'proprietario' : 'inquilino';
    const attuali: QuotaProprieta[] = prop
      ? ((bozza.proprietari as QuotaProprieta[] | undefined) || [])
      : ((bozza.inquilini as string[] | undefined) || []).map(id => ({ id, quota: 0 }));
    const righe = attuali.length ? attuali : [{ id: '', quota: 100 }];
    const imposta = (xs: QuotaProprieta[]) => aggiorna({ [k]: prop ? xs : xs.map(x => x.id) });
    const cambia = (i: number, patch: Partial<QuotaProprieta>) => imposta(righe.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    const togli = (i: number) => {
      const resto = righe.filter((_, j) => j !== i);
      imposta(resto.length === 1 ? [{ ...resto[0], quota: 100 }] : resto);
    };
    const aggiungi = () => {
      const ids = [...righe.map(x => x.id), ''];
      imposta(prop ? quoteUguali(ids) : ids.map(id => ({ id, quota: 0 })));
    };
    const opzioni = [...(prop ? opzProprietari : opzInquilini), ...opzRubrica(cosa)];
    const totale = sommaQuote(righe);
    return (
      <div className="field">
        {prop ? `${righe.length > 1 ? 'Proprietari e quote' : 'Proprietario'}${destinazioneDi(bozza as unknown as Immobile).locazione ? ' *' : ' (facoltativo: per la vendita bastano i venditori della trattativa)'}` : righe.length > 1 ? 'Inquilini (conduttori) *' : 'Inquilino *'}
        {righe.map((x, i) => (
          <div key={i} className="lf-intest">
            <div style={{ flex: 1, minWidth: 0 }}>
              <Cerca
                ariaLabel={righe.length > 1 ? `${prop ? 'Proprietario' : 'Inquilino'} ${i + 1}` : prop ? 'Proprietario' : 'Inquilino'}
                value={x.id}
                options={opzioni.filter(o => o.value === x.id || !righe.some(r => r.id === o.value))}
                placeholder={prop ? 'Seleziona proprietario' : 'Cerca inquilino'}
                onChange={id => {
                  const p = id.startsWith(PREFISSO_RUBRICA) ? persone.find(x => PREFISSO_RUBRICA + x.chiave === id) : undefined;
                  if (p)
                    apriFiglio(cosa, `${k}.${i}`, daRubrica(p, nuovoSoggetto()));
                  else
                    cambia(i, { id });
                }}
                onAdd={nome => apriFiglio(cosa, `${k}.${i}`, { nome })}
                addLabel={prop ? 'Nuovo proprietario' : 'Nuovo inquilino'}
              />
            </div>
            {prop && righe.length > 1 && (
              <span className="lf-quota">
                <Num value={x.quota} w={78} onChange={v => cambia(i, { quota: v ?? 0 })} />
                <span className="note">%</span>
              </span>
            )}
            {righe.length > 1 && (
              <button className="icon-btn" aria-label={`Togli ${cosa} ${i + 1}`} title="Togli" onClick={() => togli(i)}><Trash size={15} strokeWidth={1.5} /></button>
            )}
          </div>
        ))}
        <div className="lf-intest-foot">
          <button type="button" className="link" onClick={aggiungi}><Plus size={13} strokeWidth={2} />{prop ? 'Aggiungi comproprietario' : 'Aggiungi conduttore'}</button>
          {prop && righe.length > 1 && (
            <span className="note" style={{ color: Math.abs(totale - 100) > 0.01 ? 'var(--danger)' : undefined }}>
              Totale quote {fmtQuota(totale)}{Math.abs(totale - 100) > 0.01 ? ' — deve essere 100%' : ''}
              {' · '}
              <button type="button" className="link" onClick={() => imposta(quoteUguali(righe.map(r => r.id)))}>Parti uguali</button>
            </span>
          )}
        </div>
      </div>
    );
  };

  let corpo: ReactNode = null;
  let largo = false;
  if (s.kind === 'proprietario' || s.kind === 'inquilino') {
    const sb = s.bozza;
    corpo = <>
      <CampiAnagrafica data={data} v={sb} autoFocus onChange={aggiorna}
        escludi={x => x.fonti.some(f => (f.k === 'proprietario' || f.k === 'inquilino') && f.id === sb.id)} />
      <label className="field">Note{campo('note')}</label>
    </>;
  } else if (s.kind === 'immobile') {
    largo = true;
    const b = s.bozza;
    const tipologie = conAttuale(locCfg.tipologieImmobile, val('tipologia'));
    const pertinenze: Pertinenza[] = b.pertinenze || [];
    const cambiaPert = (i: number, patch: Partial<Pertinenza>) => aggiorna({ pertinenze: pertinenze.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
    const utenze: Utenza[] = b.utenze || [];
    const cambiaUt = (i: number, patch: Partial<Utenza>) => aggiorna({ utenze: utenze.map((u, j) => (j === i ? { ...u, ...patch } : u)) });
    const dest = destinazioneDi(b);
    corpo = <>
      <div className="field">
        Sezioni
        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
          {([['locazione', 'Locazione'], ['vendita', 'Vendita']] as const).map(([k, label]) => {
            const blocco = dest[k] ? bloccoDestinazione(data, b, k) : '';
            return (
              <label key={k} className="pe-check" style={{ margin: 0 }} title={blocco || undefined}>
                <input type="checkbox" checked={dest[k]} disabled={!!blocco} onChange={e => aggiorna({ destinazione: { ...dest, [k]: e.target.checked } })} />
                {label}
              </label>
            );
          })}
        </div>
        <span className="note">{[dest.locazione && !dest.vendita ? 'Compare solo in Locazioni.' : !dest.locazione && dest.vendita ? 'Compare solo in Compravendite.' : dest.locazione ? 'Compare in Locazioni e in Compravendite.' : '', bloccoDestinazione(data, b, 'locazione') && dest.locazione ? 'Locazione resta finché c\'è un contratto attivo.' : '', bloccoDestinazione(data, b, 'vendita') && dest.vendita ? 'Vendita resta finché c\'è una trattativa in corso.' : ''].filter(Boolean).join(' ')} Tutti gli immobili sono nella sezione Immobili.</span>
      </div>
      {intestatari('proprietari')}
      <label className="field">
        Nome dell'immobile
        {campo('nome', 'facoltativo, es. Scala A a destra')}
        <span className="note">Compare negli elenchi accanto all'indirizzo, per riconoscerlo senza aprirlo. Non viene stampato nei contratti.</span>
      </label>
      <div className="lf-g3">
        <div className="field" style={{ gridColumn: 'span 2' }}>
          Via / indirizzo *
          <Cerca ariaLabel="Via" testo value={val('indirizzo')} options={distinti(loc.immobili.map(m => m.indirizzo))} placeholder="Seleziona o scrivi la via"
            onChange={indirizzo => aggiorna({ indirizzo })} onAdd={indirizzo => aggiorna({ indirizzo })} />
        </div>
        <label className="field">Civico{campo('civico')}</label>
      </div>
      <div className="lf-g3">
        <div className="field">
          Comune
          <Cerca ariaLabel="Comune" testo value={val('comune')} options={distinti([...loc.immobili.map(m => m.comune), ...locCfg.aliquoteImu.map(a => a.comune)])}
            placeholder="Seleziona o scrivi" onChange={comune => aggiorna({ comune })} onAdd={comune => aggiorna({ comune })} />
        </div>
        <label className="field">
          Tipologia
          <select className="select" value={val('tipologia')} onChange={e => aggiorna({
            tipologia: e.target.value,
            // la categoria catastale si propone solo se non è già indicata
            ...(val('categoria') ? {} : { categoria: categoriaPerTipologia(e.target.value) }),
          })}>
            {tipologie.map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="field">Piano{campo('piano', 'es. Piano primo')}</label>
        <label className="field">Superficie (mq)<Num value={b.mq ?? null} opzionale onChange={mq => aggiorna({ mq })} /></label>
        <label className="field">Vani{campo('vani', 'es. 3 vani')}</label>
        <label className="field">
          Classe energetica
          <select className="select" value={val('classe')} onChange={e => aggiorna({ classe: e.target.value })}>
            <option value="">—</option>
            {conAttuale(locCfg.classiEnergetiche, val('classe')).map(x => <option key={x}>{x}</option>)}
          </select>
        </label>
      </div>
      <div className="lf-sez">Dati catastali</div>
      <div className="lf-g5">
        <label className="field">
          Categoria
          <select className="select" value={val('categoria')} onChange={e => aggiorna({ categoria: e.target.value })}>
            <option value="">—</option>
            {conAttuale(CATEGORIE_CATASTALI, val('categoria')).map(x => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label className="field">Rendita R.C. (€)<Num value={b.rc ?? null} opzionale onChange={rc => aggiorna({ rc })} /></label>
        <label className="field">Foglio{campo('foglio')}</label>
        <label className="field">Particella{campo('particella')}</label>
        <label className="field">Subalterno{campo('sub')}</label>
      </div>
      <div className="lf-sez">Pertinenze e altri subalterni</div>
      {pertinenze.length > 0 && (
        <div className="lf-pert">
          <span className="lf-pert-h">Descrizione</span><span className="lf-pert-h">Categoria</span><span className="lf-pert-h">Rendita (€)</span>
          <span className="lf-pert-h">Foglio</span><span className="lf-pert-h">Particella</span><span className="lf-pert-h">Sub</span><span />
          {pertinenze.map((p, i) => (
            <div key={p.id} style={{ display: 'contents' }}>
              <input className="input" aria-label={`Descrizione pertinenza ${i + 1}`} value={p.descrizione} placeholder="es. Box auto" onChange={e => cambiaPert(i, { descrizione: e.target.value })} />
              <select className="select" aria-label={`Categoria pertinenza ${i + 1}`} value={p.categoria} onChange={e => {
                const categoria = e.target.value;
                // la descrizione segue la categoria finché è quella proposta
                const proposta = !p.descrizione || p.descrizione === descrizionePerCategoria(p.categoria);
                cambiaPert(i, { categoria, ...(proposta ? { descrizione: descrizionePerCategoria(categoria) } : {}) });
              }}>
                <option value="">—</option>
                {conAttuale(CATEGORIE_CATASTALI, p.categoria).map(x => <option key={x}>{x}</option>)}
              </select>
              <Num value={p.rc} opzionale onChange={rc => cambiaPert(i, { rc })} />
              <input className="input" aria-label={`Foglio pertinenza ${i + 1}`} value={p.foglio} placeholder={val('foglio') || 'come immobile'} onChange={e => cambiaPert(i, { foglio: e.target.value })} />
              <input className="input" aria-label={`Particella pertinenza ${i + 1}`} value={p.particella} placeholder={val('particella') || 'come immobile'} onChange={e => cambiaPert(i, { particella: e.target.value })} />
              <input className="input" aria-label={`Subalterno pertinenza ${i + 1}`} value={p.sub} onChange={e => cambiaPert(i, { sub: e.target.value })} />
              <button className="icon-btn" aria-label={`Togli pertinenza ${i + 1}`} title="Togli" onClick={() => aggiorna({ pertinenze: pertinenze.filter((_, j) => j !== i) })}><Trash size={15} strokeWidth={1.5} /></button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <button className="link" onClick={() => aggiorna({ pertinenze: [...pertinenze, nuovaPertinenza('C/6')] })}>{'+ box / posto auto'}</button>
        <button className="link" onClick={() => aggiorna({ pertinenze: [...pertinenze, nuovaPertinenza('C/2')] })}>{'+ cantina'}</button>
        <button className="link" onClick={() => aggiorna({ pertinenze: [...pertinenze, nuovaPertinenza('')] })}>{'+ altro subalterno'}</button>
      </div>
      <span className="note">{'Box, cantine e altri subalterni locati insieme all\'immobile: compaiono nei contratti e nel calcolo dell\'IMU. Foglio e particella vuoti = gli stessi dell\'immobile.'}</span>
      <div className="lf-sez">Utenze</div>
      {utenze.length > 0 && (
        <div className="lf-ut">
          <span className="lf-pert-h">Utenza</span><span className="lf-pert-h">POD · PDR · matricola</span><span className="lf-pert-h">Fornitore</span><span className="lf-pert-h">Note</span><span />
          {utenze.map((u, i) => (
            <div key={u.id} style={{ display: 'contents' }}>
              <select className="select" aria-label={`Tipo utenza ${i + 1}`} value={u.tipo} onChange={e => cambiaUt(i, { tipo: e.target.value as TipoUtenza })}>
                {TIPI_UTENZA.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
              <input className="input mono" aria-label={`Codice utenza ${i + 1}`} value={u.codice} placeholder={`${tipoUtenza(u.tipo).codice}, ${tipoUtenza(u.tipo).esempio}`} onChange={e => cambiaUt(i, { codice: e.target.value })} />
              <input className="input" aria-label={`Fornitore utenza ${i + 1}`} value={u.fornitore} placeholder="es. Enel, Italgas…" onChange={e => cambiaUt(i, { fornitore: e.target.value })} />
              <input className="input" aria-label={`Note utenza ${i + 1}`} value={u.note} placeholder="intestatario, ultima lettura…" onChange={e => cambiaUt(i, { note: e.target.value })} />
              <button className="icon-btn" aria-label={`Togli utenza ${i + 1}`} title="Togli" onClick={() => aggiorna({ utenze: utenze.filter((_, j) => j !== i) })}><Trash size={15} strokeWidth={1.5} /></button>
              {u.tipo === 'altro' && (
                <input className="input" style={{ gridColumn: '2 / -2' }} aria-label={`Descrizione utenza ${i + 1}`} value={u.descrizione} placeholder="Quale utenza? es. Teleriscaldamento, Internet" onChange={e => cambiaUt(i, { descrizione: e.target.value })} />
              )}
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        {TIPI_UTENZA.map(t => (
          <button key={t.key} className="link" onClick={() => aggiorna({ utenze: [...utenze, nuovaUtenza(t.key)] })}>{`+ ${t.key === 'altro' ? 'altra utenza' : `${t.label.toLowerCase()} (${t.codice === 'Matricola contatore' ? 'contatore' : t.codice})`}`}</button>
        ))}
      </div>
      <div className="lf-sez">Condominio</div>
      <div className="field">
        Amministratore di condominio
        <Cerca ariaLabel="Amministratore di condominio" value={val('amministratoreId')} options={opzAmministratori(val('amministratoreId'))} vuoto="Nessuno"
          placeholder="Cerca in rubrica o scrivi il nome" onChange={amministratoreId => aggiorna({ amministratoreId })}
          onAdd={nome => aggiorna({ amministratoreId: PREFISSO_AMM_NUOVO + nome.trim() })} addLabel="Nuovo amministratore" />
        {(() => {
          const v = val('amministratoreId');
          const c = data.contatti.find(x => x.id === v);
          if (c) return <span className="note">{[c.tel, c.email].filter(Boolean).join(' · ') || 'Telefono ed email si inseriscono nella Rubrica.'}</span>;
          if (v) return <span className="note">Salvando, viene aggiunto alla Rubrica come «{CATEGORIA_AMMINISTRATORE}»: telefono ed email si completano lì.</span>;
          return <span className="note">Vale per tutti i contratti di questo immobile. Lo trovi anche nella Rubrica, sotto Altro.</span>;
        })()}
      </div>
      <label className="field">Note{campo('note')}</label>
    </>;
  } else if (s.kind === 'contratto') {
    largo = true;
    const b = s.bozza;
    const imm = loc.immobili.find(m => m.id === b.immobileId);
    const proprietari = proprietariDi(loc, imm);
    const giaLocato = imm && loc.contratti.find(c => c.immobileId === imm.id && c.stato === 'attivo' && c.id !== b.id);
    const mesi = mesiDaTipo(val('tipo'));
    // pratiche di locazione prima, poi le più recenti
    const pratiche = [...data.pratiche].sort((x, y) => (x.tipo === 'Locazione' ? 0 : 1) - (y.tipo === 'Locazione' ? 0 : 1) || y.rif.localeCompare(x.rif));
    // mentre si scrive una data il valore passa per anni come 0202 o 20291: l'anteprima usa solo date complete
    const anteprima: Contratto = normalizza.contratto({
      ...b,
      inizio: dataPlausibile(val('inizio')) ? val('inizio') : today,
      scadenza: dataPlausibile(val('scadenza')) ? val('scadenza') : '',
    });
    const dateIncomplete = (!!val('inizio') && !dataPlausibile(val('inizio'))) || (!!val('scadenza') && !dataPlausibile(val('scadenza')));
    /** Calcolo dell'anteprima che non deve mai bloccare il modulo. */
    const sicuro = <T,>(f: () => T, altrimenti: T): T => {
      try { return f(); } catch (e) { console.error('Anteprima del contratto:', e); return altrimenti; }
    };
    const proposti = s.nuovo && !dateIncomplete ? sicuro(() => adempimentiIniziali(anteprima, locCfg, today), []) : [];
    // registro dedotto dalla sola tipologia del contratto (senza la scelta manuale)
    const registroAuto = registroContratto({ ...anteprima, tipo: val('tipo'), registro: undefined }, imm);
    const registro = anteprima.registro || registroAuto;
    const valoreRegistro = anteprima.registro ? `${anteprima.registro.tipo}${anteprima.registro.concordato ? '-conc' : ''}` : 'auto';
    const descrRegistro = (r: { tipo: TipoLocazione; concordato: boolean }) => `${TIPI_LOCAZIONE.find(t => t.key === r.tipo)?.label.toLowerCase()}${r.concordato ? ', concordato' : ''}`;
    const impostaReg = dateIncomplete ? null : sicuro(() => impostaAdempimento(anteprima, nuovoAdempimento({ tipo: 'registrazione', scadenza: anteprima.inizio }), imm, data.fisco), null);
    corpo = <>
      <div className="field">
        Immobile *
        <Cerca ariaLabel="Immobile" value={val('immobileId')} options={opzImmobili} placeholder="Cerca per via, comune, proprietario…"
          onChange={immobileId => aggiorna({ immobileId })} onAdd={indirizzo => apriFiglio('immobile', 'immobileId', { indirizzo })} addLabel="Nuovo immobile" />
        {imm && (
          <span className="note">
            {proprietari.length > 1 ? 'Proprietari' : 'Proprietario'}: {proprietari.length > 1 ? proprietari.map(p => `${p.s.nome} (${fmtQuota(p.quota)})`).join(', ') : proprietari[0]?.s.nome || '—'}
            {giaLocato ? ` · attenzione: risulta già locato con ${giaLocato.rif}` : ''}
          </span>
        )}
      </div>
      {intestatari('inquilini')}
      <div className="lf-g3">
        <label className="field">
          Tipologia contratto
          <select className="select" value={val('tipo')} onChange={e => {
            const m = mesiDaTipo(e.target.value);
            aggiorna({ tipo: e.target.value, ...(m && dataPlausibile(val('inizio')) && s.nuovo ? { scadenza: scadenzaDopo(val('inizio'), m) } : {}) });
          }}>
            {conAttuale(locCfg.tipiContratto, val('tipo')).map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="field">Canone mensile (€)<Num value={b.canone || 0} onChange={v => aggiorna({ canone: v ?? 0 })} /></label>
        <label className="field">Deposito cauzionale (€)<Num value={b.deposito ?? null} opzionale onChange={deposito => aggiorna({ deposito })} /></label>
        <label className="field">
          Data inizio *
          <input className="input" type="date" min="1900-01-01" max="2199-12-31" value={val('inizio')} onChange={e => aggiorna({
            inizio: e.target.value,
            ...(mesi && dataPlausibile(e.target.value) && (s.nuovo || !val('scadenza')) ? { scadenza: scadenzaDopo(e.target.value, mesi) } : {}),
          })} />
        </label>
        <label className="field">Data scadenza *<input className="input" type="date" min="1900-01-01" max="2199-12-31" value={val('scadenza')} onChange={e => aggiorna({ scadenza: e.target.value })} /></label>
        <label className="field">Acconto spese mensile (€)<Num value={b.accontoSpese ?? null} opzionale placeholder="nessuno" onChange={n => aggiorna({ accontoSpese: n == null ? undefined : Math.max(0, n) })} /></label>
        <label className="field">Primo conguaglio spese
          <input className="input" type="date" value={b.conguaglioDal || ''} onChange={e => aggiorna({ conguaglioDal: e.target.value || undefined })} />
          <span className="note" style={{ fontSize: 11.5 }}>{b.conguaglioDal ? 'poi ogni 12 mesi' : `vuoto = 12 mesi dall'inizio${dataPlausibile(val('inizio')) ? ` (${fmtD(aggiungiMesiIso(val('inizio'), 12))})` : ''}`}</span>
        </label>
        <div className="field">Cedolare secca{scelta('cedolare', [['true', 'Sì'], ['false', 'No']])}</div>
        <label className="field" style={{ gridColumn: 'span 2' }}>
          IBAN per il pagamento del canone
          <input className="input mono" value={/\s/.test(val('iban')) ? val('iban') : fmtIban(val('iban'))} placeholder="IT00 X000 0000 0000 0000 0000 000" onChange={e => aggiorna({ iban: e.target.value })}
            onBlur={e => { const v = normalizzaIban(e.target.value); if (v) aggiorna({ iban: fmtIban(v) }); }} />
          {val('iban').trim() && !ibanValido(val('iban')) && <span className="note" style={{ color: 'var(--danger)', fontSize: 11.5 }}>IBAN non valido: controllare le cifre</span>}
        </label>
        <label className="field">
          Intestatario del conto
          <input className="input" value={val('ibanIntestatario')} placeholder={elencoNomi(proprietari.map(p => p.s), 'i locatori')} onChange={e => aggiorna({ ibanIntestatario: e.target.value })} />
        </label>
        <label className="field">
          Adeguamento ISTAT
          <select className="select" disabled={!!b.cedolare} value={b.cedolare ? 0 : String(b.istatPct ?? 75)} onChange={e => aggiorna({ istatPct: +e.target.value })}
            title={b.cedolare ? "Con la cedolare secca il canone non si adegua all'ISTAT" : undefined}>
            <option value="75">75% della variazione FOI</option>
            <option value="100">100% della variazione FOI</option>
            <option value="0">Non previsto</option>
          </select>
        </label>
        <label className="field">
          Imposta di registro
          <select className="select" disabled={!!b.cedolare} value={valoreRegistro} title={b.cedolare ? "Con la cedolare secca l'imposta di registro non è dovuta" : undefined}
            onChange={e => aggiorna({
              registro: e.target.value === 'auto' ? undefined : {
                tipo: e.target.value.replace('-conc', '') as TipoLocazione,
                concordato: e.target.value.endsWith('-conc'),
                unica: registro.unica,
              },
            })}>
            <option value="auto">Automatica ({descrRegistro(registroAuto)})</option>
            {TIPI_LOCAZIONE.flatMap(t => [
              <option key={t.key} value={t.key}>{t.label}</option>,
              ...(t.key === 'abitativo' ? [<option key="conc" value="abitativo-conc">Abitativo a canone concordato</option>] : []),
            ])}
          </select>
        </label>
        <label className="field">
          Versamento del registro
          <select className="select" disabled={!!b.cedolare} value={registro.unica ? 'unica' : 'annuale'} onChange={e => aggiorna({ registro: { ...registro, unica: e.target.value === 'unica' } })}>
            <option value="annuale">Ogni anno</option>
            <option value="unica">Unica soluzione</option>
          </select>
        </label>
        <label className="field">Codice registrazione{campo('codiceReg', 'es. 3T/004137/2026')}</label>
        <label className="field">Riferimento interno{campo('rif')}</label>
        {!s.nuovo && <div className="field">Stato{scelta('stato', [['attivo', 'Attivo'], ['cessato', 'Cessato']])}</div>}
      </div>
      <div className="field">
        Pratica collegata
        <Cerca ariaLabel="Pratica collegata" vuoto="Nessuna pratica" value={val('praticaId')} onChange={praticaId => aggiorna({ praticaId })}
          options={pratiche.map(p => ({
            value: p.id,
            label: `Rif. ${p.rif} — ${p.immobile}`,
            sub: `${p.tipo} · ${p.parti.map(pt => pt.nome).filter(Boolean).join(', ')}`,
            gruppo: p.tipo === 'Locazione' ? 'Pratiche di locazione' : 'Altre pratiche',
          }))} />
      </div>
      <div className="lf-gest">
        <label className="pe-check" style={{ margin: 0 }}>
          <input type="checkbox" checked={!!b.gestione?.attiva} onChange={e => aggiorna({ gestione: e.target.checked ? (b.gestione ? { ...b.gestione, attiva: true } : nuovaGestione(locCfg, today)) : b.gestione ? { ...b.gestione, attiva: false } : undefined })} />
          Gestione incassi del canone
        </label>
        {b.gestione?.attiva && (() => {
          const g = b.gestione;
          const setG = (patch: Partial<NonNullable<Contratto['gestione']>>) => aggiorna({ gestione: { ...g, ...patch } });
          return (
            <div className="lf-g3">
              <label className="field">Chi incassa
                <select className="select" value={g.incassa} onChange={e => setG({ incassa: e.target.value as 'agenzia' | 'proprietario' })}>
                  <option value="agenzia">L'agenzia (poi versa al proprietario)</option>
                  <option value="proprietario">Direttamente il proprietario</option>
                </select>
              </label>
              <label className="field">Compenso dell'agenzia
                <span style={{ display: 'flex', gap: 6 }}>
                  <select className="select" style={{ flex: 1 }} value={g.compensoTipo} onChange={e => setG({ compensoTipo: e.target.value as 'percentuale' | 'fisso' })}>
                    <option value="percentuale">% del canone</option>
                    <option value="fisso">€ al mese</option>
                  </select>
                  <Num value={g.compenso} w={90} onChange={n => setG({ compenso: Math.max(0, n ?? 0) })} />
                </span>
              </label>
              <label className="field">Pagamento entro il giorno<Num value={g.giorno} onChange={n => setG({ giorno: Math.max(1, Math.min(28, Math.round(n ?? 5))) })} /></label>
              <label className="field">Seguito dal mese<input className="input" type="month" value={g.dal} onChange={e => e.target.value && setG({ dal: e.target.value })} /></label>
            </div>
          );
        })()}
      </div>
      <label className="field">Note{campo('note')}</label>
      {s.nuovo && (
        <div className="lf-proposti">
          <span className="pg-label">Adempimenti che verranno creati</span>
          {dateIncomplete && <span className="note">Completare le date per vedere gli adempimenti.</span>}
          {proposti.map((a: Adempimento) => (
            <span key={a.id}>
              {labelAdempimento(locCfg, a)} — {a.stato === 'completato' ? 'già completato (codice di registrazione presente)' : `scadenza ${a.scadenza.split('-').reverse().join('/')}`}
            </span>
          ))}
          {impostaReg != null && <span className="note">Imposta di registro alla registrazione: {fmtE2(impostaReg)}{registro.unica ? ' (unica soluzione)' : ''}</span>}
        </div>
      )}
    </>;
  } else {
    const b = s.bozza;
    const c = loc.contratti.find(x => x.id === s.contrattoId);
    const { imm } = c ? contesto(loc, c) : { imm: undefined };
    corpo = <>
      {c && <span className="note" style={{ marginTop: -6 }}>{c.rif} · {etichettaImmobile(imm)}</span>}
      <label className="field">
        Tipo
        <select className="select" value={val('tipo')} onChange={e => aggiorna({ tipo: e.target.value })}>
          {locCfg.adempimenti.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
          {!locCfg.adempimenti.some(t => t.key === b.tipo) && b.tipo !== 'custom' && <option value={val('tipo')}>{labelAdempimento(locCfg, b)}</option>}
          <option value="custom">Altro (descrizione libera)…</option>
        </select>
      </label>
      {b.tipo === 'custom' && <label className="field">Descrizione *{campo('etichetta', 'es. Ritiro chiavi', { autoFocus: true })}</label>}
      <div className="grid2">
        <label className="field">Scadenza *<input className="input" type="date" value={val('scadenza')} onChange={e => aggiorna({ scadenza: e.target.value })} /></label>
        <label className="field">
          Stato
          <select className="select" value={val('stato')} onChange={e => aggiorna({ stato: e.target.value })}>
            {(Object.keys(STATO_AD) as (keyof typeof STATO_AD)[]).map(k => <option key={k} value={k}>{STATO_AD[k].label}</option>)}
          </select>
        </label>
      </div>
      {['proroga', 'cessione', 'risoluzione'].includes(b.tipo) && (
        <label className="field">
          Imposta da versare (€)
          <Num value={b.importo ?? null} opzionale placeholder={c ? `calcolata: ${impostaAdempimento({ ...c, adempimenti: [] }, { ...b, importo: null }, imm, data.fisco) ?? '—'}` : ''}
            onChange={importo => aggiorna({ importo: importo == null ? null : Math.max(0, importo) })} />
          <span className="note">Vuoto = calcolata dal contratto. Con la cedolare secca solo la cessione paga l'imposta.</span>
        </label>
      )}
      <label className="field">Note{campo('note')}</label>
    </>;
  }

  const [titoloNuovo, titoloModifica] = TITOLI[s.kind];
  return (
    <div className="overlay lf-overlay">
      <div className={`modal${largo ? ' lf-largo' : ''}`} role="dialog" aria-modal="true" aria-label={s.nuovo ? titoloNuovo : titoloModifica}
        onMouseDown={e => e.stopPropagation()}
        onKeyDown={e => {
          const t = e.target as HTMLInputElement;
          if (e.key === 'Enter' && t.tagName === 'INPUT' && t.type !== 'date') salva();
          if (e.key === 'Escape') { e.stopPropagation(); chiudi(); }
        }}>
        <div className="modal-head">
          <div className="stack" style={{ gap: 4 }}>
            {pila.length > 1 && <span className="note">{pila.slice(0, -1).map(f => TITOLI[f.kind][+!f.nuovo]).join(' › ')} ›</span>}
            <h3>{s.nuovo ? titoloNuovo : titoloModifica}</h3>
          </div>
          <button className="icon-btn" onClick={chiudi} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
        </div>
        <div className="modal-body">{corpo}</div>
        <div className="modal-foot">
          {s.err && <span className="err" style={{ marginRight: 'auto' }}>{s.err}</span>}
          {s.kind === 'adempimento' && !s.nuovo && !s.err && (
            <button className="link muted" style={{ marginRight: 'auto', color: 'var(--danger)' }} onClick={eliminaAdempimento}>Elimina adempimento</button>
          )}
          <button className="btn btn-secondary" onClick={chiudi}>{pila.length > 1 ? 'Indietro' : 'Annulla'}</button>
          <button className="btn btn-primary" style={{ padding: '0 18px' }} onClick={salva}>{s.nuovo && s.campo ? 'Crea e seleziona' : 'Salva'}</button>
        </div>
      </div>
    </div>
  );
}

/**
 * Data di oggi, aggiornata ogni minuto (l'app può restare aperta a cavallo della mezzanotte).
 * Nel bundle segue i moduli delle locazioni e precede il componente App: probabilmente apparteneva ad App.tsx.
 */
export function useOggi() {
  const [oggi, setOggi] = useState(todayISO);
  useEffect(() => {
    const t = setInterval(() => setOggi(todayISO()), 60000);
    return () => clearInterval(t);
  }, []);
  return oggi;
}
