// Calendario: vista mensile di tutte le scadenze (pagamenti, attività, compravendite, locazioni, progetti).
import { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Briefcase, ChevronLeft, ChevronRight, Folder, Handshake, KeyRound, SquareCheckBig } from 'lucide-react';
import type { Ctx } from '../App';
import { MESI_L } from '../logic';
import { scadenzeGestionale, type Evento, type SezioneEvento } from './eventi';
import { dataEstesa } from '../scad';
import { usePersistente } from '../ordinamento';

type Sezione = SezioneEvento;

const SEZIONI: Record<Sezione, { label: string; color: string; bg: string; icon: LucideIcon }> = {
  att: { label: 'Attività', color: 'var(--bosco-600)', bg: 'var(--bosco-50)', icon: SquareCheckBig },
  cv: { label: 'Compravendite', color: '#6B4E8A', bg: '#F1ECF5', icon: Handshake },
  loc: { label: 'Locazioni', color: 'var(--warning)', bg: 'var(--warning-bg)', icon: KeyRound },
  pag: { label: 'Pagamenti', color: 'var(--terracotta-600)', bg: 'var(--terracotta-50)', icon: Folder },
  prog: { label: 'Progetti', color: 'var(--info)', bg: 'var(--info-bg)', icon: Briefcase },
};

const GIORNI_SETTIMANA = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

/** Data ISO da anno, mese (0-11) e giorno. */
const isoGiorno = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;


