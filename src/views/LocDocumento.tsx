// Stampa unione: genera un documento da un modello (contratti di locazione e compravendite).
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, FileDown, Printer, RotateCcw, TriangleAlert } from 'lucide-react';
import type { Ctx } from '../App';
import type { Contratto, ModelloContratto } from '../types';
import { api } from '../api';
import { docxContratto, etichetteParti, type DocContratto } from '../docx';
import { CAMPI, mancanti, unisci, valoriUnione } from '../documenti';
import { contesto, etichettaImmobile } from '../locazioni';

/** Testo con i campi {{…}} non completati evidenziati. */
function TestoUnito({ testo }: { testo: string }) {
  const parti = testo.split(/(\{\{\s*[\w.]+\s*\}\})/g);
  return (
    <>
      {parti.map((x, i) => (/^\{\{/.test(x) ? <mark key={i} className="doc-manca">{x}</mark> : <span key={i}>{x}</span>))}
    </>
  );
}

/** Documento del contratto di locazione, dal modello scelto. */
export function LocDocumento({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const { data, today } = ctx;
  const modelli = data.locCfg.modelli;
  const { imm, props, inqs, inq } = contesto(data.loc, c);
  const commerciale = modelli.find(m => /commerc|diverso/i.test(m.nome + m.titolo));
  const valori = useMemo(() => valoriUnione(data.loc, c, today), [data.loc, c, today]);
  return (
    <DocumentoUnione
      ctx={ctx}
      modelli={modelli}
      proposto={commerciale && /commerc|6\+6/i.test(c.tipo) ? commerciale.id : undefined}
      valori={valori}
      campi={CAMPI}
      parti={[props.map(s => s.nome), inqs.map(s => s.nome)]}
      nomeFile={`Contratto ${c.rif.replace(/^Rif\.\s*/, '')} - ${(inq?.nome || 'conduttore').replace(/[\\/:*?"<>|]/g, '')}`}
      indietro={{ label: `${c.rif} · ${etichettaImmobile(imm)}`, apri: () => ctx.loc.apri('contratto', c.id) }}
      senzaModelli="Nessun modello di contratto. Crearne uno in Impostazioni → Locazioni → Modelli di contratto."
      notaModelli="i modelli si cambiano in Impostazioni → Locazioni."
      onLog={testo => ctx.mutate(d => ({
        ...d,
        loc: { ...d.loc, contratti: d.loc.contratti.map(x => (x.id === c.id ? { ...x, storico: [...x.storico, { data: today, testo }] } : x)) },
      }))}
    />
  );
}

/** Editor generico di stampa unione: scelta del modello, sezioni, testi modificabili e anteprima. */
export function DocumentoUnione({ ctx, modelli, proposto, valori, campi, parti, ruoli, nomeFile, indietro, senzaModelli, notaModelli, onLog }: {
  ctx: Ctx;
  modelli: ModelloContratto[];
  proposto?: string;
  valori: Record<string, string>;
  campi: { k: string; d: string }[];
  /** Nomi delle due parti: locatori/venditori e conduttori/acquirenti. */
  parti: [string[], string[]];
  /** Etichette delle parti: singolare e plurale della prima, singolare e plurale della seconda. */
  ruoli?: [string, string, string, string];
  nomeFile: string;
  indietro: { label: string; apri: () => void };
  senzaModelli: string;
  notaModelli: string;
  onLog: (testo: string) => void;
}) {
  const [modelloId, setModelloId] = useState(proposto || modelli[0]?.id || '');
  const modello = modelli.find(m => m.id === modelloId) || modelli[0];
  const [sezioniAttive, setSezioniAttive] = useState<Record<string, boolean>>({});
  const [testi, setTesti] = useState<Record<string, string>>({});
  useEffect(() => {
    setSezioniAttive({});
    setTesti({});
  }, [modelloId]);

  if (!modello) {
    return (
      <div className="view g24">
        <button className="link muted" style={{ alignSelf: 'flex-start' }} onClick={indietro.apri}><ArrowLeft size={15} strokeWidth={1.5} />Indietro</button>
        <div className="card empty">{senzaModelli}</div>
      </div>
    );
  }

  const inclusa = (id: string, attiva: boolean) => sezioniAttive[id] ?? attiva;
  const testo = (id: string, originale: string) => testi[id] ?? unisci(originale, valori);
  const doc: DocContratto = {
    titolo: testo('titolo', modello.titolo || modello.nome),
    intro: testo('intro', modello.intro),
    sezioni: modello.sezioni.filter(s => inclusa(s.id, s.attiva)).map(s => ({ label: s.label, testo: testo(s.id, s.testo) })),
    locatori: parti[0],
    conduttori: parti[1],
    ruoli,
  };
  const daCompletare = [...new Set([doc.titolo, doc.intro, ...doc.sezioni.map(s => s.testo)].flatMap(mancanti))];

  const salvaWord = async () => {
    const bytes = await docxContratto(doc);
    const file = await api.salvaFile(`${nomeFile}.docx`, 'Salva il documento per Word', new Uint8Array(bytes), { name: 'Documento Word', extensions: ['docx'] });
    if (file) {
      onLog(`Documento generato (Word) dal modello "${modello.nome}"`);
      ctx.toast('Documento Word salvato');
      api.apriFile(file);
    }
  };
  const stampa = () => {
    onLog(`Documento stampato dal modello "${modello.nome}"`);
    ctx.loc.stampaDocumento(doc);
  };

  const campo = (id: string, label: string, originale: string, rows = 3) => {
    const unito = unisci(originale, valori);
    const modificato = testi[id] != null && testi[id] !== unito;
    return (
      <div key={id} className="field">
        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          {label}
          {modificato && (
            <button className="link xs" onClick={() => setTesti(({ [id]: _tolto, ...resto }) => resto)}>
              <RotateCcw size={12} strokeWidth={1.75} />Ripristina
            </button>
          )}
        </span>
        <textarea className="input doc-ta" rows={rows} value={testi[id] ?? unito} onChange={e => setTesti({ ...testi, [id]: e.target.value })} />
      </div>
    );
  };

  return (
    <div className="view g24">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button className="link muted" style={{ color: 'var(--ink-500)' }} onClick={indietro.apri}><ArrowLeft size={15} strokeWidth={1.5} />{indietro.label}</button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary sm pg-btn" onClick={salvaWord}><FileDown size={15} strokeWidth={1.5} />Salva per Word</button>
          <button className="btn btn-primary sm" onClick={stampa}><Printer size={15} strokeWidth={1.5} />Stampa / PDF</button>
        </div>
      </div>
      <div className="page-title">
        <span className="eyebrow">Stampa unione</span>
        <h1 className="h1">Genera documento</h1>
      </div>
      <div className="doc-grid">
        <div className="doc-pannello">
          <section className="card calc-box">
            <label className="field">
              Modello
              <select className="select" value={modello.id} onChange={e => setModelloId(e.target.value)}>
                {modelli.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </label>
            <div className="field">
              Sezioni da includere
              <div className="doc-sezioni">
                {modello.sezioni.map(s => (
                  <label key={s.id} className="check">
                    <input type="checkbox" checked={inclusa(s.id, s.attiva)} onChange={e => setSezioniAttive({ ...sezioniAttive, [s.id]: e.target.checked })} />
                    {s.label || 'Senza titolo'}
                  </label>
                ))}
              </div>
            </div>
            {daCompletare.length > 0 && (
              <div className="doc-avviso">
                <TriangleAlert size={16} strokeWidth={1.5} />
                <span>
                  {"Dati mancanti nell'archivio: "}
                  {daCompletare.map(k => campi.find(c => c.k === k)?.d.toLowerCase() || k).join(', ')}
                  {'. Completarli nelle schede o scriverli qui sotto.'}
                </span>
              </div>
            )}
          </section>
          <section className="card calc-box">
            <h3 className="calc-h">Contenuto del documento</h3>
            <span className="note" style={{ marginTop: -6 }}>{'Le modifiche valgono solo per questo documento; '}{notaModelli}</span>
            {campo('titolo', 'Titolo', modello.titolo || modello.nome, 1)}
            {campo('intro', 'Premessa', modello.intro)}
            {modello.sezioni.filter(s => inclusa(s.id, s.attiva)).map(s => campo(s.id, s.label || 'Sezione', s.testo, 4))}
          </section>
        </div>
        <div className="doc-foglio" aria-label="Anteprima del documento">
          <h2>{doc.titolo}</h2>
          {doc.intro && <p><TestoUnito testo={doc.intro} /></p>}
          {doc.sezioni.map((s, i) => (
            <div key={i} className="doc-art">
              <h4>{'Art. '}{i + 1}{' — '}{s.label}</h4>
              <p><TestoUnito testo={s.testo} /></p>
            </div>
          ))}
          <p className="doc-luogo">Luogo e data ______________________________</p>
          <Firme doc={doc} />
        </div>
      </div>
    </div>
  );
}

/** Spazi per le firme delle due parti. */
function Firme({ doc }: { doc: DocContratto }) {
  const [primaParte, secondaParte] = etichetteParti(doc);
  const colonna = (titolo: string, nomi: string[]) => (
    <div>
      <span>{titolo}</span>
      {(nomi.length ? nomi : ['']).map((n, i) => <div key={i} className="doc-firma"><em>{n}</em><i /></div>)}
    </div>
  );
  return <div className="doc-firme">{colonna(primaParte, doc.locatori)}{colonna(secondaParte, doc.conduttori)}</div>;
}

/** Documento pronto per la stampa (area di stampa). */
export function DocumentoStampa({ doc }: { doc: DocContratto }) {
  return (
    <div className="doc-foglio stampa">
      <h2>{doc.titolo}</h2>
      {doc.intro && <p>{doc.intro}</p>}
      {doc.sezioni.map((s, i) => (
        <div key={i} className="doc-art">
          <h4>{'Art. '}{i + 1}{' — '}{s.label}</h4>
          <p>{s.testo}</p>
        </div>
      ))}
      <p className="doc-luogo">Luogo e data ______________________________</p>
      <Firme doc={doc} />
    </div>
  );
}
