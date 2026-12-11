// Scadenziario: riepilogo, elenco e vista per stato (kanban) delle attività.
import { useState } from 'react';
import type { MouseEvent } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Bell, Check, Plus, Search } from 'lucide-react';
import type { Ctx } from '../App';
import { confronta, usePersistente } from '../ordinamento';
import type { Ordine } from '../ordinamento';
import { GRUPPI_LISTA, PRIO, STATI, categoria, conStato, dataBreve, dd, giorno, meseBreve, oggiEsteso, ordina, promemoriaAttivo, relativa, sottoLabel } from '../scad';
import type { Attivita, StatoAttivita } from '../types';

export type VistaAttivita = 'att-riepilogo' | 'att-lista' | 'att-kanban';
type OrdineAttivita = 'scadenza' | 'prio' | 'titolo' | 'cat' | 'pratica';

/** Criteri di ordinamento dell'elenco attività. */
export const ORDINI_ATTIVITA: [OrdineAttivita, string][] = [
  ['scadenza', 'Scadenza'],
  ['prio', 'Priorità'],
  ['titolo', 'Titolo'],
  ['cat', 'Categoria'],
  ['pratica', 'Pratica'],
];

/** Casella tonda per completare un'attività (o una sotto-attività). */
export function Spunta({ done, onClick, size = 22, title }: { done: boolean; onClick: (e: MouseEvent) => void; size?: number; title?: string }) {
  return (
    <button
      className={`chk${done ? ' on' : ''}`}
      style={{ width: size, height: size }}
      onClick={e => {
        e.stopPropagation();
        onClick(e);
      }}
      aria-label={title || (done ? 'Annulla completamento' : 'Segna come completata')}
      title={title}
    >
      <Check size={size * 0.55} strokeWidth={3} />
    </button>
  );
}

/** Giorno e mese in colonna. */
export function BloccoData({ iso }: { iso: string }) {
  return (
    <div className="dblock">
      <span className="dnum">{giorno(iso)}</span>
      <span className="dmon">{meseBreve(iso)}</span>
    </div>
  );
}

/** Priorità con il pallino colorato. */
export function Priorita({ a, prefisso = '' }: { a: Attivita; prefisso?: string }) {
  return (
    <span className="prio">
      <i style={{ background: PRIO[a.prio].color }} />
      {prefisso}{PRIO[a.prio].label.toLowerCase()}
    </span>
  );
}

/** Segna come completata un'attività, o la riapre se lo era già. */
export const alternaCompletata = (ctx: Ctx, id: string) => ctx.mutate(d => ({
  ...d,
  attivita: d.attivita.map(a => (a.id === id ? conStato(a, a.status === 'done' ? 'todo' : 'done', ctx.today) : a)),
}));

