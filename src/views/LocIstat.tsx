// Adeguamento ISTAT dei canoni di locazione all'anniversario del contratto.
import { useState } from 'react';
import { Check, SkipForward, Trash } from 'lucide-react';
import type { Ctx } from '../App';
import { days, fmtD, fmtE2 } from '../logic';
import { applicaIstat, contesto, etichettaImmobile, istatPct, nomeMese, proposteIstat, saltaIstat } from '../locazioni';
import { variazioneFoi } from '../calcoli';
import type { ParametriFiscali } from '../calcoli/parametri';
import type { Contratto, LocazioniCfg } from '../types';
import { Num } from './ProgettoEditor';

type Proposta = ReturnType<typeof proposteIstat>[number];

export function LocIstat({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const cfg = data.locCfg;
  const loc = data.loc;
  const negativo = data.fisco.istatNegativo;
  const proposte = proposteIstat(loc, cfg, today, negativo);
  const pronte = proposte.filter(p => p.variazione != null);

  /** Salva (o elimina, con null) la variazione FOI di un mese; gli indici restano dal più recente. */
  const salvaIndice = (mese: string, variazione: number | null) => ctx.mutate(d => {
    const altri = d.locCfg.indiciIstat.filter(x => x.mese !== mese);
    const indiciIstat = variazione == null ? altri : [...altri, { mese, variazione }].sort((a, b) => b.mese.localeCompare(a.mese));
    return { ...d, locCfg: { ...d.locCfg, indiciIstat } };
  }, { differito: true });

  const aggiornaContratti = (fn: (c: Contratto, cfg: LocazioniCfg) => Contratto, ids: string[], toast: string) => ctx.mutate(d => ({
    ...d,
    loc: { ...d.loc, contratti: d.loc.contratti.map(c => (ids.includes(c.id) ? fn(c, d.locCfg) : c)) },
  }), { toast });

  const applica = (p: Proposta) => aggiornaContratti((c, cf) => applicaIstat(c, p, cf, today, negativo), [p.c.id], `${p.c.rif}: canone adeguato a ${fmtE2(p.nuovo ?? 0)}`);
  const applicaTutti = () => {
    const perContratto = new Map(pronte.map(p => [p.c.id, p]));
    aggiornaContratti((c, cf) => applicaIstat(c, perContratto.get(c.id)!, cf, today, negativo), [...perContratto.keys()], `${pronte.length === 1 ? '1 canone adeguato' : `${pronte.length} canoni adeguati`}`);
  };
  const salta = (p: Proposta) => aggiornaContratti((c, cf) => saltaIstat(c, p.ann, cf, today), [p.c.id], `${p.c.rif}: adeguamento ${p.ann.slice(0, 4)} non applicato`);
  const cambiaPct = (p: Proposta, pct: number) => aggiornaContratti(c => ({ ...c, istatPct: pct }), [p.c.id], pct ? `${p.c.rif}: adeguamento al ${pct}%` : `${p.c.rif}: adeguamento ISTAT non previsto`);

  const senza = loc.contratti.filter(c => c.stato === 'attivo' && !istatPct(c));

  return (
    <div className="view g24">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Locazioni · automazioni</span>
          <h1 className="h1">Adeguamento ISTAT</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>Canoni da aggiornare all'anniversario del contratto con la variazione annua dell'indice FOI del mese precedente.</span>
        </div>
        {pronte.length > 1 && <button className="btn btn-primary" onClick={applicaTutti}><Check size={16} strokeWidth={1.75} />Applica tutti ({pronte.length})</button>}
      </header>
      <section className="section">
        <div className="section-head">
          <h2 className="h2">Da applicare</h2>
          <span className="note">Anniversari degli ultimi 60 giorni e dei prossimi 30</span>
        </div>
        <div className="card">
          {proposte.map(p => {
            const { imm, inqNomi } = contesto(loc, p.c);
            const tra = days(today, p.ann);
            return (
              <div key={p.c.id} className="istat-riga">
                <div className="stack" style={{ minWidth: 0 }}>
                  <button className="link" style={{ fontWeight: 500, alignSelf: 'flex-start' }} onClick={() => ctx.loc.apri('contratto', p.c.id)}>{p.c.rif} · {etichettaImmobile(imm)}</button>
                  <span className="small muted ellipsis">{inqNomi} · {p.c.tipo}</span>
                  <span className="small" style={{ color: tra < 0 ? 'var(--warning)' : 'var(--ink-600)' }}>Anniversario {fmtD(p.ann)} · {tra < 0 ? `da ${-tra} gg` : tra === 0 ? 'oggi' : `tra ${tra} gg`}</span>
                </div>
                <label className="istat-campo">
                  <span className="small muted">FOI {nomeMese(p.mese)} (%)</span>
                  <Num value={p.variazione} opzionale placeholder="es. 1,6" w={110} onChange={v => salvaIndice(p.mese, v)} />
                </label>
                <label className="istat-campo">
                  <span className="small muted">Quota applicata</span>
                  <select className="select h36" value={p.pct} onChange={e => cambiaPct(p, +e.target.value)}>
                    <option value={75}>75%</option>
                    <option value={100}>100%</option>
                    <option value={0}>Non previsto</option>
                  </select>
                </label>
                <div className="istat-canone">
                  <span className="small muted">Canone mensile</span>
                  {p.nuovo == null
                    ? <span className="small muted">inserire la variazione FOI</span>
                    : <span><span className="muted">{fmtE2(p.c.canone)}</span> → <strong>{fmtE2(p.nuovo)}</strong></span>}
                </div>
                <div className="istat-azioni">
                  <button className="btn btn-primary sm" disabled={p.nuovo == null} onClick={() => applica(p)}><Check size={14} strokeWidth={1.75} />Applica</button>
                  <button className="btn btn-secondary sm" title="Lascia il canone invariato per quest'anno" onClick={() => salta(p)}><SkipForward size={14} strokeWidth={1.5} />Salta</button>
                </div>
              </div>
            );
          })}
          {!proposte.length && <div className="empty">Nessun adeguamento da applicare: i prossimi compariranno qui 30 giorni prima dell'anniversario del contratto.</div>}
        </div>
        <span className="note">La variazione annua dell'indice FOI (senza tabacchi) è pubblicata dall'ISTAT ogni mese (servizio «Rivaluta» su istat.it). Inserita una volta, vale per tutti i contratti con lo stesso mese di riferimento. Applicando, il canone viene aggiornato, l'operazione compare nello storico del contratto e l'eventuale adempimento «Adeguamento ISTAT» viene completato.</span>
      </section>
      <div className="istat-grid">
        <section className="section">
          <div className="section-head"><h2 className="h2">Indici FOI inseriti</h2></div>
          <div className="card">
            {cfg.indiciIstat.map(x => (
              <div key={x.mese} className="pref-row" style={{ padding: '10px 20px' }}>
                <span style={{ textTransform: 'capitalize' }}>{nomeMese(x.mese)}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="mono">{x.variazione >= 0 ? '+' : ''}{String(x.variazione).replace('.', ',')}%</span>
                  <button className="icon-btn" aria-label={`Elimina indice ${nomeMese(x.mese)}`} onClick={() => salvaIndice(x.mese, null)}><Trash size={15} strokeWidth={1.5} /></button>
                </span>
              </div>
            ))}
            {!cfg.indiciIstat.length && <div className="empty">Nessun indice inserito.</div>}
            <CalcolaFoi P={data.fisco} mese={proposte.find(p => p.variazione == null)?.mese} onSalva={salvaIndice} />
          </div>
        </section>
        <section className="section">
          <div className="section-head">
            <h2 className="h2">Senza adeguamento</h2>
            <span className="note">{senza.length} contratti attivi</span>
          </div>
          <div className="card">
            {senza.map(c => (
              <div key={c.id} className="pref-row click" style={{ padding: '10px 20px', cursor: 'pointer' }} onClick={() => ctx.loc.apri('contratto', c.id)}>
                <span className="ellipsis">{c.rif} · {etichettaImmobile(contesto(loc, c).imm)}</span>
                <span className="small muted">{c.cedolare ? 'cedolare secca' : 'non previsto'}</span>
              </div>
            ))}
            {!senza.length && <div className="empty">Tutti i contratti attivi prevedono l'adeguamento.</div>}
          </div>
        </section>
      </div>
    </div>
  );
}

interface Indice { valore: number | null; base: number }

/** Calcola la variazione annua dagli indici FOI del mese e di un anno prima (anche in basi diverse, con il coefficiente di raccordo). */
function CalcolaFoi({ P, mese, onSalva }: { P: ParametriFiscali; mese?: string; onSalva: (mese: string, variazione: number | null) => void }) {
  const basi = [...new Set(P.raccordiFoi.flatMap(r => [r.vecchia, r.nuova]))].sort((a, b) => b - a);
  const baseRecente = basi[0] ?? 2025;
  const [m, setM] = useState(mese || '');
  const [attuale, setAttuale] = useState<Indice>({ valore: null, base: baseRecente });
  const [precedente, setPrecedente] = useState<Indice>({ valore: null, base: basi[1] ?? baseRecente });
  let variazione: number | null = null;
  let errore = '';
  if (attuale.valore && precedente.valore) {
    try {
      variazione = variazioneFoi({ valore: precedente.valore, base: precedente.base }, { valore: attuale.valore, base: attuale.base }, P);
    } catch (e) {
      errore = (e as Error).message;
    }
  }
  const sceltaBase = (base: number, onChange: (b: number) => void, ariaLabel: string) => (
    <select className="select h36" aria-label={ariaLabel} value={base} onChange={e => onChange(+e.target.value)}>
      {basi.map(b => <option key={b} value={b}>base {b}</option>)}
    </select>
  );
  const annoPrima = m ? `${Number(m.slice(0, 4)) - 1}${m.slice(4)}` : '';
  return (
    <div className="istat-indici">
      <span className="small" style={{ fontWeight: 600 }}>Calcola dagli indici FOI</span>
      <div className="istat-indici-r">
        <label className="field">Mese<input className="input h36" type="month" value={m} onChange={e => setM(e.target.value)} /></label>
        <label className="field">
          Indice {m ? nomeMese(m) : 'del mese'}
          <span style={{ display: 'flex', gap: 6 }}>
            <Num value={attuale.valore} opzionale w={90} onChange={v => setAttuale({ ...attuale, valore: v })} />
            {sceltaBase(attuale.base, b => setAttuale({ ...attuale, base: b }), 'Base indice del mese')}
          </span>
        </label>
        <label className="field">
          Indice {annoPrima ? nomeMese(annoPrima) : 'un anno prima'}
          <span style={{ display: 'flex', gap: 6 }}>
            <Num value={precedente.valore} opzionale w={90} onChange={v => setPrecedente({ ...precedente, valore: v })} />
            {sceltaBase(precedente.base, b => setPrecedente({ ...precedente, base: b }), 'Base indice anno prima')}
          </span>
        </label>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'space-between' }}>
        <span className="small muted">{errore || (variazione == null ? "Indici FOI senza tabacchi pubblicati dall'ISTAT." : `Variazione: ${variazione >= 0 ? '+' : ''}${String(variazione).replace('.', ',')}%${precedente.base === attuale.base ? '' : ' (con coefficiente di raccordo)'}`)}</span>
        <button
          className="btn btn-secondary sm"
          disabled={variazione == null || !/^\d{4}-\d{2}$/.test(m)}
          onClick={() => {
            onSalva(m, variazione);
            setAttuale({ ...attuale, valore: null });
            setPrecedente({ ...precedente, valore: null });
          }}
        >Salva variazione</button>
      </div>
    </div>
  );
}
