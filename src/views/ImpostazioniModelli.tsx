// Modelli di documento per la stampa unione: editor generico (locazioni per default, compravendite con `sezione`).
import { Sposta, sposta as spostaIn } from './Sposta';
import { useRef, useState, type FocusEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Copy, Pencil, Plus, Trash } from 'lucide-react';
import type { Ctx } from '../App';
import { uid } from '../logic';
import { CAMPI, modelliDefault } from '../documenti';
import type { ModelloContratto } from '../types';

type Sezione = ModelloContratto['sezioni'][number];

/** Configurazione per usare l'editor con modelli diversi da quelli delle locazioni. */
export interface SezioneModelli {
  titolo: string;
  descr: ReactNode;
  modelli: ModelloContratto[];
  salva: (modelli: ModelloContratto[], differito?: boolean, toast?: string) => void;
  /** Campi uniti disponibili. */
  campi: { k: string; d: string }[];
  /** Modelli predefiniti (per "Aggiungi i modelli predefiniti"). */
  predefiniti: () => ModelloContratto[];
  /** Titolo del documento proposto per un nuovo modello. */
  nuovoTitolo: string;
}

/** Ultimo campo di testo che ha avuto il fuoco: 'titolo', 'intro' o l'id di una sezione. */
interface Cursore {
  el: HTMLInputElement | HTMLTextAreaElement;
  k: string;
}

