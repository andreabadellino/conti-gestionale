// Locazioni · sezioni della scheda contratto: incassi del canone, deposito cauzionale, spese accessorie, rinnovo.
import { useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash, Wallet, X } from 'lucide-react';
import type { Ctx } from '../App';
import { aggiungiAnni } from '../calcoli';
import { fmtD, fmtE2 } from '../logic';
import { regolaContratto, rinnovaContratto, terminiDisdetta } from '../locazioni';
import { addDays } from '../scad';
import {
  conguagliSpese, gestito, importoRestituzione, interessiDeposito, morosita, nomeMeseBreve, pianoCanoni, registraRestituzione, salvaConguaglio, segnaInteressi,
  STATO_RATA, type Rata,
} from '../incassi';
import type { Contratto, VoceCosto } from '../types';
import { RegistraPagamento } from './LocIncassi';
import { Num } from './ProgettoEditor';

const aggiorna = (ctx: Ctx, id: string, fn: (c: Contratto) => Contratto, toast?: string, differito = false) =>
  ctx.mutate(d => ({ ...d, loc: { ...d.loc, contratti: d.loc.contratti.map(c => (c.id === id ? fn(c) : c)) } }), { toast, differito });

// ---------- Rinnovo e proroga ----------

/** Pulsante e pannello del rinnovo (contratti attivi che scadono entro 12 mesi o già scaduti). */
export function Rinnovo({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const regola = regolaContratto(ctx.data.locCfg, c.tipo);
  const anni = regola?.rinnovoAnni || 1;
  const dal = c.scadenza ? addDays(c.scadenza, 1) : '';
  const [aperto, setAperto] = useState(false);
  const [tipo, setTipo] = useState<'rinnovo' | 'proroga'>(regola && regola.rinnovoAnni ? 'rinnovo' : 'proroga');
  const [al, setAl] = useState(dal ? addDays(aggiungiAnni(dal, anni), -1) : '');
  const limite = `${+ctx.today.slice(0, 4) + 1}${ctx.today.slice(4)}`;
  useEffect(() => {
    if (!aperto) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setAperto(false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [aperto]);
  if (c.stato !== 'attivo' || !c.scadenza || c.scadenza > limite)
    return null;
  return (
    <>
      <button className="btn btn-secondary sm pg-btn" onClick={() => setAperto(!aperto)}><RefreshCw size={15} strokeWidth={1.5} />Rinnova o proroga</button>
      {aperto && (
        <div className="overlay" onMouseDown={() => setAperto(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Rinnovo o proroga" onMouseDown={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-head">
              <div className="stack" style={{ gap: 4 }}>
                <h3>Rinnovo o proroga</h3>
                <span className="note">{regola ? (c.rinnovi?.length ? regola.scadenzeSuccessive : regola.primaScadenza) : 'Indicare la nuova scadenza.'}</span>
              </div>
              <button className="icon-btn" onClick={() => setAperto(false)} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
            </div>
            <div className="modal-body">
              <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
                {([['rinnovo', 'Rinnovo'], ['proroga', 'Proroga']] as const).map(([k, l]) => <button key={k} className={tipo === k ? 'on' : ''} onClick={() => setTipo(k)}>{l}</button>)}
              </div>
              <div className="lf-g2">
                <label className="field">Dal<input className="input" value={fmtD(dal)} disabled /></label>
                <label className="field">Nuova scadenza<input className="input" type="date" value={al} min={dal} onChange={e => setAl(e.target.value)} /></label>
              </div>
              <span className="note">Vengono chiusi i promemoria della scadenza attuale e creati la comunicazione all'Agenzia delle Entrate (modello RLI{c.cedolare ? '' : ' e imposta'}), il termine per la disdetta e la nuova scadenza.</span>
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary" onClick={() => setAperto(false)}>Annulla</button>
              <button className="btn btn-primary" disabled={!al || al <= c.scadenza} onClick={() => {
                aggiorna(ctx, c.id, x => rinnovaContratto(x, ctx.data.locCfg, ctx.today, { al, tipo }), tipo === 'rinnovo' ? 'Contratto rinnovato' : 'Contratto prorogato');
                setAperto(false);
              }}>Conferma</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Termine della disdetta per la scheda (testo). */
export function TestoDisdetta({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const t = terminiDisdetta(c, ctx.data.locCfg);
  if (!t || c.stato !== 'attivo')
    return <>—</>;
  const passato = t.termine < ctx.today;
  return (
    <span title={t.nota}>
      entro il {fmtD(t.termine)}
      <span className="small" style={{ color: passato ? 'var(--ink-500)' : 'var(--ink-500)' }}> · {t.regola.mesi} {t.regola.mesi === 1 ? 'mese' : 'mesi'} di preavviso{t.prima ? ', prima scadenza' : ''}{passato ? ' · termine passato' : ''}</span>
    </span>
  );
}

// ---------- Incassi ----------

export function IncassiContratto({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const [aperta, setAperta] = useState<Rata | null>(null);
  if (!gestito(c)) {
    return (
      <section className="card" style={{ padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <span className="note">Gli incassi del canone non sono seguiti. Si attivano da Modifica › Gestione incassi (chi incassa, compenso dell'agenzia, acconto spese).</span>
        <button className="btn btn-secondary sm" onClick={() => ctx.loc.modifica('contratto', c.id)}><Wallet size={15} strokeWidth={1.5} />Attiva</button>
      </section>
    );
  }
  const g = c.gestione!;
  const piano = pianoCanoni(c, ctx.today);
  const ultime = piano.slice(-6);
  const mor = morosita({ ...ctx.data.loc, contratti: [c] }, ctx.today)[0];
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="h2">Incassi del canone</h2>
        <button className="btn btn-secondary sm" onClick={() => ctx.vaiA('loc-incassi')}>Tutti gli incassi</button>
      </div>
      <div className="card lc-gest" style={{ padding: '16px 22px' }}>
        <span className="small muted">
          {g.incassa === 'agenzia' ? 'Incassa l\'agenzia e versa al proprietario' : 'Incassa direttamente il proprietario'} · compenso {g.compensoTipo === 'percentuale' ? `${String(g.compenso).replace('.', ',')}% del canone` : `${fmtE2(g.compenso)} al mese`}
          {' · '}scadenza il giorno {g.giorno}{g.accontoSpese ? ` · acconto spese ${fmtE2(g.accontoSpese)}` : ''} · seguito da {nomeMeseBreve(g.dal)}
        </span>
        {!ultime.length && <span className="small muted">Nessuna rata da seguire: il contratto è scaduto prima di {nomeMeseBreve(g.dal)} o non è ancora iniziato.</span>}
        <div className="lc-gest-rate">
          {ultime.map(r => {
            const st = STATO_RATA[r.stato];
            return (
              <div key={r.mese} style={{ cursor: r.residuo > 0 ? 'pointer' : undefined }} title={r.residuo > 0 ? 'Registra il pagamento' : undefined} onClick={() => r.residuo > 0 && setAperta(r)}>
                <span style={{ textTransform: 'capitalize' }}>{nomeMeseBreve(r.mese)}</span>
                <b>{fmtE2(r.dovuto)}</b>
                <span style={{ color: st.color }}>{st.label}{r.stato === 'parziale' ? ` (${fmtE2(r.pagato)})` : ''}</span>
              </div>
            );
          })}
        </div>
        {aperta && <RegistraPagamento ctx={ctx} c={c} r={aperta} chiudi={() => setAperta(null)} />}
        {mor && <span className="small" style={{ color: 'var(--danger)' }}>Da incassare {fmtE2(mor.totale)} ({mor.rate.map(r => nomeMeseBreve(r.mese)).join(', ')}){mor.ultimoSollecito ? ` · ultimo sollecito il ${fmtD(mor.ultimoSollecito)}` : ''}</span>}
      </div>
    </section>
  );
}

// ---------- Deposito cauzionale ----------

export function DepositoContratto({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const P = ctx.data.fisco;
  const [restituisci, setRestituisci] = useState(false);
  const [data, setData] = useState(ctx.today);
  const [trattenute, setTrattenute] = useState<VoceCosto[]>([]);
  if (!c.deposito)
    return null;
  const anni = interessiDeposito(c, ctx.today, P);
  const rest = c.depositoInfo?.restituzione;
  const prev = importoRestituzione(c, trattenute, data, P);
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="h2">Deposito cauzionale</h2>
        {!rest && <button className="btn btn-secondary sm" onClick={() => setRestituisci(!restituisci)}>Restituzione</button>}
      </div>
      <div className="card">
        <div className="pref-row" style={{ padding: '10px 20px' }}>
          <span>Deposito versato</span><b>{fmtE2(c.deposito)}</b>
        </div>
        {anni.map(a => (
          <div key={a.anno} className="pref-row" style={{ padding: '8px 20px' }}>
            <span className="stack">
              <span>Interessi legali {a.anno}</span>
              <span className="small muted">dal {fmtD(a.dal)} al {fmtD(a.al)} · art. 11 L. 392/1978</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="r">{fmtE2(a.importo)}</span>
              {a.corrisposti
                ? <span className="small" style={{ color: 'var(--success)' }}>corrisposti il {fmtD(a.corrisposti.data)}</span>
                : !rest && a.al.endsWith('-12-31') && <button className="btn btn-secondary xs" onClick={() => aggiorna(ctx, c.id, x => segnaInteressi(x, a.anno, a.importo, ctx.today), 'Interessi segnati come corrisposti')}>Segna corrisposti</button>}
            </span>
          </div>
        ))}
        {rest && (
          <div className="pref-row" style={{ padding: '10px 20px' }}>
            <span className="stack">
              <span>Restituito il {fmtD(rest.data)}</span>
              {rest.trattenute.length > 0 && <span className="small muted">Trattenute: {rest.trattenute.map(t => `${t.nome} ${fmtE2(t.importo)}`).join(' · ')}</span>}
            </span>
            <b>{fmtE2(rest.importo)}</b>
          </div>
        )}
        {restituisci && !rest && (
          <div style={{ padding: '12px 20px', display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid rgba(26, 23, 20, 0.08)' }}>
            <label className="field" style={{ maxWidth: 200 }}>Data della restituzione<input className="input h36" type="date" value={data} onChange={e => setData(e.target.value)} /></label>
            {trattenute.map((t, i) => (
              <div key={i} style={{ display: 'flex', gap: 8 }}>
                <input className="input h36" value={t.nome} placeholder="Trattenuta (es. pulizie, danni, canone non pagato)" onChange={e => setTrattenute(trattenute.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} />
                <Num value={t.importo} w={120} onChange={n => setTrattenute(trattenute.map((x, j) => (j === i ? { ...x, importo: n ?? 0 } : x)))} />
                <button className="icon-btn" aria-label="Togli la trattenuta" onClick={() => setTrattenute(trattenute.filter((_, j) => j !== i))}><Trash size={15} strokeWidth={1.5} /></button>
              </div>
            ))}
            <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setTrattenute([...trattenute, { nome: '', importo: 0 }])}><Plus size={14} strokeWidth={1.5} />Aggiungi trattenuta</button>
            <span className="small muted">Deposito {fmtE2(c.deposito)} + interessi non corrisposti {fmtE2(prev.interessi)} − trattenute {fmtE2(prev.trattenute)} = <b style={{ color: 'var(--ink-800)' }}>{fmtE2(prev.importo)}</b></span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary sm" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(data)} onClick={() => {
                aggiorna(ctx, c.id, x => registraRestituzione(x, data, trattenute.filter(t => t.nome || t.importo), P), 'Restituzione del deposito registrata');
                setRestituisci(false);
              }}>Registra restituzione</button>
              <button className="link muted" onClick={() => setRestituisci(false)}>Annulla</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- Spese accessorie ----------

export function SpeseContratto({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const righe = conguagliSpese(c, ctx.today);
  if (!righe.length)
    return null;
  return (
    <section className="section">
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="h2">Spese accessorie e conguaglio</h2>
        <span className="note">Acconti incassati con il canone e spese effettive a carico dell'inquilino (dal consuntivo dell'amministratore).</span>
      </div>
      <div className="card">
        <div className="thead" style={{ gridTemplateColumns: '80px 1fr 150px 1fr 150px', padding: '10px 20px' }}><span>Anno</span><span className="r">Acconti incassati</span><span>Spese effettive</span><span className="r">Conguaglio</span><span /></div>
        {righe.map(r => (
          <div key={r.anno} className="trow" style={{ gridTemplateColumns: '80px 1fr 150px 1fr 150px', padding: '8px 20px' }}>
            <span>{r.anno}</span>
            <span className="r">{fmtE2(r.acconti)}</span>
            <Num value={r.consuntivo} opzionale w={130} onChange={n => aggiorna(ctx, c.id, x => (n == null ? { ...x, conguagli: (x.conguagli || []).filter(k => k.anno !== r.anno) } : salvaConguaglio(x, r.anno, { consuntivo: n })), undefined, true)} />
            <span className="r" style={{ color: r.differenza == null ? undefined : r.differenza > 0 ? 'var(--danger)' : 'var(--success)' }}>
              {r.differenza == null ? '—' : r.differenza > 0 ? `l'inquilino deve ${fmtE2(r.differenza)}` : r.differenza < 0 ? `da rimborsare ${fmtE2(-r.differenza)}` : 'in pari'}
            </span>
            <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
              {r.differenza != null && (r.regolatoIl
                ? <button className="link muted" onClick={() => aggiorna(ctx, c.id, x => salvaConguaglio(x, r.anno, { regolatoIl: null }))}>regolato il {fmtD(r.regolatoIl)}</button>
                : r.differenza !== 0 && <button className="btn btn-secondary xs" onClick={() => aggiorna(ctx, c.id, x => salvaConguaglio(x, r.anno, { regolatoIl: ctx.today }), 'Conguaglio regolato')}>Segna regolato</button>)}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
