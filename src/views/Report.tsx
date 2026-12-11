// Pagamenti › Report: indicatori dell'anno, grafico mensile e tabelle per modalità, agente, tipo e voce.
import { useState } from 'react';
import type { ReactNode } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { Ctx } from '../App';
import { METRICHE, MODALITA_NON_INDICATA, SEZIONI_REPORT, anniPresenti, fmtE, report as calcolaReport, reportDefault } from '../logic';
import type { Metrica, ReportPref, SezioneReport } from '../types';

type DatiReport = ReturnType<typeof calcolaReport>;
type RigaReport = DatiReport['perTipo'][number];
type Barra = DatiReport['bars'][number];
/** Colonna di una tabella: intestazione, importo e numero di pagamenti. */
type Colonna = [string, (x: RigaReport) => number, (x: RigaReport) => number];

/** Colonne da mostrare per la metrica scelta. */
function colonne(mostra: Metrica): Colonna[] {
  if (mostra === 'utile')
    return [['Utile', x => x.u, x => x.nU]];
  if (mostra === 'rimborsi')
    return [['Rimborsi', x => x.r, x => x.nR]];
  if (mostra === 'totale')
    return [['Incassato', x => x.i, x => x.n]];
  return [['Utile', x => x.u, x => x.nU], ['Rimborsi', x => x.r, x => x.nR]];
}

