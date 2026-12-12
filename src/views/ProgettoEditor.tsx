// Editor dei progetti immobiliari (pannello laterale) e campo numerico con decimali all'italiana.
import { Sposta, sposta } from './Sposta';
import { useEffect, useState, type ReactNode } from 'react';
import { Plus, Trash, X } from 'lucide-react';
import type { Ctx } from '../App';
import { parseImporto } from '../logic';
import { CAT_CATASTALI, EPC, STATI_FASE, STATI_PROGETTO, cfgProgetti, daPagareSal, eur, imu, sommaVoci } from '../progetti';
import type { CategoriaLavori, FaseLavori, Milestone, Progetto, Sal, StatoFase, StatoProgetto, VoceCosto } from '../types';

/** Valore mostrato nel campo: numero × scala con la virgola decimale. */
const formatta = (v: number | null | undefined, scala: number): string => {
  if (v == null) return '';
  return String(Math.round(v * scala * 100) / 100).replace('.', ',');
};

/** Testo del campo → numero (diviso per la scala); null se vuoto o non valido. */
export function leggi(testo: string, scala: number): number | null {
  // "10," o "10." mentre si scrive i decimali, ",5" → 0,5
  let t = testo.trim().replace(/%/g, '').replace(/[.,]$/, '');
  if (/^[.,]\d/.test(t)) t = '0' + t;
  if (!t) return null;
  const n = parseImporto(t);
  if (Number.isFinite(n)) return n / scala;
  return null;
}

/** Campo numerico: accetta la virgola decimale e i punti delle migliaia; `scala` = 100 per le percentuali. */
export function Num({ value, onChange, scala = 1, opzionale, placeholder, w: width }: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  scala?: number;
  /** Se vero, il campo vuoto vale null (altrimenti 0). */
  opzionale?: boolean;
  placeholder?: string;
  w?: number;
}) {
  const [testo, setTesto] = useState(formatta(value, scala));
  useEffect(() => {
    // riallinea il testo quando il valore cambia dall'esterno
    if (leggi(testo, scala) !== value && (value !== 0 || testo.trim() !== '')) setTesto(formatta(value, scala));
  }, [value]);
  return (
    <input
      className="input h36"
      inputMode="decimal"
      value={testo}
      placeholder={placeholder ?? (opzionale ? '—' : '0')}
      style={{ textAlign: 'right', width }}
      onChange={(e) => {
        const t = e.target.value;
        setTesto(t);
        const n = leggi(t, scala);
        // testo non (ancora) valido: si aspetta, senza azzerare il campo
        if (n === null && t.trim() !== '') return;
        onChange(n ?? (opzionale ? null : 0));
      }}
      onBlur={() => {
        // all'uscita il testo torna al valore salvato (es. "10," → "10", testo non valido → valore precedente)
        if (leggi(testo, scala) !== value || /[.,]$/.test(testo.trim())) setTesto(formatta(value, scala));
      }}
    />
  );
}

function Campo({ label, children, nota }: { label: ReactNode; children: ReactNode; nota?: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
      {nota && <span className="note" style={{ fontSize: 11.5 }}>{nota}</span>}
    </label>
  );
}

function Sezione({ titolo, descr, children, azione }: { titolo: string; descr?: string; children?: ReactNode; azione?: ReactNode }) {
  return (
    <section className="pe-sez">
      <div className="pe-sez-head">
        <div className="stack" style={{ gap: 2 }}>
          <h3>{titolo}</h3>
          {descr && <span className="note">{descr}</span>}
        </div>
        {azione}
      </div>
      {children}
    </section>
  );
}

