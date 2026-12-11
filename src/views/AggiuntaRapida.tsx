// Inserimento rapido (tasto Q): una frase in italiano diventa un'attività con data, ora, priorità, lista ed etichette.
import { useEffect, useState } from 'react';
import { CalendarDays, Flag, Hash, Repeat, Tag, X } from 'lucide-react';
import type { Ctx } from '../ctx';
import { aggiungiDaTesto, analizza } from '../attivita';
import type { Attivita } from '../types';

const ICONE = { data: CalendarDays, prio: Flag, lista: Hash, etichetta: Tag, ricorrenza: Repeat };

/** Aggiunge l'attività descritta e la salva; restituisce false se la frase è vuota. */
export function aggiungiTesto(ctx: Ctx, testo: string, base: Partial<Attivita> = {}) {
  const r = aggiungiDaTesto(ctx.data, testo, ctx.today, base);
  if (!r)
    return false;
  ctx.mutate(d => ({ ...d, attivita: r.b.attivita, scad: r.b.scad }), { toast: r.msg });
  return true;
}

/** Anteprima di ciò che è stato riconosciuto nella frase. */
export function Riconosciuti({ ctx, testo }: { ctx: Ctx; testo: string }) {
  const p = analizza(testo, ctx.data.scad, ctx.today);
  if (!p.chips.length)
    return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {p.chips.map((c, i) => {
        const I = ICONE[c.tipo];
        return (
          <span key={i} className="pill" style={{ background: 'var(--paper-100)', color: 'var(--ink-700)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <I size={12} strokeWidth={1.75} />{c.testo}
          </span>
        );
      })}
    </div>
  );
}

/** Campo di inserimento in linea ("Aggiungi attività… e premi Invio"). */
export function CampoRapido({ ctx, base, placeholder }: { ctx: Ctx; base?: Partial<Attivita>; placeholder: string }) {
  const [testo, setTesto] = useState('');
  return (
    <div className="stack" style={{ gap: 6 }}>
      <input
        className="input dashed"
        value={testo}
        onChange={e => setTesto(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && aggiungiTesto(ctx, testo, base))
            setTesto('');
        }}
        placeholder={placeholder}
      />
      {testo.trim() && <Riconosciuti ctx={ctx} testo={testo} />}
    </div>
  );
}

export function AggiuntaRapida({ ctx, base, chiudi }: { ctx: Ctx; base?: Partial<Attivita>; chiudi: () => void }) {
  const [testo, setTesto] = useState('');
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
  const aggiungi = () => {
    if (aggiungiTesto(ctx, testo, base))
      chiudi();
  };
  return (
    <div className="overlay" style={{ alignItems: 'flex-start', paddingTop: '14vh' }} onClick={chiudi}>
      <div className="modal" role="dialog" aria-label="Aggiunta rapida" style={{ maxWidth: 620 }} onClick={e => e.stopPropagation()}>
        <div className="modal-body" style={{ gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              className="input"
              style={{ height: 46, fontSize: 16, flex: 1 }}
              autoFocus
              value={testo}
              onChange={e => setTesto(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && aggiungi()}
              placeholder="es. Chiamare il proprietario domani alle 9 p1 @telefonate"
            />
            <button className="icon-btn" aria-label="Chiudi" onClick={chiudi}><X size={18} strokeWidth={1.5} /></button>
          </div>
          <Riconosciuti ctx={ctx} testo={testo} />
          <span className="note" style={{ lineHeight: 1.5 }}>
            Data: <b>oggi</b>, <b>domani</b>, <b>venerdì</b>, <b>tra 3 giorni</b>, <b>15 marzo</b>, <b>15/3</b> · Ora: <b>alle 9</b>, <b>15:30</b> ·
            Ripetizione: <b>ogni lunedì</b>, <b>ogni mese</b> · Priorità: <b>p1</b>…<b>p4</b> · Lista: <b>#nome</b> · Etichetta: <b>@nome</b>
          </span>
        </div>
        <div className="modal-foot" style={{ paddingTop: 0 }}>
          <button className="btn btn-secondary md" onClick={chiudi}>Annulla</button>
          <button className="btn btn-primary md" disabled={!testo.trim()} onClick={aggiungi}>Aggiungi attività</button>
        </div>
      </div>
    </div>
  );
}
