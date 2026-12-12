// Impostazioni → Progetti: parametri fiscali, valori proposti, voci e categorie, intestazioni e dati.
import { useState, type ReactNode } from 'react';
import { Plus, Trash } from 'lucide-react';
import type { Ctx } from '../App';
import { api, isDesktop } from '../api';
import { CAT_CATASTALI, EPC, normalizzaProgetto, progCfgDefault, seedProgetti } from '../progetti';
import type { ProgettiCfg, VoceCosto } from '../types';
import { Num, Voci } from './ProgettoEditor';
import { Sposta, sposta } from './Sposta';

/** Riga di impostazione: titolo e descrizione a sinistra, controlli a destra. */
export function Riga({ titolo, descr, children }: { titolo: ReactNode; descr?: ReactNode; children?: ReactNode }) {
  return (
    <div className="pref-row">
      <div className="stack" style={{ gap: 2 }}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>{titolo}</span>
        {descr && <span className="note">{descr}</span>}
      </div>
      <div style={{ flex: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>{children}</div>
    </div>
  );
}

/** Elenco modificabile di testi (categorie, tipologie…). `onChange` riceve `true` come secondo argomento durante la digitazione. */
export function Elenco({ titolo, descr, voci, onChange, placeholder, minimo = 0 }: {
  titolo: string;
  descr: string;
  voci: string[];
  onChange: (voci: string[], digitazione?: boolean) => void;
  placeholder?: string;
  /** Numero minimo di voci (sotto non si può eliminare). */
  minimo?: number;
}) {
  const [nuova, setNuova] = useState('');
  const aggiungi = () => {
    const v = nuova.trim();
    if (v && !voci.includes(v)) {
      onChange([...voci, v]);
      setNuova('');
    }
  };
  return (
    <section className="section">
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="h2">{titolo}</h2>
        <span className="note">{descr}</span>
      </div>
      <div className="card">
        {voci.map((v, i) => (
          <div key={i} className="pref-row" style={{ padding: '8px 20px' }}>
            <input className="input h36" style={{ flex: 1 }} value={v} placeholder={placeholder} onChange={(e) => onChange(voci.map((x, j) => (j === i ? e.target.value : x)), true)} />
            <Sposta i={i} n={voci.length} nome={v} onSposta={delta => onChange(sposta(voci, i, delta))}>
              <button
                className="icon-btn"
                aria-label={`Rimuovi ${v}`}
                title="Rimuovi"
                disabled={voci.length <= minimo}
                style={{ opacity: voci.length <= minimo ? 0.35 : 1 }}
                onClick={() => onChange(voci.filter((_, j) => j !== i))}
              >
                <Trash size={15} strokeWidth={1.5} />
              </button>
            </Sposta>
          </div>
        ))}
        {!voci.length && (
          <div className="pref-row">
            <span className="note">{'Nessuna categoria.'}</span>
          </div>
        )}
        <div className="set-foot">
          <input className="input h36" value={nuova} onChange={(e) => setNuova(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && aggiungi()} placeholder={placeholder} />
          <button className="btn btn-primary md" onClick={aggiungi}>
            <Plus size={16} strokeWidth={1.5} />
            {'Aggiungi'}
          </button>
        </div>
      </div>
    </section>
  );
}

type ChiaveVoci = 'vociAcquisto' | 'vociMant' | 'vociUscita';
const ELENCHI_VOCI: [ChiaveVoci, string, string][] = [
  ['vociAcquisto', 'Spese d’acquisto', 'es. Notaio'],
  ['vociMant', 'Costi di mantenimento', 'es. TARI'],
  ['vociUscita', 'Costi di vendita', 'es. APE'],
];

export function ImpostazioniProgetti({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const cfg = data.progCfg;
  const salva = (patch: Partial<ProgettiCfg>, differito = true, toast?: string) =>
    ctx.mutate((d) => ({ ...d, progCfg: { ...d.progCfg, ...patch } }), { differito, toast });
  const salvaNuovo = (patch: Partial<ProgettiCfg['nuovo']>, differito = true) => salva({ nuovo: { ...cfg.nuovo, ...patch } }, differito);

  /** Campo percentuale (valore 0..1). */
  const percentuale = (valore: number, onChange: (v: number) => void, w = 80) => (
    <>
      <Num value={valore} scala={100} w={w} onChange={(n) => onChange(Math.max(0, Math.min(1, n ?? 0)))} />
      <span className="note">{'%'}</span>
    </>
  );

  const salvaBackup = async () => {
    const ora = new Date();
    const stamp = `${ora.getFullYear()}${String(ora.getMonth() + 1).padStart(2, '0')}${String(ora.getDate()).padStart(2, '0')}`;
    if (await api.salvaJson(`backup-progetti-${stamp}.json`, 'Backup progetti', {
      app: 'CONTI Immobiliare — Gestione Progetti',
      version: 1,
      exportedAt: ora.toISOString(),
      projects: data.progetti,
    })) ctx.toast('Backup dei progetti salvato');
  };

  const ripristina = async () => {
    const r = await api.apriJson('Ripristina progetti');
    if (!r) return;
    if ('error' in r) return ctx.toast(r.error);
    const json = r.json as unknown;
    const elenco: unknown = Array.isArray(json) ? json : (json as { projects?: unknown }).projects;
    if (!Array.isArray(elenco) || !elenco.length) return ctx.toast('Il file non contiene progetti.');
    ctx.openModal({
      kind: 'conferma',
      f: {
        titolo: 'Ripristinare i progetti?',
        testo: `I ${elenco.length} progetti del file sostituiranno i ${data.progetti.length} progetti attuali.`,
        ok: 'Ripristina',
      },
      azione: () => ctx.mutate((d) => ({ ...d, progetti: elenco.map((x) => normalizzaProgetto(x)) }), { toast: `Ripristinati ${elenco.length} progetti` }),
    });
  };

  return (
    <>
      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Progetti — Fiscale e simulazioni'}</h2>
          <span className="note">{'Parametri usati per stimare imposte, plusvalenze e scenari di vendita di tutti i progetti. Sono stime: verificarle con il commercialista.'}</span>
        </div>
        <div className="card">
          <Riga titolo="Imposta sostitutiva sulla plusvalenza" descr="Applicata se la vendita avviene entro gli anni di esenzione.">
            {percentuale(cfg.aliquotaSostitutiva, (aliquotaSostitutiva) => salva({ aliquotaSostitutiva }))}
          </Riga>
          <Riga titolo="Aliquota IRPEF marginale stimata" descr="Usata nella simulazione con tassazione ordinaria.">
            {percentuale(cfg.aliquotaIrpef, (aliquotaIrpef) => salva({ aliquotaIrpef }))}
          </Riga>
          <Riga titolo="Esenzione dopo" descr="Oltre questa durata di detenzione la plusvalenza è considerata esente.">
            <Num value={cfg.anniEsenzione} w={80} onChange={(n) => salva({ anniEsenzione: Math.max(0, Math.min(50, n ?? 0)) })} />
            <span className="note">{'anni'}</span>
          </Riga>
          <Riga titolo="Costi tecnici stimati" descr="Percentuale del budget lavori (progettista, direzione lavori, pratiche).">
            {percentuale(cfg.costiTecniciPct, (costiTecniciPct) => salva({ costiTecniciPct }))}
          </Riga>
          <Riga titolo="Scenario pessimistico" descr="Ribasso rispetto al prezzo target.">
            <span className="note">{'−'}</span>
            {percentuale(cfg.scenarioPess, (v) => salva({ scenarioPess: Math.min(0.9, v) }))}
          </Riga>
          <Riga titolo="Scenario ottimistico" descr="Rialzo rispetto al prezzo target.">
            <span className="note">{'+'}</span>
            {percentuale(cfg.scenarioOtt, (scenarioOtt) => salva({ scenarioOtt }))}
          </Riga>
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Progetti — Nuovi progetti'}</h2>
          <span className="note">{'Valori proposti quando si crea un progetto; restano modificabili nel singolo progetto.'}</span>
        </div>
        <div className="card">
          <Riga titolo="Aliquota IMU">
            <Num value={cfg.nuovo.aliquotaImu} w={80} onChange={(n) => salvaNuovo({ aliquotaImu: n ?? 0 })} />
            <span className="note">{'‰'}</span>
          </Riga>
          <Riga titolo="Categoria catastale">
            <select className="select sm" value={cfg.nuovo.categoriaCatastale} onChange={(e) => salvaNuovo({ categoriaCatastale: e.target.value }, false)}>
              {CAT_CATASTALI.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </Riga>
          <Riga titolo="Classe energetica (EPC)">
            <select className="select sm" value={cfg.nuovo.epc} onChange={(e) => salvaNuovo({ epc: e.target.value }, false)}>
              {EPC.map((x) => <option key={x}>{x}</option>)}
            </select>
          </Riga>
          <Riga titolo="Durata complessiva" descr="Dal rogito alla vendita.">
            <Num value={cfg.nuovo.durataMesi} w={80} onChange={(n) => salvaNuovo({ durataMesi: Math.max(1, Math.round(n ?? 1)) })} />
            <span className="note">{'mesi'}</span>
          </Riga>
          <Riga titolo="Durata lavori">
            <Num value={cfg.nuovo.workMonths} w={80} onChange={(n) => salvaNuovo({ workMonths: Math.max(0, Math.round(n ?? 0)) })} />
            <span className="note">{'mesi'}</span>
          </Riga>
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Progetti — Voci di costo proposte'}</h2>
          <span className="note">{'Voci già inserite in ogni nuovo progetto, con l’importo proposto (anche zero). Nel singolo progetto si possono poi aggiungere, rinominare o togliere; i progetti esistenti non cambiano.'}</span>
        </div>
        {ELENCHI_VOCI.map(([chiave, titolo, placeholder]) => (
          <div key={chiave} className="card" style={{ padding: '16px 20px' }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>{titolo}</span>
            <Voci voci={cfg[chiave]} onChange={(voci: VoceCosto[]) => salva({ [chiave]: voci }, true)} placeholder={placeholder} etichetta="Voce" />
          </div>
        ))}
      </section>

      <Elenco
        titolo="Progetti — Categorie di spesa"
        placeholder="Nuova categoria di spesa"
        descr="Righe del budget lavori già inserite in ogni nuovo progetto (con importi a zero). Lasciare vuoto per partire senza categorie."
        voci={cfg.categorieSpesa}
        onChange={(categorieSpesa, digitazione) => salva({ categorieSpesa }, !!digitazione)}
      />
      <Elenco
        titolo="Progetti — Categorie fornitori (SAL)"
        placeholder="Nuova categoria fornitori"
        minimo={1}
        descr="Scelte disponibili per i fornitori nei SAL. I fornitori già registrati conservano la loro categoria."
        voci={cfg.categorieSal}
        onChange={(categorieSal, digitazione) => salva({ categorieSal }, !!digitazione)}
      />

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Progetti — Intestazioni'}</h2>
          <span className="note">{'Testi mostrati nel portafoglio e in testa ai report stampati.'}</span>
        </div>
        <div className="card">
          <Riga titolo="Intestazione dei report">
            <input className="input h36" style={{ width: 320 }} value={cfg.intestazione} onChange={(e) => salva({ intestazione: e.target.value })} />
          </Riga>
          <Riga titolo="Sottotitolo dei report">
            <input className="input h36" style={{ width: 320 }} value={cfg.sottotitoloStampa} onChange={(e) => salva({ sottotitoloStampa: e.target.value })} />
          </Riga>
          <Riga titolo="Descrizione del portafoglio" descr={'Riga sotto il titolo "Progetti immobiliari"; vuota per nasconderla.'}>
            <input className="input h36" style={{ width: 320 }} value={cfg.sottotitoloPortafoglio} onChange={(e) => salva({ sottotitoloPortafoglio: e.target.value })} />
          </Riga>
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Progetti — Dati'}</h2>
          <span className="note">{'I progetti sono salvati nello stesso archivio delle pratiche e inclusi nei backup completi. Qui si possono salvare o ripristinare anche da soli (file JSON).'}</span>
        </div>
        <div className="card">
          {isDesktop && (
            <Riga titolo="Backup dei soli progetti" descr="Il ripristino sostituisce tutti i progetti attuali.">
              <button className="btn btn-secondary sm" onClick={salvaBackup}>{'Salva backup…'}</button>
              <button className="btn btn-secondary sm" onClick={ripristina}>{'Ripristina…'}</button>
            </Riga>
          )}
          {data.progetti.length === 0 ? (
            <Riga titolo="Progetti di esempio" descr="Cinque progetti dimostrativi per provare la sezione.">
              <button className="btn btn-secondary sm" onClick={() => ctx.mutate((d) => ({ ...d, progetti: seedProgetti() }), { toast: 'Progetti di esempio caricati' })}>
                {'Carica esempi'}
              </button>
            </Riga>
          ) : (
            <Riga titolo="Elimina tutti i progetti" descr={`${data.progetti.length === 1 ? '1 progetto in archivio' : `${data.progetti.length} progetti in archivio`}.`}>
              <button
                className="btn btn-secondary sm"
                style={{ color: 'var(--danger)' }}
                onClick={() =>
                  ctx.openModal({
                    kind: 'conferma',
                    f: {
                      titolo: 'Eliminare tutti i progetti?',
                      ok: 'Elimina tutti',
                      testo: `I ${data.progetti.length} progetti verranno eliminati definitivamente; le attività collegate restano nello scadenziario, senza progetto. Conviene salvare prima un backup.`,
                    },
                    azione: () =>
                      ctx.mutate(
                        (d) => ({ ...d, progetti: [], attivita: d.attivita.map((a) => (a.progettoId ? { ...a, progettoId: '' } : a)) }),
                        { toast: 'Progetti eliminati' },
                      ),
                  })
                }
              >
                {'Elimina tutti…'}
              </button>
            </Riga>
          )}
          <Riga titolo="Impostazioni predefinite" descr="Riporta aliquote, valori proposti, categorie e intestazioni ai valori iniziali.">
            <button className="btn btn-secondary sm" onClick={() => salva(progCfgDefault(), false, 'Impostazioni dei progetti ripristinate')}>{'Ripristina'}</button>
          </Riga>
        </div>
      </section>
    </>
  );
}