/** Elenco modificabile di voci di costo (nome + importo). */
export function Voci({ voci, onChange, placeholder, etichetta = 'Voce', totale, nota }: {
  voci: VoceCosto[];
  onChange: (voci: VoceCosto[]) => void;
  placeholder?: string;
  etichetta?: string;
  /** Etichetta del totale (senza, il totale non è mostrato). */
  totale?: string;
  nota?: string;
}) {
  const aggiorna = (indice: number, patch: Partial<VoceCosto>) => onChange(voci.map((v, i) => (i === indice ? { ...v, ...patch } : v)));
  const griglia = { gridTemplateColumns: '1.8fr 1fr 96px' };
  return (
    <div className="pe-voci">
      {voci.length > 0 && (
        <div className="pe-th" style={griglia}>
          <span>{etichetta}</span>
          <span>{'Importo (€)'}</span>
          <span />
        </div>
      )}
      {voci.map((v, i) => (
        <div key={i} className="pe-tr" style={griglia}>
          <input className="input h36" aria-label={`Nome ${etichetta.toLowerCase()} ${i + 1}`} value={v.nome} onChange={(e) => aggiorna(i, { nome: e.target.value })} placeholder={placeholder} />
          <Num value={v.importo} onChange={(n) => aggiorna(i, { importo: n ?? 0 })} />
          <Sposta i={i} n={voci.length} nome={v.nome} onSposta={delta => onChange(sposta(voci, i, delta))}>
            <button className="icon-btn" aria-label={`Rimuovi ${v.nome || 'voce'}`} title="Rimuovi" onClick={() => onChange(voci.filter((_, j) => j !== i))}>
              <Trash size={15} strokeWidth={1.5} />
            </button>
          </Sposta>
        </div>
      ))}
      <div className="pe-voci-foot">
        <button className="btn btn-secondary xs" onClick={() => onChange([...voci, { nome: '', importo: 0 }])}>
          <Plus size={14} strokeWidth={1.5} />
          {etichetta}
        </button>
        {totale && (
          <span className="note">
            {totale}
            {': '}
            <strong>{eur(sommaVoci(voci))}</strong>
            {nota && <>{' · '}{nota}</>}
          </span>
        )}
      </div>
    </div>
  );
}

/** Righe del progetto modificabili come elenco. */
interface Righe {
  categorie: CategoriaLavori;
  fasi: FaseLavori;
  milestones: Milestone;
  sal: Sal;
}
type ChiaveRighe = keyof Righe;

