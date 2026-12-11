// Pulsante "Nuovo" della barra laterale con il menu a tendina delle creazioni rapide.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown, Plus } from 'lucide-react';

export interface VoceMenuNuovo {
  icon: ReactNode;
  label: string;
  /** Scorciatoia da tastiera mostrata a destra. */
  tasto?: string;
  azione: () => void;
}

export function MenuNuovo({ voci }: { voci: VoceMenuNuovo[] }) {
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const [evidenziata, setEvidenziata] = useState(0);
  const bottoneRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const chiudi = () => setPos(null);

  useEffect(() => {
    if (!pos) return;
    const fuori = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !bottoneRef.current?.contains(e.target as Node)) chiudi();
    };
    const tasti = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        chiudi();
        bottoneRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setEvidenziata(i => (i + 1) % voci.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setEvidenziata(i => (i - 1 + voci.length) % voci.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        chiudi();
        voci[evidenziata]?.azione();
      }
    };
    document.addEventListener('mousedown', fuori, true);
    window.addEventListener('keydown', tasti, true);
    return () => {
      document.removeEventListener('mousedown', fuori, true);
      window.removeEventListener('keydown', tasti, true);
    };
  }, [pos, evidenziata, voci]);

  const apri = () => {
    const r = bottoneRef.current?.getBoundingClientRect();
    if (r) {
      setEvidenziata(0);
      setPos({ left: r.left, top: r.bottom + 4, width: Math.max(r.width, 250) });
    }
  };

  return (
    <>
      <button ref={bottoneRef} className={`btn-nuovo${pos ? ' on' : ''}`} aria-haspopup="menu" aria-expanded={!!pos} onClick={() => (pos ? chiudi() : apri())}>
        <Plus size={17} strokeWidth={1.75} /><span>Nuovo</span><ChevronDown size={16} strokeWidth={1.5} />
      </button>
      {pos && (
        <div ref={menuRef} className="menu-nuovo" role="menu" style={pos}>
          {voci.map((v, i) => (
            <button
              key={v.label}
              role="menuitem"
              className={i === evidenziata ? 'hi' : ''}
              onMouseEnter={() => setEvidenziata(i)}
              onClick={() => { chiudi(); v.azione(); }}
            >
              {v.icon}<span>{v.label}</span>{v.tasto && <small>{v.tasto}</small>}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
