// Locazioni · Incassi canoni: rate del mese, morosità e solleciti, versamenti ai proprietari.
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Printer, Send, X } from 'lucide-react';
import type { Ctx } from '../App';
import { fmtD, fmtE2, numIt } from '../logic';
import { contesto, etichettaImmobile } from '../locazioni';
import {
  annullaIncasso, daVersare, gestito, meseDi, meseSucc, morosita, nomeMeseBreve, registraIncasso, registraSollecito, riepilogoMese, segnaVersati,
  STATO_RATA, testoSollecito, type Rata,
} from '../incassi';
import { usePersistente } from '../ordinamento';
import type { Contratto } from '../types';
import { Num } from './ProgettoEditor';

type Tab = 'mese' | 'morosita' | 'versare';

/** Modifica un contratto dell'archivio. */
const aggiornaContratto = (ctx: Ctx, id: string, fn: (c: Contratto) => Contratto, toast?: string) =>
  ctx.mutate(d => ({ ...d, loc: { ...d.loc, contratti: d.loc.contratti.map(c => (c.id === id ? fn(c) : c)) } }), { toast });

/** Riga di registrazione di un pagamento (sotto la rata). */
export function RegistraPagamento({ ctx, c, r, chiudi }: { ctx: Ctx; c: Contratto; r: Rata; chiudi: () => void }) {
  const [importo, setImporto] = useState<number | null>(r.residuo || r.dovuto);
  const [data, setData] = useState(ctx.today);
  const [modalita, setModalita] = useState(ctx.data.config.modalita[0] || '');
  return (
    <div className="lc-addebito" onClick={e => e.stopPropagation()}>
      <span className="note">Pagamento {nomeMeseBreve(r.mese)}:</span>
      <Num value={importo} w={110} onChange={setImporto} />
      <input className="input h36" type="date" value={data} onChange={e => setData(e.target.value)} style={{ width: 150 }} aria-label="Data del pagamento" />
      <select className="select h36" value={modalita} onChange={e => setModalita(e.target.value)} aria-label="Modalità di pagamento">
        {ctx.data.config.modalita.map(m => <option key={m}>{m}</option>)}
      </select>
      <button className="btn btn-primary xs" disabled={!importo || !/^\d{4}-\d{2}-\d{2}$/.test(data)} onClick={() => {
        aggiornaContratto(ctx, c.id, x => registraIncasso(x, { mese: r.mese, importo: importo || 0, data, modalita }), 'Pagamento registrato');
        chiudi();
      }}>Registra</button>
      <button className="link muted" onClick={chiudi}>Annulla</button>
    </div>
  );
}