export function Scadenziario({ ctx, vista, cat, setCat, q, setQ }: {
  ctx: Ctx;
  vista: VistaAttivita;
  /** Categoria filtrata (null = tutte). */
  cat: string | null;
  setCat: (c: string | null) => void;
  q: string;
  setQ: (q: string) => void;
}) {
  const { data, today } = ctx;
  const cfg = data.scad;
  /** Colonna del kanban su cui si sta trascinando. */
  const [sopra, setSopra] = useState<StatoAttivita | null>(null);
  /** Attività trascinata. */
  const [trascinata, setTrascinata] = useState<string | null>(null);
  const tutte = [...data.attivita].sort(ordina);
  const aperte = tutte.filter(a => a.status !== 'done');
  const cerca = q.trim().toLowerCase();
  /** Riferimento dell'elemento collegato (pratica, progetto, contratto, compravendita). */
  const riferimento = (a: Attivita) => {
    const p = data.pratiche.find(x => x.id === a.praticaId);
    if (p)
      return `Rif. ${p.rif}`;
    const pr = a.progettoId ? data.progetti.find(x => x.id === a.progettoId) : undefined;
    if (pr)
      return `Progetto ${pr.comune || 'senza nome'}`;
    const c = a.contrattoId ? data.loc.contratti.find(x => x.id === a.contrattoId) : undefined;
    if (c)
      return `Contratto ${c.rif.replace(/^Rif\.\s*/, '')}`;
    const cv = a.compravenditaId ? data.cv.find(x => x.id === a.compravenditaId) : undefined;
    if (cv)
      return `Compravendita ${cv.rif.replace(/^CV\s*/, '')}`;
    return '';
  };
  const trovata = (a: Attivita) => !cerca || `${a.title} ${a.notes} ${riferimento(a)}`.toLowerCase().includes(cerca);
  const [ordine, setOrdine] = usePersistente<Ordine<OrdineAttivita>>('ordine-attivita', { chiave: 'scadenza', desc: false });
  const filtrate = tutte.filter(a => (!cat || a.cat === cat) && trovata(a)).sort((a, b) => {
    const verso = ordine.desc ? -1 : 1;
    let r = 0;
    if (ordine.chiave === 'prio')
      r = PRIO[a.prio].rank - PRIO[b.prio].rank;
    else if (ordine.chiave === 'titolo')
      r = confronta(a.title, b.title);
    else if (ordine.chiave === 'cat')
      r = confronta(categoria(cfg, a.cat).label, categoria(cfg, b.cat).label);
    else if (ordine.chiave === 'pratica') {
      const ra = riferimento(a);
      const rb = riferimento(b);
      r = ra && rb ? confronta(ra, rb) : ra ? -1 : +!!rb;
    } else
      r = ordina(a, b);
    return verso * r || ordina(a, b);
  });
  const titolo = vista === 'att-riepilogo' ? 'Riepilogo' : vista === 'att-lista' ? 'Tutte le attività' : 'Attività per stato';
  const vaiAllElenco = (c: string | null = null) => {
    setCat(c);
    ctx.vaiA('att-lista');
  };
  /** Categoria in evidenza nel riepilogo: i rogiti, se esiste la categoria, altrimenti quella delle pratiche. */
  const evidenza = categoria(cfg, cfg.cats.some(c => c.id === 'rogito') ? 'rogito' : cfg.pratCat);
  const AttMini = ({ a }: { a: Attivita }) => {
    const rel = relativa(a, today);
    return (
      <div className="att-mini" onClick={() => ctx.apriAttivita(a.id)}>
        <BloccoData iso={a.date} />
        <div className="stack" style={{ gap: 3, flex: 1 }}>
          <span className="att-title">{a.title || 'Attività senza titolo'}</span>
          <div className="att-meta">
            <span style={{ color: rel.color, fontWeight: 500 }}>{rel.label}</span>
            <Priorita a={a} />
            {sottoLabel(a) && <span>{sottoLabel(a)}</span>}
            {riferimento(a) && <span className="mono" style={{ fontSize: 11 }}>{riferimento(a)}</span>}
          </div>
        </div>
      </div>
    );
  };
  /** Completate prima le più recenti. */
  const perCompletamento = (xs: Attivita[]) => [...xs].sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));

  const riepilogo = () => {
    const urgenti = aperte.filter(a => dd(a, today) <= 0);
    const settimana = aperte.filter(a => dd(a, today) >= 1 && dd(a, today) <= 7);
    const inEvidenza = aperte.filter(a => a.cat === evidenza.id && dd(a, today) >= 0);
    const promemoria = aperte.filter(a => promemoriaAttivo(a, today));
    const stats = [
      { label: 'Scadute', v: aperte.filter(a => dd(a, today) < 0).length, c: 'var(--danger)', go: () => vaiAllElenco() },
      { label: 'In scadenza oggi', v: aperte.filter(a => dd(a, today) === 0).length, c: 'var(--terracotta-600)', go: () => vaiAllElenco() },
      { label: 'Prossimi 7 giorni', v: settimana.length, c: 'var(--ink-900)', go: () => vaiAllElenco() },
      { label: `${evidenza.label} in programma`, v: inEvidenza.length, c: 'var(--bosco-600)', go: () => vaiAllElenco(evidenza.id) },
    ];
    const schede = [
      { t: 'Da gestire subito', s: 'Scadute e in scadenza oggi', items: urgenti, e: 'Nessuna attività urgente.' },
      { t: 'Promemoria', s: 'In avvicinamento', items: promemoria, e: 'Nessun promemoria attivo.' },
      { t: `Prossimi ${evidenza.label.toLowerCase()}`, s: `${inEvidenza.length} in programma`, items: inEvidenza.slice(0, 5), e: `Nessuna attività "${evidenza.label}" in programma.` },
    ];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
        <div className="stats">
          {stats.map(s => (
            <button key={s.label} onClick={s.go}>
              <span className="stat-v" style={{ color: s.c }}>{s.v}</span>
              <span className="stat-l">{s.label}</span>
            </button>
          ))}
        </div>
        <div className="dash-cards">
          {schede.map(s => (
            <section key={s.t} className="card">
              <div className="dash-card-head">
                <h2>{s.t}</h2>
                <span>{s.s}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', padding: '6px 8px 10px' }}>
                {s.items.map(a => <AttMini key={a.id} a={a} />)}
                {!s.items.length && <span className="vuoto-corsivo">{s.e}</span>}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  };

  const lista = () => {
    const visibili = filtrate.filter(a => cfg.showDone || a.status !== 'done');
    const gruppi = (ordine.chiave === 'scadenza'
      ? GRUPPI_LISTA.map(g => ({ ...g, items: visibili.filter(a => g.test(a, dd(a, today))) }))
      : [
        { label: 'Da completare', color: 'var(--ink-900)', items: visibili.filter(a => a.status !== 'done') },
        { label: 'Completate', color: 'var(--ink-500)', items: visibili.filter(a => a.status === 'done') },
      ]).filter(g => g.items.length);
    if (gruppi.length) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
          {gruppi.map(g => (
            <section key={g.label} style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="grp-head">
                <h2 style={{ color: g.color }}>{g.label}</h2>
                <span className="mono">{g.items.length}</span>
              </div>
              {(g.label === 'Completate' && ordine.chiave === 'scadenza' ? perCompletamento(g.items) : g.items).map(a => {
                const rel = relativa(a, today);
                const c = categoria(cfg, a.cat);
                const fatta = a.status === 'done';
                return (
                  <div key={a.id} className={`att-row${ctx.attSel === a.id ? ' sel' : ''}`} onClick={() => ctx.apriAttivita(a.id)}>
                    <Spunta done={fatta} onClick={() => alternaCompletata(ctx, a.id)} />
                    <BloccoData iso={a.date} />
                    <div className="stack" style={{ gap: 5, flex: 1 }}>
                      <span className="att-title" style={{ fontSize: 15, color: fatta ? 'var(--ink-400)' : undefined, textDecoration: fatta ? 'line-through' : undefined }}>{a.title || 'Attività senza titolo'}</span>
                      <div className="att-meta">
                        <span className="cat-pill" style={{ background: c.bg, color: c.color }}>{c.label}</span>
                        <Priorita a={a} prefisso="Priorità " />
                        {riferimento(a) && <span className="mono" style={{ fontSize: 11 }}>{riferimento(a)}</span>}
                        {sottoLabel(a) && <span>Sotto-attività {sottoLabel(a)}</span>}
                        {a.reminder !== 'Nessuno' && <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Bell size={13} strokeWidth={1.5} />{a.reminder}</span>}
                      </div>
                    </div>
                    <span style={{ flex: 'none', fontSize: 13, color: rel.color, fontWeight: 500, textAlign: 'right' }}>{rel.label}</span>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      );
    }
    return <div className="vuoto-grande">{data.attivita.length ? 'Nessuna attività per i filtri selezionati.' : 'Nessuna attività. Usare "Nuova attività" per registrare la prima.'}</div>;
  };

  const kanban = () => (
    <div className="kanban">
      {(STATI as [StatoAttivita, string][]).map(([stato, label]) => {
        const col = filtrate.filter(a => a.status === stato);
        const ordinate = stato === 'done' && ordine.chiave === 'scadenza' ? perCompletamento(col) : col;
        return (
          <section
            key={stato}
            className={`k-col${sopra === stato ? ' over' : ''}`}
            onDragOver={e => {
              e.preventDefault();
              if (sopra !== stato)
                setSopra(stato);
            }}
            onDragLeave={() => setSopra(null)}
            onDrop={e => {
              e.preventDefault();
              const id = trascinata || e.dataTransfer.getData('text/plain');
              setSopra(null);
              setTrascinata(null);
              if (id) {
                ctx.mutate(d => ({
                  ...d,
                  attivita: d.attivita.map(a => (a.id === id ? conStato(a, stato, today) : a)),
                }));
              }
            }}
          >
            <div className="k-head">
              <h2>{label}</h2>
              <span className="mono">{col.length}</span>
            </div>
            {ordinate.map(a => {
              const rel = relativa(a, today);
              const c = categoria(cfg, a.cat);
              const fatta = a.status === 'done';
              return (
                <article
                  key={a.id}
                  className="k-card"
                  draggable
                  onDragStart={e => {
                    setTrascinata(a.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', a.id);
                  }}
                  onClick={() => ctx.apriAttivita(a.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="cat-pill" style={{ background: c.bg, color: c.color, fontSize: 11.5 }}>{c.label}</span>
                    <i className="prio-dot" title={`Priorità ${PRIO[a.prio].label.toLowerCase()}`} style={{ background: PRIO[a.prio].color }} />
                  </div>
                  <span className="att-title" style={{ color: fatta ? 'var(--ink-400)' : undefined, textDecoration: fatta ? 'line-through' : undefined }}>{a.title || 'Attività senza titolo'}</span>
                  {riferimento(a) && <span className="mono" style={{ fontSize: 11 }}>{riferimento(a)}</span>}
                  <div className="k-foot">
                    <span style={{ color: rel.color, fontWeight: 500 }}>{dataBreve(a.date)} · {rel.label}</span>
                    {sottoLabel(a) && <span className="mono" style={{ fontSize: 11, color: 'var(--ink-500)' }}>{sottoLabel(a)}</span>}
                  </div>
                </article>
              );
            })}
          </section>
        );
      })}
    </div>
  );

  return (
    <div className="view g28">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">{oggiEsteso(today)}</span>
          <h1 className="h1" style={{ fontSize: 48 }}>{titolo}</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {vista !== 'att-riepilogo' && (
            <div className="search" style={{ maxWidth: 280 }}>
              <Search size={16} strokeWidth={1.5} />
              <input className="input" style={{ height: 40 }} value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca attività o Rif." />
            </div>
          )}
          <button className="btn btn-primary" style={{ height: 40 }} onClick={() => ctx.nuovaAttivita({ cat: cat || cfg.defaultCat })}>
            <Plus size={16} strokeWidth={1.5} />Nuova attività
          </button>
        </div>
      </header>
      {vista !== 'att-riepilogo' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div className="chips">
            {[
              { id: null as string | null, label: 'Tutte', dot: 'var(--ink-700)' },
              ...cfg.cats.map(c => ({ id: c.id as string | null, label: c.label, dot: categoria(cfg, c.id).dot })),
            ].map(c => (
              <button key={c.id ?? 'tutte'} className={`chip${cat === c.id ? ' on' : ''}`} onClick={() => setCat(c.id)}>
                <i style={{ background: c.dot }} />
                {c.label || 'Senza nome'}
                <span className="mono">{c.id ? aperte.filter(a => a.cat === c.id).length : aperte.length}</span>
              </button>
            ))}
          </div>
          <div className="ordina">
            Ordina per
            <select className="select sm" style={{ height: 32 }} value={ordine.chiave} onChange={e => setOrdine({ ...ordine, chiave: e.target.value as OrdineAttivita })}>
              {ORDINI_ATTIVITA.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
            <button className="icon-btn" title={ordine.desc ? 'Ordine decrescente' : 'Ordine crescente'} aria-label="Inverti ordine" onClick={() => setOrdine({ ...ordine, desc: !ordine.desc })}>
              {ordine.desc ? <ArrowDownWideNarrow size={16} strokeWidth={1.5} /> : <ArrowUpNarrowWide size={16} strokeWidth={1.5} />}
            </button>
          </div>
        </div>
      )}
      {vista === 'att-riepilogo' && riepilogo()}
      {vista === 'att-lista' && lista()}
      {vista === 'att-kanban' && kanban()}
    </div>
  );
}
