// Riepilogo delle urgenze delle Locazioni mostrato al primo avvio della giornata.
import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { Ctx } from '../ctx';
import { days, fmtD, fmtE2 } from '../logic';
import { contesto, etichettaImmobile, labelAdempimento } from '../locazioni';
import { avvisiAvvio, nomeMeseBreve } from '../incassi';

const CHIAVE = 'avviso-avvio-giorno';

/** Va mostrato oggi? (attivo nelle impostazioni, non ancora visto oggi, qualcosa da segnalare) */
export function avvisoDaMostrare(ctx: Pick<Ctx, 'data' | 'today'>) {
  if (!ctx.data.locCfg.avvisoAvvio)
    return false;
  try {
    if (localStorage.getItem(CHIAVE) === ctx.today)
      return false;
  }
  catch { /* ignora */ }
  return avvisiAvvio(ctx.data.loc, ctx.today).totale > 0;
}

const quando = (scadenza: string, today: string) => {
  const n = days(today, scadenza);
  return n < 0 ? <span style={{ color: 'var(--danger)' }}>{-n === 1 ? '1 giorno' : `${-n} giorni`} di ritardo</span>
    : n === 0 ? <span style={{ color: 'var(--danger)' }}>oggi</span>
      : n === 1 ? 'domani' : `tra ${n} giorni`;
};

export function AvvisoAvvio({ ctx, chiudi }: { ctx: Ctx; chiudi: () => void }) {
  const { data, today } = ctx;
  const av = avvisiAvvio(data.loc, today);
  const fine = () => {
    try { localStorage.setItem(CHIAVE, today); }
    catch { /* ignora */ }
    chiudi();
  };
  const apri = (id: string) => { fine(); ctx.loc.apri('contratto', id); };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); fine(); } };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  });

  const riga = (key: string, id: string, titolo: React.ReactNode, sotto: React.ReactNode, destra: React.ReactNode) => (
    <button key={key} className="avv-riga" onClick={() => apri(id)}>
      <span className="stack" style={{ gap: 2, minWidth: 0 }}>
        <span className="ellipsis">{titolo}</span>
        <span className="small muted ellipsis">{sotto}</span>
      </span>
      <span className="small" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{destra}</span>
    </button>
  );

  return (
    <div className="overlay" onMouseDown={fine}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Da fare oggi" onMouseDown={e => e.stopPropagation()} style={{ maxWidth: 640 }}>
        <div className="modal-head">
          <div className="stack" style={{ gap: 4 }}>
            <h3>Da fare oggi</h3>
            <span className="note">Locazioni · situazione al {fmtD(today)}</span>
          </div>
          <button className="icon-btn" onClick={fine} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
        </div>
        <div className="modal-body avv-body">
          {av.morosi.length > 0 && (
            <section className="avv-sez">
              <h4>Canoni non pagati <span className="muted">· {fmtE2(av.morosi.reduce((t, m) => t + m.totale, 0))}</span></h4>
              {av.morosi.map(m => {
                const cx = contesto(data.loc, m.c);
                return riga(m.c.id, m.c.id, cx.inqNomi, `${etichettaImmobile(cx.imm)} · ${m.rate.map(r => nomeMeseBreve(r.mese)).join(', ')}`,
                  <><b>{fmtE2(m.totale)}</b><br /><span style={{ color: 'var(--danger)' }}>{m.giorni} gg di ritardo</span></>);
              })}
            </section>
          )}
          {av.disdette.length > 0 && (
            <section className="avv-sez">
              <h4>Disdette da inviare</h4>
              {av.disdette.map(r => riga(r.a.id, r.c.id, etichettaImmobile(r.imm), `${r.propNomi} → ${r.inqNomi} · scadenza contratto ${fmtD(r.c.scadenza)}`,
                <>entro il {fmtD(r.a.scadenza)}<br />{quando(r.a.scadenza, today)}</>))}
            </section>
          )}
          {av.fiscali.length > 0 && (
            <section className="avv-sez">
              <h4>Imposte e registrazioni</h4>
              {av.fiscali.map(r => riga(r.a.id, r.c.id, labelAdempimento(data.locCfg, r.a), `${etichettaImmobile(r.imm)} · ${r.c.rif}`,
                <>{fmtD(r.a.scadenza)}<br />{quando(r.a.scadenza, today)}</>))}
            </section>
          )}
        </div>
        <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
          <span className="small muted">Si disattiva in Impostazioni › Locazioni.</span>
          <div style={{ display: 'flex', gap: 8 }}>
            {av.morosi.length > 0 && <button className="btn btn-secondary" onClick={() => { fine(); ctx.vaiA('loc-incassi'); }}>Incassi canoni</button>}
            <button className="btn btn-primary" onClick={fine}>Ho capito</button>
          </div>
        </div>
      </div>
    </div>
  );
}
