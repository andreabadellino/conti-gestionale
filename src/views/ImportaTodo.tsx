// Importazione dei dati della To-do Conti: proposta all'avvio (una volta) e pulsante nelle Impostazioni.
import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Ctx } from '../ctx';
import { api } from '../api';
import { importaTodo } from '../attivita';

/** Importa il file già letto; restituisce il messaggio da mostrare. */
export function importaDaTodo(ctx: Ctx, json: unknown): string {
  try {
    const e = importaTodo(ctx.data, json, ctx.today);
    ctx.mutate(d => ({ ...d, attivita: e.b.attivita, scad: e.b.scad }));
    const parti = [
      `${e.attivita} attività`,
      e.liste ? `${e.liste} ${e.liste === 1 ? 'lista' : 'liste'}` : '',
      e.etichette ? `${e.etichette} ${e.etichette === 1 ? 'etichetta' : 'etichette'}` : '',
      e.modelli ? `${e.modelli} ${e.modelli === 1 ? 'modello' : 'modelli'}` : '',
      e.regole ? `${e.regole} ${e.regole === 1 ? 'regola' : 'regole'}` : '',
    ].filter(Boolean);
    return `Importate dalla To-do Conti: ${parti.join(', ')}`;
  }
  catch (err) {
    return err instanceof Error ? err.message : 'Il file scelto non è valido.';
  }
}

/** Dalle Impostazioni: cerca il file nei Documenti, altrimenti lo fa scegliere. */
export async function importaTodoManuale(ctx: Ctx) {
  let r = await api.leggiTodo(false);
  if (!r)
    r = await api.leggiTodo(true);
  if (!r)
    return;
  if ('error' in r)
    return ctx.toast(r.error);
  ctx.toast(importaDaTodo(ctx, r.json));
}

export function ImportaTodoAvvio({ ctx, json, chiudi }: { ctx: Ctx; json: { tasks: { done?: boolean; parentId?: string | null }[] }; chiudi: () => void }) {
  const aperte = json.tasks.filter(t => !t.done && !t.parentId).length;
  const totali = json.tasks.filter(t => !t.parentId).length;
  const nonOra = () => chiudi();
  const mai = () => {
    ctx.mutate(d => ({ ...d, scad: { ...d.scad, todo: 'no' } }), { toast: 'Va bene: si può importare in seguito da Impostazioni → Attività' });
    chiudi();
  };
  const importa = () => {
    ctx.toast(importaDaTodo(ctx, json));
    chiudi();
    ctx.vaiA('att-oggi');
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        chiudi();
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [chiudi]);
  return (
    <div className="overlay" style={{ zIndex: 30 }} onClick={nonOra}>
      <div className="modal" role="dialog" aria-label="Importa dalla To-do Conti" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <h3>La To-do Conti entra nel gestionale</h3>
          <button className="icon-btn" aria-label="Chiudi" onClick={nonOra}><X size={18} strokeWidth={1.5} /></button>
        </div>
        <div className="modal-body" style={{ fontSize: 14, lineHeight: 1.55, color: 'var(--ink-700)' }}>
          <p style={{ margin: 0 }}>
            Ho trovato l'archivio della To-do Conti in <b>Documenti\TO-DO CONTI</b> con <b>{totali} attività</b>
            {aperte !== totali ? ` (${aperte} da fare)` : ''}. Le attività ora si gestiscono qui, nella sezione <b>Attività</b>.
          </p>
          <p style={{ margin: 0 }}>
            Importandole, i progetti diventano <b>liste</b> (con le stesse sezioni) e si conservano sotto-attività, commenti,
            etichette, ripetizioni, modelli e regole. Il file della To-do non viene modificato.
          </p>
        </div>
        <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
          <button className="link" onClick={mai}>Non importare</button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-secondary md" onClick={nonOra}>Più tardi</button>
            <button className="btn btn-primary md" onClick={importa}>Importa le attività</button>
          </div>
        </div>
      </div>
    </div>
  );
}
