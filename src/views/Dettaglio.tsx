// Pagamenti › scheda di una pratica: riepilogo, parti con le loro voci e attività collegate.
import { ArrowLeft, Plus } from 'lucide-react';
import type { Ctx } from '../App';
import { ROLES, agenteVoce, annullaVoce, avvisoProvvigione, diffProvvigione, fmtD, fmtE, fmtPerc, isProv, numInput, pill, rimborsoProposto, rimborsoVoce, statoParte, statoVoce, updVoce } from '../logic';
import type { Pratica, Voce } from '../types';
import { AttivitaPratica } from './AttivitaPratica';

const GRIGLIA_FATTURE = { gridTemplateColumns: 'minmax(0,1.3fr) 100px 100px 100px minmax(0,1.1fr) 100px 120px 200px', gap: 14 };
const GRIGLIA = { gridTemplateColumns: 'minmax(0,1.5fr) 110px 100px 100px 100px 110px 200px', gap: 14 };

export function Dettaglio({ ctx, p, back }: { ctx: Ctx; p: Pratica; back: () => void }) {
  const { data, today } = ctx;
  const usaFatture = data.preferenze.usaFatture;
  const griglia = usaFatture ? GRIGLIA_FATTURE : GRIGLIA;
  const voci = p.parti.flatMap(pt => pt.rate);
  const tot = (xs: Voce[]) => xs.reduce((t, r) => t + r.importo, 0);
  /** Annulla l'incasso (o la fattura) di una voce. */
  const annulla = (pi: number, r: Voce) => {
    const msg = r.incasso ? (usaFatture ? 'Incasso annullato' : 'Pagamento annullato') : 'Fattura annullata';
    ctx.commit({ ...data, pratiche: updVoce(data.pratiche, p.id, pi, r.id, annullaVoce) }, msg);
  };
  return (
    <div className="view g28">
      <button className="link" style={{ alignSelf: 'flex-start' }} onClick={back}>
        <ArrowLeft size={16} strokeWidth={1.5} />Pratiche
      </button>
      <header style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="mono">Rif. {p.rif}</span>
        <h1 className="h1">{p.immobile}</h1>
        <span style={{ fontSize: 14, color: 'var(--ink-600)' }}>{p.tipo} · {p.agente} · aperta il {fmtD(p.aperta)}</span>
      </header>
      <div className="card summary">
        <div>
          <span className="lbl">Provvigione totale</span>
          <span className="val">{fmtE(p.parti.reduce((t, pt) => t + pt.prov, 0))}</span>
        </div>
        <div>
          <span className="lbl">Altre voci</span>
          <span className="val">{fmtE(tot(voci.filter(r => !isProv(r.voce))))}</span>
        </div>
        {usaFatture ? (
          <>
            <div>
              <span className="lbl">Da fatturare</span>
              <span className="val" style={{ color: 'var(--terracotta-600)' }}>{fmtE(tot(voci.filter(r => !r.fattura)))}</span>
            </div>
            <div>
              <span className="lbl">Fatturato</span>
              <span className="val">{fmtE(tot(voci.filter(r => r.fattura)))}</span>
            </div>
          </>
        ) : (
          <div>
            <span className="lbl">Da incassare</span>
            <span className="val" style={{ color: 'var(--terracotta-600)' }}>{fmtE(tot(voci.filter(r => !r.incasso)))}</span>
          </div>
        )}
        <div>
          <span className="lbl">Incassato</span>
          <span className="val" style={{ color: 'var(--success)' }}>{fmtE(tot(voci.filter(r => r.incasso)))}</span>
        </div>
        <div>
          <span className="lbl">Rimborsi spese</span>
          <span className="val">{fmtE(voci.reduce((t, r) => t + rimborsoVoce(r), 0))}</span>
        </div>
      </div>
      {p.parti.map((pt, pi) => {
        const st = pill(statoParte(pt, today, usaFatture), usaFatture);
        const altre = tot(pt.rate.filter(r => !isProv(r.voce)));
        const avviso = avvisoProvvigione(pt);
        const diff = diffProvvigione(pt);
        return (
          <section key={pi} className="card">
            <div className="parte-head">
              <div className="stack">
                <span className="parte-ruolo">{pt.ruolo}</span>
                <span className="parte-nome">{pt.nome}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                  <span style={{ fontSize: 14, color: 'var(--ink-600)', display: 'flex', alignItems: 'baseline', gap: 10 }}>
                    Provvigione {fmtE(pt.prov)}{fmtPerc(pt.perc)}
                    <button
                      className="link xs"
                      onClick={() => ctx.openModal({
                        kind: 'modificaParte',
                        pid: p.id,
                        pi,
                        f: { nome: pt.nome, prov: numInput(pt.prov), perc: pt.perc == null ? '' : numInput(pt.perc) },
                      })}
                    >
                      Modifica
                    </button>
                  </span>
                  {altre > 0 && <span className="note">Altre voci {fmtE(altre)}</span>}
                </div>
                <span className="pill lg" style={{ background: st.bg, color: st.fg }}>{st.label}</span>
              </div>
            </div>
            <div className="scroll-x">
              <div style={{ minWidth: usaFatture ? 1000 : 900 }}>
                <div className="thead plain" style={griglia}>
                  <span>Voce</span>
                  <span>Agente</span>
                  <span>Scadenza</span>
                  <span className="r">Importo</span>
                  {usaFatture ? <><span>Fattura</span><span>Incasso</span></> : <span>Pagata il</span>}
                  <span>Stato</span>
                  <span />
                </div>
                {pt.rate.map(r => {
                  const stato = statoVoce(r, today, usaFatture);
                  const sp = pill(stato, usaFatture);
                  const aperta = stato === 'dafatturare' || stato === 'ritardo';
                  return (
                    <div key={r.id} className="trow" style={griglia}>
                      <div className="stack">
                        <span>{r.voce}</span>
                        <span className="small muted">{r.descr}</span>
                      </div>
                      <span className="ellipsis" style={{ fontSize: 13, color: 'var(--ink-600)' }}>{agenteVoce(p, r)}</span>
                      <span style={{ color: 'var(--ink-600)' }}>{fmtD(r.scadenza)}</span>
                      <div className="stack" style={{ alignItems: 'flex-end' }}>
                        <span className="amount">{fmtE(r.importo)}</span>
                        {rimborsoVoce(r) > 0 && <span className="small muted" style={{ whiteSpace: 'nowrap' }}>{rimborsoVoce(r) === r.importo ? 'rimborso' : `rimb. ${fmtE(rimborsoVoce(r))}`}</span>}
                      </div>
                      {usaFatture && <span style={{ fontSize: 13, color: 'var(--ink-600)' }}>{r.fattura ? `n. ${r.fattura.n} del ${fmtD(r.fattura.data)}` : '—'}</span>}
                      <div className="stack" style={{ fontSize: 13, color: 'var(--ink-600)' }}>
                        <span>{r.incasso ? fmtD(r.incasso) : '—'}</span>
                        {r.incasso && r.modalita && <span className="small muted ellipsis">{r.modalita}</span>}
                      </div>
                      <span><span className="pill" style={{ background: sp.bg, color: sp.fg }}>{sp.label}</span></span>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 10 }}>
                        {!aperta && <button className="link muted xs" onClick={() => annulla(pi, r)}>Annulla</button>}
                        <button
                          className="link xs"
                          onClick={() => ctx.openModal({
                            kind: 'modificaVoce',
                            pid: p.id,
                            pi,
                            rid: r.id,
                            f: {
                              voce: r.voce,
                              descr: r.descr,
                              importo: numInput(r.importo),
                              scadenza: r.scadenza,
                              agente: agenteVoce(p, r),
                              rimborso: numInput(rimborsoVoce(r)),
                              rimbAuto: rimborsoVoce(r) === rimborsoProposto(r.voce, r.importo) ? '1' : '',
                              n: r.fattura?.n ?? '',
                              data: r.fattura?.data ?? '',
                              incasso: r.incasso ?? '',
                              modalita: r.modalita ?? '',
                            },
                          })}
                        >
                          Modifica
                        </button>
                        {aperta && usaFatture && <button className="btn btn-primary xs" onClick={() => ctx.openModal({ kind: 'fattura', pid: p.id, pi, rid: r.id })}>Fattura</button>}
                        {aperta && !usaFatture && <button className="btn btn-primary xs" onClick={() => ctx.openModal({ kind: 'incasso', pid: p.id, pi, rid: r.id })}>Segna pagata</button>}
                        {stato === 'fatturata' && <button className="btn btn-secondary xs" onClick={() => ctx.openModal({ kind: 'incasso', pid: p.id, pi, rid: r.id })}>Incassata</button>}
                      </div>
                    </div>
                  );
                })}
                {pt.rate.length === 0 && <div className="empty" style={{ borderTop: '1px solid rgba(26,23,20,0.06)' }}>Nessuna voce registrata per questa parte.</div>}
              </div>
            </div>
            <div className="card-foot">
              <button
                className="link"
                onClick={() => ctx.openModal({
                  kind: 'rata',
                  pid: p.id,
                  pi,
                  f: { voce: data.config.voci[p.tipo][0], descr: '', importo: diff > 0 ? numInput(diff) : '', scadenza: today, agente: p.agente, rimbAuto: '1' },
                })}
              >
                <Plus size={16} strokeWidth={1.5} />Aggiungi voce
              </button>
              {avviso && <span className="warn">{avviso}</span>}
            </div>
          </section>
        );
      })}
      {ROLES[p.tipo].filter(ruolo => !p.parti.some(pt => pt.ruolo === ruolo)).map(ruolo => (
        <button
          key={ruolo}
          className="link"
          style={{ alignSelf: 'flex-start', marginTop: -12 }}
          onClick={() => ctx.openModal({ kind: 'aggiungiParte', pid: p.id, f: { ruolo, nome: '', prov: '', scadenza: today } })}
        >
          <Plus size={16} strokeWidth={1.5} />Aggiungi {ruolo.toLowerCase()}
        </button>
      ))}
      <AttivitaPratica ctx={ctx} p={p} />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button className="link muted" onClick={() => ctx.openModal({ kind: 'eliminaPratica', pid: p.id })}>Elimina pratica</button>
      </div>
    </div>
  );
}
