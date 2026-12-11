// Pannello laterale di dettaglio di un'attività dello scadenziario.
import { useEffect, useRef, useState } from 'react';
import { Repeat, Send, X } from 'lucide-react';
import type { Ctx } from '../App';
import type { Attivita, Categoria } from '../types';
import { uid } from '../logic';
import { PALETTE, PRIO, PRIO_KEYS, REM_KEYS, STATI, addDays, dataEstesa, relativa } from '../scad';
import { RICORRENZE, chiaveRicorrenza, daChiaveRicorrenza } from '../attivita';
import { etichettaCv, labelFase, nomiParti } from '../compravendite';
import { contesto, etichettaImmobile } from '../locazioni';
import { Cerca } from './Cerca';
import { Spunta, impostaStato } from './Scadenziario';

export function AttivitaPanel({ ctx, a, nuova, chiudi }: { ctx: Ctx; a: Attivita; nuova: boolean; chiudi: () => void }) {
  const { data, today } = ctx;
  const cfg = data.scad;
  const [nuovaSub, setNuovaSub] = useState('');
  const [nuovaEt, setNuovaEt] = useState('');
  const [commento, setCommento] = useState('');
  const [confermaElimina, setConfermaElimina] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timerRef.current), []);
  useEffect(() => {
    setNuovaSub('');
    setNuovaEt('');
    setCommento('');
    setConfermaElimina(false);
  }, [a.id]);

  const aggiorna = (fn: (x: Attivita) => Attivita, differito = false) =>
    ctx.mutate(d => ({ ...d, attivita: d.attivita.map(x => (x.id === a.id ? fn(x) : x)) }), { differito });
  const set = <K extends keyof Attivita>(campo: K, valore: Attivita[K], differito = false) => aggiorna(x => ({ ...x, [campo]: valore }), differito);

  const rel = relativa(a, today);
  const fatte = a.subs.filter(s => s.done).length;
  const categorie: Categoria[] = cfg.cats.some(c => c.id === a.cat) ? cfg.cats : [...cfg.cats, { id: a.cat, label: 'Senza lista', palette: 'pietra', sezioni: [], board: 'stato' }];
  const sezioni = cfg.cats.find(c => c.id === a.cat)?.sezioni || [];
  const aggiungiEtichetta = () => {
    const nome = nuovaEt.trim().replace(/^@/, '').replace(/\s+/g, '-');
    if (!nome)
      return;
    const esiste = cfg.etichette.find(e => e.nome.toLowerCase() === nome.toLowerCase());
    const e = esiste || { id: uid(), nome, palette: (['ardesia', 'terracotta', 'bosco', 'ocra', 'vigna', 'pietra'] as const)[cfg.etichette.length % 6] };
    ctx.mutate(d => ({
      ...d,
      scad: esiste ? d.scad : { ...d.scad, etichette: [...d.scad.etichette, e] },
      attivita: d.attivita.map(x => (x.id === a.id && !x.labels.includes(e.id) ? { ...x, labels: [...x.labels, e.id] } : x)),
    }));
    setNuovaEt('');
  };
  const aggiungiCommento = () => {
    const testo = commento.trim();
    if (!testo)
      return;
    aggiorna(x => ({ ...x, commenti: [...x.commenti, { id: uid(), testo, at: new Date().toISOString() }] }));
    setCommento('');
  };
  const pratiche = [...data.pratiche].sort((x, y) => (x.rif < y.rif ? 1 : -1));

  const elimina = () => {
    if (confermaElimina) {
      ctx.mutate(d => ({ ...d, attivita: d.attivita.filter(x => x.id !== a.id) }), { toast: 'Attività eliminata' });
      chiudi();
    } else {
      setConfermaElimina(true);
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setConfermaElimina(false), 4000);
    }
  };

  const collegamento = a.praticaId ? `pr:${a.praticaId}` : a.progettoId ? `pg:${a.progettoId}` : a.contrattoId ? `ct:${a.contrattoId}` : a.compravenditaId ? `cv:${a.compravenditaId}` : '';

  return (
    <aside className="att-panel" aria-label="Dettaglio attività">
      <div className="ap-head">
        <div className="seg-soft">
          {STATI.map(([k, label]) => (
            <button key={k} className={a.status === k ? 'on' : ''} onClick={() => impostaStato(ctx, a.id, k)}>{label}</button>
          ))}
        </div>
        <button className="icon-btn" onClick={chiudi} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
      </div>

      <div className="ap-sec" style={{ gap: 8, paddingBottom: 8, borderBottom: 0 }}>
        <textarea className="ap-title" rows={3} autoFocus={nuova} value={a.title} placeholder="Titolo dell'attività" onChange={e => set('title', e.target.value, true)} />
        <span style={{ fontSize: 13, color: rel.color, fontWeight: 500 }}>
          {a.date ? `${dataEstesa(a.date)}${a.time ? `, ore ${a.time}` : ''} · ${rel.label}` : 'Senza data'}
          {a.recur && <span style={{ marginLeft: 8, color: 'var(--ink-600)', display: 'inline-flex', alignItems: 'center', gap: 4 }}><Repeat size={12} strokeWidth={1.75} />{RICORRENZE.find(([k]) => k === chiaveRicorrenza(a.recur))?.[1]}</span>}
        </span>
      </div>

      <div className="ap-sec ap-grid">
        <label className="ap-field" style={{ gridColumn: '1 / -1' }}>
          Scadenza
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="input" style={{ flex: 1, minWidth: 0 }} type="date" value={a.date} onChange={e => set('date', e.target.value)} />
            <input className="input" style={{ width: 120 }} type="time" aria-label="Ora" value={a.time} disabled={!a.date} onChange={e => set('time', e.target.value)} />
          </div>
        </label>
        <label className="ap-field">
          Ripeti
          <select
            className="select"
            value={chiaveRicorrenza(a.recur)}
            onChange={e => aggiorna(x => ({ ...x, recur: daChiaveRicorrenza(e.target.value), date: x.date || today }))}
          >
            <option value="">Non si ripete</option>
            {RICORRENZE.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="ap-field">
          Promemoria
          <select className="select" value={a.reminder} onChange={e => set('reminder', e.target.value)}>
            {REM_KEYS.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="ap-field">
          Lista
          <select className="select" value={a.cat} onChange={e => aggiorna(x => ({ ...x, cat: e.target.value, sezioneId: '' }))}>
            {categorie.map(c => <option key={c.id} value={c.id}>{c.label || 'Senza nome'}</option>)}
          </select>
        </label>
        <label className="ap-field">
          Sezione
          <select className="select" value={sezioni.some(z => z.id === a.sezioneId) ? a.sezioneId : ''} disabled={!sezioni.length} onChange={e => set('sezioneId', e.target.value)}>
            <option value="">{sezioni.length ? 'Nessuna' : 'La lista non ha sezioni'}</option>
            {sezioni.map(z => <option key={z.id} value={z.id}>{z.nome || 'Senza nome'}</option>)}
          </select>
        </label>
        <div className="ap-field" style={{ gridColumn: '1 / -1' }}>
          Priorità
          <div style={{ display: 'flex', gap: 4 }}>
            {PRIO_KEYS.map(p => (
              <button key={p} className={`prio-btn${a.prio === p ? ' on' : ''}`} onClick={() => set('prio', p)}>
                <i style={{ background: PRIO[p].color }} />{PRIO[p].label}
              </button>
            ))}
          </div>
        </div>

        <div className="ap-field" style={{ gridColumn: '1 / -1' }}>
          Etichette
          <input
            className="input"
            value={nuovaEt}
            onChange={e => setNuovaEt(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && aggiungiEtichetta()}
            placeholder="Scrivi un'etichetta e premi Invio"
            list="etichette-attivita"
          />
          <datalist id="etichette-attivita">{cfg.etichette.map(e => <option key={e.id} value={e.nome} />)}</datalist>
        </div>
        {cfg.etichette.length > 0 && (
          <div style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: -4 }}>
            {cfg.etichette.map(e => {
              const on = a.labels.includes(e.id);
              const p = PALETTE[e.palette];
              return (
                <button
                  key={e.id}
                  className="pill"
                  style={{ cursor: 'pointer', border: `1px solid ${on ? p.dot : 'rgba(26,23,20,0.12)'}`, background: on ? p.bg : 'transparent', color: on ? p.color : 'var(--ink-500)' }}
                  onClick={() => set('labels', on ? a.labels.filter(x => x !== e.id) : [...a.labels, e.id])}
                >@{e.nome}</button>
              );
            })}
          </div>
        )}
        <div className="ap-field" style={{ gridColumn: '1 / -1' }}>
          Collegata a
          <Cerca
            ariaLabel="Collegata a"
            vuoto="Nessun collegamento"
            value={collegamento}
            options={[
              ...data.cv.map(c => ({
                value: `cv:${c.id}`,
                label: `${c.rif} — ${etichettaCv(c)}`,
                sub: `${nomiParti(c, 'venditore')} · ${c.stato === 'attiva' ? labelFase(data.cvCfg, c.fase) : c.stato}`,
                gruppo: 'Compravendite',
              })),
              ...pratiche.map(p => ({
                value: `pr:${p.id}`,
                label: `Rif. ${p.rif} — ${p.immobile}`,
                sub: `${p.tipo} · ${p.parti.map(pt => pt.nome).filter(Boolean).join(', ')}`,
                gruppo: 'Pratiche',
              })),
              ...data.progetti.map(p => ({
                value: `pg:${p.id}`,
                label: `${p.comune || 'Senza nome'}${p.ref && p.ref !== 'Rif. ' ? ` — ${p.ref}` : ''}`,
                sub: p.tipo,
                gruppo: 'Progetti',
              })),
              ...data.loc.contratti.map(c => {
                const { imm, inqNomi } = contesto(data.loc, c);
                return {
                  value: `ct:${c.id}`,
                  label: `${c.rif} — ${etichettaImmobile(imm)}`,
                  sub: `${inqNomi} · ${c.tipo}${c.stato === 'cessato' ? ' · cessato' : ''}`,
                  gruppo: 'Contratti di locazione',
                };
              }),
            ]}
            onChange={(v: string) => ctx.mutate(d => ({
              ...d,
              attivita: d.attivita.map(x => (x.id === a.id
                ? {
                    ...x,
                    praticaId: v.startsWith('pr:') ? v.slice(3) : '',
                    progettoId: v.startsWith('pg:') ? v.slice(3) : '',
                    contrattoId: v.startsWith('ct:') ? v.slice(3) : '',
                    compravenditaId: v.startsWith('cv:') ? v.slice(3) : '',
                  }
                : x)),
            }))}
          />
        </div>
        {a.praticaId && data.pratiche.some(p => p.id === a.praticaId) && (
          <button className="link" style={{ gridColumn: '1 / -1', justifySelf: 'start', marginTop: -6 }} onClick={() => { ctx.openPratica(a.praticaId); }}>Apri la pratica</button>
        )}
        {a.contrattoId && data.loc.contratti.some(c => c.id === a.contrattoId) && (
          <button className="link" style={{ gridColumn: '1 / -1', justifySelf: 'start', marginTop: -6 }} onClick={() => ctx.loc.apri('contratto', a.contrattoId)}>Apri il contratto</button>
        )}
        {a.progettoId && data.progetti.some(p => p.id === a.progettoId) && (
          <button className="link" style={{ gridColumn: '1 / -1', justifySelf: 'start', marginTop: -6 }} onClick={() => ctx.progetti.apri(a.progettoId)}>Apri il progetto</button>
        )}
      </div>

      <div className="ap-sec" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span className="ap-label">Sotto-attività</span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--ink-400)' }}>{a.subs.length ? `${fatte}/${a.subs.length}` : ''}</span>
        </div>
        {a.subs.length > 0 && <div className="prog"><div style={{ width: `${(fatte / a.subs.length) * 100}%` }} /></div>}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {a.subs.map(s => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0' }}>
              <Spunta size={18} done={s.done} onClick={() => aggiorna(x => ({ ...x, subs: x.subs.map(y => (y.id === s.id ? { ...y, done: !y.done } : y)) }))} />
              <span style={{ flex: 1, fontSize: 14, color: s.done ? 'var(--ink-400)' : 'var(--ink-800)', textDecoration: s.done ? 'line-through' : undefined }}>{s.text}</span>
              <button className="icon-btn sub-x" aria-label="Rimuovi" onClick={() => aggiorna(x => ({ ...x, subs: x.subs.filter(y => y.id !== s.id) }))}>
                <X size={14} strokeWidth={1.5} />
              </button>
            </div>
          ))}
        </div>
        <input
          className="input"
          value={nuovaSub}
          onChange={e => setNuovaSub(e.target.value)}
          onKeyDown={e => {
            if (e.key !== 'Enter' || !nuovaSub.trim()) return;
            const text = nuovaSub.trim();
            aggiorna(x => ({ ...x, subs: [...x.subs, { id: uid(), text, done: false }] }));
            setNuovaSub('');
          }}
          placeholder="Aggiungi sotto-attività e premi Invio"
        />
      </div>

      <div className="ap-sec" style={{ gap: 8 }}>
        <span className="ap-label">Note</span>
        <textarea className="input ap-notes" rows={4} value={a.notes} placeholder="Aggiungi una nota" onChange={e => set('notes', e.target.value, true)} />
      </div>

      <div className="ap-sec" style={{ gap: 8 }}>
        <span className="ap-label">Commenti</span>
        {a.commenti.map(c => (
          <div key={c.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13.5 }}>
            <div className="stack" style={{ gap: 2, flex: 1 }}>
              <span style={{ whiteSpace: 'pre-wrap', color: 'var(--ink-800)' }}>{c.testo}</span>
              {c.at && <span className="small muted">{new Date(c.at).toLocaleString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>}
            </div>
            <button className="icon-btn sub-x" aria-label="Elimina commento" onClick={() => aggiorna(x => ({ ...x, commenti: x.commenti.filter(y => y.id !== c.id) }))}><X size={14} strokeWidth={1.5} /></button>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 6 }}>
          <input className="input" style={{ flex: 1 }} value={commento} onChange={e => setCommento(e.target.value)} onKeyDown={e => e.key === 'Enter' && aggiungiCommento()} placeholder="Scrivi un commento e premi Invio" />
          <button className="icon-btn" aria-label="Aggiungi commento" disabled={!commento.trim()} onClick={aggiungiCommento}><Send size={16} strokeWidth={1.5} /></button>
        </div>
      </div>

      <div className="ap-sec" style={{ gap: 10, borderBottom: 0 }}>
        <span className="ap-label">Posticipa</span>
        <div style={{ display: 'flex', gap: 8 }}>
          {([[1, '+1 giorno'], [7, '+1 settimana'], [30, '+1 mese']] as const).map(([n, label]) => (
            <button key={n} className="btn btn-secondary md" style={{ flex: 1, borderColor: 'rgba(26,23,20,0.14)' }} onClick={() => set('date', addDays(a.date || today, n))}>{label}</button>
          ))}
        </div>
      </div>

      <div className="ap-foot">
        <button className={`link${confermaElimina ? ' conferma' : ''}`} style={{ color: 'var(--danger)' }} onClick={elimina}>
          {confermaElimina ? 'Conferma eliminazione' : 'Elimina attività'}
        </button>
        <button className="btn btn-primary" style={{ height: 40, padding: '0 22px' }} onClick={chiudi}>Fatto</button>
      </div>
    </aside>
  );
}
