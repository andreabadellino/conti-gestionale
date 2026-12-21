// Casella di scelta con ricerca (combobox): elenco a comparsa filtrabile, gruppi, voce vuota e aggiunta di nuovi valori.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ChevronDown, Plus, Search, X } from 'lucide-react';

export interface OpzioneCerca {
  value: string;
  label: string;
  /** Dettaglio mostrato sotto l'etichetta (es. codice fiscale, indirizzo). */
  sub?: string;
  /** Intestazione del gruppo: le opzioni consecutive dello stesso gruppo stanno sotto un'unica intestazione. */
  gruppo?: string;
  /** Mostrata solo quando si scrive qualcosa nella ricerca (elenchi lunghi di proposte). */
  soloCercando?: boolean;
}

/** Testo senza accenti e in minuscolo, per la ricerca. */
const normale = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Massimo di risultati mostrati. */
const MAX = 300;

type Voce = { t: 'vuoto' } | { t: 'opt'; o: OpzioneCerca } | { t: 'add' };

interface Posizione {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxH: number;
}

export function Cerca({ value, options, onChange, placeholder = 'Seleziona…', vuoto, onAdd, addLabel = 'Aggiungi', disabled, ariaLabel, testo }: {
  value: string;
  options: OpzioneCerca[];
  onChange: (v: string) => void;
  placeholder?: string;
  /** Etichetta della voce vuota (se presente si può togliere la scelta). */
  vuoto?: string;
  /** Aggiunge un valore non presente nell'elenco. */
  onAdd?: (testo: string) => void;
  addLabel?: string;
  disabled?: boolean;
  ariaLabel?: string;
  /** Mostra il valore anche se non è tra le opzioni (testo libero). */
  testo?: boolean;
}) {
  const [aperto, setAperto] = useState(false);
  const [q, setQ] = useState('');
  const [evidenziata, setEvidenziata] = useState(0);
  const [pos, setPos] = useState<Posizione | null>(null);
  const trigRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const scelta = options.find(o => o.value === value);
  const filtrate = useMemo(() => {
    const parole = normale(q).split(/\s+/).filter(Boolean);
    return (parole.length ? options.filter(o => {
      const t = normale(`${o.label} ${o.sub || ''} ${o.gruppo || ''}`);
      return parole.every(p => t.includes(p));
    }) : options.filter(o => !o.soloCercando)).slice(0, MAX);
  }, [q, options]);
  const esiste = options.some(o => normale(o.label) === normale(q.trim()));
  const voci: Voce[] = [
    ...(vuoto && !q ? [{ t: 'vuoto' } as const] : []),
    ...filtrate.map(o => ({ t: 'opt', o }) as const),
    ...(onAdd && q.trim() && !esiste ? [{ t: 'add' } as const] : []),
  ];
  /** Posiziona l'elenco sotto il pulsante, o sopra se sotto non c'è spazio. */
  const posiziona = () => {
    const r = trigRef.current?.getBoundingClientRect();
    if (!r)
      return;
    const sotto = window.innerHeight - r.bottom - 12;
    const sopra = r.top - 12;
    const giu = sotto >= 240 || sotto >= sopra;
    setPos({
      left: r.left,
      width: Math.max(r.width, 260),
      ...(giu ? { top: r.bottom + 4 } : { bottom: window.innerHeight - r.top + 4 }),
      maxH: Math.min(340, giu ? sotto : sopra),
    });
  };
  useLayoutEffect(() => {
    if (aperto)
      posiziona();
  }, [aperto]);
  useEffect(() => {
    if (!aperto)
      return;
    const fuori = (e: MouseEvent) => {
      if (!popRef.current?.contains(e.target as Node) && !trigRef.current?.contains(e.target as Node))
        setAperto(false);
    };
    const scorri = (e: Event) => {
      if (!popRef.current?.contains(e.target as Node))
        setAperto(false);
    };
    document.addEventListener('mousedown', fuori, true);
    window.addEventListener('scroll', scorri, true);
    window.addEventListener('resize', posiziona);
    return () => {
      document.removeEventListener('mousedown', fuori, true);
      window.removeEventListener('scroll', scorri, true);
      window.removeEventListener('resize', posiziona);
    };
  }, [aperto]);
  useEffect(() => {
    setEvidenziata(0);
  }, [q]);
  useEffect(() => {
    listaRef.current?.querySelector(`[data-i="${evidenziata}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [evidenziata]);
  const apri = () => {
    if (!disabled) {
      setQ('');
      setAperto(true);
    }
  };
  const scegli = (i: number) => {
    const v = voci[i];
    if (!v)
      return;
    if (v.t === 'vuoto')
      onChange('');
    else if (v.t === 'opt')
      onChange(v.o.value);
    else
      onAdd?.(q.trim());
    setAperto(false);
    trigRef.current?.focus();
  };
  const tasti = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setEvidenziata(h => Math.min(voci.length - 1, h + 1));
    }
    else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setEvidenziata(h => Math.max(0, h - 1));
    }
    else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      scegli(evidenziata);
    }
    else if (e.key === 'Escape') {
      // non chiude la finestra che contiene la casella
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      setAperto(false);
      trigRef.current?.focus();
    }
    else if (e.key === 'Tab')
      setAperto(false);
  };
  const mostrato = scelta ? scelta.label : testo && value ? value : '';
  let gruppoPrec: string | undefined;
  return (
    <>
      <button ref={trigRef} type="button" className={`cerca-trig${aperto ? ' on' : ''}`} disabled={disabled} aria-haspopup="listbox" aria-expanded={aperto} aria-label={ariaLabel} onClick={() => {
        if (aperto)
          return setAperto(false);
        return apri();
      }} onKeyDown={e => {
        if (!aperto && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          apri();
        }
        else if (!(aperto || e.key.length !== 1 || e.ctrlKey || e.metaKey)) {
          // un carattere digitato sul pulsante apre l'elenco e inizia la ricerca
          apri();
          setQ(e.key);
          e.preventDefault();
        }
      }}>
        <span className={`cerca-val${mostrato ? '' : ' ph'}`}>{mostrato || (vuoto && !value ? vuoto : placeholder)}{scelta?.sub && <small>{scelta.sub}</small>}</span>
        <ChevronDown size={16} strokeWidth={1.5} />
      </button>
      {aperto && pos && (
        <div ref={popRef} className="cerca-pop" style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }} role="listbox">
          <div className="cerca-q">
            <Search size={15} strokeWidth={1.5} />
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={tasti} placeholder="Cerca…" aria-label="Cerca nell'elenco" />
            {q && <button type="button" className="icon-btn" style={{ width: 24, height: 24 }} aria-label="Cancella ricerca" onClick={() => setQ('')}><X size={13} /></button>}
          </div>
          <div ref={listaRef} className="cerca-lista" style={{ maxHeight: pos.maxH - 50 }}>
            {voci.map((v, i) => {
              const gruppo = v.t === 'opt' && v.o.gruppo && v.o.gruppo !== gruppoPrec ? v.o.gruppo : null;
              if (v.t === 'opt')
                gruppoPrec = v.o.gruppo;
              const sel = (v.t === 'opt' && v.o.value === value) || (v.t === 'vuoto' && !value);
              return (
                <div key={v.t === 'opt' ? `o${v.o.value}` : v.t}>
                  {gruppo && <div className="cerca-gruppo">{gruppo}</div>}
                  <div data-i={i} role="option" aria-selected={v.t === 'opt' ? v.o.value === value : v.t === 'vuoto' && !value} className={`cerca-opt${i === evidenziata ? ' hi' : ''}${sel ? ' sel' : ''}${v.t === 'add' ? ' add' : ''}`} onMouseEnter={() => setEvidenziata(i)} onMouseDown={e => {
                    e.preventDefault();
                    scegli(i);
                  }}>
                    {v.t === 'vuoto' && <span className="muted">{vuoto}</span>}
                    {v.t === 'opt' && <><span>{v.o.label}</span>{v.o.sub && <small>{v.o.sub}</small>}</>}
                    {v.t === 'add' && <span><Plus size={14} strokeWidth={1.75} />{' '}{addLabel} «{q.trim()}»</span>}
                  </div>
                </div>
              );
            })}
            {!voci.length && <div className="cerca-nulla">Nessun risultato{q ? ` per «${q}»` : ''}.</div>}
            {filtrate.length === MAX && <div className="cerca-nulla">Affinare la ricerca per vedere altri risultati.</div>}
          </div>
        </div>
      )}
    </>
  );
}
