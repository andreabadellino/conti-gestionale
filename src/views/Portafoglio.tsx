// Portafoglio dei progetti immobiliari: indicatori complessivi ed elenco a schede.
import { useState, type ReactNode } from 'react';
import { Download, Plus, Printer, Upload } from 'lucide-react';
import type { Ctx } from '../App';
import type { StatoProgetto } from '../types';
import { api } from '../api';
import { STATI_PROGETTO, epcColor, eur, eurC, metriche, normalizzaProgetto, pct, portafoglio, seedProgetti, statoMeta, type ProgettoGrezzo } from '../progetti';

export function Portafoglio({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const [filtro, setFiltro] = useState<'tutti' | StatoProgetto>('tutti');
  const tot = portafoglio(data.progetti);
  const elenco = data.progetti.filter(p => filtro === 'tutti' || p.status === filtro);

  const backup = async () => {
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
    const progetti = Array.isArray(json) ? json : (json as { projects?: unknown } | null)?.projects;
    if (!Array.isArray(progetti) || !progetti.length) return ctx.toast('Il file non contiene progetti.');
    ctx.openModal({
      kind: 'conferma',
      f: {
        titolo: 'Ripristinare i progetti?',
        testo: `I ${progetti.length} progetti del file sostituiranno i ${data.progetti.length} progetti attuali.`,
        ok: 'Ripristina',
      },
      azione: () => ctx.mutate(d => ({ ...d, progetti: progetti.map((x: ProgettoGrezzo) => normalizzaProgetto(x)) }), { toast: `Ripristinati ${progetti.length} progetti` }),
    });
  };

  const kpi = (label: string, valore: ReactNode, nota: string, colore = 'var(--ink-900)') => (
    <div className="card pg-kpi">
      <span className="pg-label">{label}</span>
      <span className="pg-kpi-v" style={{ color: colore }}>{valore}</span>
      <span className="pg-nota">{nota}</span>
    </div>
  );

  return (
    <div className="view g28">
      <header className="page-head" style={{ alignItems: 'flex-start' }}>
        <div className="page-title">
          <span className="eyebrow">Portafoglio</span>
          <h1 className="h1">Progetti immobiliari</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>
            {data.progetti.length === 1 ? '1 progetto' : `${data.progetti.length} progetti`}
            {' · '}{tot.attivi}{' attivi'}
            {data.progCfg.sottotitoloPortafoglio.trim() ? ` · ${data.progCfg.sottotitoloPortafoglio.trim()}` : ''}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
          <button className="btn btn-secondary pg-btn" onClick={backup}><Download size={16} strokeWidth={1.5} />Backup</button>
          <button className="btn btn-secondary pg-btn" onClick={ripristina}><Upload size={16} strokeWidth={1.5} />Ripristina</button>
          <button className="btn btn-secondary pg-btn" onClick={() => ctx.progetti.stampa(null)}><Printer size={16} strokeWidth={1.5} />Stampa report</button>
          <button className="btn btn-primary" onClick={() => ctx.progetti.nuovo()}><Plus size={16} strokeWidth={1.5} />Nuovo progetto</button>
        </div>
      </header>

      <div className="pg-kpis">
        {kpi('Capitale investito', eurC(tot.capitale), 'nei progetti attivi')}
        {kpi('Plusvalenza netta attesa', eur(tot.plusNetta), 'su tutti i progetti', 'var(--bosco-600)')}
        {kpi('ROI medio annualizz.', pct(tot.roiMedio), 'ponderato sul capitale')}
        {kpi('Progetti attivi', String(tot.attivi), tot.venduti === 1 ? '1 concluso' : `${tot.venduti} conclusi`)}
        {kpi('Esposizione di picco', eurC(tot.picco), 'cassa max impegnata', 'var(--terracotta-600)')}
      </div>

      <div className="section-head" style={{ alignItems: 'center' }}>
        <h2 className="h2" style={{ fontSize: 24 }}>Elenco progetti</h2>
        <div className="seg">
          <button className={filtro === 'tutti' ? 'on' : ''} onClick={() => setFiltro('tutti')}>Tutti</button>
          {STATI_PROGETTO.map(s => (
            <button key={s.id} className={filtro === s.id ? 'on' : ''} onClick={() => setFiltro(s.id as StatoProgetto)}>{s.label}</button>
          ))}
        </div>
      </div>

      {elenco.length > 0 ? (
        <div className="pg-grid">
          {elenco.map(p => {
            const m = metriche(p);
            const stato = statoMeta(p.status);
            const realizzato = p.vendita.prezzoRealizzato != null;
            const colore = m.plusNetta >= 0 ? 'var(--success)' : 'var(--danger)';
            return (
              <div key={p.id} className="card pg-card" onClick={() => ctx.progetti.apri(p.id)}>
                <div style={{ padding: '18px 20px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div className="stack" style={{ gap: 0 }}>
                    <span className="pg-stato" style={{ color: stato.color, background: stato.bg, alignSelf: 'flex-start' }}>{stato.label}</span>
                    <span className="pg-comune">{p.comune || 'Senza nome'}</span>
                    <span style={{ fontSize: 13, color: 'var(--ink-500)', marginTop: 2 }}>{p.tipo}{p.ref && p.ref !== 'Rif. ' ? ` · ${p.ref}` : ''}</span>
                  </div>
                  <span className="pg-epc" style={{ background: epcColor(p.epc) }}>{p.epc}</span>
                </div>
                <div style={{ padding: '16px 20px 0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--ink-500)', marginBottom: 6 }}>
                    <span>Avanzamento lavori</span>
                    <span className="mono" style={{ color: 'var(--ink-700)', fontSize: 11 }}>{pct(p.avanz, 0)}</span>
                  </div>
                  <div className="pg-bar"><div style={{ width: `${p.avanz * 100}%` }} /></div>
                </div>
                <div className="pg-mini">
                  <div><span className="pg-label-s">Costo totale</span><span className="pg-mini-v">{eurC(m.costoTotale)}</span></div>
                  <div><span className="pg-label-s">{realizzato ? 'Prezzo realizzato' : 'Prezzo target'}</span><span className="pg-mini-v">{eurC(m.prezzo)}</span></div>
                  <div><span className="pg-label-s">Plusv. netta</span><span className="pg-mini-v" style={{ color: colore }}>{eur(m.plusNetta)}</span></div>
                  <div><span className="pg-label-s">ROI annualizz.</span><span className="pg-mini-v" style={{ color: colore }}>{pct(m.roiAnn)}</span></div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card" style={{ padding: '40px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <span className="vuoto-corsivo" style={{ padding: 0 }}>
            {data.progetti.length ? 'Nessun progetto in questo stato.' : 'Nessun progetto. Usare "Nuovo progetto" per registrare il primo.'}
          </span>
          {!data.progetti.length && (
            <button className="btn btn-secondary sm" onClick={() => ctx.mutate(d => ({ ...d, progetti: seedProgetti() }), { toast: 'Progetti di esempio caricati' })}>
              Carica progetti di esempio
            </button>
          )}
        </div>
      )}
    </div>
  );
}
