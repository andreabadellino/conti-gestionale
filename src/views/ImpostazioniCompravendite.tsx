// Impostazioni › Compravendite: fasi della trattativa, documenti, opzioni, tipologie, modelli e dati.
import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash } from 'lucide-react';
import type { Ctx } from '../App';
import { CAMPI_CV, FASI_DEFAULT, FORNITORI, cvCfgDefault, modelliCvDefault } from '../compravendite';
import { uid } from '../logic';
import type { CompravenditeCfg } from '../types';
import { ImpostazioniModelli } from './ImpostazioniModelli';
import { Elenco, Riga } from './ImpostazioniProgetti';
import { Num } from './ProgettoEditor';
import { Sposta, sposta } from './Sposta';

type DocumentoCfg = CompravenditeCfg['documenti'][number];

/** Chiavi delle fasi predefinite: si possono solo rinominare e riordinare. */
const FASI_PREDEFINITE = new Set(FASI_DEFAULT.map((f: { key: string }) => f.key));

export function ImpostazioniCompravendite({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const cfg = data.cvCfg;
  const [nuovaFase, setNuovaFase] = useState('');
  const salva = (patch: Partial<CompravenditeCfg>, differito = true, toast?: string) => ctx.mutate(d => ({ ...d, cvCfg: { ...d.cvCfg, ...patch } }), { differito, toast });
  const inFase = (key: string) => data.cv.filter(c => c.fase === key).length;
  const spostaFase = (i: number, delta: number) => salva({ fasi: sposta(cfg.fasi, i, delta) }, false);
  const aggiornaDoc = (i: number, patch: Partial<DocumentoCfg>, differito = true) => salva({ documenti: cfg.documenti.map((d, j) => (j === i ? { ...d, ...patch } : d)) }, differito);
  const gruppiDoc = [...new Set(['Immobile', 'Condominio', 'Venditore', 'Acquirente', 'Altro', ...cfg.documenti.map(d => d.gruppo)])];
  const colonneDoc = '140px minmax(0,1fr) 150px 170px 96px';
  return (
    <>
      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">Compravendite — Fasi della trattativa</h2>
          <span className="note">Le fasi nell'ordine, con la colonna della pagina Trattative in cui compaiono: fasi consecutive con la stessa colonna stanno insieme. Le fasi predefinite si possono rinominare e riordinare; quelle aggiunte si possono anche togliere.</span>
        </div>
        <datalist id="cv-gruppi">{[...new Set(cfg.fasi.map(f => f.gruppo))].map(g => <option key={g} value={g} />)}</datalist>
        <div className="card">
          <div className="thead" style={{ display: 'flex', gap: 10, padding: '10px 20px' }}>
            <span style={{ width: 24 }} />
            <span style={{ flex: 1 }}>Fase</span>
            <span style={{ width: 190 }}>Colonna</span>
            <span style={{ width: 222 }} />
          </div>
          {cfg.fasi.map((f, i) => {
            const n = inFase(f.key);
            const bloccata = FASI_PREDEFINITE.has(f.key) || n > 0;
            return (
              <div key={f.key} className="pref-row" style={{ padding: '8px 20px', gap: 10 }}>
                <span className="mono" style={{ width: 24 }}>{i + 1}</span>
                <input className="input h36" style={{ flex: 1 }} value={f.label} aria-label={`Nome fase ${i + 1}`} onChange={e => salva({ fasi: cfg.fasi.map(x => (x.key === f.key ? { ...x, label: e.target.value } : x)) })} />
                <input className="input h36" style={{ width: 190 }} list="cv-gruppi" value={f.gruppo} placeholder="Colonna" aria-label={`Colonna della fase ${f.label}`} title="Colonna della vista Trattative" onChange={e => salva({ fasi: cfg.fasi.map(x => (x.key === f.key ? { ...x, gruppo: e.target.value } : x)) })} />
                <span className="note" style={{ width: 110 }}>{n === 1 ? '1 trattativa' : n ? `${n} trattative` : ''}</span>
                <button className="icon-btn" disabled={i === 0} aria-label="Sposta su" onClick={() => spostaFase(i, -1)}><ArrowUp size={15} strokeWidth={1.5} /></button>
                <button className="icon-btn" disabled={i === cfg.fasi.length - 1} aria-label="Sposta giù" onClick={() => spostaFase(i, 1)}><ArrowDown size={15} strokeWidth={1.5} /></button>
                <button className="icon-btn" disabled={bloccata} style={{ opacity: bloccata ? 0.3 : 1 }} title={FASI_PREDEFINITE.has(f.key) ? 'Fase predefinita: si può solo rinominare' : n ? 'Ci sono trattative in questa fase' : 'Togli'} aria-label={`Togli ${f.label}`} onClick={() => salva({ fasi: cfg.fasi.filter(x => x.key !== f.key) }, false)}><Trash size={15} strokeWidth={1.5} /></button>
              </div>
            );
          })}
          <div className="set-foot">
            <input className="input h36" value={nuovaFase} placeholder="Nuova fase, es. Rilievo tecnico" onChange={e => setNuovaFase(e.target.value)} />
            <button className="btn btn-primary md" style={{ flex: 'none', whiteSpace: 'nowrap' }} disabled={!nuovaFase.trim()} onClick={() => {
              // la nuova fase va prima dell'ultima (rogito), nella colonna della penultima
              const ultima = cfg.fasi.length - 1;
              salva({
                fasi: [
                  ...cfg.fasi.slice(0, ultima),
                  { key: `f-${uid()}`, label: nuovaFase.trim(), gruppo: cfg.fasi[ultima - 1]?.gruppo || nuovaFase.trim() },
                  ...cfg.fasi.slice(ultima),
                ],
              }, false, 'Fase aggiunta');
              setNuovaFase('');
            }}><Plus size={16} strokeWidth={1.5} />Aggiungi</button>
          </div>
        </div>
      </section>
      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">Compravendite — Documenti</h2>
          <span className="note">Elenco inserito in ogni nuova compravendita (nelle trattative già aperte si aggiungono dalla scheda). "Serve per" indica la fase entro cui il documento deve esserci.</span>
        </div>
        <div className="card">
          <div className="thead" style={{ gridTemplateColumns: colonneDoc, padding: '10px 20px' }}>
            <span>Gruppo</span><span>Documento</span><span>Fornito da</span><span>Serve per</span><span />
          </div>
          {cfg.documenti.map((d, i) => (
            <div key={i} className="trow" style={{ gridTemplateColumns: colonneDoc, padding: '6px 20px' }}>
              <select className="select h36" value={d.gruppo} onChange={e => aggiornaDoc(i, { gruppo: e.target.value }, false)}>{gruppiDoc.map(g => <option key={g}>{g}</option>)}</select>
              <input className="input h36" value={d.nome} onChange={e => aggiornaDoc(i, { nome: e.target.value })} />
              <select className="select h36" value={d.fornitore} onChange={e => aggiornaDoc(i, { fornitore: e.target.value }, false)}>{['', ...(FORNITORI as string[])].map(x => <option key={x} value={x}>{x || '—'}</option>)}</select>
              <select className="select h36" value={d.perFase} onChange={e => aggiornaDoc(i, { perFase: e.target.value }, false)}>
                <option value="">Nessun vincolo</option>
                {cfg.fasi.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select>
              <Sposta i={i} n={cfg.documenti.length} nome={d.nome} onSposta={delta => salva({ documenti: sposta(cfg.documenti, i, delta) }, false)}>
                <button className="icon-btn" aria-label={`Togli ${d.nome}`} onClick={() => salva({ documenti: cfg.documenti.filter((_x, j) => j !== i) }, false)}><Trash size={15} strokeWidth={1.5} /></button>
              </Sposta>
            </div>
          ))}
          <div className="set-foot">
            <button className="btn btn-secondary md" onClick={() => salva({ documenti: [...cfg.documenti, { gruppo: 'Immobile', nome: '', fornitore: '', perFase: '' }] }, false)}><Plus size={16} strokeWidth={1.5} />Aggiungi documento</button>
          </div>
        </div>
      </section>
      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">Compravendite — Opzioni</h2>
        </div>
        <div className="card">
          <Riga titolo="Provvigione proposta" descr="Percentuale sul prezzo proposta per ciascuna parte, modificabile nella singola trattativa.">
            <Num value={cfg.provvigionePct} w={80} onChange={v => salva({ provvigionePct: Math.max(0, Math.min(20, v ?? 0)) })} />
            <span className="note">%</span>
          </Riga>
          <Riga titolo="Provvigioni in Pagamenti" descr="Arrivando a questa fase l'app propone di aggiungere le provvigioni nella pratica collegata (o di crearla).">
            <select className="select sm" value={cfg.faseProvvigioni} onChange={e => salva({ faseProvvigioni: e.target.value }, false)}>{cfg.fasi.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select>
          </Riga>
          <Riga titolo="Sollecito dei documenti" descr="Un documento richiesto e non ancora ricevuto va sollecitato dopo questi giorni.">
            <Num value={cfg.giorniSollecito} w={80} onChange={v => salva({ giorniSollecito: Math.max(1, Math.round(v ?? 1)) })} />
            <span className="note">giorni</span>
          </Riga>
          <Riga titolo="Notifiche" descr="Avvisi di Windows per incarichi, proposte, rogiti e delibere in scadenza (il giorno stesso e 7 giorni prima).">
            <button className={`switch${cfg.notifiche ? ' on' : ''}`} role="switch" aria-checked={cfg.notifiche} aria-label="Notifiche compravendite" onClick={() => salva({ notifiche: !cfg.notifiche }, false)}><span /></button>
          </Riga>
        </div>
      </section>
      <Elenco titolo="Compravendite — Tipologie di immobile" placeholder="Nuova tipologia" descr="Scelte proposte nella scheda della compravendita." voci={cfg.tipologie} onChange={(tipologie, differito) => salva({ tipologie }, !!differito)} />
      <ImpostazioniModelli ctx={ctx} sezione={{
        titolo: 'Compravendite — Modelli di documento',
        descr: 'Incarico, proposta d\'acquisto, richiesta di documenti… ("Genera documento" nella trattativa). I campi tra doppie graffe vengono compilati con i dati della compravendita.',
        modelli: cfg.modelli,
        salva: (modelli, differito, toast) => salva({ modelli }, differito, toast),
        campi: CAMPI_CV,
        predefiniti: modelliCvDefault,
        nuovoTitolo: 'Documento',
      }} />
      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">Compravendite — Dati</h2>
        </div>
        <div className="card">
          {!data.cv.length && (
            <Riga titolo="Dati di esempio" descr="Sei trattative dimostrative in fasi diverse.">
              <button className="btn btn-secondary sm" onClick={() => ctx.cv.esempi()}>Carica esempi</button>
            </Riga>
          )}
          {data.cv.length > 0 && (
            <Riga titolo="Elimina tutte le compravendite" descr={`${data.cv.length} compravendite in archivio. Le pratiche in Pagamenti restano.`}>
              <button className="btn btn-secondary sm" style={{ color: 'var(--danger)' }} onClick={() => ctx.openModal({
                kind: 'conferma',
                f: { titolo: 'Eliminare tutte le compravendite?', ok: 'Elimina tutto', testo: 'Trattative, documenti, visite e proposte verranno eliminati definitivamente.' },
                azione: () => ctx.mutate(d => ({ ...d, cv: [], attivita: d.attivita.map(a => (a.compravenditaId ? { ...a, compravenditaId: '' } : a)) }), { toast: 'Compravendite eliminate' }),
              })}>Elimina tutto…</button>
            </Riga>
          )}
          <Riga titolo="Impostazioni predefinite" descr="Riporta fasi, documenti e opzioni ai valori iniziali (i modelli restano). Le fasi aggiunte in uso vengono mantenute.">
            <button className="btn btn-secondary sm" onClick={() => ctx.mutate(d => {
              const def: CompravenditeCfg = cvCfgDefault();
              // fasi aggiunte dall'utente con trattative in corso: restano, prima dell'ultima
              const inUso = d.cvCfg.fasi.filter(f => !FASI_PREDEFINITE.has(f.key) && d.cv.some(c => c.fase === f.key));
              return { ...d, cvCfg: { ...def, fasi: [...def.fasi.slice(0, -1), ...inUso, ...def.fasi.slice(-1)], modelli: d.cvCfg.modelli } };
            }, { toast: 'Impostazioni delle compravendite ripristinate' })}>Ripristina</button>
          </Riga>
        </div>
      </section>
    </>
  );
}
