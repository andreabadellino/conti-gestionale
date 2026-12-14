// Locazioni · Adempimenti: le azioni da presidiare sui contratti, raggruppate per urgenza.
import { useState } from 'react';
import type { ReactNode } from 'react';
import { CalendarPlus, ChevronRight, Plus, Printer, Scale, Search } from 'lucide-react';
import type { Ctx } from '../App';
import type { StatoAdempimento } from '../types';
import { fmtD, fmtE2 } from '../logic';
import type { AdRef } from '../locazioni';
import { GRUPPI_URGENZA, STATO_AD, TIPI_CON_IMPOSTA, TIPI_DOPO_CESSAZIONE, etichettaImmobile, impostaAdempimento, labelAdempimento, tuttiAdempimenti, urgenza } from '../locazioni';
import { usePersistente } from '../ordinamento';

/** Badge dello stato dell'adempimento: al clic passa allo stato successivo. */
export function BadgeStato({ ctx, r }: { ctx: Ctx; r: AdRef }) {
  const st = STATO_AD[r.a.stato];
  return (
    <button className="ad-badge" style={{ color: st.color, background: st.bg, borderColor: r.a.stato === 'da_fare' ? 'rgba(26,23,20,0.12)' : 'transparent' }}
      title="Clic per cambiare stato" onClick={e => { e.stopPropagation(); ctx.loc.cicla(r.c.id, r.a.id); }}>
      <i style={{ background: st.color }} />{st.label}
    </button>
  );
}

/**
 * Riga di un adempimento. Con `contesto` (elenco generale) mostra proprietari, immobile e inquilini e apre il contratto;
 * senza (scheda del contratto) mostra le note e l'imposta, e apre la modifica dell'adempimento.
 */
export function RigaAdempimento({ ctx, r, contesto = true, extra }: { ctx: Ctx; r: AdRef; contesto?: boolean; extra?: ReactNode }) {
  const u = urgenza(r.a, ctx.today);
  const locCfg = ctx.data.locCfg;
  const conImposta = TIPI_CON_IMPOSTA.includes(r.a.tipo);
  const imposta = conImposta && r.a.stato !== 'completato' ? impostaAdempimento(r.c, r.a, r.imm, ctx.data.fisco) : null;
  // la tardiva registrazione ha la sanzione anche con la cedolare; gli altri versamenti solo se c'è imposta
  const ravvedibile = conImposta && r.a.stato !== 'completato' && r.a.scadenza < ctx.today && (r.a.tipo === 'registrazione' || (imposta ?? 0) > 0);
  return (
    <div className="ad-riga" onClick={() => {
      if (contesto) return ctx.loc.apri('contratto', r.c.id);
      return ctx.loc.modifica('adempimento', r.a.id, r.c.id);
    }}>
      <span className="ad-dot" style={{ background: u.color }} />
      <div className="stack" style={{ flex: 1, minWidth: 0 }}>
        <span className="ellipsis" style={{ fontWeight: 500 }}>{labelAdempimento(locCfg, r.a)}</span>
        <span className="small muted ellipsis">
          {contesto
            ? `${r.propNomi} · ${etichettaImmobile(r.imm)}${r.inqs.length ? ` · ${r.inqNomi}` : ''}`
            : [r.a.note, imposta == null || (imposta === 0 && r.a.tipo !== 'imposta') ? '' : `imposta ${fmtE2(imposta)}`].filter(Boolean).join(' · ') || '—'}
        </span>
      </div>
      {contesto && <span className="mono ad-reg">{r.c.codiceReg || r.c.rif}</span>}
      <div className="stack" style={{ alignItems: 'flex-end', width: 120, flex: 'none' }}>
        <span style={{ fontSize: 13 }}>{fmtD(r.a.scadenza)}</span>
        <span className="small" style={{ color: u.color }}>{u.label}</span>
      </div>
      {ravvedibile && (
        <button className="btn btn-secondary xs" title="Calcola sanzione ridotta, interessi e righe F24 del ravvedimento"
          onClick={e => { e.stopPropagation(); ctx.loc.ravvedimento(r.c.id, r.a.id); }}>
          <Scale size={13} strokeWidth={1.5} />Ravvedimento
        </button>
      )}
      {extra}
      <BadgeStato ctx={ctx} r={r} />
      <button className="icon-btn" title="Esporta promemoria per il calendario (.ics)" aria-label="Esporta promemoria .ics"
        onClick={e => { e.stopPropagation(); ctx.loc.ics([r]); }}>
        <CalendarPlus size={16} strokeWidth={1.5} />
      </button>
      {contesto ? <ChevronRight size={16} strokeWidth={1.5} style={{ color: 'var(--ink-300)', flex: 'none' }} /> : <span style={{ width: 16 }} />}
    </div>
  );
}

