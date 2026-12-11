// Attività dello scadenziario collegate a una pratica, a un progetto, a un contratto o a una compravendita.
import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import type { Ctx } from '../App';
import { addDays, conStato, dataLunga, nuovaAttivita, ordina, relativa, sottoLabel } from '../scad';
import type { Attivita, Pratica } from '../types';
import { Priorita, Spunta, alternaCompletata } from './Scadenziario';

/** Attività collegate alla pratica (scheda Dettaglio). */
export function AttivitaPratica({ ctx, p }: { ctx: Ctx; p: Pratica }) {
  return <AttivitaCollegate ctx={ctx} filtro={a => a.praticaId === p.id} extra={{ praticaId: p.id }} cosa="alla pratica" />;
}

export function AttivitaCollegate({ ctx, filtro, extra, titolo = 'Attività', cosa = 'al progetto' }: {
  ctx: Ctx;
  /** Quali attività mostrare. */
  filtro: (a: Attivita) => boolean;
  /** Collegamento delle nuove attività (es. { praticaId }). */
  extra: Partial<Attivita>;
  titolo?: string;
  /** Complemento del segnaposto: "Aggiungi un'attività {cosa}…". */
  cosa?: string;
}) {
  const { data, today } = ctx;
  const cfg = data.scad;
  const [nuova, setNuova] = useState('');
  const collegate = data.attivita.filter(filtro);
  const daFare = collegate.filter(a => a.status !== 'done').sort(ordina);
  const fatte = collegate.filter(a => a.status === 'done').sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
  const conclusa = collegate.length > 0 && !daFare.length;
  const aggiorna = (id: string, fn: (a: Attivita) => Attivita, differito = false) => ctx.mutate(d => ({
    ...d,
    attivita: d.attivita.map(a => (a.id === id ? fn(a) : a)),
  }), { differito });
  const aggiungi = () => {
    const title = nuova.trim();
    if (!title)
      return;
    const a = nuovaAttivita(cfg, today, { title, date: addDays(today, cfg.pratDays), cat: cfg.pratCat, ...extra });
    ctx.mutate(d => ({ ...d, attivita: [...d.attivita, a] }), { toast: 'Attività aggiunta' });
    setNuova('');
  };
  return (
    <section className="card">
      <div className="parte-head">
        <div className="stack" style={{ gap: 6, flex: 1, minWidth: 240 }}>
          <span className="parte-ruolo">Scadenziario</span>
          <span className="parte-nome">{titolo}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="stack" style={{ gap: 6, alignItems: 'flex-end', width: 220 }}>
            <span style={{ fontSize: 13, color: 'var(--ink-600)' }}>{collegate.length ? `${fatte.length} di ${collegate.length} attività completate` : 'Nessuna attività collegata.'}</span>
            {collegate.length > 0 && (
              <div className="prog" style={{ height: 4, width: '100%' }}>
                <div style={{ width: `${(fatte.length / collegate.length) * 100}%` }} />
              </div>
            )}
          </div>
          <span
            className="pill lg"
            style={conclusa
              ? { background: 'var(--success-bg)', color: 'var(--success)' }
              : collegate.length
                ? { background: 'var(--terracotta-50)', color: 'var(--terracotta-600)' }
                : { background: 'var(--paper-100)', color: 'var(--ink-500)' }}
          >
            {conclusa ? 'Conclusa' : collegate.length ? 'In corso' : 'Vuota'}
          </span>
        </div>
      </div>
      <div style={{ padding: '16px 20px 4px', display: 'flex', flexDirection: 'column' }}>
        <div className="grp-head" style={{ paddingBottom: 6 }}>
          <h3>Da completare</h3>
          <span className="mono">{daFare.length}</span>
        </div>
        {daFare.map(a => {
          const rel = relativa(a, today);
          return (
            <div key={a.id} className="ap-row">
              <Spunta done={false} onClick={() => alternaCompletata(ctx, a.id)} />
              <div className="stack" style={{ gap: 2, flex: 1 }}>
                <input className="inline-input" value={a.title} placeholder="Attività senza titolo" onChange={e => aggiorna(a.id, x => ({ ...x, title: e.target.value }), true)} />
                <div className="att-meta">
                  <span style={{ color: rel.color, fontWeight: 500 }}>{rel.label}</span>
                  <Priorita a={a} prefisso="Priorità " />
                  {sottoLabel(a) && <span>Sotto-attività {sottoLabel(a)}</span>}
                </div>
              </div>
              <input
                className="input"
                type="date"
                aria-label="Scadenza"
                style={{ width: 142, height: 34, fontSize: 13 }}
                value={a.date}
                onChange={e => e.target.value && aggiorna(a.id, x => ({ ...x, date: e.target.value }))}
              />
              <button className="btn btn-secondary md" style={{ height: 34, borderColor: 'rgba(26,23,20,0.14)' }} onClick={() => ctx.apriAttivita(a.id)}>Modifica</button>
            </div>
          );
        })}
        {!daFare.length && <span className="vuoto-corsivo" style={{ padding: '14px 0' }}>Nessuna attività da completare.</span>}
        <input
          className="input dashed"
          value={nuova}
          onChange={e => setNuova(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && aggiungi()}
          placeholder={`Aggiungi un'attività ${cosa} e premi Invio (scadenza tra ${cfg.pratDays} giorni)`}
        />
      </div>
      {fatte.length > 0 && (
        <div style={{ padding: '12px 20px 8px', display: 'flex', flexDirection: 'column' }}>
          <div className="grp-head" style={{ paddingBottom: 6 }}>
            <h3>Completate</h3>
            <span className="mono">{fatte.length}</span>
          </div>
          {fatte.map(a => (
            <div key={a.id} className="ap-row">
              <Spunta done onClick={() => alternaCompletata(ctx, a.id)} title="Annulla completamento" />
              <div className="stack" style={{ gap: 2, flex: 1 }}>
                <input className="inline-input done" value={a.title} onChange={e => aggiorna(a.id, x => ({ ...x, title: e.target.value }), true)} />
                <span style={{ fontSize: 12, color: 'var(--success)' }}>Completata il {a.completedAt ? dataLunga(a.completedAt) : '—'}</span>
              </div>
              <button className="btn btn-secondary md ripristina" onClick={() => aggiorna(a.id, x => conStato(x, 'todo', today))}>
                <Undo2 size={14} strokeWidth={1.5} />Ripristina
              </button>
              <button className="btn btn-secondary md" style={{ height: 34, borderColor: 'rgba(26,23,20,0.14)' }} onClick={() => ctx.apriAttivita(a.id)}>Modifica</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ height: 12 }} />
    </section>
  );
}
