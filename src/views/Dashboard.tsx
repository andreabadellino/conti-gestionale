// Pagamenti › Panoramica: rate da fatturare/incassare e fatture in attesa di incasso.
import type { MouseEvent } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { Ctx } from '../App';
import { anniPresenti, arretrati, days, fmtD, fmtE, oggiLabel, praticheAnno, somma, tutteLeVoci, utileVoce } from '../logic';
import type { VoceRef } from '../logic';

/** Scelta dell'anno della panoramica (usata anche in Pratiche). */
export function SceltaAnno({ ctx }: { ctx: Ctx }) {
  return (
    <label className="anno-head">
      Anno
      <select className="select" value={ctx.anno} onChange={e => ctx.setAnno(+e.target.value)}>
        {anniPresenti(ctx.data.pratiche, ctx.today).map(a => <option key={a} value={a}>{a}</option>)}
      </select>
    </label>
  );
}

const GRIGLIA = { gridTemplateColumns: '130px minmax(0,1.5fr) minmax(0,1.1fr) minmax(0,1fr) 100px 150px' };

/** Colonne comuni: pratica, parte, voce e importo. */
function CelleVoce({ x }: { x: VoceRef }) {
  return (
    <>
      <div className="stack">
        <span className="ellipsis">{x.p.immobile}</span>
        <span className="mono">Rif. {x.p.rif} · {x.p.tipo}</span>
      </div>
      <div className="stack">
        <span>{x.pt.nome}</span>
        <span className="small muted">{x.pt.ruolo}</span>
      </div>
      <div className="stack">
        <span>{x.r.voce}</span>
        <span className="small muted">{x.r.descr}</span>
      </div>
      <span className="amount">{fmtE(x.r.importo)}</span>
    </>
  );
}

/** "1 rata" / "3 rate". */
const plurale = (n: number, uno: string, molti: string) => (n === 1 ? `1 ${uno}` : `${n} ${molti}`);

