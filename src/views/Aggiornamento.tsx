// Avviso di nuova versione: note della versione, download con avanzamento e installazione con un clic.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Download, X } from 'lucide-react';
import { api } from '../api';
import type { Aggiornamento } from '../api';
import type { AppData } from '../types';
import { fmtD } from '../logic';

/** Ogni quanto ricontrollare mentre il programma resta aperto. */
const OGNI = 6 * 60 * 60_000;
const CHIAVE_RINVIO = 'aggiornamento-rinviato';

/** Vero se l'utente ha già rimandato questa versione oggi. */
function rinviato(versione: string, oggi: string) {
  try {
    const r = JSON.parse(localStorage.getItem(CHIAVE_RINVIO) || 'null') as { versione: string; giorno: string } | null;
    return !!r && r.versione === versione && r.giorno === oggi;
  }
  catch {
    return false;
  }
}

/** Controlla gli aggiornamenti all'avvio e poi periodicamente; restituisce quello da proporre. */
export function useAggiornamenti(oggi: string): [Aggiornamento | null, (a: Aggiornamento | null) => void] {
  const [nuovo, setNuovo] = useState<Aggiornamento | null>(null);
  useEffect(() => {
    const agg = api.aggiornamenti;
    if (!agg)
      return;
    let vivo = true;
    const controlla = async () => {
      const r = await agg.controlla();
      if (vivo && r.nuovo && !rinviato(r.nuovo.versione, new Date().toISOString().slice(0, 10)))
        setNuovo(r.nuovo);
    };
    const t = setTimeout(controlla, 8_000);
    const i = setInterval(controlla, OGNI);
    return () => {
      vivo = false;
      clearTimeout(t);
      clearInterval(i);
    };
  }, [oggi]);
  return [nuovo, setNuovo];
}

/** Rende le note della release (markdown semplice: titoli, elenchi, grassetto). */
function Note({ testo }: { testo: string }) {
  const righe = testo.split(/\r?\n/);
  const out: ReactNode[] = [];
  let elenco: string[] = [];
  const grassetto = (s: string) => s.split(/\*\*(.+?)\*\*/g).map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p));
  const chiudiElenco = () => {
    if (elenco.length)
      out.push(<ul key={out.length}>{elenco.map((x, i) => <li key={i}>{grassetto(x)}</li>)}</ul>);
    elenco = [];
  };
  for (const r of righe) {
    const t = r.trim();
    const li = /^[-*]\s+(.*)$/.exec(t);
    if (li) {
      elenco.push(li[1]);
      continue;
    }
    chiudiElenco();
    if (!t)
      continue;
    const h = /^#{1,6}\s+(.*)$/.exec(t);
    out.push(h ? <h4 key={out.length}>{grassetto(h[1])}</h4> : <p key={out.length}>{grassetto(t)}</p>);
  }
  chiudiElenco();
  return <div className="agg-note">{out}</div>;
}

type Fase = { k: 'pronto' } | { k: 'scarica'; pct: number } | { k: 'installa' } | { k: 'errore'; msg: string };

export function AvvisoAggiornamento({ a, data, chiudi }: { a: Aggiornamento; data: AppData; chiudi: () => void }) {
  const [fase, setFase] = useState<Fase>({ k: 'pronto' });
  const agg = api.aggiornamenti;
  useEffect(() => agg?.onProgresso(pct => setFase(f => (f.k === 'scarica' ? { k: 'scarica', pct } : f))), [agg]);
  const mb = a.file.dimensione ? `${Math.round(a.file.dimensione / 1048576)} MB` : '';
  const rimanda = () => {
    localStorage.setItem(CHIAVE_RINVIO, JSON.stringify({ versione: a.versione, giorno: new Date().toISOString().slice(0, 10) }));
    chiudi();
  };
  const installa = async () => {
    if (!agg)
      return;
    setFase({ k: 'scarica', pct: 0 });
    const r = await agg.scarica();
    if ('errore' in r)
      return setFase({ k: 'errore', msg: r.errore });
    setFase({ k: 'installa' });
    // salva subito l'archivio prima che il programma si chiuda
    await api.save(data);
    if (!(await agg.installa()))
      setFase({ k: 'errore', msg: 'Impossibile avviare l\'installazione.' });
  };
  const occupato = fase.k === 'scarica' || fase.k === 'installa';
  return (
    <div className="overlay" onMouseDown={() => !occupato && rimanda()}>
      <div className="modal agg" role="dialog" aria-modal="true" aria-label="Aggiornamento disponibile" onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <div className="stack" style={{ gap: 2 }}>
            <span className="eyebrow">Aggiornamento disponibile</span>
            <h2 className="h2" style={{ fontSize: 24 }}>CONTI Gestionale {a.versione}</h2>
          </div>
          {!occupato && <button className="icon-btn" aria-label="Chiudi" onClick={rimanda}><X size={18} strokeWidth={1.5} /></button>}
        </div>
        <div className="modal-body" style={{ gap: 14 }}>
          {a.data && <span className="small muted">Pubblicata il {fmtD(a.data)}{mb ? ` · ${mb}` : ''}</span>}
          {a.note ? <Note testo={a.note} /> : <span className="small">Nessuna nota per questa versione.</span>}
          <span className="small muted">Prima di installare viene salvata una copia dell'archivio; i dati restano dove sono. Il programma si chiude, si aggiorna e si riapre da solo.</span>
          {fase.k === 'scarica' && (
            <div className="agg-barra" aria-label="Avanzamento download"><i style={{ width: `${fase.pct}%` }} /><span>Download… {fase.pct}%</span></div>
          )}
          {fase.k === 'installa' && <span className="small">Avvio dell'installazione…</span>}
          {fase.k === 'errore' && <span className="err">{fase.msg}</span>}
        </div>
        <div className="modal-foot">
          {!occupato && <button className="btn btn-secondary" onClick={rimanda}>Più tardi</button>}
          <button className="btn btn-primary" disabled={occupato} onClick={installa}><Download size={16} strokeWidth={1.5} />{fase.k === 'errore' ? 'Riprova' : 'Scarica e installa'}</button>
        </div>
      </div>
    </div>
  );
}