export function Calendario({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const [mese, setMese] = useState(() => ({ y: +today.slice(0, 4), m: +today.slice(5, 7) - 1 }));
  const [giornoSel, setGiornoSel] = useState<string | null>(null);
  const [{ sez }, setFiltri] = usePersistente<{ sez: Sezione[] }>('filtri-calendario-v2', { sez: ['pag', 'att', 'cv', 'loc', 'prog'] });
  const attiva = (s: Sezione) => sez.includes(s);
  const da = isoGiorno(mese.y, mese.m, 1);
  const a = isoGiorno(mese.y, mese.m, 31);

  const eventi: Evento[] = scadenzeGestionale(ctx, da, a, sez.filter(s => s !== 'att'));
  if (attiva('att')) {
    data.attivita
      .filter(t => t.status !== 'done' && !!t.date && t.date >= da && t.date <= a)
      .forEach(t => eventi.push({
        key: `a${t.id}`,
        sez: 'att',
        data: t.date,
        ritardo: t.date < today,
        titolo: `${t.time ? `${t.time} · ` : ''}${t.title || 'Attività senza titolo'}`,
        sotto: 'Attività',
        apri: () => ctx.apriAttivita(t.id),
      }));
  }
  eventi.sort((x, y) => x.sez.localeCompare(y.sez));
  const perGiorno = new Map<string, Evento[]>();
  eventi.forEach(ev => perGiorno.set(ev.data, [...(perGiorno.get(ev.data) || []), ev]));

  // griglia del mese, a partire dal lunedì
  const vuotiIniziali = (new Date(mese.y, mese.m, 1).getDay() + 6) % 7;
  const giorniMese = new Date(mese.y, mese.m + 1, 0).getDate();
  const celle: (string | null)[] = [
    ...Array<null>(vuotiIniziali).fill(null),
    ...Array.from({ length: giorniMese }, (_, i) => isoGiorno(mese.y, mese.m, i + 1)),
  ];
  while (celle.length % 7) celle.push(null);

  const sposta = (n: number) => {
    const dt = new Date(mese.y, mese.m + n, 1);
    setMese({ y: dt.getFullYear(), m: dt.getMonth() });
    setGiornoSel(null);
  };
  const delGiorno = (giornoSel && perGiorno.get(giornoSel)) || [];

  const evento = (ev: Evento) => {
    const s = SEZIONI[ev.sez];
    return (
      <button key={ev.key} className="cal-ev" title={`${ev.titolo}\n${ev.sotto}`} onClick={e => { e.stopPropagation(); ev.apri(); }}
        style={{ background: s.bg, color: ev.ritardo ? 'var(--danger)' : s.color, borderLeftColor: ev.ritardo ? 'var(--danger)' : s.color }}>
        {ev.titolo}
      </button>
    );
  };

  return (
    <div className="view g24">
      <header className="page-head" style={{ alignItems: 'flex-end' }}>
        <div className="page-title">
          <span className="eyebrow">Vista mensile · tutte le scadenze</span>
          <h1 className="h1" style={{ textTransform: 'capitalize' }}>{MESI_L[mese.m]} {mese.y}</h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary sm" aria-label="Mese precedente" onClick={() => sposta(-1)}><ChevronLeft size={16} /></button>
          <button className="btn btn-secondary sm" onClick={() => { setMese({ y: +today.slice(0, 4), m: +today.slice(5, 7) - 1 }); setGiornoSel(today); }}>Oggi</button>
          <button className="btn btn-secondary sm" aria-label="Mese successivo" onClick={() => sposta(1)}><ChevronRight size={16} /></button>
        </div>
      </header>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {(Object.keys(SEZIONI) as Sezione[]).map(k => {
          const s = SEZIONI[k];
          return (
            <button key={k} className={`chip${attiva(k) ? ' on' : ''}`} aria-pressed={attiva(k)}
              style={attiva(k) ? { background: s.bg, borderColor: s.color, color: s.color } : undefined}
              onClick={() => {
                const nuove = attiva(k) ? sez.filter(x => x !== k) : [...sez, k];
                // almeno una sezione resta sempre attiva
                setFiltri({ sez: nuove.length ? nuove : [k] });
              }}>
              <s.icon size={14} strokeWidth={1.75} />{s.label}
            </button>
          );
        })}
        <span className="note" style={{ marginLeft: 'auto' }}>
          {eventi.length === 1 ? '1 scadenza' : `${eventi.length} scadenze`} nel mese · in rosso quelle già superate
        </span>
      </div>

      <div className="card cal">
        {GIORNI_SETTIMANA.map(g => <div key={g} className="cal-h">{g}</div>)}
        {celle.map((giorno, i) => {
          if (!giorno) return <div key={i} className="cal-c vuota" />;
          const evs = perGiorno.get(giorno) || [];
          return (
            <div key={i} className={`cal-c${giorno === today ? ' oggi' : ''}${giorno === giornoSel ? ' sel' : ''}`} onClick={() => setGiornoSel(giorno === giornoSel ? null : giorno)}>
              <span className="cal-n">{+giorno.slice(8)}</span>
              {evs.slice(0, 3).map(evento)}
              {evs.length > 3 && <span className="cal-piu">+{evs.length - 3} altre</span>}
            </div>
          );
        })}
      </div>

      {giornoSel && (
        <section className="section">
          <div className="section-head">
            <h2 className="h2" style={{ fontSize: 24 }}>{dataEstesa(giornoSel)}</h2>
            <button className="link muted" onClick={() => setGiornoSel(null)}>Chiudi</button>
          </div>
          <div className="card">
            {delGiorno.map(ev => {
              const s = SEZIONI[ev.sez];
              return (
                <div key={ev.key} className="home-riga" onClick={ev.apri}>
                  <span className="home-tag" style={{ color: s.color, background: s.bg }}><s.icon size={12} strokeWidth={2} />{s.label}</span>
                  <div className="stack" style={{ flex: 1, minWidth: 0 }}>
                    <span className="ellipsis">{ev.titolo}</span>
                    <span className="small muted ellipsis">{ev.sotto}</span>
                  </div>
                  {ev.ritardo && <span className="small" style={{ color: 'var(--danger)' }}>in ritardo</span>}
                </div>
              );
            })}
            {!delGiorno.length && <div className="empty">Nessuna scadenza in questo giorno.</div>}
          </div>
        </section>
      )}
    </div>
  );
}
