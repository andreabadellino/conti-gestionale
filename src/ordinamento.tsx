// Stato persistente in localStorage e ordinamento delle tabelle.
import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';

/**
 * Come useState, ma il valore viene salvato in localStorage con la chiave data
 * e unito ai valori predefiniti alla lettura (per i campi aggiunti in versioni successive).
 */
export function usePersistente<T>(chiave: string, predefinito: T): [T, (v: T) => void] {
  const [valore, setValore] = useState<T>(() => {
    try {
      const s = localStorage.getItem(chiave);
      if (!s) return predefinito;
      const v = JSON.parse(s);
      // oggetti: unisce ai predefiniti (chiavi aggiunte in versioni successive); valori semplici: così come sono
      const oggetto = (x: unknown) => !!x && typeof x === 'object' && !Array.isArray(x);
      if (oggetto(predefinito)) return oggetto(v) ? ({ ...predefinito, ...v } as T) : predefinito;
      return typeof v === typeof predefinito ? (v as T) : predefinito;
    } catch {
      return predefinito;
    }
  });
  return [valore, (v: T) => {
    setValore(v);
    try {
      localStorage.setItem(chiave, JSON.stringify(v));
    } catch { /* ignora */ }
  }];
}

/** Ordine di una tabella: colonna e verso. */
export interface Ordine<K extends string = string> { chiave: K; desc: boolean }

/** Confronto per l'ordinamento: numerico tra numeri, altrimenti alfabetico italiano (senza maiuscole, numeri naturali). */
export const confronta = (a: string | number, b: string | number) => {
  if (typeof a === 'number' && typeof b === 'number')
    return a - b;
  return String(a).localeCompare(String(b), 'it', { sensitivity: 'base', numeric: true });
};

/** Intestazione di colonna cliccabile: ordina per la colonna, un secondo clic inverte il verso. */
export function ThOrdina<K extends string>({ k, label, ordine, setOrdine, destra, descPrima }: {
  k: K;
  label: string;
  ordine: Ordine<K>;
  setOrdine: (o: Ordine<K>) => void;
  /** Allineata a destra (importi). */
  destra?: boolean;
  /** Al primo clic ordina in modo decrescente. */
  descPrima?: boolean;
}) {
  const attiva = ordine.chiave === k;
  return (
    <button
      className={`th-sort${attiva ? ' on' : ''}${destra ? ' r' : ''}`}
      onClick={() => setOrdine(attiva ? { chiave: k, desc: !ordine.desc } : { chiave: k, desc: !!descPrima })}
      title={`Ordina per ${label.toLowerCase()}`}
    >
      {label}
      {attiva && (ordine.desc ? <ArrowDown size={12} strokeWidth={2} /> : <ArrowUp size={12} strokeWidth={2} />)}
    </button>
  );
}