type FiltroAdempimenti = 'presidiare' | StatoAdempimento;

const FILTRI: [FiltroAdempimenti, string][] = [
  ['presidiare', 'Da presidiare'],
  ['da_fare', 'Da fare'],
  ['in_corso', 'In corso'],
  ['completato', 'Completate'],
];

/** Orizzonte delle scadenze future mostrate (0 = tutte); le scadute si vedono sempre. */
const ORIZZONTI: [number, string][] = [[30, '30 giorni'], [60, '60 giorni'], [90, '90 giorni'], [0, 'Tutte']];

export function LocAdempimenti({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const [{ filtro }, setFiltri] = usePersistente<{ filtro: FiltroAdempimenti }>('filtri-adempimenti', { filtro: 'presidiare' });
  const [q, setQ] = useState('');
  const [{ giorni }, setOrizzonte] = usePersistente<{ giorni: number }>('orizzonte-adempimenti', { giorni: 30 });
  const conOrizzonte = filtro !== 'completato' && giorni > 0;
  // dei contratti cessati restano gli adempimenti già avviati o completati e quelli della chiusura (risoluzione RLI…)
  const tutti: AdRef[] = tuttiAdempimenti(data.loc).filter((r: AdRef) => r.c.stato === 'attivo' || r.a.stato !== 'da_fare' || TIPI_DOPO_CESSAZIONE.includes(r.a.tipo));
  const conUrgenza = tutti.map(r => ({ r, u: urgenza(r.a, today) }));
  const meseCorrente = today.slice(0, 7);
  const kpi = {
    scadute: conUrgenza.filter(x => x.u.key === 'scadute').length,
    settimana: conUrgenza.filter(x => x.u.key === 'settimana').length,
    mese: conUrgenza.filter(x => x.u.key === 'mese').length,
    fatte: tutti.filter(r => r.a.stato === 'completato' && r.a.completatoIl?.startsWith(meseCorrente)).length,
  };
  const cerca = q.trim().toLowerCase();
  const nelFiltro = conUrgenza.filter(({ r }) => {
    if (filtro === 'presidiare' ? r.a.stato === 'completato' : r.a.stato !== filtro) return false;
    return !cerca || `${labelAdempimento(data.locCfg, r.a)} ${r.propNomi} ${r.inqNomi} ${etichettaImmobile(r.imm)} ${r.c.codiceReg} ${r.c.rif} ${r.a.note}`.toLowerCase().includes(cerca);
  });
  const visibili = nelFiltro.filter(x => !conOrizzonte || x.u.giorni <= giorni).sort((x, y) => {
    if (filtro === 'completato') return (y.r.a.completatoIl || '').localeCompare(x.r.a.completatoIl || '');
    return x.r.a.scadenza.localeCompare(y.r.a.scadenza);
  });
  const oltre = nelFiltro.length - visibili.length;
  const gruppi = GRUPPI_URGENZA.map(g => ({ ...g, label: g.key === 'prossime' && conOrizzonte ? `Entro ${giorni} giorni` : g.label, items: visibili.filter(x => x.u.key === g.key) })).filter(g => g.items.length);

  const riquadro = (n: number, label: string, color: string) => (
    <div className="card ad-kpi" style={{ borderLeftColor: color }}>
      <span className="ad-kpi-n" style={{ color }}>{n}</span>
      <span className="ad-kpi-l">{label}</span>
    </div>
  );

  return (
    <div className="view g28">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Locazioni</span>
          <h1 className="h1">Adempimenti</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>Le azioni da presidiare, ordinate per urgenza — clic sullo stato per aggiornarlo.</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary pg-btn" onClick={() => ctx.stampaElenco({
            titolo: 'Adempimenti', intestazione: [`${visibili.length} adempimenti${conOrizzonte ? ` · scadute ed entro ${giorni} giorni` : ''}${cerca ? ` · ricerca "${q}"` : ''}`],
            cols: ['Scadenza', 'Adempimento', 'Contratto', 'Immobile', 'Proprietari', 'Stato', 'Note'],
            righe: [...visibili].sort((x, y) => x.r.a.scadenza.localeCompare(y.r.a.scadenza)).map(({ r }) => [fmtD(r.a.scadenza), labelAdempimento(data.locCfg, r.a), r.c.rif, etichettaImmobile(r.imm), r.propNomi, STATO_AD[r.a.stato].label, r.a.note]),
          })}><Printer size={16} strokeWidth={1.5} />Stampa</button>
          <button className="btn btn-primary" onClick={() => ctx.loc.nuovo('contratto')}><Plus size={16} strokeWidth={1.5} />Nuovo contratto</button>
        </div>
      </header>

      <div className="ad-kpis">
        {riquadro(kpi.scadute, 'Scadute', 'var(--danger)')}
        {riquadro(kpi.settimana, 'Questa settimana', 'var(--warning)')}
        {riquadro(kpi.mese, 'Entro il mese', 'var(--info)')}
        {riquadro(kpi.fatte, 'Completate nel mese', 'var(--success)')}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="seg">
          {FILTRI.map(([k, label]) => <button key={k} className={filtro === k ? 'on' : ''} onClick={() => setFiltri({ filtro: k })}>{label}</button>)}
        </div>
        {filtro !== 'completato' && (
          <div className="seg-soft" title="Scadenze future mostrate (le scadute si vedono sempre)">
            {ORIZZONTI.map(([n, label]) => <button key={n} className={giorni === n ? 'on' : ''} onClick={() => setOrizzonte({ giorni: n })}>{label}</button>)}
          </div>
        )}
        <div className="search">
          <Search size={16} strokeWidth={1.5} />
          <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca proprietario, inquilino, via, cod. registrazione…" />
        </div>
        {visibili.length > 0 && filtro !== 'completato' && (
          <button className="btn btn-secondary sm" style={{ marginLeft: 'auto' }} onClick={() => ctx.loc.ics(visibili.map(x => x.r))}>
            <CalendarPlus size={15} strokeWidth={1.5} />Esporta in calendario ({visibili.length})
          </button>
        )}
      </div>

      {data.loc.contratti.length === 0 ? (
        <div className="card" style={{ padding: '40px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <span className="vuoto-corsivo" style={{ padding: 0 }}>Nessun contratto di locazione in archivio.</span>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-primary sm" onClick={() => ctx.loc.nuovo('contratto')}>Inserisci il primo contratto</button>
            <button className="btn btn-secondary sm" onClick={() => ctx.loc.importa()}>Importa da PDF</button>
            <button className="btn btn-secondary sm" onClick={() => ctx.loc.esempi()}>Carica dati di esempio</button>
          </div>
        </div>
      ) : (
        <div className="card">
          {gruppi.map(g => (
            <div key={g.key}>
              <div className="home-gruppo" style={{ paddingTop: 16 }}>
                <span style={{ color: g.color, display: 'flex', alignItems: 'center', gap: 8 }}><i className="ad-dot" style={{ background: g.color }} />{g.label}</span>
                <span className="mono">{g.items.length}</span>
              </div>
              {g.items.map(({ r }) => <RigaAdempimento key={r.a.id} ctx={ctx} r={r} />)}
            </div>
          ))}
          {!gruppi.length && <div className="empty">{cerca ? 'Nessun adempimento corrisponde alla ricerca.' : conOrizzonte && oltre ? `Nessun adempimento entro ${giorni} giorni.` : 'Nessun adempimento in questo stato.'}</div>}
          {conOrizzonte && oltre > 0 && (
            <div className="ad-oltre">
              <span className="small muted">{oltre === 1 ? 'Un altro adempimento scade' : `Altri ${oltre} adempimenti scadono`} oltre i {giorni} giorni.</span>
              <button className="link" onClick={() => setOrizzonte({ giorni: 0 })}>Mostra tutte</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
