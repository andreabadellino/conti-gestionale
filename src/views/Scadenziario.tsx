// Scadenziario: riepilogo, elenco e vista per stato (kanban) delle attività.
import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Bell, Briefcase, Check, Folder, Handshake, KeyRound, MessageSquare, Plus, Repeat, Search, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Ctx } from '../App';
import { confronta, usePersistente } from '../ordinamento';
import type { Ordine } from '../ordinamento';
import { GRUPPI_LISTA, PALETTE, PRIO, STATI, addDays, categoria, conStato, dataBreve, dataEstesa, dd, giorno, meseBreve, oggiEsteso, ordina, promemoriaAttivo, relativa, sottoLabel } from '../scad';
import { completa, dataInParole, etichettaRicorrenza } from '../attivita';
import type { Attivita, StatoAttivita } from '../types';
import type { Ctx as CtxBase } from '../ctx';
import { scadenzeGestionale, type Evento, type SezioneEvento } from './eventi';
import { CampoRapido } from './AggiuntaRapida';

export type VistaAttivita = 'att-oggi' | 'att-prossimi' | 'att-riepilogo' | 'att-lista' | 'att-kanban';

/** Aspetto delle scadenze del gestionale mostrate tra le attività. */
const SEZ_EVENTO: Record<Exclude<SezioneEvento, 'att'>, { label: string; color: string; bg: string; icon: LucideIcon }> = {
  cv: { label: 'Compravendite', color: '#6B4E8A', bg: '#F1ECF5', icon: Handshake },
  loc: { label: 'Locazioni', color: 'var(--warning)', bg: 'var(--warning-bg)', icon: KeyRound },
  pag: { label: 'Pagamenti', color: 'var(--terracotta-600)', bg: 'var(--terracotta-50)', icon: Folder },
  prog: { label: 'Progetti', color: 'var(--info)', bg: 'var(--info-bg)', icon: Briefcase },
};

/** Riferimento dell'elemento collegato (pratica, progetto, contratto, compravendita). */
export function riferimentoAttivita(ctx: CtxBase, a: Attivita) {
  const { data } = ctx;
  const p = a.praticaId ? data.pratiche.find(x => x.id === a.praticaId) : undefined;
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
}

/** Etichette dell'attività come piccole pillole colorate. */
export function Etichette({ ctx, a }: { ctx: CtxBase; a: Attivita }) {
  const es = a.labels.map(id => ctx.data.scad.etichette.find(e => e.id === id)).filter(Boolean);
  return (
    <>
      {es.map(e => (
        <span key={e!.id} style={{ color: PALETTE[e!.palette].dot, fontWeight: 500 }}>@{e!.nome}</span>
      ))}
    </>
  );
}