/** Pannello laterale di creazione/modifica di un progetto. */
export function ProgettoEditor({ ctx, iniziale, nuovo, chiudi }: { ctx: Ctx; iniziale: Progetto; nuovo: boolean; chiudi: () => void }) {
  const [p, setP] = useState<Progetto>(() => structuredClone(iniziale));
  const [errore, setErrore] = useState('');

  const set = <K extends keyof Progetto>(k: K, v: Progetto[K]) => setP((x) => ({ ...x, [k]: v }));
  const setAcquisto = <K extends keyof Progetto['acquisto']>(k: K, v: Progetto['acquisto'][K]) => setP((x) => ({ ...x, acquisto: { ...x.acquisto, [k]: v } }));
  const setMant = <K extends keyof Progetto['mant']>(k: K, v: Progetto['mant'][K]) => setP((x) => ({ ...x, mant: { ...x.mant, [k]: v } }));
  const setVendita = <K extends keyof Progetto['vendita']>(k: K, v: Progetto['vendita'][K]) => setP((x) => ({ ...x, vendita: { ...x.vendita, [k]: v } }));
  const aggiornaRiga = <K extends ChiaveRighe>(k: K, indice: number, patch: Partial<Righe[K]>) =>
    setP((x) => ({ ...x, [k]: (x[k] as Righe[K][]).map((r, i) => (i === indice ? { ...r, ...patch } : r)) }));
  const rimuoviRiga = (k: ChiaveRighe, indice: number) => setP((x) => ({ ...x, [k]: (x[k] as Righe[ChiaveRighe][]).filter((_, i) => i !== indice) }));
  const aggiungiRiga = <K extends ChiaveRighe>(k: K, riga: Righe[K]) => setP((x) => ({ ...x, [k]: [...(x[k] as Righe[K][]), riga] }));

  /** Scarta le voci vuote; quelle con importo e senza nome diventano "Altro". */
  const pulisciVoci = (voci: VoceCosto[]): VoceCosto[] =>
    voci.filter((v) => v.nome.trim() || v.importo).map((v) => ({ nome: v.nome.trim() || 'Altro', importo: v.importo }));

  const salva = () => {
    if (!p.comune.trim()) {
      setErrore('Indicare almeno il comune del progetto.');
      document.querySelector('.pe-body')?.scrollTo({ top: 0 });
      return;
    }
    const pulito: Progetto = {
      ...p,
      comune: p.comune.trim(),
      indirizzo: p.indirizzo.trim(),
      tipo: p.tipo.trim(),
      ref: p.ref.trim() || 'Rif. ',
      avanz: Math.max(0, Math.min(1, p.avanz)),
      durataMesi: Math.max(1, Math.round(p.durataMesi)),
      workMonths: Math.max(0, Math.round(p.workMonths)),
      categorie: p.categorie.filter((c) => c.nome.trim() || c.budget || c.consFinale),
      fasi: p.fasi.filter((f) => f.nome.trim()),
      milestones: p.milestones.filter((m) => m.nome.trim()),
      sal: p.sal.filter((s) => s.fornitore.trim() || s.importo),
      acquisto: { ...p.acquisto, voci: pulisciVoci(p.acquisto.voci) },
      mant: { ...p.mant, voci: pulisciVoci(p.mant.voci) },
      vendita: { ...p.vendita, uscita: pulisciVoci(p.vendita.uscita) },
    };
    ctx.mutate(
      (d) => ({
        ...d,
        progetti: d.progetti.some((x) => x.id === p.id) ? d.progetti.map((x) => (x.id === p.id ? pulito : x)) : [...d.progetti, pulito],
      }),
      { toast: nuovo ? `Progetto ${pulito.comune} creato` : 'Progetto salvato' },
    );
    chiudi();
    if (nuovo) ctx.progetti.apri(p.id);
  };

  const imuAnnua = imu(p.mant);
  const cfg = cfgProgetti();
  const categorieSal: string[] = cfg.categorieSal;
  const fin = p.financing;
  const bonus = p.superbonus;

  const bottoneRimuovi = (k: ChiaveRighe, indice: number) => (
    <button className="icon-btn" aria-label="Rimuovi riga" title="Rimuovi" onClick={() => rimuoviRiga(k, indice)}>
      <Trash size={15} strokeWidth={1.5} />
    </button>
  );
  const bottoneAggiungi = (label: string, onClick: () => void) => (
    <button className="btn btn-secondary xs" onClick={onClick}>
      <Plus size={14} strokeWidth={1.5} />
      {label}
    </button>
  );

  const grigliaCategorie = { gridTemplateColumns: '1.6fr 1fr 1fr 0.8fr 36px' };
  const grigliaFasi = { gridTemplateColumns: '1.6fr repeat(4, 0.6fr) 1fr 36px' };
  const grigliaMilestone = { gridTemplateColumns: '2fr 0.6fr 1fr 36px' };

  return (
    <div className="overlay pe-overlay" onMouseDown={chiudi}>
      <aside className="pe" role="dialog" aria-modal="true" aria-label={nuovo ? 'Nuovo progetto' : 'Modifica progetto'} onMouseDown={(e) => e.stopPropagation()}>
        <div className="pe-head">
          <div className="stack" style={{ gap: 2 }}>
            <span className="eyebrow">{nuovo ? 'Nuovo progetto' : 'Modifica progetto'}</span>
            <h2 className="h2" style={{ fontSize: 26 }}>{p.comune || 'Senza nome'}</h2>
          </div>
          <button className="icon-btn" onClick={chiudi} aria-label="Chiudi">
            <X size={18} strokeWidth={1.5} />
          </button>
        </div>
        <div className="pe-body">
          {errore && <span className="err">{errore}</span>}

          <Sezione titolo="Anagrafica">
            <div className="pe-g3">
              <Campo label="Comune">
                <input className="input h36" autoFocus value={p.comune} onChange={(e) => set('comune', e.target.value)} placeholder="es. Bra" />
              </Campo>
              <Campo label="Indirizzo">
                <input className="input h36" value={p.indirizzo} onChange={(e) => set('indirizzo', e.target.value)} placeholder="Via…" />
              </Campo>
              <Campo label="Riferimento">
                <input className="input h36" value={p.ref} onChange={(e) => set('ref', e.target.value)} placeholder="Rif. 000" />
              </Campo>
              <Campo label="Tipologia">
                <input className="input h36" value={p.tipo} onChange={(e) => set('tipo', e.target.value)} placeholder="es. Trilocale" />
              </Campo>
              <Campo label="Stato">
                <select className="select h36" value={p.status} onChange={(e) => set('status', e.target.value as StatoProgetto)}>
                  {STATI_PROGETTO.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </Campo>
              <Campo label="Classe energetica (EPC)">
                <select className="select h36" value={p.epc} onChange={(e) => set('epc', e.target.value)}>
                  {EPC.map((x) => <option key={x}>{x}</option>)}
                </select>
              </Campo>
            </div>
            <label className="pe-check">
              <input type="checkbox" checked={p.abitazionePrincipale} onChange={(e) => set('abitazionePrincipale', e.target.checked)} />
              {'Adibito ad abitazione principale (plusvalenza esente)'}
            </label>
          </Sezione>

          <Sezione titolo="Acquisto" descr="Prezzo e rogito, più le spese accessorie: aggiungi, rinomina o togli le voci liberamente.">
            <div className="pe-g3">
              <Campo label="Prezzo d’acquisto (€)">
                <Num value={p.acquisto.prezzo} onChange={(n) => setAcquisto('prezzo', n ?? 0)} />
              </Campo>
              <Campo label="Mese del rogito">
                <input className="input h36" type="month" value={p.acquisto.dataRogito} onChange={(e) => e.target.value && setAcquisto('dataRogito', e.target.value)} />
              </Campo>
            </div>
            <Voci
              voci={p.acquisto.voci}
              onChange={(v) => setAcquisto('voci', v)}
              placeholder="es. Notaio"
              etichetta="Spesa d’acquisto"
              totale="Spese accessorie"
              nota={`totale acquisto ${eur((+p.acquisto.prezzo || 0) + sommaVoci(p.acquisto.voci))}`}
            />
          </Sezione>

          <Sezione titolo="Ristrutturazione e tempi">
            <div className="pe-g4">
              <Campo label="Budget lavori (€)" nota={`Costi tecnici stimati al ${String(Math.round(cfg.costiTecniciPct * 1000) / 10).replace('.', ',')}%`}>
                <Num value={p.lavoriBudget} onChange={(n) => set('lavoriBudget', n ?? 0)} />
              </Campo>
              <Campo label="Avanzamento lavori (%)">
                <Num value={p.avanz} scala={100} onChange={(n) => set('avanz', n ?? 0)} />
              </Campo>
              <Campo label="Durata complessiva (mesi)" nota="Dal rogito alla vendita">
                <Num value={p.durataMesi} onChange={(n) => set('durataMesi', n ?? 0)} />
              </Campo>
              <Campo label="Durata lavori (mesi)">
                <Num value={p.workMonths} onChange={(n) => set('workMonths', n ?? 0)} />
              </Campo>
            </div>
          </Sezione>

          <Sezione
            titolo="Categorie di spesa"
            descr="Budget e consuntivo finale previsto; l’avanzamento vuoto segue quello generale."
            azione={bottoneAggiungi('Categoria', () => aggiungiRiga('categorie', { nome: '', budget: 0, consFinale: 0, avanz: p.avanz }))}
          >
            {p.categorie.length > 0 && (
              <div className="pe-th" style={grigliaCategorie}>
                <span>{'Categoria'}</span>
                <span>{'Budget (€)'}</span>
                <span>{'Consuntivo finale (€)'}</span>
                <span>{'Avanz. (%)'}</span>
                <span />
              </div>
            )}
            {p.categorie.map((c, i) => (
              <div key={i} className="pe-tr" style={grigliaCategorie}>
                <input className="input h36" value={c.nome} onChange={(e) => aggiornaRiga('categorie', i, { nome: e.target.value })} placeholder="es. Impianti" />
                <Num value={c.budget} onChange={(n) => aggiornaRiga('categorie', i, { budget: n ?? 0 })} />
                <Num value={c.consFinale} onChange={(n) => aggiornaRiga('categorie', i, { consFinale: n ?? 0 })} />
                <Num value={c.avanz} scala={100} onChange={(n) => aggiornaRiga('categorie', i, { avanz: n ?? 0 })} />
                {bottoneRimuovi('categorie', i)}
              </div>
            ))}
          </Sezione>

          <Sezione titolo="Mantenimento" descr={`IMU annua calcolata: ${eur(imuAnnua)} (rendita × 1,05 × coefficiente × aliquota ‰)`}>
            <div className="pe-g4">
              <Campo label="Rendita catastale (€)">
                <Num value={p.mant.rendita} onChange={(n) => setMant('rendita', n ?? 0)} />
              </Campo>
              <Campo label="Categoria catastale">
                <select className="select h36" value={p.mant.categoriaCatastale} onChange={(e) => setMant('categoriaCatastale', e.target.value)}>
                  {CAT_CATASTALI.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </Campo>
              <Campo label="Aliquota IMU (‰)">
                <Num value={p.mant.aliquotaImu} onChange={(n) => setMant('aliquotaImu', n ?? 0)} />
              </Campo>
            </div>
            <Voci
              voci={p.mant.voci}
              onChange={(v) => setMant('voci', v)}
              placeholder="es. TARI"
              etichetta="Costo di mantenimento"
              totale="Altre voci"
              nota={`con l’IMU ${eur(imuAnnua + sommaVoci(p.mant.voci))}`}
            />
          </Sezione>

          <Sezione
            titolo="Fasi lavori"
            descr="Mesi contati dal rogito (0 = mese del rogito). Inizio/fine effettivi vuoti se non ancora avviata."
            azione={bottoneAggiungi('Fase', () => aggiungiRiga('fasi', { nome: '', ps: 0, pe: 1, as: null, ae: null, stato: 'Previsto' }))}
          >
            {p.fasi.length > 0 && (
              <div className="pe-th" style={grigliaFasi}>
                <span>{'Fase'}</span>
                <span>{'Inizio pian.'}</span>
                <span>{'Fine pian.'}</span>
                <span>{'Inizio eff.'}</span>
                <span>{'Fine eff.'}</span>
                <span>{'Stato'}</span>
                <span />
              </div>
            )}
            {p.fasi.map((f, i) => (
              <div key={i} className="pe-tr" style={grigliaFasi}>
                <input className="input h36" value={f.nome} onChange={(e) => aggiornaRiga('fasi', i, { nome: e.target.value })} placeholder="es. Demolizioni" />
                <Num value={f.ps} onChange={(n) => aggiornaRiga('fasi', i, { ps: n ?? 0 })} />
                <Num value={f.pe} onChange={(n) => aggiornaRiga('fasi', i, { pe: n ?? 0 })} />
                <Num value={f.as} opzionale onChange={(n) => aggiornaRiga('fasi', i, { as: n })} />
                <Num value={f.ae} opzionale onChange={(n) => aggiornaRiga('fasi', i, { ae: n })} />
                <select className="select h36" value={f.stato} onChange={(e) => aggiornaRiga('fasi', i, { stato: e.target.value as StatoFase })}>
                  {STATI_FASE.map((s) => <option key={s}>{s}</option>)}
                </select>
                {bottoneRimuovi('fasi', i)}
              </div>
            ))}
          </Sezione>

          <Sezione titolo="Milestone" azione={bottoneAggiungi('Milestone', () => aggiungiRiga('milestones', { nome: '', mese: 0, stato: 'Previsto' }))}>
            {p.milestones.length > 0 && (
              <div className="pe-th" style={grigliaMilestone}>
                <span>{'Milestone'}</span>
                <span>{'Mese'}</span>
                <span>{'Stato'}</span>
                <span />
              </div>
            )}
            {p.milestones.map((m, i) => (
              <div key={i} className="pe-tr" style={grigliaMilestone}>
                <input className="input h36" value={m.nome} onChange={(e) => aggiornaRiga('milestones', i, { nome: e.target.value })} placeholder="es. Agibilità" />
                <Num value={m.mese} onChange={(n) => aggiornaRiga('milestones', i, { mese: n ?? 0 })} />
                <select className="select h36" value={m.stato} onChange={(e) => aggiornaRiga('milestones', i, { stato: e.target.value as StatoFase })}>
                  {STATI_FASE.map((s) => <option key={s}>{s}</option>)}
                </select>
                {bottoneRimuovi('milestones', i)}
              </div>
            ))}
          </Sezione>

          <Sezione
            titolo="Finanziamento"
            azione={
              <label className="pe-check" style={{ margin: 0 }}>
                <input
                  type="checkbox"
                  checked={!!fin}
                  onChange={(e) => set('financing', e.target.checked ? { attivo: true, tipo: 'Mutuo', importo: 0, tasso: 0.04, mesi: p.durataMesi } : null)}
                />
                {'Presente'}
              </label>
            }
          >
            {fin && (
              <div className="pe-g4">
                <Campo label="Tipo">
                  <input className="input h36" value={fin.tipo} onChange={(e) => set('financing', { ...fin, tipo: e.target.value })} />
                </Campo>
                <Campo label="Importo (€)">
                  <Num value={fin.importo} onChange={(n) => set('financing', { ...fin, importo: n ?? 0 })} />
                </Campo>
                <Campo label="Tasso annuo (%)">
                  <Num value={fin.tasso} scala={100} onChange={(n) => set('financing', { ...fin, tasso: n ?? 0 })} />
                </Campo>
                <Campo label="Durata (mesi)">
                  <Num value={fin.mesi} onChange={(n) => set('financing', { ...fin, mesi: n ?? 0 })} />
                </Campo>
              </div>
            )}
          </Sezione>

          <Sezione
            titolo="Bonus edilizio"
            azione={
              <label className="pe-check" style={{ margin: 0 }}>
                <input type="checkbox" checked={!!bonus} onChange={(e) => set('superbonus', e.target.checked ? { tipo: 'cessione', importo: 0 } : null)} />
                {'Presente'}
              </label>
            }
          >
            {bonus && (
              <div className="pe-g4">
                <Campo label="Modalità">
                  <select className="select h36" value={bonus.tipo} onChange={(e) => set('superbonus', { ...bonus, tipo: e.target.value as 'cessione' | 'detrazione' })}>
                    <option value="cessione">{'Cessione del credito'}</option>
                    <option value="detrazione">{'Detrazione'}</option>
                  </select>
                </Campo>
                <Campo label="Importo (€)">
                  <Num value={bonus.importo} onChange={(n) => set('superbonus', { ...bonus, importo: n ?? 0 })} />
                </Campo>
              </div>
            )}
          </Sezione>

          <Sezione
            titolo="SAL fornitori"
            descr="Da pagare = importo × avanzamento − pagato − ritenuta."
            azione={bottoneAggiungi('Fornitore', () =>
              aggiungiRiga('sal', { fornitore: '', categoria: categorieSal[0], importo: 0, pct: 0, pagato: 0, ritenuta: 0, fiscale: 'incrementativa' }),
            )}
          >
            {p.sal.map((s, i) => (
              <div key={i} className="pe-sal">
                <div className="pe-tr" style={{ gridTemplateColumns: '1.6fr 1fr 1fr 36px', padding: 0, border: 0 }}>
                  <Campo label="Fornitore">
                    <input className="input h36" value={s.fornitore} onChange={(e) => aggiornaRiga('sal', i, { fornitore: e.target.value })} placeholder="Ragione sociale" />
                  </Campo>
                  <Campo label="Categoria">
                    <select className="select h36" value={s.categoria} onChange={(e) => aggiornaRiga('sal', i, { categoria: e.target.value })}>
                      {(categorieSal.includes(s.categoria) ? categorieSal : [...categorieSal, s.categoria]).map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </Campo>
                  <Campo label="Fiscale">
                    <select className="select h36" value={s.fiscale} onChange={(e) => aggiornaRiga('sal', i, { fiscale: e.target.value })}>
                      <option value="incrementativa">{'Incrementativa'}</option>
                      <option value="detraibile">{'Detraibile'}</option>
                    </select>
                  </Campo>
                  <div style={{ alignSelf: 'end' }}>{bottoneRimuovi('sal', i)}</div>
                </div>
                <div className="pe-g5">
                  <Campo label="Importo (€)">
                    <Num value={s.importo} onChange={(n) => aggiornaRiga('sal', i, { importo: n ?? 0 })} />
                  </Campo>
                  <Campo label="Avanzamento (%)">
                    <Num value={s.pct} onChange={(n) => aggiornaRiga('sal', i, { pct: n ?? 0 })} />
                  </Campo>
                  <Campo label="Pagato (€)">
                    <Num value={s.pagato} onChange={(n) => aggiornaRiga('sal', i, { pagato: n ?? 0 })} />
                  </Campo>
                  <Campo label="Ritenuta (€)">
                    <Num value={s.ritenuta} onChange={(n) => aggiornaRiga('sal', i, { ritenuta: n ?? 0 })} />
                  </Campo>
                  <div className="field">
                    {'Da pagare'}
                    <span className="pe-calc">{eur(daPagareSal(s))}</span>
                  </div>
                </div>
              </div>
            ))}
          </Sezione>

          <Sezione titolo="Vendita">
            <div className="pe-g4">
              <Campo label="Prezzo target (€)">
                <Num value={p.vendita.prezzoTarget} onChange={(n) => setVendita('prezzoTarget', n ?? 0)} />
              </Campo>
              <Campo label="Prezzo realizzato (€)" nota="Vuoto se non ancora venduto">
                <Num value={p.vendita.prezzoRealizzato} opzionale onChange={(n) => setVendita('prezzoRealizzato', n)} />
              </Campo>
              <Campo label="Giorni sul mercato">
                <Num value={p.vendita.giorni} opzionale onChange={(n) => setVendita('giorni', n)} />
              </Campo>
            </div>
            <Voci
              voci={p.vendita.uscita}
              onChange={(uscita) => setP((x) => ({ ...x, vendita: { ...x.vendita, uscita } }))}
              placeholder="es. Provvigione di vendita"
              etichetta="Costo di vendita"
              totale="Totale costi di vendita"
            />
          </Sezione>
        </div>
        <div className="pe-foot">
          {errore && <span className="err" style={{ marginRight: 'auto' }}>{errore}</span>}
          <button className="btn btn-secondary" onClick={chiudi}>{'Annulla'}</button>
          <button className="btn btn-primary" style={{ padding: '0 18px' }} onClick={salva}>{nuovo ? 'Crea progetto' : 'Salva'}</button>
        </div>
      </aside>
    </div>
  );
}