/** Menu "cosa mostrare". */
function SceltaMetrica({ value, onChange, title }: { value: Metrica; onChange: (m: Metrica) => void; title: string }) {
  return (
    <select className="select sm" style={{ height: 30, fontSize: 12 }} value={value} title={title} aria-label={title} onChange={e => onChange(e.target.value as Metrica)}>
      {METRICHE.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
    </select>
  );
}

/** Tabella di un raggruppamento, con barra proporzionale. */
function TabellaGruppo({ titolo, etichetta, righe, F, mostra, setMostra, conta, ultima }: {
  titolo: string;
  etichetta: string;
  righe: RigaReport[];
  /** Con le fatture: colonna del fatturato. */
  F: boolean;
  mostra: Metrica;
  setMostra: (m: Metrica) => void;
  /** Colonna con il numero di pagamenti. */
  conta?: boolean;
  /** Etichetta da mettere sempre in fondo (es. "Non indicata"). */
  ultima?: string;
}) {
  const cols = colonne(mostra);
  const [, principale, numero] = cols[0];
  const griglia = {
    gridTemplateColumns: `minmax(160px,1fr) ${[
      ...(F ? ['minmax(100px,auto)'] : []),
      ...(conta ? ['minmax(84px,auto)'] : []),
      ...cols.map(() => 'minmax(100px,auto)'),
    ].join(' ')}`,
    gap: 16,
  };
  const visibili = righe.filter(x => (F && x.f) || cols.some(([, v]) => v(x) > 0)).sort((a, b) => {
    if (a.label === ultima)
      return 1;
    if (b.label === ultima)
      return -1;
    return (F ? b.f - a.f : 0) || principale(b) - principale(a);
  });
  const max = Math.max(1, ...visibili.map(x => (F ? x.f : principale(x))));
  return (
    <section className="card">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 20px 0 0' }}>
        <h2 style={{ paddingTop: 4 }}>{titolo}</h2>
        <SceltaMetrica value={mostra} onChange={setMostra} title={`Cosa mostrare in "${titolo}"`} />
      </div>
      <div className="thead plain" style={{ ...griglia, padding: '8px 20px' }}>
        <span>{etichetta}</span>
        {F && <span className="r">Fatturato</span>}
        {conta && <span className="r">Pagamenti</span>}
        {cols.map(([t]) => <span key={t} className="r">{t}</span>)}
      </div>
      {visibili.map(x => (
        <div key={x.label} className="trow" style={{ ...griglia, padding: '10px 20px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <span title={x.label} style={{ color: x.label === ultima ? 'var(--ink-500)' : undefined, overflowWrap: 'anywhere' }}>{x.label}</span>
            <div className="gbar"><div style={{ width: `${((F ? x.f : principale(x)) / max) * 100}%` }} /></div>
          </div>
          {F && <span className="r">{fmtE(x.f)}</span>}
          {conta && <span className="r" style={{ color: 'var(--ink-600)' }}>{numero(x)}</span>}
          {cols.map(([t, v], i) => <span key={t} className="r" style={{ color: i > 0 ? 'var(--ink-600)' : undefined }}>{fmtE(v(x))}</span>)}
        </div>
      ))}
      {visibili.length === 0 && <div className="empty" style={{ borderTop: '1px solid rgba(26,23,20,0.06)' }}>Nessun movimento nell'anno.</div>}
    </section>
  );
}

export function Report({ ctx, anno, setAnno }: { ctx: Ctx; anno: number; setAnno: (a: number) => void }) {
  const { data, today } = ctx;
  const usaFatture = data.preferenze.usaFatture;
  const pref = data.preferenze.report;
  const anni = anniPresenti(data.pratiche, today);
  const rep = calcolaReport(data.pratiche, anno, today);
  const [tip, setTip] = useState<{ x: number; y: number; t: string } | null>(null);
  const [personalizza, setPersonalizza] = useState(false);
  const impostaSezione = (id: SezioneReport, patch: Partial<ReportPref[SezioneReport]>) => ctx.commit({
    ...data,
    preferenze: { ...data.preferenze, report: { ...pref, [id]: { ...pref[id], ...patch } } },
  });
  const impostaMostra = (id: SezioneReport) => (mostra: Metrica) => impostaSezione(id, { mostra });
  const mostra = pref.grafico.mostra;
  /** Segmenti della colonna di un mese. */
  const segmenti = (b: Barra): { v: number; c: string }[] => {
    if (mostra === 'utile')
      return [{ v: b.u, c: 'var(--bosco-600)' }];
    if (mostra === 'rimborsi')
      return [{ v: b.r, c: 'var(--bosco-200)' }];
    if (mostra === 'totale')
      return [{ v: b.i, c: 'var(--bosco-600)' }];
    return [{ v: b.r, c: 'var(--bosco-200)' }, { v: b.u, c: 'var(--bosco-600)' }];
  };
  const maxBarra = Math.max(1, ...rep.bars.map(b => segmenti(b).reduce((t, s) => t + s.v, 0)));
  const titoloGrafico = usaFatture ? 'Andamento mensile' : mostra === 'utile' ? 'Utile per mese' : mostra === 'rimborsi' ? 'Rimborsi per mese' : 'Incassato per mese';
  const kpi = (label: string, valore: number, nota?: string, accent = false) => (
    <div className={`card kpi${accent ? ' accent' : ''}`} style={{ padding: '18px 22px', gap: 4 }}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value" style={{ fontSize: 32 }}>{fmtE(valore)}</span>
      {nota && <span className="note">{nota}</span>}
    </div>
  );
  const sezioni: { id: Exclude<SezioneReport, 'grafico'>; el: ReactNode }[] = [
    { id: 'modalita', el: <TabellaGruppo F={usaFatture} titolo="Per modalità di pagamento" etichetta="Modalità" righe={rep.perModalita} conta ultima={MODALITA_NON_INDICATA} mostra={pref.modalita.mostra} setMostra={impostaMostra('modalita')} /> },
    { id: 'agente', el: <TabellaGruppo F={usaFatture} titolo="Per agente" etichetta="Agente" righe={rep.perAgente} mostra={pref.agente.mostra} setMostra={impostaMostra('agente')} /> },
    { id: 'tipo', el: <TabellaGruppo F={usaFatture} titolo="Per tipo di pratica" etichetta="Tipo" righe={rep.perTipo} mostra={pref.tipo.mostra} setMostra={impostaMostra('tipo')} /> },
    { id: 'voce', el: <TabellaGruppo F={usaFatture} titolo="Per voce" etichetta="Voce" righe={rep.perVoce} mostra={pref.voce.mostra} setMostra={impostaMostra('voce')} /> },
  ];
  return (
    <div className="view g28">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Pagamenti · {usaFatture ? 'fatturato e incassi' : 'incassi'}</span>
          <h1 className="h1">Report {anno}</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className={`btn md ${personalizza ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setPersonalizza(!personalizza)}>
            <SlidersHorizontal size={16} strokeWidth={1.5} />Personalizza
          </button>
          <div className="seg">
            {anni.map(a => <button key={a} className={`wide${a === anno ? ' on' : ''}`} onClick={() => setAnno(a)}>{a}</button>)}
          </div>
        </div>
      </header>
      {personalizza && (
        <section className="card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="section-head">
            <span style={{ fontSize: 15 }}>Sezioni da mostrare e cosa calcolare in ciascuna</span>
            <button className="link muted" onClick={() => ctx.commit({ ...data, preferenze: { ...data.preferenze, report: reportDefault() } }, 'Report ripristinato')}>Ripristina</button>
          </div>
          {SEZIONI_REPORT.map(s => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <label className="check">
                <input type="checkbox" checked={pref[s.id].visibile} onChange={e => impostaSezione(s.id, { visibile: e.target.checked })} />
                {s.id === 'grafico' ? 'Grafico mensile' : s.titolo}
              </label>
              {!(s.id === 'grafico' && usaFatture) && <SceltaMetrica value={pref[s.id].mostra} onChange={impostaMostra(s.id)} title={`Cosa mostrare in "${s.titolo}"`} />}
            </div>
          ))}
          <span className="small muted">Le scelte vengono salvate. Il menu "Mostra" è disponibile anche in alto a destra di ogni tabella.</span>
        </section>
      )}
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' }}>
        {usaFatture ? (
          <>
            {kpi('Fatturato', rep.fatt)}
            {kpi('Incassato', rep.inc, `di cui utile ${fmtE(rep.incU)} · rimborsi ${fmtE(rep.incR)}`)}
            {kpi("Fatture dell'anno da incassare", rep.aperto)}
          </>
        ) : (
          <>
            {kpi('Utile incassato', rep.incU, `su ${fmtE(rep.inc)} incassati in totale`, true)}
            {kpi('Rimborsi spese incassati', rep.incR, 'Non sono guadagno: coprono spese anticipate')}
            {kpi(`Con scadenza nel ${anno}, non pagato`, rep.daIncassare)}
          </>
        )}
      </div>
      {pref.grafico.visibile && (
        <section className="card" style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="section-head" style={{ alignItems: 'center' }}>
            <h2 className="h2" style={{ fontSize: 24 }}>{titoloGrafico}</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div className="legend">
                {usaFatture ? (
                  <>
                    <span><i style={{ background: 'var(--bosco-200)' }} />Fatturato</span>
                    <span><i style={{ background: 'var(--bosco-600)' }} />Incassato</span>
                  </>
                ) : mostra === 'separati' ? (
                  <>
                    <span><i style={{ background: 'var(--bosco-600)' }} />Utile</span>
                    <span><i style={{ background: 'var(--bosco-200)' }} />Rimborsi</span>
                  </>
                ) : null}
              </div>
              {!usaFatture && <SceltaMetrica value={mostra} onChange={impostaMostra('grafico')} title="Cosa mostrare nel grafico" />}
            </div>
          </div>
          <div className="chart" onMouseLeave={() => setTip(null)}>
            {rep.bars.map(b => {
              const seg = segmenti(b);
              const altezza = usaFatture ? Math.max(b.hF, b.hI) : (seg.reduce((t, s) => t + s.v, 0) / maxBarra) * 100;
              const testo = usaFatture
                ? `fatturato ${fmtE(b.f)}, incassato ${fmtE(b.i)}`
                : mostra === 'utile'
                  ? `utile ${fmtE(b.u)}`
                  : mostra === 'rimborsi'
                    ? `rimborsi ${fmtE(b.r)}`
                    : mostra === 'totale'
                      ? `incassato ${fmtE(b.i)}`
                      : `utile ${fmtE(b.u)}, rimborsi ${fmtE(b.r)}`;
              return (
                <div
                  key={b.m}
                  className="col"
                  onMouseMove={e => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setTip({ x: r.left + r.width / 2, y: r.top + r.height * (1 - altezza / 100) - 8, t: `${b.m} ${anno} — ${testo}` });
                  }}
                >
                  {usaFatture ? (
                    <>
                      <div className="bar" style={{ background: 'var(--bosco-200)', height: `${b.hF}%` }} />
                      <div className="bar" style={{ background: 'var(--bosco-600)', height: `${b.hI}%` }} />
                    </>
                  ) : (
                    <div style={{ width: '55%', maxWidth: 28, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                      {seg.map((s, i) => <div key={i} style={{ background: s.c, height: `${(s.v / maxBarra) * 100}%`, transition: 'height var(--dur-slow) var(--ease-out)' }} />)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="chart-labels">
            {rep.bars.map(b => <span key={b.m}>{b.m}</span>)}
          </div>
        </section>
      )}
      {tip && <div className="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.t}</div>}
      <div className="groups">
        {sezioni.filter(s => pref[s.id].visibile).map(s => <div key={s.id} style={{ display: 'contents' }}>{s.el}</div>)}
      </div>
      {SEZIONI_REPORT.every(s => !pref[s.id].visibile) && <span className="note">Tutte le sezioni sono nascoste: usare "Personalizza" per mostrarle.</span>}
    </div>
  );
}