/** Riga di un'attività nelle viste Oggi e Prossimi giorni. */
function RigaAttivita({ ctx, a, mostraData }: { ctx: CtxBase; a: Attivita; mostraData?: boolean }) {
  const c = categoria(ctx.data.scad, a.cat);
  const sez = c.sezioni.find(z => z.id === a.sezioneId);
  const rif = riferimentoAttivita(ctx, a);
  const ritardo = !!a.date && a.date < ctx.today;
  return (
    <div className={`att-row${ctx.attSel === a.id ? ' sel' : ''}`} style={{ padding: '12px 10px' }} onClick={() => ctx.apriAttivita(a.id)}>
      <Spunta done={a.status === 'done'} onClick={() => alternaCompletata(ctx, a.id)} title={a.recur ? `Completa (si ripete ${etichettaRicorrenza(a.recur)})` : undefined} />
      <div className="stack" style={{ gap: 5, flex: 1, minWidth: 0 }}>
        <span className="att-title" style={{ fontSize: 15 }}>{a.title || 'Attività senza titolo'}</span>
        <div className="att-meta">
          {(mostraData || ritardo) && a.date && <span style={{ color: ritardo ? 'var(--danger)' : 'var(--ink-600)', fontWeight: 500 }}>{dataInParole(a.date, ctx.today)}</span>}
          {a.time && <span style={{ color: 'var(--ink-800)', fontWeight: 500 }}>{a.time}</span>}
          {a.recur && <span title={etichettaRicorrenza(a.recur)} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Repeat size={12} strokeWidth={1.75} />{etichettaRicorrenza(a.recur)}</span>}
          <span className="cat-pill" style={{ background: c.bg, color: c.color }}>{c.label}{sez ? ` / ${sez.nome}` : ''}</span>
          <Etichette ctx={ctx} a={a} />
          {rif && <span className="mono" style={{ fontSize: 11 }}>{rif}</span>}
          {sottoLabel(a) && <span>{sottoLabel(a)}</span>}
          {a.commenti.length > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><MessageSquare size={12} strokeWidth={1.75} />{a.commenti.length}</span>}
        </div>
      </div>
      {a.prio !== 'nessuna' && <i className="prio-dot" title={`Priorità ${PRIO[a.prio].label.toLowerCase()}`} style={{ background: PRIO[a.prio].color, flex: 'none' }} />}
    </div>
  );
}

/** Riga di una scadenza del gestionale (sola lettura: si apre nella sua scheda). */
function RigaEvento({ ev, mostraData, today }: { ev: Evento; mostraData?: boolean; today: string }) {
  const s = SEZ_EVENTO[ev.sez as Exclude<SezioneEvento, 'att'>];
  const I = s.icon;
  return (
    <div className="att-row" style={{ padding: '12px 10px' }} onClick={ev.apri} title={`Apri in ${s.label}`}>
      <span style={{ width: 22, height: 22, flex: 'none', borderRadius: 999, background: s.bg, color: s.color, display: 'grid', placeItems: 'center' }}>
        <I size={13} strokeWidth={1.75} />
      </span>
      <div className="stack" style={{ gap: 5, flex: 1, minWidth: 0 }}>
        <span className="att-title" style={{ fontSize: 15 }}>{ev.titolo}</span>
        <div className="att-meta">
          {(mostraData || ev.ritardo) && <span style={{ color: ev.ritardo ? 'var(--danger)' : 'var(--ink-600)', fontWeight: 500 }}>{dataInParole(ev.data, today)}</span>}
          <span className="cat-pill" style={{ background: s.bg, color: s.color }}>{s.label}</span>
          <span>{ev.sotto}</span>
        </div>
      </div>
    </div>
  );
}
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
    <div className="dblock" style={iso ? undefined : { opacity: 0.45 }}>
      <span className="dnum">{iso ? giorno(iso) : '—'}</span>
      <span className="dmon">{iso ? meseBreve(iso) : 'data'}</span>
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
export function alternaCompletata(ctx: CtxBase, id: string) {
  const r = completa(ctx.data, id, ctx.today);
  if (r)
    ctx.mutate(() => ({ ...ctx.data, attivita: r.b.attivita, scad: r.b.scad }), { toast: r.msg });
}

