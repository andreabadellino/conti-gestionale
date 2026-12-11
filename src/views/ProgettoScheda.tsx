// Scheda di un progetto immobiliare: riepilogo economico, costi, cronoprogramma e attività.
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, Leaf, Pencil, Printer, Trash, TrendingDown } from 'lucide-react';
import type { Ctx } from '../App';
import type { Progetto } from '../types';
import {
  cashflow, categorie, cfgProgetti, coloreFase, costiTecnici, daPagareSal, eur, eurC, imu, lavoriFinale, metriche, monthLabel, pct,
  regimeApplicabile, scenari, statoMeta, testiRegime,
} from '../progetti';
import { AttivitaCollegate } from './AttivitaPratica';

export type Regime = 'esente' | 'sostitutiva' | 'irpef';

/** Dati calcolati del progetto per la scheda e per le stampe. */
export function analisiProgetto(p: Progetto, modo: 'auto' | Regime = 'auto') {
  const m = metriche(p, modo);
  const cf = cashflow(p);
  const cats = categorie(p).map(c => {
    const scost = c.consFinale - c.budget;
    return { ...c, scost, pct: c.budget > 0 ? c.cons / c.budget : 0, oltre: c.consFinale > c.budget };
  });
  const rogito = p.acquisto.dataRogito;
  const fine = Math.max(1, ...p.fasi.map(f => Math.max(f.pe || 0, f.ae || 0)));
  return {
    m,
    cf,
    cats,
    fasi: p.fasi.map(f => ({
      ...f,
      pian: `${monthLabel(rogito, f.ps || 0)} – ${monthLabel(rogito, f.pe || 0)}`,
      eff: f.as != null && f.ae != null ? `${monthLabel(rogito, f.as)} – ${monthLabel(rogito, f.ae)}` : '—',
      planL: ((f.ps || 0) / fine) * 100,
      planW: Math.max(1, (((f.pe || 0) - (f.ps || 0)) / fine) * 100),
      actL: f.as == null ? 0 : (f.as / fine) * 100,
      actW: f.as != null && f.ae != null ? Math.max(1, ((f.ae - f.as) / fine) * 100) : 0,
    })),
    milestones: p.milestones.map(x => ({ ...x, data: monthLabel(rogito, x.mese) })),
    testoRegime: testiRegime().spiegazione[m.regime as Regime],
  };
}

type Tab = 'riepilogo' | 'costi' | 'timeline' | 'attivita';

const COLONNE_LAVORI = '1.4fr 1fr 1fr 1fr 1.3fr';
const COLONNE_SAL = '1.5fr 1fr 1.3fr 1fr 1fr 0.9fr 1.1fr';