export function LocIncassi({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const loc = data.loc;
  const [{ tab }, setTab] = usePersistente<{ tab: Tab }>('tab-incassi', { tab: 'mese' });
  const [mese, setMese] = useState(meseDi(today));
  const [aperto, setAperto] = useState<string | null>(null);
  const [scelti, setScelti] = useState<string[]>([]);
  const seguiti = loc.contratti.filter(gestito);
  const mor = morosita(loc, today);
  const versare = daVersare(loc, today);
  const rm = riepilogoMese(loc, mese, today);
  const griglia = { gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr) 110px 110px 110px 120px 150px' };

  const intestazione = (
    <header className="page-head">
      <div className="page-title">
        <span className="eyebrow">Locazioni · gestione</span>
        <h1 className="h1">Incassi canoni</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>
          {seguiti.length === 1 ? '1 contratto seguito' : `${seguiti.length} contratti seguiti`} · la gestione degli incassi si attiva dalla modifica del contratto
        </span>
      </div>
    </header>
  );
  if (!seguiti.length) {
    return (
      <div className="view g24">
        {intestazione}
        <div className="card empty">Nessun contratto con la gestione degli incassi. Si attiva da Modifica contratto › Gestione incassi, indicando chi incassa il canone, il compenso dell'agenzia e l'eventuale acconto spese.</div>
      </div>
    );
  }

  const stampaMorosita = () => ctx.stampaElenco({
    titolo: 'Canoni non pagati', intestazione: [`Situazione al ${fmtD(today)}`],
    cols: ['Contratto', 'Inquilino', 'Immobile', 'Mesi', 'Ritardo', 'Ultimo sollecito', 'Totale'], numeriche: [4, 6],
    righe: mor.map(m => {
      const cx = contesto(loc, m.c);
      return [m.c.rif, cx.inqNomi, etichettaImmobile(cx.imm), m.rate.map(r => nomeMeseBreve(r.mese)).join(', '), `${m.giorni} gg`, m.ultimoSollecito ? fmtD(m.ultimoSollecito) : '—', fmtE2(m.totale)];
    }),
    totali: ['Totale', '', '', '', '', '', fmtE2(mor.reduce((t, m) => t + m.totale, 0))],
  });

  return (
    <div className="view g24">
      {intestazione}
      <div className="pg-tabs" style={{ marginTop: -8 }}>
        {([['mese', 'Rate del mese'], ['morosita', `Morosità${mor.length ? ` (${mor.length})` : ''}`], ['versare', `Da versare ai proprietari${versare.length ? ` (${versare.length})` : ''}`]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab({ tab: k })}>{l}</button>
        ))}
      </div>

      {tab === 'mese' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button className="icon-btn" aria-label="Mese precedente" onClick={() => setMese(meseSucc(mese, -1))}><ChevronLeft size={18} strokeWidth={1.5} /></button>
            <span className="h2" style={{ minWidth: 190, textAlign: 'center', textTransform: 'capitalize' }}>{new Date(`${mese}-01T00:00:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}</span>
            <button className="icon-btn" aria-label="Mese successivo" onClick={() => setMese(meseSucc(mese))}><ChevronRight size={18} strokeWidth={1.5} /></button>
            {mese !== meseDi(today) && <button className="link" onClick={() => setMese(meseDi(today))}>Mese corrente</button>}
          </div>
          <div className="stats">
            <button><span className="stat-v">{fmtE2(rm.dovuto)}</span><span className="stat-l">Da incassare nel mese</span></button>
            <button><span className="stat-v" style={{ color: 'var(--success)' }}>{fmtE2(rm.incassato)}</span><span className="stat-l">Incassato</span></button>
            <button><span className="stat-v" style={{ color: rm.residuo ? 'var(--danger)' : undefined }}>{fmtE2(rm.residuo)}</span><span className="stat-l">Restano da incassare</span></button>
          </div>
          <div className="card scroll-x">
            <div style={{ minWidth: 980 }}>
              <div className="thead" style={griglia}>
                <span>Contratto</span><span>Inquilino</span><span className="r">Canone</span><span className="r">Spese</span><span className="r">Pagato</span><span>Stato</span><span />
              </div>
              {rm.rate.map(({ c, r }) => {
                const cx = contesto(loc, c);
                const st = STATO_RATA[r.stato];
                return (
                  <div key={c.id}>
                    <div className="trow click" style={griglia} onClick={() => ctx.loc.apri('contratto', c.id)}>
                      <div className="stack">
                        <span className="ellipsis" style={{ fontWeight: 500 }}>{etichettaImmobile(cx.imm)}</span>
                        <span className="small muted">{c.rif} · scade il {fmtD(r.scadenza)}{c.gestione!.incassa === 'proprietario' ? ' · incassa il proprietario' : ''}</span>
                      </div>
                      <span className="ellipsis">{cx.inqNomi}</span>
                      <span className="r">{fmtE2(r.canone)}</span>
                      <span className="r">{r.spese ? fmtE2(r.spese) : '—'}</span>
                      <span className="r">{r.pagato ? fmtE2(r.pagato) : '—'}</span>
                      <span><span className="pill" style={{ color: st.color, background: st.bg }}>{st.label}</span></span>
                      <span style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        {r.residuo > 0 && <button className="btn btn-secondary xs" onClick={e => { e.stopPropagation(); setAperto(aperto === c.id ? null : c.id); }}>Registra pagamento</button>}
                      </span>
                    </div>
                    {aperto === c.id && <RegistraPagamento ctx={ctx} c={c} r={r} chiudi={() => setAperto(null)} />}
                    {r.incassi.length > 0 && (
                      <div className="inc-pagamenti">
                        {r.incassi.map(i => (
                          <span key={i.id}>
                            {fmtD(i.data)} · {fmtE2(i.importo)}{i.modalita ? ` · ${i.modalita}` : ''}{i.versatoIl ? ` · versato il ${fmtD(i.versatoIl)}` : ''}
                            <button className="icon-btn" title="Annulla il pagamento" aria-label="Annulla il pagamento" onClick={() => ctx.openModal({
                              kind: 'conferma', f: { titolo: 'Annullare il pagamento?', ok: 'Annulla pagamento', testo: `Il pagamento di ${fmtE2(i.importo)} del ${fmtD(i.data)} verrà tolto.` },
                              azione: () => aggiornaContratto(ctx, c.id, x => annullaIncasso(x, i.id, today), 'Pagamento annullato'),
                            })}><X size={13} strokeWidth={1.5} /></button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {!rm.rate.length && <div className="empty">Nessuna rata in questo mese.</div>}
            </div>
          </div>
        </>
      )}

      {tab === 'morosita' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="note">Rate scadute e non saldate. "Copia sollecito" copia il testo della lettera e registra il sollecito.</span>
            {mor.length > 0 && <button className="btn btn-secondary sm" onClick={stampaMorosita}><Printer size={15} strokeWidth={1.5} />Stampa</button>}
          </div>
          <div className="card">
            {mor.map(m => {
              const cx = contesto(loc, m.c);
              const mesi = m.rate.map(r => r.mese);
              return (
                <div key={m.c.id} className="pref-row" style={{ padding: '12px 20px', alignItems: 'center' }}>
                  <div className="stack" style={{ minWidth: 0, flex: 1 }}>
                    <button className="link" style={{ fontWeight: 500, alignSelf: 'flex-start' }} onClick={() => ctx.loc.apri('contratto', m.c.id)}>{cx.inqNomi} · {etichettaImmobile(cx.imm)}</button>
                    <span className="small muted">
                      {m.rate.map(r => `${nomeMeseBreve(r.mese)} ${fmtE2(r.residuo)}`).join(' · ')} · ritardo {m.giorni} gg
                      {m.ultimoSollecito ? ` · ultimo sollecito il ${fmtD(m.ultimoSollecito)}` : ' · mai sollecitato'}
                    </span>
                  </div>
                  <span className="amount" style={{ color: 'var(--danger)' }}>{fmtE2(m.totale)}</span>
                  <button className="btn btn-secondary xs" onClick={async () => {
                    await navigator.clipboard?.writeText(testoSollecito(loc, m, today));
                    aggiornaContratto(ctx, m.c.id, x => registraSollecito(x, mesi, today), 'Testo del sollecito copiato e sollecito registrato');
                  }}><Copy size={13} strokeWidth={1.5} />Copia sollecito</button>
                  <button className="btn btn-secondary xs" title="Registra un sollecito fatto a voce o per email" onClick={() => aggiornaContratto(ctx, m.c.id, x => registraSollecito(x, mesi, today), 'Sollecito registrato')}>
                    <Send size={13} strokeWidth={1.5} />Registra sollecito
                  </button>
                </div>
              );
            })}
            {!mor.length && <div className="empty">Nessun canone in ritardo.</div>}
          </div>
        </>
      )}

      {tab === 'versare' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <span className="note">Canoni incassati dall'agenzia e non ancora girati ai proprietari, al netto del compenso.</span>
            {scelti.length > 0 && (
              <button className="btn btn-primary sm" onClick={() => {
                const perContratto = new Map<string, string[]>();
                versare.filter(v => scelti.includes(v.i.id)).forEach(v => perContratto.set(v.c.id, [...(perContratto.get(v.c.id) || []), v.i.id]));
                ctx.mutate(d => ({ ...d, loc: { ...d.loc, contratti: d.loc.contratti.map(c => (perContratto.has(c.id) ? segnaVersati(c, perContratto.get(c.id)!, today) : c)) } }),
                  { toast: scelti.length === 1 ? 'Versamento registrato' : `${scelti.length} versamenti registrati` });
                setScelti([]);
              }}>Segna versati oggi ({scelti.length})</button>
            )}
          </div>
          <div className="card">
            {versare.map(v => {
              const cx = contesto(loc, v.c);
              return (
                <label key={v.i.id} className="pref-row" style={{ padding: '10px 20px', cursor: 'pointer' }}>
                  <span style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 0 }}>
                    <input type="checkbox" checked={scelti.includes(v.i.id)} onChange={e => setScelti(e.target.checked ? [...scelti, v.i.id] : scelti.filter(x => x !== v.i.id))} />
                    <span className="stack" style={{ minWidth: 0 }}>
                      <span className="ellipsis" style={{ fontWeight: 500 }}>{v.proprietari.map(p => p.s.nome).join(', ') || '—'}</span>
                      <span className="small muted ellipsis">{etichettaImmobile(cx.imm)} · {nomeMeseBreve(v.i.mese)} · incassato il {fmtD(v.i.data)}</span>
                    </span>
                  </span>
                  <span className="small muted" style={{ textAlign: 'right' }}>incassato {fmtE2(v.i.importo)} · compenso {fmtE2(v.compenso)}<br /><b style={{ color: 'var(--ink-800)' }}>da versare {fmtE2(v.netto)}</b></span>
                </label>
              );
            })}
            {!versare.length && <div className="empty">Nessun importo da versare ai proprietari.</div>}
          </div>
          {versare.length > 0 && <span className="note">Totale da versare: {fmtE2(versare.reduce((t, v) => t + v.netto, 0))} su {numIt(versare.length)} incassi.</span>}
        </>
      )}
    </div>
  );
}