/** Cambia stato dal kanban o dal pannello: il completamento passa dalle ricorrenze e dalle regole. */
export function impostaStato(ctx: CtxBase, id: string, stato: StatoAttivita) {
  const a = ctx.data.attivita.find(x => x.id === id);
  if (!a || a.status === stato)
    return;
  if (stato === 'done')
    return alternaCompletata(ctx, id);
  ctx.mutate(d => ({ ...d, attivita: d.attivita.map(x => (x.id === id ? conStato(x, stato, ctx.today) : x)) }));
}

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
  const [sopra, setSopra] = useState<string | null>(null);
  /** Attività trascinata. */
  const [trascinata, setTrascinata] = useState<string | null>(null);
  const tutte = [...data.attivita].sort(ordina);
  const aperte = tutte.filter(a => a.status !== 'done');
  const cerca = q.trim().toLowerCase();
  const riferimento = (a: Attivita) => riferimentoAttivita(ctx, a);
  const nomiEtichette = (a: Attivita) => a.labels.map(id => cfg.etichette.find(e => e.id === id)?.nome || '').map(n => `@${n}`).join(' ');
  const trovata = (a: Attivita) => !cerca || `${a.title} ${a.notes} ${riferimento(a)} ${nomiEtichette(a)}`.toLowerCase().includes(cerca);
  const [{ giorni, gestionale }, setOpzioni] = usePersistente<{ giorni: number; gestionale: boolean }>('attivita-prossimi', { giorni: 7, gestionale: true });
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
  const listaSel = cat ? cfg.cats.find(c => c.id === cat) : undefined;
  const titolo = vista === 'att-oggi' ? 'Oggi' : vista === 'att-prossimi' ? 'Prossimi giorni' : vista === 'att-riepilogo' ? 'Riepilogo'
    : vista === 'att-lista' ? (listaSel ? listaSel.label || 'Lista' : 'Tutte le attività') : listaSel ? `${listaSel.label || 'Lista'} — board` : 'Attività per stato';
  const filtriVisibili = vista === 'att-lista' || vista === 'att-kanban';

  /** Interruttore per mostrare anche le scadenze del gestionale. */
  const interruttoreGestionale = (
    <label className="note" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
      <input type="checkbox" checked={gestionale} onChange={e => setOpzioni({ giorni, gestionale: e.target.checked })} />
      Mostra anche le scadenze di pagamenti, locazioni e compravendite
    </label>
  );
  /** Scadenze del gestionale: oltre 3 per sezione si raccolgono in una riga da espandere. */
  const [espansi, setEspansi] = useState<string[]>([]);
  const righeEventi = (gruppo: string, ev: Evento[], mostraData: boolean) => {
    const sezioni = [...new Set(ev.map(e => e.sez))];
    return sezioni.flatMap(s => {
      const tutte = ev.filter(e => e.sez === s);
      const chiave = `${gruppo}:${s}`;
      const aperto = espansi.includes(chiave) || tutte.length <= 4;
      const visibili = aperto ? tutte : tutte.slice(0, 3);
      const meta = SEZ_EVENTO[s as Exclude<SezioneEvento, 'att'>];
      return [
        ...visibili.map(e => <RigaEvento key={e.key} ev={e} today={today} mostraData={mostraData} />),
        tutte.length > 4 && (
          <button
            key={`${chiave}-altri`}
            className="link"
            style={{ alignSelf: 'flex-start', padding: '10px 10px 10px 44px', color: meta.color }}
            onClick={() => setEspansi(aperto ? espansi.filter(x => x !== chiave) : [...espansi, chiave])}
          >
            {aperto ? `Mostra meno (${meta.label})` : `Altre ${tutte.length - 3} scadenze di ${meta.label}…`}
          </button>
        ),
      ];
    });
  };
  const blocco = (label: string, color: string, att: Attivita[], ev: Evento[], extra?: ReactNode, mostraData = false) => (
    <section key={label} style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="grp-head">
        <h2 style={{ color }}>{label}</h2>
        <span className="mono">{att.length + ev.length || ''}</span>
      </div>
      {att.map(a => <RigaAttivita key={a.id} ctx={ctx} a={a} mostraData={mostraData} />)}
      {righeEventi(label, ev, mostraData)}
      {extra}
    </section>
  );

  const oggi = () => {
    const ritardo = aperte.filter(a => a.date && a.date < today);
    const diOggi = aperte.filter(a => a.date === today);
    const evRitardo = gestionale ? scadenzeGestionale(ctx, '', addDays(today, -1), ['pag', 'loc', 'cv']).sort((x, y) => x.data.localeCompare(y.data)) : [];
    const evOggi = gestionale ? scadenzeGestionale(ctx, today, today) : [];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>
        {interruttoreGestionale}
        {(ritardo.length > 0 || evRitardo.length > 0) && blocco('In ritardo', 'var(--danger)', ritardo, evRitardo)}
        {blocco(dataEstesa(today), 'var(--terracotta-600)', diOggi, evOggi, (
          <>
            {!diOggi.length && !evOggi.length && <span className="vuoto-corsivo">Niente in programma per oggi.</span>}
            <div style={{ paddingTop: 10 }}><CampoRapido ctx={ctx} base={{ date: today }} placeholder="Aggiungi un'attività per oggi e premi Invio (es. Chiamare Rossi alle 15 @telefonate)" /></div>
          </>
        ))}
      </div>
    );
  };

  const prossimi = () => {
    const fine = addDays(today, giorni - 1);
    const ritardo = aperte.filter(a => a.date && a.date < today);
    const evTutti = gestionale ? scadenzeGestionale(ctx, today, fine) : [];
    const evRitardo = gestionale ? scadenzeGestionale(ctx, '', addDays(today, -1), ['pag', 'loc', 'cv']).sort((x, y) => x.data.localeCompare(y.data)) : [];
    const giorniLista = Array.from({ length: giorni }, (_, i) => addDays(today, i));
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {interruttoreGestionale}
          <div className="seg-soft">
            {[7, 14, 30].map(n => (
              <button key={n} className={giorni === n ? 'on' : ''} onClick={() => setOpzioni({ giorni: n, gestionale })}>{n} giorni</button>
            ))}
          </div>
        </div>
        {(ritardo.length > 0 || evRitardo.length > 0) && blocco('In ritardo', 'var(--danger)', ritardo, evRitardo)}
        {giorniLista.map(g => {
          const att = aperte.filter(a => a.date === g);
          const ev = evTutti.filter(e => e.data === g);
          const n = dd({ date: g }, today);
          const etichetta = `${dataEstesa(g)}${n === 0 ? ' · Oggi' : n === 1 ? ' · Domani' : ''}`;
          return blocco(etichetta, n === 0 ? 'var(--terracotta-600)' : 'var(--ink-900)', att, ev, (
            <div style={{ paddingTop: 6 }}><CampoRapido ctx={ctx} base={{ date: g }} placeholder="Aggiungi un'attività per questo giorno e premi Invio" /></div>
          ));
        })}
      </div>
    );
  };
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
                        {a.time && <span style={{ color: 'var(--ink-800)', fontWeight: 500 }}>{a.time}</span>}
                        {a.recur && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><Repeat size={12} strokeWidth={1.75} />{etichettaRicorrenza(a.recur)}</span>}
                        <span className="cat-pill" style={{ background: c.bg, color: c.color }}>{c.label}{c.sezioni.find(z => z.id === a.sezioneId) ? ` / ${c.sezioni.find(z => z.id === a.sezioneId)!.nome}` : ''}</span>
                        {a.prio !== 'nessuna' && <Priorita a={a} prefisso="Priorità " />}
                        <Etichette ctx={ctx} a={a} />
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

  /** Board per sezione: solo con una lista scelta che abbia sezioni e sia impostata così. */
  const perSezione = !!listaSel && listaSel.board === 'sezione' && listaSel.sezioni.length > 0;
  const colonne: { key: string; label: string; items: Attivita[]; sposta: (id: string) => void }[] = perSezione
    ? [{ id: '', nome: 'Senza sezione' }, ...listaSel!.sezioni].map(z => ({
      key: z.id || '_',
      label: z.nome || 'Sezione',
      items: filtrate.filter(a => (listaSel!.sezioni.some(x => x.id === a.sezioneId) ? a.sezioneId : '') === z.id && (cfg.showDone || a.status !== 'done')),
      sposta: (id: string) => ctx.mutate(d => ({ ...d, attivita: d.attivita.map(a => (a.id === id ? { ...a, sezioneId: z.id } : a)) })),
    })).filter(c => c.key !== '_' || c.items.length)
    : (STATI as [StatoAttivita, string][]).map(([stato, label]) => ({
      key: stato,
      label,
      items: filtrate.filter(a => a.status === stato),
      sposta: (id: string) => impostaStato(ctx, id, stato),
    }));
  const kanban = () => (
    <div className="kanban" style={perSezione ? { gridTemplateColumns: `repeat(${colonne.length}, minmax(240px, 1fr))`, overflowX: 'auto' } : undefined}>
      {colonne.map(({ key: stato, label, items: col, sposta }) => {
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
              if (id)
                sposta(id);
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
                    {perSezione
                      ? <span className="small" style={{ color: 'var(--ink-500)' }}>{STATI.find(([k]) => k === a.status)?.[1]}</span>
                      : <span className="cat-pill" style={{ background: c.bg, color: c.color, fontSize: 11.5 }}>{c.label}</span>}
                    {a.prio !== 'nessuna' && <i className="prio-dot" title={`Priorità ${PRIO[a.prio].label.toLowerCase()}`} style={{ background: PRIO[a.prio].color }} />}
                  </div>
                  <span className="att-title" style={{ color: fatta ? 'var(--ink-400)' : undefined, textDecoration: fatta ? 'line-through' : undefined }}>{a.title || 'Attività senza titolo'}</span>
                  {riferimento(a) && <span className="mono" style={{ fontSize: 11 }}>{riferimento(a)}</span>}
                  {a.labels.length > 0 && <div className="att-meta"><Etichette ctx={ctx} a={a} /></div>}
                  <div className="k-foot">
                    <span style={{ color: rel.color, fontWeight: 500 }}>{a.date ? `${dataBreve(a.date)}${a.time ? ` ${a.time}` : ''} · ` : ''}{rel.label}</span>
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
          {filtriVisibili && (
            <div className="search" style={{ maxWidth: 280 }}>
              <Search size={16} strokeWidth={1.5} />
              <input className="input" style={{ height: 40 }} value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca attività o Rif." />
            </div>
          )}
          <button className="btn btn-secondary" style={{ height: 40 }} title="Aggiunta rapida (tasto Q)" onClick={() => ctx.aggiuntaRapida({ ...(cat && filtriVisibili ? { cat } : {}), ...(vista === 'att-oggi' ? { date: today } : {}) })}>
            <Zap size={16} strokeWidth={1.5} />Rapida
          </button>
          <button className="btn btn-primary" style={{ height: 40 }} onClick={() => ctx.nuovaAttivita({ cat: (filtriVisibili && cat) || cfg.defaultCat })}>
            <Plus size={16} strokeWidth={1.5} />Nuova attività
          </button>
        </div>
      </header>
      {filtriVisibili && (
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
          {vista === 'att-kanban' && listaSel && (
            <div className="ordina">
              Colonne
              <div className="seg-soft">
                {([['stato', 'Stato'], ['sezione', 'Sezione']] as const).map(([k, l]) => (
                  <button
                    key={k}
                    className={listaSel.board === k ? 'on' : ''}
                    title={k === 'sezione' && !listaSel.sezioni.length ? 'La lista non ha sezioni: aggiungile in Impostazioni → Attività' : undefined}
                    onClick={() => ctx.mutate(d => ({ ...d, scad: { ...d.scad, cats: d.scad.cats.map(c => (c.id === listaSel.id ? { ...c, board: k } : c)) } }))}
                  >{l}</button>
                ))}
              </div>
            </div>
          )}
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
      {vista === 'att-oggi' && oggi()}
      {vista === 'att-prossimi' && prossimi()}
      {vista === 'att-riepilogo' && riepilogo()}
      {vista === 'att-lista' && lista()}
      {vista === 'att-kanban' && kanban()}
    </div>
  );
}