export function ProgettoScheda({ ctx, p }: { ctx: Ctx; p: Progetto }) {
  const [tab, setTab] = useState<Tab>('riepilogo');
  const [regime, setRegime] = useState<'auto' | Regime>('auto');
  useEffect(() => {
    setTab('riepilogo');
    setRegime('auto');
  }, [p.id]);

  const { m, cf, cats, fasi, milestones, testoRegime } = analisiProgetto(p, regime);
  const testi = testiRegime();
  const stato = statoMeta(p.status);
  const realizzato = p.vendita.prezzoRealizzato != null;
  const colore = m.plusNetta >= 0 ? 'var(--success)' : 'var(--danger)';
  const attAperte = ctx.data.attivita.filter(a => a.progettoId === p.id && a.status !== 'done').length;

  const box = (contenuto: ReactNode, style: CSSProperties = {}) => <div className="card pg-box" style={style}>{contenuto}</div>;
  const kpi = (label: string, valore: string, nota: string, col = 'var(--ink-900)') => (
    <div className="card pg-kpi" style={{ padding: '18px 20px' }}>
      <span className="pg-label">{label}</span>
      <span className="pg-kpi-v" style={{ fontSize: 26, color: col }}>{valore}</span>
      <span className="pg-nota" style={{ fontSize: 11 }}>{nota}</span>
    </div>
  );
  const riga = (label: string, valore: string) => (
    <div key={label} className="pg-riga">
      <span style={{ color: 'var(--ink-600)' }}>{label}</span>
      <span className="pg-num">{valore}</span>
    </div>
  );

  const picco = cf.picco || 1;
  const sal = p.sal;
  const totSal = {
    importo: sal.reduce((t, s) => t + (+s.importo || 0), 0),
    pagato: sal.reduce((t, s) => t + (+s.pagato || 0), 0),
    ritenuta: sal.reduce((t, s) => t + (+s.ritenuta || 0), 0),
    daPagare: sal.reduce((t, s) => t + daPagareSal(s), 0),
  };
  const totLavori = {
    budget: cats.reduce((t, c) => t + c.budget, 0),
    cons: cats.reduce((t, c) => t + c.cons, 0),
  };
  const scostamento = lavoriFinale(p) - totLavori.budget;

  return (
    <div className="view g24">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="link muted" style={{ color: 'var(--ink-500)' }} onClick={() => ctx.vaiA('prog-portafoglio')}>
          <ArrowLeft size={15} strokeWidth={1.5} />Portafoglio
        </button>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.progetti.stampa(null, p.id)}><Printer size={15} strokeWidth={1.5} />Report</button>
          <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.progetti.modifica(p.id)}><Pencil size={15} strokeWidth={1.5} />Modifica</button>
          <button className="btn btn-secondary sm pg-btn danger" onClick={() => ctx.progetti.elimina(p.id)}><Trash size={15} strokeWidth={1.5} />Elimina</button>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div className="stack" style={{ gap: 0 }}>
          <span className="pg-stato" style={{ color: stato.color, background: stato.bg, alignSelf: 'flex-start' }}>{stato.label}</span>
          <h1 className="h1" style={{ fontSize: 42, margin: '10px 0 2px' }}>{p.comune || 'Senza nome'}</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{[p.indirizzo, p.tipo, p.ref === 'Rif. ' ? '' : p.ref].filter(Boolean).join(' · ')}</span>
        </div>
        <div style={{ display: 'flex', gap: 26 }}>
          <div className="stack" style={{ alignItems: 'flex-end' }}>
            <span className="pg-label">Plusv. netta</span>
            <span className="pg-kpi-v" style={{ color: colore, marginTop: 0 }}>{eur(m.plusNetta)}</span>
          </div>
          <div className="stack" style={{ alignItems: 'flex-end' }}>
            <span className="pg-label">ROI annualizz.</span>
            <span className="pg-kpi-v" style={{ color: colore, marginTop: 0 }}>{pct(m.roiAnn)}</span>
          </div>
        </div>
      </div>

      <div className="pg-tabs">
        {([
          ['riepilogo', 'Riepilogo'],
          ['costi', 'Costi'],
          ['timeline', 'Timeline lavori'],
          ['attivita', `Attività${attAperte ? ` (${attAperte})` : ''}`],
        ] as [Tab, string][]).map(([k, label]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {tab === 'riepilogo' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="pg-kpis" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            {kpi('Costo totale all-in', eurC(m.costoTotale), 'acquisto + lavori + oneri + uscita')}
            {kpi(realizzato ? 'Prezzo realizzato' : 'Prezzo target', eurC(m.prezzo), p.vendita.giorni == null ? 'non ancora sul mercato' : `${p.vendita.giorni} giorni sul mercato`)}
            {kpi('Plusvalenza lorda', eur(m.plusLorda), 'ricavo netto − costo investito', colore)}
            {kpi('Detenzione', `${p.durataMesi} mesi`, p.durataMesi > 60 ? 'oltre il quinquennio' : 'entro il quinquennio')}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 16 }}>
            {box(<>
              <div className="pg-box-head">
                <h3>Simulazione fiscale plusvalenza</h3>
                <span className="pg-nota">Regime applicabile: {regimeApplicabile(p) === 'esente' ? 'esente' : `imposta ${testi.etichetta.sostitutiva.toLowerCase()}`}</span>
              </div>
              <div className="pg-regimi">
                {(['esente', 'sostitutiva', 'irpef'] as Regime[]).map(r => [r, testi.etichetta[r]] as const).map(([r, label]) => (
                  <button key={r} className={m.regime === r ? 'on' : ''} onClick={() => setRegime(r)}>{label}</button>
                ))}
              </div>
              <div className="grid2" style={{ gap: 18 }}>
                <div className="stack">
                  <span className="pg-label">Imposta stimata</span>
                  <span className="pg-kpi-v" style={{ fontSize: 32, color: 'var(--terracotta-600)', marginTop: 4 }}>{eurC(m.imposta)}</span>
                  <span className="pg-nota">{testi.aliquota[m.regime as Regime]}</span>
                </div>
                <div className="stack">
                  <span className="pg-label">Plusvalenza netta</span>
                  <span className="pg-kpi-v" style={{ fontSize: 32, color: colore, marginTop: 4 }}>{eur(m.plusNetta)}</span>
                  <span className="pg-nota">ROI netto {pct(m.roi)}</span>
                </div>
              </div>
              <div className="pg-spieg">{testoRegime}</div>
            </>, { padding: 24 })}
            {box(<>
              <h3 style={{ margin: '0 0 4px' }}>Scenari di vendita</h3>
              <p className="pg-nota" style={{ margin: '0 0 18px', fontSize: 12.5 }}>Plusvalenza netta e ROI annualizz. per ipotesi di prezzo.</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {scenari(p, m.regime).map((s, i) => {
                  const [tinta, sfondo, bordo] = [
                    ['var(--danger)', 'var(--danger-bg)', 'rgba(168,65,46,0.22)'],
                    ['var(--info)', 'var(--paper-100)', 'rgba(26,23,20,0.10)'],
                    ['var(--success)', 'var(--success-bg)', 'rgba(79,122,61,0.22)'],
                  ][i];
                  return (
                    <div key={s.nome} className="pg-scen" style={{ borderColor: bordo, background: sfondo }}>
                      <span style={{ width: 6, alignSelf: 'stretch', borderRadius: 999, background: tinta }} />
                      <div className="stack" style={{ flex: 1 }}>
                        <span className="pg-label" style={{ fontSize: 12, letterSpacing: '0.08em' }}>{s.nome}</span>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: 19, color: 'var(--ink-900)' }}>{eurC(s.prezzo)}</span>
                      </div>
                      <div className="stack" style={{ alignItems: 'flex-end' }}>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: s.plusNetta >= 0 ? 'var(--success)' : 'var(--danger)' }}>{eur(s.plusNetta)}</span>
                        <span className="mono" style={{ fontSize: 12, color: 'var(--ink-400)' }}>{pct(s.roiAnn)}{' ann.'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="pg-breakeven">
                <TrendingDown size={18} strokeWidth={1.5} style={{ color: 'var(--danger)', flex: 'none' }} />
                <span>Break-even a <strong>{eurC(m.breakEven)}</strong> — sotto questo prezzo di vendita il progetto va in perdita.</span>
              </div>
            </>, { padding: 24 })}
          </div>
          {box(<>
            <div className="pg-box-head" style={{ marginBottom: 6 }}>
              <h3>Esposizione di cassa nel tempo</h3>
              <span style={{ fontSize: 12, color: 'var(--ink-500)' }}>
                Picco: <strong style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--terracotta-600)', fontWeight: 500 }}>{eurC(cf.picco)}</strong>
              </span>
            </div>
            <p className="pg-nota" style={{ margin: '0 0 18px', fontSize: 12.5 }}>Capitale immobilizzato mese per mese, dal rogito alla vendita.</p>
            <div className="pg-cf">
              {cf.arr.map((v, i) => (
                <div key={i} title={`${monthLabel(p.acquisto.dataRogito, i)}: ${eur(v)}`}>
                  <div style={{ height: `${v >= 0 ? Math.max(3, (v / picco) * 30) : (Math.abs(v) / picco) * 100}%`, background: v >= 0 ? 'var(--success)' : 'var(--bosco-500)' }} />
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }} className="mono">
              <span>{monthLabel(p.acquisto.dataRogito, 0)}</span>
              <span>{monthLabel(p.acquisto.dataRogito, p.durataMesi)}</span>
            </div>
          </>, { padding: 24 })}
        </div>
      )}

      {tab === 'costi' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
          {box(<>
            <h3 style={{ margin: '0 0 16px' }}>Acquisto</h3>
            {riga('Prezzo d’acquisto', eurC(p.acquisto.prezzo))}
            {p.acquisto.voci.map((v, i) => <Fragment key={i}>{riga(v.nome, eurC(v.importo))}</Fragment>)}
            <div className="pg-riga tot">
              <span>Totale acquisto</span>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>{eurC(m.acquistoTot)}</span>
            </div>
            <div className="pg-nota" style={{ marginTop: 6 }}>Rogito: {monthLabel(p.acquisto.dataRogito, 0)}</div>
          </>, { padding: 24 })}
          {box(<>
            <h3 style={{ margin: '0 0 16px' }}>Costi tecnici, oneri e mantenimento</h3>
            {riga(`Costi tecnici stimati ${pct(cfgProgetti().costiTecniciPct, 0)} (progettista, DL, CILA/SCIA, oneri)`, eurC(costiTecnici(p)))}
            {riga('IMU annua (rendita × 1,05 × coeff. cat. × aliquota ‰)', eurC(imu(p.mant)))}
            {p.mant.voci.filter(v => v.importo).map((v, i) => <Fragment key={i}>{riga(v.nome, eurC(v.importo))}</Fragment>)}
            {p.financing?.attivo && riga(`${p.financing.tipo} — oneri finanziari (${pct(p.financing.tasso)} × ${p.financing.mesi} mesi)`, eurC(m.fin))}
            {riga(`Costi di uscita${p.vendita.uscita.some(v => v.importo) ? ` (${p.vendita.uscita.filter(v => v.importo).map(v => v.nome).join(', ')})` : ''}`, eurC(m.uscitaTot))}
          </>, { padding: 24 })}
          {box(<>
            <div className="pg-box-head" style={{ marginBottom: 16 }}>
              <h3>Ristrutturazione — budget vs consuntivo</h3>
              <span style={{ fontSize: 12, color: 'var(--ink-500)' }}>
                Scostamento previsto: <strong style={{ color: scostamento > 0 ? 'var(--danger)' : 'var(--success)', fontFamily: 'var(--font-display)', fontSize: 15, fontWeight: 500 }}>{eur(scostamento)}</strong>
              </span>
            </div>
            <div className="pg-th" style={{ gridTemplateColumns: COLONNE_LAVORI }}>
              <span>Categoria</span><span className="r">Budget</span><span className="r">Consuntivo</span><span className="r">Scostam.</span><span>Avanzamento</span>
            </div>
            {cats.map(c => (
              <div key={c.nome} className="pg-tr" style={{ gridTemplateColumns: COLONNE_LAVORI }}>
                <span>{c.nome}</span>
                <span className="r pg-num muted">{eurC(c.budget)}</span>
                <span className="r pg-num">{eurC(c.cons)}</span>
                <span className="r pg-num" style={{ color: c.scost > 0 ? 'var(--danger)' : 'var(--success)' }}>{eur(c.scost)}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div className="pg-bar" style={{ flex: 1 }}>
                    <div style={{ width: `${Math.min(100, c.pct * 100)}%`, background: c.oltre ? 'var(--terracotta-500)' : undefined }} />
                  </div>
                  <span className="pg-num muted" style={{ fontSize: 11, width: 34, textAlign: 'right' }}>{pct(Math.min(1, c.pct), 0)}</span>
                </div>
              </div>
            ))}
            {!cats.length && <div className="pg-nota" style={{ padding: '14px 0' }}>Nessuna categoria: aggiungerle con Modifica.</div>}
            <div className="pg-tr tot" style={{ gridTemplateColumns: COLONNE_LAVORI }}>
              <span style={{ fontWeight: 500 }}>Totale</span>
              <span className="r pg-dis">{eurC(totLavori.budget)}</span>
              <span className="r pg-dis">{eurC(totLavori.cons)}</span>
              <span className="r pg-num" style={{ color: scostamento > 0 ? 'var(--danger)' : 'var(--success)' }}>{eur(scostamento)}</span>
              <span />
            </div>
          </>, { padding: 24, gridColumn: '1 / -1' })}
          {box(<>
            <h3 style={{ margin: '0 0 16px' }}>SAL fornitori</h3>
            <div className="pg-th" style={{ gridTemplateColumns: COLONNE_SAL }}>
              <span>Fornitore</span><span className="r">Importo</span><span>Avanzam.</span><span className="r">Pagato</span><span className="r">Da pagare</span><span className="r">Ritenuta</span><span>Fiscale</span>
            </div>
            {sal.map((s, i) => {
              const av = Math.max(0, Math.min(100, +s.pct || 0));
              const detraibile = s.fiscale === 'detraibile';
              return (
                <div key={i} className="pg-tr" style={{ gridTemplateColumns: COLONNE_SAL, fontSize: 13.5 }}>
                  <div className="stack">
                    <span>{s.fornitore || '—'}</span>
                    <span style={{ fontSize: 11, color: 'var(--ink-400)' }}>{s.categoria}</span>
                  </div>
                  <span className="r pg-num">{eurC(+s.importo || 0)}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <div className="pg-bar" style={{ flex: 1, height: 5 }}><div style={{ width: `${av}%` }} /></div>
                    <span className="pg-num muted" style={{ fontSize: 11 }}>{av.toFixed(0)}%</span>
                  </div>
                  <span className="r pg-num" style={{ color: 'var(--success)' }}>{eurC(+s.pagato || 0)}</span>
                  <span className="r pg-num" style={{ color: 'var(--ink-600)' }}>{eurC(daPagareSal(s))}</span>
                  <span className="r pg-num muted">{eurC(+s.ritenuta || 0)}</span>
                  <span>
                    <span className="pg-fisc" style={detraibile ? { color: 'var(--bosco-700)', background: 'var(--bosco-100)' } : { color: 'var(--ink-600)', background: 'var(--paper-200)' }}>
                      {detraibile ? 'detraibile' : 'incrementativa'}
                    </span>
                  </span>
                </div>
              );
            })}
            {!sal.length && <div className="pg-nota" style={{ padding: '14px 0' }}>Nessun fornitore registrato.</div>}
            <div className="pg-tr tot" style={{ gridTemplateColumns: COLONNE_SAL, fontSize: 13.5 }}>
              <span style={{ fontWeight: 500 }}>Totale</span>
              <span className="r pg-dis" style={{ fontSize: 17 }}>{eurC(totSal.importo)}</span>
              <span />
              <span className="r pg-num" style={{ color: 'var(--success)' }}>{eurC(totSal.pagato)}</span>
              <span className="r pg-num" style={{ color: 'var(--ink-700)' }}>{eurC(totSal.daPagare)}</span>
              <span className="r pg-num muted">{eurC(totSal.ritenuta)}</span>
              <span />
            </div>
          </>, { padding: 24, gridColumn: '1 / -1' })}
          {p.superbonus && (
            <div className="pg-bonus" style={{ gridColumn: '1 / -1' }}>
              <Leaf size={30} strokeWidth={1.5} style={{ color: 'var(--bosco-600)', flex: 'none' }} />
              <div className="stack" style={{ flex: 1 }}>
                <span style={{ fontWeight: 500, color: 'var(--bosco-700)', fontSize: 15 }}>Bonus edilizio — {p.superbonus.tipo === 'cessione' ? 'cessione del credito' : 'detrazione'}</span>
                <span style={{ fontSize: 13, color: 'var(--ink-600)', marginTop: 3 }}>Credito ceduto: riduce direttamente il costo netto dell’operazione. Le fatture collegate sono marcate come detraibili.</span>
              </div>
              <div className="stack" style={{ alignItems: 'flex-end' }}>
                <span className="pg-label">Riduzione costo netto</span>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 26, color: 'var(--bosco-600)' }}>{'− '}{eurC(p.superbonus.importo)}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'timeline' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 16, alignItems: 'start' }}>
          {box(<>
            <div className="pg-box-head" style={{ marginBottom: 4 }}>
              <h3>Cronoprogramma lavori</h3>
              <div className="legend" style={{ fontSize: 11 }}>
                <span><i style={{ width: 14, height: 8, borderRadius: 2, background: 'var(--bosco-200)' }} />Pianificato</span>
                <span><i style={{ width: 14, height: 8, borderRadius: 2, background: 'var(--bosco-600)' }} />Effettivo</span>
              </div>
            </div>
            <p className="pg-nota" style={{ margin: '0 0 20px', fontSize: 12.5 }}>{p.durataMesi}{' mesi complessivi · scostamenti sulle fasi in corso.'}</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {fasi.map((f, i) => (
                <div key={i}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                    <span>{f.nome}</span>
                    <span style={{ fontSize: 11, color: coloreFase(f.stato) }}>{f.stato}</span>
                  </div>
                  <div className="pg-gantt" title={`Pianificato ${f.pian} · Effettivo ${f.eff}`}>
                    <div className="plan" style={{ left: `${f.planL}%`, width: `${f.planW}%` }} />
                    {f.actW > 0 && <div className="act" style={{ left: `${f.actL}%`, width: `${f.actW}%` }} />}
                  </div>
                </div>
              ))}
              {!fasi.length && <span className="pg-nota">Nessuna fase: aggiungerle con Modifica.</span>}
            </div>
          </>, { padding: 24 })}
          {box(<>
            <h3 style={{ margin: '0 0 18px' }}>Milestone critiche</h3>
            {milestones.map((x, i) => (
              <div key={i} style={{ display: 'flex', gap: 14, paddingBottom: 22 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <span style={{ width: 14, height: 14, borderRadius: 999, background: coloreFase(x.stato), border: '2px solid var(--paper-0)', boxShadow: `0 0 0 1px ${coloreFase(x.stato)}`, flex: 'none' }} />
                  {i < milestones.length - 1 && <span style={{ flex: 1, width: 2, background: 'var(--paper-300)', marginTop: 2, minHeight: 22 }} />}
                </div>
                <div className="stack" style={{ marginTop: -2 }}>
                  <span style={{ fontSize: 14 }}>{x.nome}</span>
                  <span className="mono" style={{ marginTop: 2 }}>{x.data}{' · '}{x.stato}</span>
                </div>
              </div>
            ))}
            {!milestones.length && <span className="pg-nota">Nessuna milestone.</span>}
          </>, { padding: 24 })}
        </div>
      )}

      {tab === 'attivita' && <AttivitaCollegate ctx={ctx} filtro={a => a.progettoId === p.id} extra={{ progettoId: p.id }} titolo={`Attività — ${p.comune}`} nome={p.comune} />}
    </div>
  );
}
