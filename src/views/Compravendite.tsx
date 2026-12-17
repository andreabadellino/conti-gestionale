// Compravendite: vista Trattative (colonne per gruppo di fasi o elenco) e scheda della trattativa.
import { NomeSuggerito } from './NomeSuggerito';
import { mancanzeCv } from '../completezza';
import { FiltroDaCompletare, RigaMancanze } from './LocElenchi';
import { useState, type DragEvent, type ReactNode } from 'react';
import { ArrowLeft, Calculator, Check, ChevronRight, FilePenLine, FilePlusCorner, FileText, LayoutGrid, List, Paperclip, Pencil, Plus, Trash, Undo2, X } from 'lucide-react';
import type { Ctx } from '../App';
import type { Compravendita, DocumentoCv, ParteCv, PropostaCv, StatoDoc, VisitaCv } from '../types';
import type { Venditore } from '../calcoli';
import { VENDITORI } from '../calcoli';
import { CATEGORIE_CATASTALI } from '../locazioni';
import { days, fmtD, fmtE, fmtE2, uid } from '../logic';
import { api } from '../api';
import { usePersistente } from '../ordinamento';
import {
  ESITO_PROPOSTA, ESITO_VISITA, FORNITORI, STATO_CV, STATO_DOC,
  costiAcquirente, docDaSollecitare, docMancantiPer, docMancantiProssima, docOk, etichettaCv, fiscaleCv, gruppiFasi,
  indiceFase, indirizzoCv, labelFase, nomiParti, nuovaPropostaCv, nuovaVisita, partiCv, prezzoCv, prossimaFase, scadenzeCv, statoDocumento,
} from '../compravendite';
import { Num } from './ProgettoEditor';
import { AttivitaCollegate } from './AttivitaPratica';

type Fiscale = NonNullable<Compravendita['fiscale']>;
type EsitoVisita = VisitaCv['esito'];
type EsitoProposta = PropostaCv['esito'];
interface FiltriCv { vista: 'colonne' | 'elenco'; agente: string; chiuse: boolean; incompleti: boolean }
interface ScadenzaCv { c: Compravendita; data: string; titolo: string; tipo: string }
interface GruppoFasi { nome: string; fasi: { key: string; label: string; gruppo: string }[] }

/** Etichette brevi delle scadenze (tipo di scadenzeCv). */
const TIPO_SCADENZA: Record<string, string> = {
  incarico: 'Incarico',
  proposta: 'Proposta',
  registrazione: 'Registrazione',
  rogitoEntro: 'Termine rogito',
  rogito: 'Rogito',
  mutuo: 'Delibera mutuo',
  sollecito: 'Sollecito',
};

/** Giorni mancanti a una scadenza, a parole. */
const traGiorni = (n: number): string => {
  if (n < -1) return `scaduta da ${-n} gg`;
  if (n === -1) return 'ieri';
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  return `tra ${n} gg`;
};

/** Colore di una scadenza secondo i giorni mancanti. */
const coloreGiorni = (n: number): string => {
  if (n < 0) return 'var(--danger)';
  if (n <= 7) return 'var(--warning)';
  return 'var(--ink-500)';
};

// ---------- Trattative ----------

