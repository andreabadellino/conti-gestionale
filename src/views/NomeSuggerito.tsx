// Casella del nominativo con i suggerimenti della rubrica: scegliendo una persona già nota
// se ne riportano i dati (codice fiscale, telefono, email, residenza).
import { useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { AppData } from '../types';
import { rubrica, ruoliPersona, suggerisci } from '../rubrica';
import type { Persona } from '../rubrica';

export function NomeSuggerito({ data, value, onChange, onScegli, placeholder, className = 'input', autoFocus, escludi }: {
  data: AppData;
  value: string;
  onChange: (v: string) => void;
  onScegli: (p: Persona) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  /** Non suggerire la persona con questa chiave (es. la scheda che si sta modificando). */
  escludi?: (p: Persona) => boolean;
}) {
  const persone = useMemo(() => rubrica(data), [data]);
  const [aperto, setAperto] = useState(false);
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const sugg = aperto ? suggerisci(persone, value).filter(p => !escludi?.(p)) : [];
  // se il nome scritto è già esattamente quello della persona suggerita, non serve proporla
  const lista = sugg.length === 1 && sugg[0].nome === value ? [] : sugg;
  const posiziona = (el: HTMLInputElement) => {
    const r = el.getBoundingClientRect();
    const sotto = window.innerHeight - r.bottom;
    setPos(sotto > 220 ? { left: r.left, top: r.bottom + 4, width: Math.max(r.width, 340) } : { left: r.left, bottom: window.innerHeight - r.top + 4, width: Math.max(r.width, 340) });
  };
  const scegli = (p: Persona) => {
    onScegli(p);
    setAperto(false);
  };
  const tasti = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!lista.length)
      return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi(h => Math.min(lista.length - 1, h + 1));
    }
    else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi(h => Math.max(0, h - 1));
    }
    else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      scegli(lista[Math.min(hi, lista.length - 1)]);
    }
    else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      setAperto(false);
    }
  };
  return (
    <>
      <input className={className} value={value} placeholder={placeholder} autoFocus={autoFocus} autoComplete="off"
        onChange={e => {
          onChange(e.target.value);
          setAperto(true);
          setHi(0);
          posiziona(e.target);
        }}
        onFocus={e => posiziona(e.target)}
        onBlur={() => setAperto(false)}
        onKeyDown={tasti} />
      {lista.length > 0 && pos && (
        <div className="nome-sugg" style={pos} role="listbox">
          <div className="nome-sugg-h">Dalla rubrica</div>
          {lista.map((p, i) => (
            <button key={p.chiave} type="button" className={i === hi ? 'hi' : ''} onMouseEnter={() => setHi(i)} onMouseDown={e => {
              e.preventDefault();
              scegli(p);
            }}>
              <span>{p.nome}</span>
              <small>{[ruoliPersona(p).join(', '), p.doc, p.tel].filter(Boolean).join(' · ')}</small>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