export function Dashboard({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const { giorniAvviso, usaFatture } = data.preferenze;
  const anno = String(ctx.anno);
  const annoCorrente = today.startsWith(anno);
  const voci = tutteLeVoci(praticheAnno(data.pratiche, ctx.anno), today, usaFatture);
  const arr = arretrati(data.pratiche, ctx.anno, today, usaFatture);
  const aperte = voci.filter(x => x.st === 'dafatturare' || x.st === 'ritardo');
  const imminenti = aperte.filter(x => days(today, x.r.scadenza) <= giorniAvviso).sort((a, b) => (a.r.scadenza < b.r.scadenza ? -1 : +(a.r.scadenza > b.r.scadenza)));
  const oltre = aperte.filter(x => days(today, x.r.scadenza) > giorniAvviso);
  const fatturate = voci.filter(x => x.st === 'fatturata').sort((a, b) => (a.r.fattura!.data < b.r.fattura!.data ? -1 : 1));
  const inRitardo = aperte.filter(x => x.st === 'ritardo');
  const incassate = tutteLeVoci(data.pratiche, today, usaFatture).filter(x => x.r.incasso && x.r.incasso.startsWith(anno));
  const utile = incassate.reduce((t, x) => t + utileVoce(x.r), 0);
  const fattura = (x: VoceRef) => (e: MouseEvent) => {
    e.stopPropagation();
    ctx.openModal({ kind: 'fattura', pid: x.p.id, pi: x.pi, rid: x.r.id });
  };
  const incasso = (x: VoceRef) => (e: MouseEvent) => {
    e.stopPropagation();
    ctx.openModal({ kind: 'incasso', pid: x.p.id, pi: x.pi, rid: x.r.id });
  };
  return (
    <div className="view">
      <header className="page-head" style={{ alignItems: 'flex-end' }}>
        <div className="page-title">
          <span className="eyebrow">Pagamenti · {annoCorrente ? `situazione al ${oggiLabel(today)}` : `anno ${anno} · situazione al ${oggiLabel(today)}`}</span>
          <h1 className="h1">Panoramica {anno}</h1>
        </div>
        <SceltaAnno ctx={ctx} />
      </header>
      {arr.length > 0 && (
        <div className="card arretrati">
          <TriangleAlert size={18} strokeWidth={1.5} />
          <div className="stack" style={{ gap: 4, flex: 1 }}>
            {arr.map(a => (
              <span key={a.anno}>
                Restano da incassare <strong>{fmtE(a.importo)}</strong> su {plurale(a.n, 'rata', 'rate')} di pratiche del {a.anno}.{' '}
                <button className="link" onClick={() => ctx.setAnno(a.anno)}>Vai al {a.anno}</button>
              </span>
            ))}
          </div>
        </div>
      )}
      {usaFatture ? (
        <div className="kpis">
          <div className="card kpi accent">
            <span className="kpi-label">Da fatturare</span>
            <span className="kpi-value">{fmtE(somma(aperte))}</span>
            <span className="note">{plurale(aperte.length, 'rata', 'rate')}{inRitardo.length ? `, di cui ${inRitardo.length} con scadenza superata` : ''}</span>
          </div>
          <div className="card kpi">
            <span className="kpi-label">Fatturato, da incassare</span>
            <span className="kpi-value">{fmtE(somma(fatturate))}</span>
            <span className="note">{plurale(fatturate.length, 'fattura emessa', 'fatture emesse')}</span>
          </div>
          <div className="card kpi">
            <span className="kpi-label">Incassato nel {anno}</span>
            <span className="kpi-value">{fmtE(somma(incassate))}</span>
            <span className="note">di cui utile {fmtE(utile)} · rimborsi {fmtE(somma(incassate) - utile)}</span>
          </div>
        </div>
      ) : (
        <div className="kpis">
          <div className="card kpi accent">
            <span className="kpi-label">Da incassare</span>
            <span className="kpi-value">{fmtE(somma(aperte))}</span>
            <span className="note">{plurale(aperte.length, 'rata da pagare', 'rate da pagare')}</span>
          </div>
          <div className="card kpi">
            <span className="kpi-label">Scaduto, non pagato</span>
            <span className="kpi-value" style={{ color: inRitardo.length ? 'var(--danger)' : undefined }}>{fmtE(somma(inRitardo))}</span>
            <span className="note">{inRitardo.length ? `${plurale(inRitardo.length, 'rata', 'rate')} con scadenza superata` : 'Nessun pagamento in ritardo'}</span>
          </div>
          <div className="card kpi">
            <span className="kpi-label">Incassato nel {anno}</span>
            <span className="kpi-value">{fmtE(somma(incassate))}</span>
            <span className="note">di cui utile {fmtE(utile)} · rimborsi {fmtE(somma(incassate) - utile)}</span>
          </div>
        </div>
      )}
      <section className="section">
        <div className="section-head">
          <h2 className="h2">{usaFatture ? 'Da fatturare' : 'Da incassare'}</h2>
          <span className="note">Rate scadute o in scadenza entro {giorniAvviso} giorni</span>
        </div>
        <div className="card scroll-x">
          <div style={{ minWidth: 820 }}>
            <div className="thead" style={GRIGLIA}>
              <span>Scadenza</span>
              <span>Pratica</span>
              <span>{usaFatture ? 'Parte' : 'Chi deve pagare'}</span>
              <span>Voce</span>
              <span className="r">Importo</span>
              <span />
            </div>
            {imminenti.map(x => {
              const gg = days(today, x.r.scadenza);
              const quando = gg < 0 ? `scaduta da ${-gg} gg` : gg === 0 ? 'scade oggi' : `tra ${gg} gg`;
              const colore = gg < 0 ? 'var(--danger)' : gg <= 7 ? '#7A5718' : 'var(--ink-500)';
              return (
                <div key={x.r.id} className="trow click" style={GRIGLIA} onClick={() => ctx.openPratica(x.p.id)}>
                  <div className="stack">
                    <span>{fmtD(x.r.scadenza)}</span>
                    <span className="small" style={{ color: colore }}>{quando}</span>
                  </div>
                  <CelleVoce x={x} />
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    {usaFatture
                      ? <button className="btn btn-primary sm" onClick={fattura(x)}>Segna fatturata</button>
                      : <button className="btn btn-primary sm" onClick={incasso(x)}>Segna pagata</button>}
                  </div>
                </div>
              );
            })}
            {imminenti.length === 0 && <div className="empty">{usaFatture ? 'Nessuna rata da fatturare' : 'Nessun pagamento atteso'} nei prossimi {giorniAvviso} giorni.</div>}
          </div>
        </div>
        {oltre.length > 0 && <span className="note">{oltre.length === 1 ? 'Altra 1 rata pianificata' : `Altre ${oltre.length} rate pianificate`} oltre i {giorniAvviso} giorni, per {fmtE(somma(oltre))}.</span>}
      </section>
      {usaFatture && (
        <section className="section">
          <div className="section-head">
            <h2 className="h2">In attesa di incasso</h2>
            <span className="note">Fatture emesse non ancora pagate</span>
          </div>
          <div className="card scroll-x">
            <div style={{ minWidth: 820 }}>
              <div className="thead" style={GRIGLIA}>
                <span>Fattura</span>
                <span>Pratica</span>
                <span>Parte</span>
                <span>Voce</span>
                <span className="r">Importo</span>
                <span />
              </div>
              {fatturate.map(x => {
                const gg = days(x.r.fattura!.data, today);
                return (
                  <div key={x.r.id} className="trow click" style={GRIGLIA} onClick={() => ctx.openPratica(x.p.id)}>
                    <div className="stack">
                      <span>n. {x.r.fattura!.n} · {fmtD(x.r.fattura!.data)}</span>
                      <span className="small" style={{ color: gg > 30 ? 'var(--danger)' : 'var(--ink-500)' }}>{gg <= 0 ? 'emessa oggi' : `emessa da ${gg} gg`}</span>
                    </div>
                    <CelleVoce x={x} />
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button className="btn btn-secondary sm" onClick={incasso(x)}>Segna incassata</button>
                    </div>
                  </div>
                );
              })}
              {fatturate.length === 0 && <div className="empty">Tutte le fatture emesse risultano incassate.</div>}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