export function ImpostazioniModelli({ ctx, sezione }: { ctx: Ctx; sezione?: SezioneModelli }) {
  const modelli = sezione?.modelli ?? ctx.data.locCfg.modelli;
  const campi = sezione?.campi ?? CAMPI;
  const [aperto, setAperto] = useState<string | null>(null);
  const cursore = useRef<Cursore | null>(null);

  const salva = (nuovi: ModelloContratto[], differito = true, toast?: string) => {
    if (sezione) return sezione.salva(nuovi, differito, toast);
    return ctx.mutate((d) => ({ ...d, locCfg: { ...d.locCfg, modelli: nuovi } }), { differito, toast });
  };
  const aggiorna = (id: string, fn: (m: ModelloContratto) => ModelloContratto, differito = true) =>
    salva(modelli.map((m) => (m.id === id ? fn(m) : m)), differito);
  const aggiornaSezione = (id: string, sezId: string, patch: Partial<Sezione>, differito = true) =>
    aggiorna(id, (m) => ({ ...m, sezioni: m.sezioni.map((s) => (s.id === sezId ? { ...s, ...patch } : s)) }), differito);
  const sposta = (id: string, indice: number, delta: number) =>
    aggiorna(
      id,
      (m) => {
        const sezioni = [...m.sezioni];
        const [s] = sezioni.splice(indice, 1);
        sezioni.splice(indice + delta, 0, s);
        return { ...m, sezioni };
      },
      false,
    );

  const nuovo = () => {
    const m: ModelloContratto = {
      id: uid(),
      nome: 'Nuovo modello',
      titolo: sezione?.nuovoTitolo ?? 'Contratto di locazione',
      intro: '',
      sezioni: [{ id: uid(), label: 'Parti contraenti', attiva: true, testo: '' }],
    };
    salva([...modelli, m], false, 'Modello aggiunto');
    setAperto(m.id);
  };
  const duplica = (m: ModelloContratto) => {
    const copia: ModelloContratto = { ...m, id: uid(), nome: `${m.nome} (copia)`, sezioni: m.sezioni.map((s) => ({ ...s, id: uid() })) };
    salva([...modelli, copia], false, 'Modello duplicato');
    setAperto(copia.id);
  };
  const elimina = (m: ModelloContratto) =>
    ctx.openModal({
      kind: 'conferma',
      f: { titolo: 'Eliminare il modello?', ok: 'Elimina', testo: `Il modello "${m.nome}" verrà eliminato. I documenti già generati non cambiano.` },
      azione: () => {
        salva(modelli.filter((x) => x.id !== m.id), false, 'Modello eliminato');
        if (aperto === m.id) setAperto(null);
      },
    });

  /** Inserisce {{campo}} nel punto del cursore dell'ultimo campo di testo selezionato. */
  const inserisciCampo = (chiave: string, m: ModelloContratto) => {
    const c = cursore.current;
    if (!c) return ctx.toast('Fare clic nel testo dove inserire il campo, poi sceglierlo');
    const el = c.el;
    const segnaposto = `{{${chiave}}}`;
    const testo = el.value;
    const inizio = el.selectionStart ?? testo.length;
    const fine = el.selectionEnd ?? testo.length;
    const nuovoTesto = testo.slice(0, inizio) + segnaposto + testo.slice(fine);
    if (c.k === 'intro') aggiorna(m.id, (x) => ({ ...x, intro: nuovoTesto }));
    else if (c.k === 'titolo') aggiorna(m.id, (x) => ({ ...x, titolo: nuovoTesto }));
    else aggiornaSezione(m.id, c.k, { testo: nuovoTesto });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(inizio + segnaposto.length, inizio + segnaposto.length);
    });
  };
  const traccia = (k: string) => ({
    onFocus: (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      cursore.current = { el: e.target, k };
    },
  });

  // predefiniti non ancora presenti
  const mancanti = (sezione?.predefiniti ?? modelliDefault)().filter((p) => !modelli.some((m) => m.id === p.id));

  return (
    <section className="section">
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="h2">{sezione?.titolo ?? 'Locazioni — Modelli di contratto'}</h2>
        <span className="note">
          {sezione?.descr ?? (
            <>
              {'Testi per la stampa unione ("Genera documento" nel contratto). I campi tra doppie graffe, es. '}
              {'{{inquilino.nome}}'}
              {', vengono compilati con i dati del contratto.'}
            </>
          )}
        </span>
      </div>
      <div className="card">
        {modelli.map((m, im) => (
          <div key={m.id} className={`mod-riga${aperto === m.id ? ' aperto' : ''}`}>
            <div className="pref-row">
              <div className="stack" style={{ gap: 2 }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}>{m.nome || 'Senza nome'}</span>
                <span className="note">
                  {m.sezioni.length}
                  {' sezioni · '}
                  {m.sezioni.filter((s) => s.attiva).length}
                  {' incluse di default'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary sm" onClick={() => setAperto(aperto === m.id ? null : m.id)}>
                  <Pencil size={14} strokeWidth={1.5} />
                  {aperto === m.id ? 'Chiudi' : 'Modifica'}
                </button>
                <button className="icon-btn" title="Duplica" aria-label="Duplica modello" onClick={() => duplica(m)}>
                  <Copy size={15} strokeWidth={1.5} />
                </button>
                <button className="icon-btn" title="Elimina" aria-label="Elimina modello" onClick={() => elimina(m)}>
                  <Trash size={15} strokeWidth={1.5} />
                </button>
                <Sposta i={im} n={modelli.length} nome={m.nome} onSposta={delta => salva(spostaIn(modelli, im, delta), false)} />
              </div>
            </div>
            {aperto === m.id && (
              <div className="mod-editor">
                <div className="mod-testi">
                  <div className="lf-g2">
                    <label className="field">
                      {'Nome del modello'}
                      <input className="input" value={m.nome} onChange={(e) => aggiorna(m.id, (x) => ({ ...x, nome: e.target.value }))} />
                    </label>
                    <label className="field">
                      {'Titolo del documento'}
                      <input className="input" value={m.titolo} {...traccia('titolo')} onChange={(e) => aggiorna(m.id, (x) => ({ ...x, titolo: e.target.value }))} />
                    </label>
                  </div>
                  <label className="field">
                    {'Premessa'}
                    <textarea className="input doc-ta" rows={2} value={m.intro} {...traccia('intro')} onChange={(e) => aggiorna(m.id, (x) => ({ ...x, intro: e.target.value }))} />
                  </label>
                  {m.sezioni.map((s, i) => (
                    <div key={s.id} className="mod-sez">
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span className="mono" style={{ width: 42 }}>
                          {'Art. '}
                          {i + 1}
                        </span>
                        <input className="input h36" style={{ flex: 1 }} value={s.label} placeholder="Titolo della sezione" onChange={(e) => aggiornaSezione(m.id, s.id, { label: e.target.value })} />
                        <label className="check" style={{ fontSize: 13 }}>
                          <input type="checkbox" checked={s.attiva} onChange={(e) => aggiornaSezione(m.id, s.id, { attiva: e.target.checked }, false)} />
                          {'Inclusa'}
                        </label>
                        <button className="icon-btn" disabled={i === 0} aria-label="Sposta su" onClick={() => sposta(m.id, i, -1)}>
                          <ArrowUp size={15} strokeWidth={1.5} />
                        </button>
                        <button className="icon-btn" disabled={i === m.sezioni.length - 1} aria-label="Sposta giù" onClick={() => sposta(m.id, i, 1)}>
                          <ArrowDown size={15} strokeWidth={1.5} />
                        </button>
                        <button
                          className="icon-btn"
                          aria-label="Elimina sezione"
                          onClick={() => aggiorna(m.id, (x) => ({ ...x, sezioni: x.sezioni.filter((y) => y.id !== s.id) }), false)}
                        >
                          <Trash size={15} strokeWidth={1.5} />
                        </button>
                      </div>
                      <textarea
                        className="input doc-ta"
                        rows={3}
                        value={s.testo}
                        placeholder="Testo della sezione"
                        {...traccia(s.id)}
                        onChange={(e) => aggiornaSezione(m.id, s.id, { testo: e.target.value })}
                      />
                    </div>
                  ))}
                  <button
                    className="btn btn-secondary sm"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => aggiorna(m.id, (x) => ({ ...x, sezioni: [...x.sezioni, { id: uid(), label: 'Nuova sezione', attiva: true, testo: '' }] }), false)}
                  >
                    <Plus size={15} strokeWidth={1.5} />
                    {'Aggiungi sezione'}
                  </button>
                </div>
                <aside className="mod-campi">
                  <span className="pg-label">{'Campi uniti'}</span>
                  <span className="note">{'Clic per inserirli nel punto del testo dove si trova il cursore.'}</span>
                  {campi.map((c) => (
                    <button key={c.k} className="mod-campo" title={`{{${c.k}}}`} onMouseDown={(e) => e.preventDefault()} onClick={() => inserisciCampo(c.k, m)}>
                      <span>{c.d}</span>
                      <code>{c.k}</code>
                    </button>
                  ))}
                </aside>
              </div>
            )}
          </div>
        ))}
        {!modelli.length && (
          <div className="pref-row">
            <span className="note">{'Nessun modello.'}</span>
          </div>
        )}
        <div className="set-foot" style={{ justifyContent: 'space-between' }}>
          <button className="btn btn-primary md" onClick={nuovo}>
            <Plus size={16} strokeWidth={1.5} />
            {'Nuovo modello'}
          </button>
          {mancanti.length > 0 && (
            <button className="btn btn-secondary md" onClick={() => salva([...modelli, ...mancanti], false, 'Modelli predefiniti aggiunti')}>
              {'Aggiungi i modelli predefiniti'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