export function CvTrattative({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const cfg = data.cvCfg;
  const [filtri, setFiltri] = usePersistente<FiltriCv>('filtri-cv', { vista: 'colonne', agente: '', chiuse: false, incompleti: false });
  const [cerca, setCerca] = useState('');
  const [trascinata, setTrascinata] = useState<string | null>(null);
  const [sopra, setSopra] = useState<string | null>(null);
  const q = cerca.trim().toLowerCase();
  const visibili = data.cv.filter(c =>
    (filtri.chiuse || c.stato === 'attiva' || (c.stato === 'conclusa' && days(c.date[c.fase] || today, today) <= 30))
    && (!filtri.agente || c.agente === filtri.agente)
    && (!filtri.incompleti || mancanzeCv(c).length > 0)
    && (!q || [etichettaCv(c), c.rif, nomiParti(c, 'venditore', ''), nomiParti(c, 'acquirente', ''), c.immobile.tipologia].join(' ').toLowerCase().includes(q)));
  const attive = data.cv.filter(c => c.stato === 'attiva');
  const scadenze: ScadenzaCv[] = scadenzeCv(data.cv, cfg, today);
  const prossimaScadenza = (c: Compravendita) => scadenze.find(s => s.c.id === c.id && s.tipo !== 'sollecito');
  const agenti = [...new Set(data.cv.map(c => c.agente).filter(Boolean))];
  const docMancanti = attive.reduce((t, c) => t + docMancantiProssima(c, cfg).length, 0);
  const rogiti30 = attive.filter(c => c.rogito.data && days(today, c.rogito.data) >= 0 && days(today, c.rogito.data) <= 30).length;
  const incarichiInScadenza = scadenze.filter(s => s.tipo === 'incarico' && days(today, s.data) <= 30).length;
  const provvigioniAttese = attive
    .filter(c => indiceFase(cfg, c.fase) >= indiceFase(cfg, 'accettazione'))
    .reduce((t, c) => t + (c.provvigioneVenditore || 0) + (c.provvigioneAcquirente || 0), 0);

  const kpi = (label: string, valore: string, nota: string, rosso = false) => (
    <div className="card home-kpi" style={{ borderTopColor: 'var(--terracotta-600)' }}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value" style={{ fontSize: 28, color: rosso ? 'var(--danger)' : undefined }}>{valore}</span>
      <span className="note">{nota}</span>
    </div>
  );

  const scheda = (c: Compravendita, tagFase = '') => {
    const mancanti = docMancantiProssima(c, cfg);
    const scad = prossimaScadenza(c);
    const gg = scad ? days(today, scad.data) : 0;
    const daSollecitare = docDaSollecitare(c, cfg, today).length;
    return (
      <article
        key={c.id}
        className="k-card cv-card"
        draggable={c.stato === 'attiva'}
        onClick={() => ctx.cv.apri(c.id)}
        onDragStart={e => {
          setTrascinata(c.id);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', c.id);
        }}
      >
        {tagFase && <span className="cv-fase-tag">{tagFase}</span>}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span className="mono" style={{ fontSize: 11 }}>{c.rif}{c.immobile.comune ? ` · ${c.immobile.comune}` : ''}</span>
          {c.stato !== 'attiva' && <span className="pill" style={{ color: STATO_CV[c.stato].color, background: STATO_CV[c.stato].bg, fontSize: 11 }}>{STATO_CV[c.stato].label}</span>}
        </div>
        <span className="att-title">{indirizzoCv(c)}</span>
        <span className="small muted ellipsis">{nomiParti(c, 'venditore')}{partiCv(c, 'acquirente').length ? ` → ${nomiParti(c, 'acquirente')}` : ''}</span>
        <div className="cv-card-r">
          <span className="amount" style={{ fontSize: 14 }}>{prezzoCv(c) ? fmtE(prezzoCv(c)!) : '—'}</span>
          {c.stato === 'attiva' && (mancanti.length
            ? <span className="cv-chip rosso" title={mancanti.map((d: DocumentoCv) => d.nome).join('\n')}>{mancanti.length}{' doc. mancanti'}</span>
            : <span className="cv-chip verde"><Check size={11} strokeWidth={2.5} />{'Documenti ok'}</span>)}
        </div>
        {filtri.incompleti && <div className="rb-ruoli">{mancanzeCv(c).map(x => <span key={x} className="rb-ruolo rb-manca">{x}</span>)}</div>}
        {(scad || daSollecitare > 0) && c.stato === 'attiva' && (
          <div className="cv-card-foot">
            {scad && <span style={{ color: coloreGiorni(gg) }}>{TIPO_SCADENZA[scad.tipo]}{' '}{fmtD(scad.data).slice(0, 5)}{' · '}{traGiorni(gg)}</span>}
            {daSollecitare > 0 && <span style={{ color: 'var(--warning)' }}>{daSollecitare === 1 ? '1 documento da sollecitare' : `${daSollecitare} documenti da sollecitare`}</span>}
          </div>
        )}
      </article>
    );
  };

  const colonneElenco = '80px minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr) 150px 110px 110px minmax(0,1fr)';

  return (
    <div className="view g24">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">{'Compravendite'}</span>
          <h1 className="h1">{'Trattative'}</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>
            {attive.length === 1 ? '1 trattativa in corso' : `${attive.length} trattative in corso`}{' · '}{data.cv.filter(c => c.stato === 'conclusa').length}{' rogitate'}
          </span>
        </div>
        <button className="btn btn-primary" onClick={() => ctx.cv.nuova()}><Plus size={16} strokeWidth={1.5} />{'Nuova compravendita'}</button>
      </header>
      <div className="home-kpis cv5">
        {kpi('In corso', String(attive.length), `${attive.filter(c => indiceFase(cfg, c.fase) >= indiceFase(cfg, 'compromesso')).length} con compromesso firmato`)}
        {kpi('Documenti mancanti', String(docMancanti), 'per passare alla fase successiva', docMancanti > 0)}
        {kpi('Rogiti nei prossimi 30 giorni', String(rogiti30), attive.filter(c => c.rogito.data).length ? `prossimo il ${fmtD(attive.filter(c => c.rogito.data).map(c => c.rogito.data).sort()[0])}` : 'nessun rogito fissato')}
        {kpi('Incarichi in scadenza', String(incarichiInScadenza), 'entro 30 giorni (o già scaduti)', incarichiInScadenza > 0)}
        {kpi('Provvigioni attese', fmtE(provvigioniAttese), 'trattative con proposta accettata')}
      </div>
      <div className="cv-filtri">
        <input className="input" style={{ width: 280 }} value={cerca} placeholder="Cerca indirizzo, rif., venditore, acquirente…" onChange={e => setCerca(e.target.value)} />
        {agenti.length > 0 && (
          <select className="select" value={filtri.agente} onChange={e => setFiltri({ ...filtri, agente: e.target.value })}>
            <option value="">{'Tutti gli agenti'}</option>
            {agenti.map(a => <option key={a}>{a}</option>)}
          </select>
        )}
        <label className="check"><input type="checkbox" checked={filtri.chiuse} onChange={e => setFiltri({ ...filtri, chiuse: e.target.checked })} />{'Mostra anche concluse, perse e ritirate'}</label>
        <FiltroDaCompletare attivo={filtri.incompleti} n={attive.filter(c => mancanzeCv(c).length).length} onClick={() => setFiltri({ ...filtri, incompleti: !filtri.incompleti })} />
        <div className="seg-soft" style={{ marginLeft: 'auto' }}>
          <button className={filtri.vista === 'colonne' ? 'on' : ''} onClick={() => setFiltri({ ...filtri, vista: 'colonne' })}><LayoutGrid size={14} strokeWidth={1.5} />{'Colonne'}</button>
          <button className={filtri.vista === 'elenco' ? 'on' : ''} onClick={() => setFiltri({ ...filtri, vista: 'elenco' })}><List size={14} strokeWidth={1.5} />{'Elenco'}</button>
        </div>
      </div>
      {filtri.vista === 'colonne' ? (
        <div className="kanban cv-kanban">
          {(gruppiFasi(cfg) as GruppoFasi[]).map(g => {
            const chiavi = g.fasi.map(f => f.key);
            const nelGruppo = visibili
              .filter(c => chiavi.includes(c.fase) && (c.stato === 'attiva' || c.stato === 'conclusa' || filtri.chiuse))
              .sort((a, b) => chiavi.indexOf(a.fase) - chiavi.indexOf(b.fase));
            const totale = nelGruppo.reduce((t, c) => t + (prezzoCv(c) || 0), 0);
            const trascina = {
              onDragOver: (e: DragEvent) => {
                e.preventDefault();
                if (sopra !== g.nome) setSopra(g.nome);
              },
              onDragLeave: () => setSopra(null),
              onDrop: (e: DragEvent) => {
                e.preventDefault();
                const id = trascinata || e.dataTransfer.getData('text/plain');
                setTrascinata(null);
                setSopra(null);
                const c = data.cv.find(x => x.id === id);
                // portata in un'altra colonna: va alla prima fase del gruppo
                if (c && !chiavi.includes(c.fase)) ctx.cv.fase(c.id, chiavi[0]);
              },
            };
            if (nelGruppo.length) {
              return (
                <section key={g.nome} className={`k-col${sopra === g.nome ? ' over' : ''}`} {...trascina}>
                  <div className="k-head"><h2>{g.nome}</h2><span className="mono">{nelGruppo.length}</span></div>
                  <div className="cv-col-sub">{g.fasi.map(f => f.label).join(' · ')}{totale ? ` — ${fmtE(totale)}` : ''}</div>
                  {nelGruppo.map(c => scheda(c, g.fasi.length > 1 ? labelFase(cfg, c.fase) : ''))}
                </section>
              );
            }
            return (
              <div key={g.nome} className={`cv-striscia${sopra === g.nome ? ' over' : ''}`} title={`${g.nome}: ${g.fasi.map(f => f.label).join(', ')} — nessuna trattativa`} {...trascina}>
                <b>{'0'}</b>
                <span>{sopra === g.nome ? `Rilascia: ${g.fasi[0].label}` : g.nome}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card scroll-x">
          <div style={{ minWidth: 1100 }}>
            <div className="thead" style={{ gridTemplateColumns: colonneElenco }}>
              <span>{'Rif.'}</span><span>{'Immobile'}</span><span>{'Venditori'}</span><span>{'Acquirenti'}</span><span>{'Fase'}</span><span className="r">{'Prezzo'}</span><span>{'Documenti'}</span><span>{'Prossima scadenza'}</span>
            </div>
            {visibili.map(c => {
              const mancanti = docMancantiProssima(c, cfg);
              const scad = prossimaScadenza(c);
              return (
                <div key={c.id} className="trow click" style={{ gridTemplateColumns: colonneElenco }} onClick={() => ctx.cv.apri(c.id)}>
                  <span className="mono" style={{ fontSize: 12 }}>{c.rif}</span>
                  <div className="stack">
                    <span className="ellipsis" style={{ fontWeight: 500 }}>{indirizzoCv(c)}</span>
                    <span className="small muted">{[c.immobile.comune, c.immobile.tipologia].filter(Boolean).join(' · ')}</span>
                  </div>
                  <span className="ellipsis">{nomiParti(c, 'venditore')}</span>
                  <span className="ellipsis">{nomiParti(c, 'acquirente')}</span>
                  <span>{c.stato === 'attiva' ? labelFase(cfg, c.fase) : <span className="pill" style={{ color: STATO_CV[c.stato].color, background: STATO_CV[c.stato].bg }}>{STATO_CV[c.stato].label}</span>}</span>
                  <span className="r">{prezzoCv(c) ? fmtE(prezzoCv(c)!) : '—'}</span>
                  <span>{c.stato === 'attiva' ? (mancanti.length ? <span className="cv-chip rosso">{mancanti.length}{' mancanti'}</span> : <span className="cv-chip verde">{'ok'}</span>) : '—'}</span>
                  <span className="small" style={{ color: scad ? coloreGiorni(days(today, scad.data)) : undefined }}>{scad ? `${fmtD(scad.data)} · ${scad.titolo.split(' — ')[0]}` : '—'}</span>
                  {filtri.incompleti && <RigaMancanze xs={mancanzeCv(c)} />}
                </div>
              );
            })}
            {!visibili.length && (
              <div className="empty">
                {data.cv.length
                  ? 'Nessuna trattativa corrisponde ai filtri.'
                  : <>{'Nessuna compravendita. '}<button className="link" onClick={() => ctx.cv.esempi()}>{'Carica dati di esempio'}</button></>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Scheda della trattativa ----------

type TabCv = 'riepilogo' | 'documenti' | 'visite' | 'proposte' | 'attivita' | 'storico';

export function CvScheda({ ctx, c }: { ctx: Ctx; c: Compravendita }) {
  const { data, today } = ctx;
  const cfg = data.cvCfg;
  const [tab, setTab] = usePersistente<{ t: TabCv }>('tab-cv', { t: 'riepilogo' });
  const aggiorna = (fn: (c: Compravendita) => Compravendita, opts?: { toast?: string; differito?: boolean }) => ctx.cv.aggiorna(c.id, fn, opts);
  const iFase = indiceFase(cfg, c.fase);
  const prossima: { key: string; label: string } | undefined = prossimaFase(cfg, c);
  const mancanti: DocumentoCv[] = docMancantiProssima(c, cfg);
  const pratica = data.pratiche.find(p => p.id === c.praticaId);
  const nAttivita = data.attivita.filter(a => a.compravenditaId === c.id && a.status !== 'done').length;
  const nDaAvere = c.documenti.filter(d => !docOk(d)).length;
  const scadenze: ScadenzaCv[] = scadenzeCv([c], cfg, today);

  const chiudi = (stato: 'persa' | 'ritirata') => ctx.openModal({
    kind: 'conferma',
    f: {
      titolo: stato === 'persa' ? 'Segnare la trattativa come persa?' : 'Segnare l\'immobile come ritirato?',
      ok: 'Conferma',
      testo: 'Esce dalle trattative in corso; si può riaprire in qualsiasi momento. Il motivo si può scrivere nelle note.',
    },
    azione: () => aggiorna(x => ({
      ...x,
      stato,
      storico: [...x.storico, { data: today, testo: stato === 'persa' ? 'Trattativa persa' : 'Immobile ritirato dalla vendita' }],
    }), { toast: 'Trattativa chiusa' }),
  });

  const dato = (label: string, valore: ReactNode) => <div><span>{label}</span><span>{valore || '—'}</span></div>;

  const tabs: [TabCv, string][] = [
    ['riepilogo', 'Riepilogo'],
    ['documenti', `Documenti${nDaAvere ? ` (${nDaAvere} da avere)` : ''}`],
    ['visite', `Visite (${c.visite.length})`],
    ['proposte', `Proposte (${c.proposte.length})`],
    ['attivita', `Attività${nAttivita ? ` (${nAttivita})` : ''}`],
    ['storico', 'Storico'],
  ];

  return (
    <div className="view g24">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button className="link muted" style={{ color: 'var(--ink-500)' }} onClick={() => ctx.vaiA('cv-trattative')}><ArrowLeft size={15} strokeWidth={1.5} />{'Trattative'}</button>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-primary sm" onClick={() => ctx.cv.documento(c.id)}><FilePenLine size={15} strokeWidth={1.5} />{'Genera documento'}</button>
          <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.cv.modifica(c.id)}><Pencil size={15} strokeWidth={1.5} />{'Modifica'}</button>
          {c.stato === 'attiva' ? (
            <>
              <button className="btn btn-secondary sm pg-btn" onClick={() => chiudi('persa')}>{'Persa'}</button>
              <button className="btn btn-secondary sm pg-btn" onClick={() => chiudi('ritirata')}>{'Ritirata'}</button>
            </>
          ) : c.stato !== 'conclusa' && (
            <button
              className="btn btn-secondary sm pg-btn"
              onClick={() => aggiorna(x => ({ ...x, stato: 'attiva', storico: [...x.storico, { data: today, testo: 'Trattativa riaperta' }] }), { toast: 'Trattativa riaperta' })}
            >
              <Undo2 size={15} strokeWidth={1.5} />{'Riapri'}
            </button>
          )}
          <button className="btn btn-secondary sm pg-btn" style={{ color: 'var(--danger)' }} onClick={() => ctx.cv.elimina(c.id)}><Trash size={15} strokeWidth={1.5} />{'Elimina'}</button>
        </div>
      </div>
      <div className="stack" style={{ gap: 0 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="eyebrow">{c.rif}{' · '}{c.immobile.tipologia || 'Immobile'}{c.immobile.mq ? ` · mq ${c.immobile.mq}` : ''}</span>
          <span className="pill lg" style={{ color: STATO_CV[c.stato].color, background: STATO_CV[c.stato].bg }}>{c.stato === 'attiva' ? labelFase(cfg, c.fase) : STATO_CV[c.stato].label}</span>
        </div>
        <h1 className="h1" style={{ margin: '8px 0 2px' }}>{etichettaCv(c)}</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{'Venditore '}{nomiParti(c, 'venditore')}{' · Acquirente '}{nomiParti(c, 'acquirente')}{c.agente ? ` · agente ${c.agente}` : ''}</span>
        {(() => {
          const m = c.immobileId ? ctx.data.loc.immobili.find(x => x.id === c.immobileId) : undefined;
          return m
            ? <span className="small" style={{ marginTop: 4 }}><button className="link" onClick={() => ctx.loc.apri('immobile', m.id)}>{'Apri la scheda dell\'immobile'}</button>{m.nome ? <span className="muted">{` · ${m.nome}`}</span> : null}</span>
            : <span className="small muted" style={{ marginTop: 4 }}>{'Immobile non collegato all\'archivio: '}<button className="link" onClick={() => ctx.cv.modifica(c.id)}>{'collegalo dal modulo'}</button></span>;
        })()}
      </div>
      <section className="card cv-fasi">
        <div className="cv-step">
          {cfg.fasi.map((f, i) => {
            const fatto = i < iFase || (i === iFase && c.stato === 'conclusa');
            const ora = i === iFase && c.stato !== 'conclusa';
            const nDoc = docMancantiPer(c, cfg, f.key).filter((d: DocumentoCv) => d.perFase === f.key).length;
            return (
              <button key={f.key} className={`cv-passo${fatto ? ' fatto' : ''}${ora ? ' ora' : ''}`} title={`Porta la trattativa a: ${f.label}`} onClick={() => ctx.cv.fase(c.id, f.key)}>
                <i>{fatto ? <Check size={12} strokeWidth={3} /> : i + 1}</i>
                <span>{f.label}</span>
                <small>{c.date[f.key] && i <= iFase ? fmtD(c.date[f.key]) : nDoc && i > iFase ? `${nDoc} doc.` : ''}</small>
              </button>
            );
          })}
        </div>
        {c.stato === 'attiva' && prossima && (
          <div className="cv-avanza">
            <span className="note">
              {mancanti.length
                ? <>{'Per passare a '}<strong>{prossima.label}</strong>{' '}{mancanti.length === 1 ? 'manca 1 documento' : `mancano ${mancanti.length} documenti`}{': '}{mancanti.slice(0, 4).map(d => d.nome.toLowerCase()).join(', ')}{mancanti.length > 4 ? '…' : ''}{'.'}</>
                : <>{'Tutti i documenti necessari per '}<strong>{prossima.label}</strong>{' sono presenti.'}</>}
            </span>
            <button className="btn btn-primary sm" onClick={() => ctx.cv.fase(c.id, prossima.key)}>{'Passa a «'}{prossima.label}{'»'}<ChevronRight size={15} strokeWidth={1.75} /></button>
          </div>
        )}
      </section>
      <div className="pg-tabs">
        {tabs.map(([k, label]) => <button key={k} className={tab.t === k ? 'on' : ''} onClick={() => setTab({ t: k })}>{label}</button>)}
      </div>
      {tab.t === 'riepilogo' && (
        <div className="cv-grid">
          <section className="card" style={{ padding: '20px 24px' }}>
            <span className="parte-ruolo">{'Trattativa'}</span>
            <div className="lc-dati">
              {dato('Prezzo richiesto', c.prezzoRichiesto != null && fmtE(c.prezzoRichiesto))}
              {dato('Prezzo concordato', c.prezzoTrattato != null && fmtE(c.prezzoTrattato))}
              {dato('Provvigione venditore', c.provvigioneVenditore != null && fmtE(c.provvigioneVenditore))}
              {dato('Provvigione acquirente', c.provvigioneAcquirente != null && fmtE(c.provvigioneAcquirente))}
              {dato('Pratica (Pagamenti)', pratica ? <button className="link" onClick={() => ctx.openPratica(pratica.id)}>{'Rif. '}{pratica.rif}</button> : 'da creare con le provvigioni')}
              {dato('Incarico', c.incarico.scadenza ? `fino al ${fmtD(c.incarico.scadenza)}${c.incarico.esclusiva ? ' · in esclusiva' : ''}` : '')}
              {dato('Compromesso', c.compromesso.data && `firmato il ${fmtD(c.compromesso.data)} · ${c.compromesso.registratoIl ? `registrato il ${fmtD(c.compromesso.registratoIl)}` : 'da registrare'}`)}
              {dato('Caparra confirmatoria', c.compromesso.caparra != null && fmtE(c.compromesso.caparra))}
              {dato('Acconti', c.compromesso.acconti != null && fmtE(c.compromesso.acconti))}
              {dato('Rogito entro', c.compromesso.rogitoEntro && fmtD(c.compromesso.rogitoEntro))}
              {dato('Rogito', c.rogito.data && `${fmtD(c.rogito.data)}${c.rogito.ora ? ` ore ${c.rogito.ora}` : ''}${c.rogito.notaio ? ` · ${c.rogito.notaio}` : ''}`)}
              {dato('Mutuo', c.mutuo.necessario ? `${c.mutuo.banca || 'banca da definire'}${c.mutuo.importo ? ` · ${fmtE(c.mutuo.importo)}` : ''}${c.mutuo.scadenzaDelibera ? ` · delibera entro ${fmtD(c.mutuo.scadenzaDelibera)}` : ''}` : 'non richiesto')}
              {dato('Dati catastali', c.immobile.foglio && `Fg ${c.immobile.foglio} · Part. ${c.immobile.particella || '—'} · Sub ${c.immobile.sub || '—'}${c.immobile.categoria ? ` · ${c.immobile.categoria}` : ''}`)}
              {dato('Classe energetica', c.immobile.classe)}
              {c.note && dato('Note', c.note)}
            </div>
          </section>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(['venditore', 'acquirente'] as const).map(ruolo => (
              <section key={ruolo} className="card" style={{ padding: '18px 22px' }}>
                <span className="parte-ruolo">{ruolo === 'venditore' ? 'Venditori' : 'Acquirenti'}</span>
                {partiCv(c, ruolo).map((p: ParteCv) => (
                  <div key={p.id} className="stack" style={{ marginTop: 8 }}>
                    <span style={{ fontWeight: 500 }}>{p.nome}{p.quota != null && <span className="small muted">{' · quota '}{String(p.quota).replace('.', ',')}{'%'}</span>}</span>
                    <span className="small muted">{[p.doc, p.tel, p.email].filter(Boolean).join(' · ') || '—'}</span>
                  </div>
                ))}
                {!partiCv(c, ruolo).length && <span className="note" style={{ display: 'block', marginTop: 8 }}>{ruolo === 'acquirente' ? 'Non ancora indicato.' : '—'}</span>}
              </section>
            ))}
            <section className="card" style={{ padding: '18px 22px' }}>
              <span className="parte-ruolo">{'Scadenze'}</span>
              {scadenze.map((s, i) => {
                const gg = days(today, s.data);
                return <div key={i} className="cv-scad"><span>{s.titolo}</span><span style={{ color: coloreGiorni(gg) }}>{fmtD(s.data)}{' · '}{traGiorni(gg)}</span></div>;
              })}
              {!scadenze.length && <span className="note" style={{ display: 'block', marginTop: 8 }}>{'Nessuna scadenza.'}</span>}
              {(c.compromesso.data || c.compromesso.caparra != null) && (
                <button className="btn btn-secondary xs" style={{ marginTop: 10 }} onClick={() => ctx.cv.compromesso(c.id)}>
                  <Calculator size={13} strokeWidth={1.5} />{c.compromesso.registratoIl ? 'Imposte del compromesso' : 'Registrazione del compromesso'}
                </button>
              )}
            </section>
            <CostiAcquirente ctx={ctx} c={c} />
          </div>
        </div>
      )}
      {tab.t === 'documenti' && <Documenti ctx={ctx} c={c} />}
      {tab.t === 'visite' && <Visite ctx={ctx} c={c} />}
      {tab.t === 'proposte' && <Proposte ctx={ctx} c={c} />}
      {tab.t === 'attivita' && <AttivitaCollegate ctx={ctx} filtro={a => a.compravenditaId === c.id} extra={{ compravenditaId: c.id }} cosa="alla compravendita" nome={etichettaCv(c)} />}
      {tab.t === 'storico' && (
        <section className="card" style={{ padding: '18px 22px' }}>
          <div className="lc-storico">
            {[...c.storico].reverse().map((s, i) => <div key={i}><span className="mono">{fmtD(s.data)}</span><span>{s.testo}</span></div>)}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- Costi per l'acquirente ----------

function CostiAcquirente({ ctx, c }: { ctx: Ctx; c: Compravendita }) {
  const fiscale: Fiscale = fiscaleCv(c);
  const costi = costiAcquirente(c, ctx.data.fisco);
  const aggiornaFiscale = (patch: Partial<Fiscale>, differito = false) => ctx.cv.aggiorna(c.id, x => ({ ...x, fiscale: { ...fiscaleCv(x), ...patch } }), { differito });
  const imposte = costi.imposte;
  return (
    <section className="card" style={{ padding: '18px 22px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="parte-ruolo">{'Costi per l\'acquirente'}</span>
        <button className="btn btn-secondary xs" onClick={() => ctx.cv.costi(c.id)}><Calculator size={13} strokeWidth={1.5} />{'Dettaglio'}</button>
      </div>
      <div className="cv-costi-opz">
        <select className="select h36" aria-label="Venditore" value={fiscale.venditore} onChange={e => aggiornaFiscale({ venditore: e.target.value as Venditore })}>
          {VENDITORI.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
        </select>
        <label className="calc-check"><input type="checkbox" checked={fiscale.primaCasa} onChange={e => aggiornaFiscale({ primaCasa: e.target.checked })} />{'Prima casa'}</label>
        <label className="calc-check"><input type="checkbox" checked={fiscale.prezzoValore} onChange={e => aggiornaFiscale({ prezzoValore: e.target.checked })} />{'Prezzo-valore'}</label>
      </div>
      {fiscale.pertinenze.map((p, i) => (
        <div key={i} className="calc-unita">
          <select
            className="select h36"
            aria-label={`Categoria pertinenza ${i + 1}`}
            value={p.categoria}
            onChange={e => aggiornaFiscale({ pertinenze: fiscale.pertinenze.map((x, j) => (j === i ? { ...x, categoria: e.target.value } : x)) })}
          >
            {CATEGORIE_CATASTALI.map(cat => <option key={cat} value={cat}>{cat}</option>)}
          </select>
          <label className="calc-inline">
            <span className="small muted">{'Rendita'}</span>
            <Num value={p.rendita} opzionale w={100} onChange={v => aggiornaFiscale({ pertinenze: fiscale.pertinenze.map((x, j) => (j === i ? { ...x, rendita: v } : x)) }, true)} />
          </label>
          <button className="link muted" onClick={() => aggiornaFiscale({ pertinenze: fiscale.pertinenze.filter((_, j) => j !== i) })}>{'Togli'}</button>
        </div>
      ))}
      <div className="cv-costi-r">
        <button className="link" onClick={() => aggiornaFiscale({ pertinenze: [...fiscale.pertinenze, { categoria: 'C/6', rendita: null }] })}>{'+ pertinenza'}</button>
        <label className="calc-inline">
          <span className="small muted">{'Notaio (stima)'}</span>
          <Num value={fiscale.notaio} opzionale w={100} onChange={v => aggiornaFiscale({ notaio: v }, true)} />
        </label>
      </div>
      {imposte ? (
        <div className="cv-costi" style={{ marginTop: 6 }}>
          {imposte.iva > 0 && <div className="cv-scad"><span>{'IVA '}{String(imposte.aliquotaIva).replace('.', ',')}{'%'}</span><span>{fmtE2(imposte.iva)}</span></div>}
          <div className="cv-scad"><span>{'Registro, ipotecaria, catastale'}</span><span>{fmtE2(imposte.registro + imposte.ipotecaria + imposte.catastale)}</span></div>
          {costi.scomputo > 0 && <div className="cv-scad"><span>{'Scomputo imposta pagata sul compromesso'}</span><span>{'− '}{fmtE2(costi.scomputo)}</span></div>}
          {costi.sostitutiva > 0 && <div className="cv-scad"><span>{'Imposta sostitutiva mutuo'}</span><span>{fmtE2(costi.sostitutiva)}</span></div>}
          {costi.provvigione > 0 && <div className="cv-scad"><span>{'Provvigione agenzia'}</span><span>{fmtE2(costi.provvigione)}</span></div>}
          {costi.notaio > 0 && <div className="cv-scad"><span>{'Notaio'}</span><span>{fmtE2(costi.notaio)}</span></div>}
          <div className="cv-scad" style={{ fontWeight: 600 }}><span>{'Totale stimato'}</span><span>{fmtE2(costi.totale)}</span></div>
          <span className="small muted">{imposte.regime}{imposte.note.length ? ` · ${imposte.note.join(' ')}` : ''}</span>
        </div>
      ) : (
        <span className="note" style={{ display: 'block', marginTop: 8 }}>{costi.errore}{' Completa i dati nella scheda (Modifica).'}</span>
      )}
    </section>
  );
}

// ---------- Documenti ----------

function Documenti({ ctx, c }: { ctx: Ctx; c: Compravendita }) {
  const { data, today } = ctx;
  const cfg = data.cvCfg;
  const [soloDaAvere, setSoloDaAvere] = usePersistente<boolean>('cv-doc-solo', false);
  const [nuovo, setNuovo] = useState({ gruppo: 'Immobile', nome: '' });
  const aggiornaDoc = (id: string, fn: (d: DocumentoCv) => DocumentoCv, differito = false) =>
    ctx.cv.aggiorna(c.id, x => ({ ...x, documenti: x.documenti.map(d => (d.id === id ? fn(d) : d)) }), { differito });
  const cambiaStato = (doc: DocumentoCv, stato: StatoDoc) => ctx.cv.aggiorna(c.id, x => ({
    ...x,
    documenti: x.documenti.map(d => (d.id === doc.id ? statoDocumento(d, stato, today) : d)),
    storico: stato === 'ricevuto' && doc.stato !== 'ricevuto' ? [...x.storico, { data: today, testo: `Documento ricevuto: ${doc.nome}` }] : x.storico,
  }));
  const allega = async (doc: DocumentoCv) => {
    const scelti = await api.scegliPdf();
    if (!scelti.length) return;
    const [allegato] = await api.salvaAllegati(c.id, [{ nome: scelti[0].nome, percorso: scelti[0].percorso }]);
    if (allegato) {
      ctx.cv.aggiorna(c.id, x => ({
        ...x,
        documenti: x.documenti.map(d => (d.id === doc.id ? { ...statoDocumento(d, 'ricevuto', today), allegato } : d)),
      }), { toast: 'File allegato' });
    }
  };
  const gruppi = [...new Set([...c.documenti.map(d => d.gruppo), 'Immobile', 'Condominio', 'Venditore', 'Acquirente', 'Altro'])];
  const daRichiedere = c.documenti.filter(d => d.stato === 'mancante');
  const daSollecitare: DocumentoCv[] = docDaSollecitare(c, cfg, today);
  const necessari = c.documenti.filter(d => d.stato !== 'non_necessario').length;
  const ricevuti = c.documenti.filter(d => d.stato === 'ricevuto').length;
  const nuovoDoc = (fornitore: string): DocumentoCv => ({
    id: uid(), gruppo: nuovo.gruppo, nome: nuovo.nome.trim(), stato: 'mancante', fornitore, perFase: '', richiestoIl: null, ricevutoIl: null, note: '',
  });

  return (
    <div className="g24" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="cv-doc-testa">
        <div className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 15 }}>
            <strong>{ricevuti}</strong>{' di '}{necessari}{' documenti ricevuti'}
            {daSollecitare.length ? <span style={{ color: 'var(--warning)' }}>{' · '}{daSollecitare.length}{' da sollecitare (richiesti da più di '}{cfg.giorniSollecito}{' giorni)'}</span> : ''}
          </span>
          <div className="pg-bar" style={{ width: 320, height: 6 }}><div style={{ width: `${necessari ? (ricevuti / necessari) * 100 : 0}%` }} /></div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="check"><input type="checkbox" checked={soloDaAvere} onChange={e => setSoloDaAvere(e.target.checked)} />{'Solo da avere'}</label>
          {daRichiedere.length > 0 && (
            <button
              className="btn btn-secondary sm"
              onClick={() => ctx.cv.aggiorna(c.id, x => ({
                ...x,
                documenti: x.documenti.map(d => (d.stato === 'mancante' ? statoDocumento(d, 'richiesto', today) : d)),
                storico: [...x.storico, { data: today, testo: `Richiesti ${daRichiedere.length} documenti` }],
              }), { toast: 'Documenti segnati come richiesti' })}
            >
              {'Segna i mancanti come richiesti'}
            </button>
          )}
          <button className="btn btn-secondary sm" onClick={() => ctx.cv.documento(c.id, 'richiesta-documenti')}><FileText size={14} strokeWidth={1.5} />{'Lettera di richiesta'}</button>
        </div>
      </div>
      {gruppi.map(g => {
        const docs = c.documenti.filter(d => d.gruppo === g && (!soloDaAvere || !docOk(d)));
        if (!docs.length) return null;
        return (
          <section key={g} className="card">
            <div className="home-gruppo" style={{ padding: '12px 20px' }}>
              <span>{g}</span>
              <span className="mono">{c.documenti.filter(d => d.gruppo === g && docOk(d)).length}{'/'}{c.documenti.filter(d => d.gruppo === g).length}</span>
            </div>
            {docs.map(doc => {
              const giorni = doc.richiestoIl ? days(doc.richiestoIl, today) : 0;
              return (
                <div key={doc.id} className="cv-doc">
                  <div className="stack" style={{ minWidth: 0, gap: 2 }}>
                    <span style={{ fontWeight: 500, textDecoration: doc.stato === 'non_necessario' ? 'line-through' : undefined, color: doc.stato === 'non_necessario' ? 'var(--ink-400)' : undefined }}>{doc.nome}</span>
                    <span className="small muted">
                      {[
                        doc.fornitore && `da ${doc.fornitore}`,
                        doc.perFase && `serve per: ${labelFase(cfg, doc.perFase).toLowerCase()}`,
                        doc.stato === 'richiesto' && doc.richiestoIl && `richiesto il ${fmtD(doc.richiestoIl)}${giorni >= cfg.giorniSollecito ? ` (${giorni} gg fa)` : ''}`,
                        doc.stato === 'ricevuto' && doc.ricevutoIl && `ricevuto il ${fmtD(doc.ricevutoIl)}`,
                      ].filter(Boolean).join(' · ')}
                    </span>
                    <input className="cv-nota" value={doc.note} placeholder="Nota…" onChange={e => aggiornaDoc(doc.id, d => ({ ...d, note: e.target.value }), true)} />
                  </div>
                  <div className="cv-stati">
                    {(Object.keys(STATO_DOC) as StatoDoc[]).map(s => (
                      <button
                        key={s}
                        className={doc.stato === s ? 'on' : ''}
                        style={doc.stato === s ? { color: STATO_DOC[s].color, background: STATO_DOC[s].bg, borderColor: STATO_DOC[s].color } : undefined}
                        onClick={() => cambiaStato(doc, s)}
                      >
                        {STATO_DOC[s].label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    {doc.allegato
                      ? <button className="link xs" title={doc.allegato.nome} onClick={() => doc.allegato && api.apriAllegato(doc.allegato.file)}><Paperclip size={13} />{'Apri'}</button>
                      : <button className="link xs muted" onClick={() => allega(doc)}><Paperclip size={13} />{'Allega'}</button>}
                    <button
                      className="icon-btn"
                      aria-label={`Togli ${doc.nome}`}
                      title="Togli dall'elenco"
                      onClick={() => ctx.cv.aggiorna(c.id, x => ({ ...x, documenti: x.documenti.filter(d => d.id !== doc.id) }))}
                    >
                      <X size={14} strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}
      <div className="card cv-doc-nuovo">
        <select className="select" value={nuovo.gruppo} onChange={e => setNuovo({ ...nuovo, gruppo: e.target.value })}>
          {gruppi.map(g => <option key={g}>{g}</option>)}
        </select>
        <input
          className="input"
          style={{ flex: 1 }}
          value={nuovo.nome}
          placeholder="Altro documento, es. Certificato di destinazione urbanistica"
          onChange={e => setNuovo({ ...nuovo, nome: e.target.value })}
          onKeyDown={e => {
            // con Invio il documento si aggiunge senza fornitore
            if (e.key === 'Enter' && nuovo.nome.trim()) {
              ctx.cv.aggiorna(c.id, x => ({ ...x, documenti: [...x.documenti, nuovoDoc('')] }));
              setNuovo({ ...nuovo, nome: '' });
            }
          }}
        />
        <select className="select" aria-label="Chi lo fornisce" defaultValue="" id="cv-forn">
          {['', ...FORNITORI].map(f => <option key={f} value={f}>{f || 'Fornito da…'}</option>)}
        </select>
        <button
          className="btn btn-primary sm"
          disabled={!nuovo.nome.trim()}
          onClick={() => {
            const fornitore = (document.getElementById('cv-forn') as HTMLSelectElement | null)?.value || '';
            ctx.cv.aggiorna(c.id, x => ({ ...x, documenti: [...x.documenti, nuovoDoc(fornitore)] }), { toast: 'Documento aggiunto' });
            setNuovo({ ...nuovo, nome: '' });
          }}
        >
          <FilePlusCorner size={14} strokeWidth={1.5} />{'Aggiungi'}
        </button>
      </div>
    </div>
  );
}

// ---------- Visite ----------

function Visite({ ctx, c }: { ctx: Ctx; c: Compravendita }) {
  const { today } = ctx;
  const [nuova, setNuova] = useState<VisitaCv>(() => nuovaVisita(today));
  const aggiornaVisite = (fn: (v: VisitaCv[]) => VisitaCv[], toast?: string, differito = false) =>
    ctx.cv.aggiorna(c.id, x => ({ ...x, visite: fn(x.visite) }), { toast, differito });
  const cambia = (id: string, patch: Partial<VisitaCv>, differito = true) =>
    aggiornaVisite(vs => vs.map(v => (v.id === id ? { ...v, ...patch } : v)), undefined, differito);
  const ordinate = [...c.visite].sort((a, b) => b.data.localeCompare(a.data));
  const griglia = { gridTemplateColumns: '130px minmax(0,1.2fr) 140px 160px minmax(0,1.6fr) 36px' };
  const esiti = Object.entries(ESITO_VISITA) as [EsitoVisita, string][];
  return (
    <section className="card">
      <div className="thead" style={griglia}><span>{'Data'}</span><span>{'Cliente'}</span><span>{'Telefono'}</span><span>{'Esito'}</span><span>{'Note'}</span><span /></div>
      {ordinate.map(v => (
        <div key={v.id} className="trow" style={griglia}>
          <input className="input h36" type="date" value={v.data} onChange={e => cambia(v.id, { data: e.target.value })} />
          <input className="input h36" value={v.cliente} onChange={e => cambia(v.id, { cliente: e.target.value })} />
          <input className="input h36" value={v.tel} onChange={e => cambia(v.id, { tel: e.target.value })} />
          <select className="select h36" value={v.esito} onChange={e => cambia(v.id, { esito: e.target.value as EsitoVisita }, false)}>
            {esiti.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <input className="input h36" value={v.note} onChange={e => cambia(v.id, { note: e.target.value })} />
          <button className="icon-btn" aria-label="Elimina visita" onClick={() => aggiornaVisite(vs => vs.filter(x => x.id !== v.id), 'Visita eliminata')}><Trash size={15} strokeWidth={1.5} /></button>
        </div>
      ))}
      <div className="trow cv-nuova" style={griglia}>
        <input className="input h36" type="date" value={nuova.data} onChange={e => setNuova({ ...nuova, data: e.target.value })} />
        <NomeSuggerito data={ctx.data} className="input h36" value={nuova.cliente} placeholder="Nome del cliente (cerca in rubrica)"
          onChange={cliente => setNuova({ ...nuova, cliente })} onScegli={p => setNuova({ ...nuova, cliente: p.nome, tel: p.tel || nuova.tel })} />
        <input className="input h36" value={nuova.tel} placeholder="Telefono" onChange={e => setNuova({ ...nuova, tel: e.target.value })} />
        <select className="select h36" value={nuova.esito} onChange={e => setNuova({ ...nuova, esito: e.target.value as EsitoVisita })}>
          {esiti.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <input className="input h36" value={nuova.note} placeholder="Note" onChange={e => setNuova({ ...nuova, note: e.target.value })} />
        <button
          className="btn btn-primary sm"
          style={{ padding: '0 10px' }}
          aria-label="Aggiungi visita"
          disabled={!nuova.cliente.trim()}
          onClick={() => {
            ctx.cv.aggiorna(c.id, x => ({
              ...x,
              visite: [...x.visite, { ...nuova, cliente: nuova.cliente.trim() }],
              storico: [...x.storico, { data: today, testo: `Visita di ${nuova.cliente.trim()} (${ESITO_VISITA[nuova.esito].toLowerCase()})` }],
            }), { toast: 'Visita registrata' });
            setNuova(nuovaVisita(today));
          }}
        >
          <Plus size={15} strokeWidth={1.75} />
        </button>
      </div>
    </section>
  );
}

// ---------- Proposte ----------

function Proposte({ ctx, c }: { ctx: Ctx; c: Compravendita }) {
  const { data, today } = ctx;
  const cfg = data.cvCfg;
  const [nuova, setNuova] = useState<PropostaCv | null>(null);
  const aggiornaProposta = (id: string, patch: Partial<PropostaCv>, differito = false) =>
    ctx.cv.aggiorna(c.id, x => ({ ...x, proposte: x.proposte.map(p => (p.id === id ? { ...p, ...patch } : p)) }), { differito });

  const cambiaEsito = (p: PropostaCv, esito: EsitoProposta) => {
    if (esito === 'accettata') {
      const provvigioneProposta = cfg.provvigionePct ? Math.round((p.importo * cfg.provvigionePct) / 100) : null;
      ctx.openModal({
        kind: 'conferma',
        f: {
          titolo: 'Proposta accettata',
          ok: 'Conferma',
          testo: `Il prezzo concordato diventa ${fmtE(p.importo)}${c.provvigioneAcquirente == null && cfg.provvigionePct ? ` (provvigione acquirente proposta: ${fmtE(Math.round((p.importo * cfg.provvigionePct) / 100))})` : ''}${p.acquirente && !partiCv(c, 'acquirente').some((x: ParteCv) => x.nome.toLowerCase() === p.acquirente.toLowerCase()) ? `, ${p.acquirente} viene aggiunto agli acquirenti` : ''} e la trattativa passa a «${labelFase(cfg, 'accettazione')}». Le altre proposte in attesa vengono segnate come rifiutate.`,
        },
        azione: () => {
          ctx.cv.aggiorna(c.id, x => ({
            ...x,
            prezzoTrattato: p.importo,
            provvigioneAcquirente: x.provvigioneAcquirente ?? provvigioneProposta,
            proposte: x.proposte.map(y => {
              if (y.id === p.id) return { ...y, esito: 'accettata' };
              if (y.esito === 'in_attesa') return { ...y, esito: 'rifiutata' };
              return y;
            }),
            parti: p.acquirente && !x.parti.some(y => y.ruolo === 'acquirente' && y.nome.toLowerCase() === p.acquirente.toLowerCase())
              ? [...x.parti, { id: uid(), ruolo: 'acquirente', nome: p.acquirente, tipo: 'Persona fisica', doc: '', tel: '', email: '', residenza: '', quota: null }]
              : x.parti,
            storico: [...x.storico, { data: today, testo: `Proposta di ${p.acquirente || '—'} accettata: ${fmtE(p.importo)}` }],
          }));
          if (indiceFase(cfg, c.fase) < indiceFase(cfg, 'accettazione')) ctx.cv.fase(c.id, 'accettazione');
        },
      });
    } else {
      ctx.cv.aggiorna(c.id, x => ({
        ...x,
        proposte: x.proposte.map(y => (y.id === p.id ? { ...y, esito } : y)),
        storico: [...x.storico, { data: today, testo: `Proposta di ${p.acquirente || '—'} (${fmtE(p.importo)}): ${ESITO_PROPOSTA[esito].toLowerCase()}` }],
      }));
    }
  };

  const ordinate = [...c.proposte].sort((a, b) => b.data.localeCompare(a.data));

  /** Campi di una proposta: quella nuova resta nello stato locale, le altre si salvano subito. */
  const campi = (p: PropostaCv, isNuova: boolean) => {
    const cambia = (patch: Partial<PropostaCv>) => {
      if (isNuova) return setNuova({ ...p, ...patch });
      return aggiornaProposta(p.id, patch, true);
    };
    return (
      <div className="cv-prop-g">
        <label className="field">{'Data'}<input className="input h36" type="date" value={p.data} onChange={e => cambia({ data: e.target.value })} /></label>
        <label className="field" style={{ gridColumn: 'span 2' }}>{'Proponente'}<input className="input h36" value={p.acquirente} placeholder="Nome dell'acquirente" onChange={e => cambia({ acquirente: e.target.value })} /></label>
        <label className="field">{'Importo offerto (€)'}<Num value={p.importo} onChange={v => cambia({ importo: v ?? 0 })} /></label>
        <label className="field">{'Deposito (€)'}<Num value={p.deposito} opzionale onChange={v => cambia({ deposito: v })} /></label>
        <label className="field">{'Valida fino al'}<input className="input h36" type="date" value={p.validaFino} onChange={e => cambia({ validaFino: e.target.value })} /></label>
        <label className="field" style={{ gridColumn: 'span 4' }}>{'Condizioni'}<input className="input h36" value={p.condizioni} placeholder="es. subordinata alla concessione del mutuo" onChange={e => cambia({ condizioni: e.target.value })} /></label>
        {p.esito === 'controproposta' && <label className="field">{'Controproposta (€)'}<Num value={p.controproposta} opzionale onChange={controproposta => cambia({ controproposta })} /></label>}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {ordinate.map(p => {
        const gg = days(today, p.validaFino);
        return (
          <section key={p.id} className={`card cv-prop${p.esito === 'accettata' ? ' ok' : p.esito === 'rifiutata' || p.esito === 'scaduta' ? ' no' : ''}`}>
            <div className="cv-prop-h">
              <div className="stack" style={{ gap: 2 }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: 22 }}>
                  {fmtE(p.importo)}
                  {c.prezzoRichiesto ? <span className="small muted" style={{ fontFamily: 'inherit' }}>{' · '}{String(Math.round((p.importo / c.prezzoRichiesto - 1) * 1000) / 10).replace('.', ',')}{'% sul richiesto'}</span> : ''}
                </span>
                <span className="small muted">
                  {p.acquirente || 'Proponente non indicato'}{' · '}{fmtD(p.data)}
                  {p.esito === 'in_attesa' && p.validaFino ? <span style={{ color: coloreGiorni(gg) }}>{' · valida '}{traGiorni(gg).replace('scaduta da', 'scaduta da')}</span> : ''}
                </span>
              </div>
              <div className="cv-stati">
                {(Object.keys(ESITO_PROPOSTA) as EsitoProposta[]).map(k => <button key={k} className={p.esito === k ? 'on' : ''} onClick={() => cambiaEsito(p, k)}>{ESITO_PROPOSTA[k]}</button>)}
              </div>
              <button
                className="icon-btn"
                aria-label="Elimina proposta"
                onClick={() => ctx.cv.aggiorna(c.id, x => ({ ...x, proposte: x.proposte.filter(y => y.id !== p.id) }), { toast: 'Proposta eliminata' })}
              >
                <Trash size={15} strokeWidth={1.5} />
              </button>
            </div>
            {campi(p, false)}
          </section>
        );
      })}
      {nuova ? (
        <section className="card cv-prop">
          <span className="parte-ruolo">{'Nuova proposta d\'acquisto'}</span>
          {campi(nuova, true)}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button className="btn btn-secondary sm" onClick={() => setNuova(null)}>{'Annulla'}</button>
            <button
              className="btn btn-primary sm"
              disabled={!(nuova.importo > 0)}
              onClick={() => {
                ctx.cv.aggiorna(c.id, x => ({
                  ...x,
                  proposte: [...x.proposte, nuova],
                  storico: [...x.storico, { data: today, testo: `Proposta d'acquisto di ${nuova.acquirente || '—'}: ${fmtE(nuova.importo)}` }],
                }), { toast: 'Proposta registrata' });
                if (indiceFase(cfg, c.fase) < indiceFase(cfg, 'proposta')) ctx.cv.fase(c.id, 'proposta');
                setNuova(null);
              }}
            >
              {'Registra proposta'}
            </button>
          </div>
        </section>
      ) : (
        <button className="btn btn-secondary sm" style={{ alignSelf: 'flex-start' }} onClick={() => setNuova({ ...nuovaPropostaCv(today), importo: c.prezzoRichiesto || 0 })}>
          <Plus size={15} strokeWidth={1.5} />{'Nuova proposta'}
        </button>
      )}
      {!c.proposte.length && !nuova && <span className="note">{'Nessuna proposta ricevuta.'}</span>}
    </div>
  );
}

// ---------- Scadenze ----------

/** Compravendite · Scadenze: tutte le scadenze delle trattative in corso, dalla più vicina. */
export function CvScadenze({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const [tipo, setTipo] = usePersistente<string>('filtro-cv-scadenze', '');
  const tutte = scadenzeCv(data.cv, data.cvCfg, today);
  const scadenze = tutte.filter(s => !tipo || s.tipo === tipo);
  const gruppi: [string, ScadenzaCv[]][] = [
    ['Scadute', scadenze.filter(s => days(today, s.data) < 0)],
    ['Entro 30 giorni', scadenze.filter(s => days(today, s.data) >= 0 && days(today, s.data) <= 30)],
    ['Più avanti', scadenze.filter(s => days(today, s.data) > 30)],
  ];
  const tipi = [...new Set(tutte.map(s => s.tipo))];
  const griglia = { gridTemplateColumns: '110px 130px minmax(0,1.6fr) minmax(0,1.4fr)' };
  return (
    <div className="view g24">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">{'Compravendite · scadenze'}</span>
          <h1 className="h1">{'Scadenze'}</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{`${tutte.length} scadenze delle trattative in corso · ${gruppi[0][1].length} scadute`}</span>
        </div>
      </header>
      <div className="seg" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
        <button className={!tipo ? 'on' : ''} onClick={() => setTipo('')}>{'Tutte'}</button>
        {tipi.map(t => <button key={t} className={tipo === t ? 'on' : ''} onClick={() => setTipo(t)}>{TIPO_SCADENZA[t] || t}</button>)}
      </div>
      {gruppi.filter(([, xs]) => xs.length).map(([titolo, xs]) => (
        <section key={titolo} className="section">
          <div className="section-head"><h2 className="h2">{titolo}</h2></div>
          <div className="card">
            {xs.map((s, i) => {
              const gg = days(today, s.data);
              return (
                <div key={`${s.c.id}-${s.tipo}-${i}`} className="trow click" style={griglia} onClick={() => ctx.cv.apri(s.c.id)}>
                  <span className="mono" style={{ fontSize: 12 }}>{fmtD(s.data)}</span>
                  <span className="small" style={{ color: coloreGiorni(gg), fontWeight: 500 }}>{traGiorni(gg)}</span>
                  <span>{s.titolo}</span>
                  <span className="small ellipsis"><span className="mono">{s.c.rif}</span>{' · '}{etichettaCv(s.c)}</span>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {!scadenze.length && <div className="card"><div className="empty">{'Nessuna scadenza per le trattative in corso.'}</div></div>}
    </div>
  );
}
