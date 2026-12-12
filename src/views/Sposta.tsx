// Riordino degli elenchi nelle impostazioni: frecce "sposta su" e "sposta giù".
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

/** Copia dell'elenco con l'elemento `i` spostato di `delta` posizioni (entro i limiti). */
export function sposta<T>(xs: readonly T[], i: number, delta: number): T[] {
  const j = Math.max(0, Math.min(xs.length - 1, i + delta));
  const out = [...xs];
  if (i < 0 || i >= xs.length || j === i)
    return out;
  const [x] = out.splice(i, 1);
  out.splice(j, 0, x);
  return out;
}

/**
 * Pulsanti per spostare la voce `i` di un elenco di `n` voci; `primo` è la prima posizione
 * raggiungibile (es. 1 se la prima voce è fissa). `children` segue le frecce (es. il cestino).
 */
export function Sposta({ i, n, onSposta, primo = 0, nome, children }: {
  i: number;
  n: number;
  onSposta: (delta: number) => void;
  primo?: number;
  nome?: string;
  children?: ReactNode;
}) {
  const fisso = i < primo;
  return (
    <span className="sposta">
      <button type="button" className="icon-btn" title="Sposta su" aria-label={`Sposta su${nome ? ` ${nome}` : ''}`} disabled={fisso || i <= primo} onClick={() => onSposta(-1)}>
        <ArrowUp size={15} strokeWidth={1.5} />
      </button>
      <button type="button" className="icon-btn" title="Sposta giù" aria-label={`Sposta giù${nome ? ` ${nome}` : ''}`} disabled={fisso || i >= n - 1} onClick={() => onSposta(1)}>
        <ArrowDown size={15} strokeWidth={1.5} />
      </button>
      {children}
    </span>
  );
}
