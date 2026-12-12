// Ricerca globale (Ctrl+K): una casella che trova schede in tutte le sezioni e le apre con Invio.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookUser, Briefcase, FileText, Folder, Handshake, Home as Casa, Search, SquareCheckBig } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Ctx, View } from '../App';
import { cercaTutto, GRUPPI_RICERCA } from '../ricerca';
import type { Risultato, TipoRisultato } from '../ricerca';

const ICONE: Record<TipoRisultato, ReactNode> = {
  persona: <BookUser size={16} strokeWidth={1.5} />,
  cv: <Handshake size={16} strokeWidth={1.5} />,
  contratto: <FileText size={16} strokeWidth={1.5} />,
  immobile: <Casa size={16} strokeWidth={1.5} />,
  pratica: <Folder size={16} strokeWidth={1.5} />,
  progetto: <Briefcase size={16} strokeWidth={1.5} />,
  attivita: <SquareCheckBig size={16} strokeWidth={1.5} />,
};

/** Sezioni raggiungibili scrivendone il nome. */
const SEZIONI: { v: View; label: string; parole: string }[] = [
  { v: 'home', label: 'Dashboard', parole: 'home inizio' },
  { v: 'att-oggi', label: 'Attività · Oggi', parole: 'scadenze todo' },
  { v: 'att-lista', label: 'Attività · Liste', parole: 'todo' },
  { v: 'calendario', label: 'Calendario', parole: 'agenda' },
  { v: 'rubrica', label: 'Rubrica', parole: 'persone contatti clienti' },
  { v: 'cv-trattative', label: 'Compravendite · Trattative', parole: 'vendite' },
  { v: 'loc-contratti', label: 'Locazioni · Contratti', parole: 'affitti' },
  { v: 'loc-adempimenti', label: 'Locazioni · Adempimenti', parole: 'registro imposta' },
  { v: 'loc-incassi', label: 'Locazioni · Incassi canoni', parole: 'morosi affitti' },
  { v: 'pratiche', label: 'Pagamenti · Pratiche', parole: 'provvigioni' },
  { v: 'report', label: 'Pagamenti · Report', parole: 'incassi' },
  { v: 'prog-portafoglio', label: 'Progetti · Portafoglio', parole: 'ristrutturazioni' },
  { v: 'calcolatrice', label: 'Calcolatrice', parole: 'imposte ravvedimento' },
  { v: 'impostazioni', label: 'Impostazioni', parole: 'backup configurazione' },
];

const semplifica = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

type Voce = { k: 'r'; r: Risultato } | { k: 'v'; v: View; label: string };

export function CercaGlobale({ ctx, chiudi }: { ctx: Ctx; chiudi: () => void }) {
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const listaRef = useRef<HTMLDivElement>(null);
  const risultati = useMemo(() => cercaTutto(ctx.data, q), [ctx.data, q]);
  const sezioni = useMemo(() => {
    const parole = semplifica(q).split(/\s+/).filter(Boolean);
    if (!parole.length)
      return [];
    return SEZIONI.filter(s => parole.every(p => semplifica(`${s.label} ${s.parole}`).includes(p)));
  }, [q]);
  const voci: Voce[] = [...risultati.map(r => ({ k: 'r', r }) as const), ...sezioni.map(s => ({ k: 'v', v: s.v, label: s.label }) as const)];
  useEffect(() => setHi(0), [q]);
  useEffect(() => {
    listaRef.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [hi]);

  const apri = (v: Voce | undefined) => {
    if (!v)
      return;
    chiudi();
    if (v.k === 'v')
      return ctx.vaiA(v.v);
    const { tipo, id } = v.r;
    if (tipo === 'persona')
      ctx.apriPersona(id);
    else if (tipo === 'cv')
      ctx.cv.apri(id);
    else if (tipo === 'contratto')
      ctx.loc.apri('contratto', id);
    else if (tipo === 'immobile')
      ctx.loc.apri('immobile', id);
    else if (tipo === 'pratica')
      ctx.openPratica(id);
    else if (tipo === 'progetto')
      ctx.progetti.apri(id);
    else
      ctx.apriAttivita(id);
  };

  let prec = '';
  const intestazione = (v: Voce) => {
    const g = v.k === 'v' ? 'Vai a' : GRUPPI_RICERCA.find(x => x.tipo === v.r.tipo)?.label || '';
    if (g === prec)
      return null;
    prec = g;
    return <div className="cg-gruppo">{g}</div>;
  };

  return (
    <div className="overlay cg-overlay" onMouseDown={chiudi}>
      <div className="cg" role="dialog" aria-modal="true" aria-label="Cerca in tutto l'archivio" onMouseDown={e => e.stopPropagation()}>
        <div className="cg-q">
          <Search size={18} strokeWidth={1.5} />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca persone, immobili, contratti, compravendite, pratiche, attività…" aria-label="Cerca"
            onKeyDown={e => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setHi(h => Math.min(voci.length - 1, h + 1));
              }
              else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setHi(h => Math.max(0, h - 1));
              }
              else if (e.key === 'Enter') {
                e.preventDefault();
                apri(voci[hi]);
              }
              else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                chiudi();
              }
            }} />
          <kbd>Esc</kbd>
        </div>
        <div className="cg-lista" ref={listaRef}>
          {voci.map((v, i) => (
            <div key={v.k === 'r' ? `${v.r.tipo}:${v.r.id}` : `v:${v.v}`}>
              {intestazione(v)}
              <div data-i={i} role="option" aria-selected={i === hi} className={`cg-voce${i === hi ? ' hi' : ''}`} onMouseEnter={() => setHi(i)} onMouseDown={e => {
                e.preventDefault();
                apri(v);
              }}>
                <span className="cg-ic">{v.k === 'r' ? ICONE[v.r.tipo] : <Search size={16} strokeWidth={1.5} />}</span>
                <span className="cg-testo">
                  <span className="ellipsis">{v.k === 'r' ? v.r.titolo : v.label}</span>
                  {v.k === 'r' && v.r.sotto && <small className="ellipsis">{v.r.sotto}</small>}
                </span>
              </div>
            </div>
          ))}
          {!q.trim() && <div className="cg-vuoto">Scrivere un nome, un indirizzo, un codice fiscale o un riferimento (es. «CV 003», «Rossi», «via Vittorio»). Invio apre la scheda.</div>}
          {q.trim() && !voci.length && <div className="cg-vuoto">Nessun risultato per «{q.trim()}».</div>}
        </div>
      </div>
    </div>
  );
}
