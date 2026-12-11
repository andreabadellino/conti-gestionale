// Dashboard principale: indicatori e agenda di tutte le sezioni, con filtri salvati.
import type { ReactNode } from 'react';
import { Briefcase, Folder, Handshake, KeyRound, SquareCheckBig, type LucideIcon } from 'lucide-react';
import type { Ctx } from '../App';
import type { StatoProgetto } from '../types';
import { MESI, agenteVoce, days, fmtD, fmtE, oggiLabel, tutteLeVoci, utileVoce } from '../logic';
import { PRIO, addDays, categoria, dd } from '../scad';
import { STATI_PROGETTO, daPagareSal, eur, metriche, pct, portafoglio, statoMeta } from '../progetti';
import { contesto, etichettaImmobile, labelAdempimento, proposteIstat, tuttiAdempimenti } from '../locazioni';
import { docMancantiProssima, etichettaCv, scadenzeCv } from '../compravendite';
import { usePersistente } from '../ordinamento';
import { Cerca } from './Cerca';
import { Spunta, alternaCompletata } from './Scadenziario';

type Sezione = 'att' | 'cv' | 'loc' | 'pag' | 'prog';

interface Filtri {
  sezioni: Sezione[];
  periodo: number;
  agente: string;
  stati: StatoProgetto[];
}

const FILTRI_DEFAULT: Filtri = {
  sezioni: ['att', 'cv', 'loc', 'pag', 'prog'],
  periodo: 30,
  agente: '',
  stati: ['acquisto', 'ristrutturazione', 'vendita'],
};

const SEZIONI: Record<Sezione, { label: string; color: string; bg: string; icon: LucideIcon }> = {
  att: { label: 'Attività', color: 'var(--bosco-600)', bg: 'var(--bosco-50)', icon: SquareCheckBig },
  cv: { label: 'Compravendite', color: '#6B4E8A', bg: '#F1ECF5', icon: Handshake },
  loc: { label: 'Locazioni', color: 'var(--warning)', bg: 'var(--warning-bg)', icon: KeyRound },
  pag: { label: 'Pagamenti', color: 'var(--terracotta-600)', bg: 'var(--terracotta-50)', icon: Folder },
  prog: { label: 'Progetti', color: 'var(--info)', bg: 'var(--info-bg)', icon: Briefcase },
};

/** Primo giorno del mese della milestone (mesi contati dal rogito). */
function dataMilestone(dataRogito: string, mese: number) {
  const [anno, m] = (dataRogito || '2026-01').split('-').map(Number);
  const d = new Date(anno, m - 1 + Math.round(mese), 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

const giorniLabel = (n: number) => {
  if (n < -1) return `scaduta da ${-n} gg`;
  if (n === -1) return 'ieri';
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  return `tra ${n} gg`;
};

interface VoceAgenda {
  key: string;
  sez: Sezione;
  data: string;
  importo?: number;
  titolo: string;
  sotto: string;
  apri: () => void;
  azione?: ReactNode;
}

export function Home({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const anno = +today.slice(0, 4);
  const usaFatture = data.preferenze.usaFatture;
  const [filtri, setFiltri] = usePersistente('filtri-dashboard-v3', FILTRI_DEFAULT);
  const attiva = (s: Sezione) => filtri.sezioni.includes(s);
  const alternaSezione = (s: Sezione) => {
    const sezioni = attiva(s) ? filtri.sezioni.filter(x => x !== s) : [...filtri.sezioni, s];
    setFiltri({ ...filtri, sezioni });
  };
  const alternaStato = (s: StatoProgetto) => {
    const stati = filtri.stati.includes(s) ? filtri.stati.filter(x => x !== s) : [...filtri.stati, s];
    setFiltri({ ...filtri, stati });
  };
  const limite = addDays(today, filtri.periodo);

  // ---------- Pagamenti ----------
  const agenti = [...new Set([...data.config.agenti, ...data.pratiche.map(p => p.agente)])].filter(Boolean);
  const agente = filtri.agente && agenti.includes(filtri.agente) ? filtri.agente : '';
  const voci = tutteLeVoci(data.pratiche, today, usaFatture).filter(v => !agente || agenteVoce(v.p, v.r) === agente);
  const aperte = voci.filter(v => !v.r.incasso);
  const inRitardo = aperte.filter(v => v.r.scadenza < today);
  const somma = (xs: typeof voci) => xs.reduce((t, x) => t + x.r.importo, 0);
  const annoStr = String(anno);
  const incassate = voci.filter(v => v.r.incasso?.startsWith(annoStr));
  const utile = incassate.reduce((t, x) => t + utileVoce(x.r), 0);
  const mesi = Array.from({ length: 12 }, (_, i) => {
    const mese = `${annoStr}-${String(i + 1).padStart(2, '0')}`;
    const delMese = incassate.filter(v => v.r.incasso!.startsWith(mese));
    const u = delMese.reduce((t, x) => t + utileVoce(x.r), 0);
    return { m: MESI[i], u, r: somma(delMese) - u };
  });
  const massimo = Math.max(1, ...mesi.map(x => x.u + x.r));

  // ---------- Scadenziario e progetti ----------
  const attAperte = data.attivita.filter(a => a.status !== 'done');
  const attScadute = attAperte.filter(a => dd(a, today) < 0);
  const attOggi = attAperte.filter(a => dd(a, today) === 0);
  const progetti = data.progetti.filter(p => filtri.stati.includes(p.status));
  const port = portafoglio(progetti);
  const daPagareFornitori = progetti.reduce((t, p) => t + p.sal.reduce((s, x) => s + Math.max(0, daPagareSal(x)), 0), 0);

  const agenda: VoceAgenda[] = [];
  if (attiva('pag')) {
    aperte.filter(v => v.r.scadenza <= limite).forEach(v => agenda.push({
      key: `v${v.r.id}`,
      sez: 'pag',
      data: v.r.scadenza,
      importo: v.r.importo,
      titolo: `${v.r.voce}${v.r.descr ? ` — ${v.r.descr}` : ''}`,
      sotto: `Rif. ${v.p.rif} · ${v.pt.nome || v.pt.ruolo} · ${v.p.immobile}`,
      apri: () => ctx.openPratica(v.p.id),
      azione: usaFatture && !v.r.fattura ? (
        <button className="btn btn-secondary xs" onClick={e => { e.stopPropagation(); ctx.openModal({ kind: 'fattura', pid: v.p.id, pi: v.pi, rid: v.r.id }); }}>Fatturata</button>
      ) : (
        <button className="btn btn-secondary xs" onClick={e => { e.stopPropagation(); ctx.openModal({ kind: 'incasso', pid: v.p.id, pi: v.pi, rid: v.r.id }); }}>{usaFatture ? 'Incassata' : 'Pagata'}</button>
      ),
    }));
  }
  if (attiva('att')) {
    attAperte.filter(a => !!a.date && a.date <= limite).forEach(a => {
      const cat = categoria(data.scad, a.cat);
      const pratica = data.pratiche.find(p => p.id === a.praticaId);
      const progetto = a.progettoId ? data.progetti.find(p => p.id === a.progettoId) : undefined;
      agenda.push({
        key: `a${a.id}`,
        sez: 'att',
        data: a.date,
        titolo: `${a.time ? `${a.time} · ` : ''}${a.title || 'Attività senza titolo'}`,
        sotto: [cat.label, `priorità ${PRIO[a.prio].label.toLowerCase()}`, pratica ? `Rif. ${pratica.rif}` : progetto ? `Progetto ${progetto.comune}` : ''].filter(Boolean).join(' · '),
        apri: () => ctx.apriAttivita(a.id),
        azione: <Spunta done={false} size={20} onClick={() => alternaCompletata(ctx, a.id)} />,
      });
    });
  }

  // ---------- Locazioni ----------
  const adempimenti = tuttiAdempimenti(data.loc).filter(x => x.c.stato === 'attivo' && x.a.stato !== 'completato');
  const adScaduti = adempimenti.filter(x => x.a.scadenza < today);
  const inScadenza = data.loc.contratti.filter(c => c.stato === 'attivo' && c.scadenza && c.scadenza <= addDays(today, 90));
  if (attiva('loc')) {
    adempimenti.filter(x => x.a.scadenza <= limite).forEach(x => agenda.push({
      key: `l${x.a.id}`,
      sez: 'loc',
      data: x.a.scadenza,
      titolo: labelAdempimento(data.locCfg, x.a),
      sotto: `${x.c.rif} · ${x.propNomi} · ${etichettaImmobile(x.imm)}`,
      apri: () => ctx.loc.apri('contratto', x.c.id),
      azione: (
        <button className="btn btn-secondary xs" title="Cambia stato (Da fare → In corso → Completato)" onClick={e => { e.stopPropagation(); ctx.loc.cicla(x.c.id, x.a.id); }}>
          {x.a.stato === 'da_fare' ? 'Da fare' : 'In corso'}
        </button>
      ),
    }));
  }
  if (attiva('loc')) {
    proposteIstat(data.loc, data.locCfg, today).filter(x => x.ann <= limite).forEach(x => agenda.push({
      key: `i${x.c.id}`,
      sez: 'loc',
      data: x.ann,
      titolo: 'Adeguamento ISTAT canone',
      sotto: `${x.c.rif} · ${etichettaImmobile(contesto(data.loc, x.c).imm)} · ${x.nuovo == null ? "inserire l'indice FOI" : `nuovo canone ${fmtE(x.nuovo)}`}`,
      apri: () => ctx.vaiA('loc-istat'),
    }));
  }

  // ---------- Compravendite ----------
  const trattative = data.cv.filter(c => c.stato === 'attiva');
  const scadenzeCompravendite = scadenzeCv(data.cv, data.cvCfg, today);
  const docMancanti = trattative.reduce((t, c) => t + docMancantiProssima(c, data.cvCfg).length, 0);
  const rogiti = scadenzeCompravendite.filter(x => x.tipo === 'rogito' && x.data >= today && x.data <= limite);
  if (attiva('cv')) {
    scadenzeCompravendite.filter(x => x.data <= limite).forEach((x, i) => agenda.push({
      key: `c${x.c.id}-${i}`,
      sez: 'cv',
      data: x.data,
      titolo: x.titolo,
      sotto: `${x.c.rif} · ${etichettaCv(x.c)}`,
      apri: () => ctx.cv.apri(x.c.id),
    }));
  }
  if (attiva('prog')) {
    progetti.forEach(p => p.milestones.filter(m => m.stato !== 'Completata').forEach((m, i) => {
      const d = dataMilestone(p.acquisto.dataRogito, m.mese);
      if (d <= limite) {
        agenda.push({
          key: `m${p.id}-${i}`,
          sez: 'prog',
          data: d,
          titolo: m.nome,
          sotto: `Milestone · ${p.comune}${p.ref && p.ref !== 'Rif. ' ? ` · ${p.ref}` : ''} · ${m.stato.toLowerCase()}`,
          apri: () => ctx.progetti.apri(p.id),
        });
      }
    }));
  }
  agenda.sort((x, y) => x.data.localeCompare(y.data) || x.sez.localeCompare(y.sez));
  const gruppi = [
    { label: 'In ritardo', color: 'var(--danger)', items: agenda.filter(x => x.data < today) },
    { label: 'Oggi', color: 'var(--terracotta-600)', items: agenda.filter(x => x.data === today) },
    { label: `Prossimi ${filtri.periodo} giorni`, color: 'var(--ink-600)', items: agenda.filter(x => x.data > today) },
  ].filter(g => g.items.length);

  const kpi = (sez: Sezione, label: string, valore: string, nota: string, colore?: string, onClick?: () => void) => (
    <div className={`card home-kpi${onClick ? ' click' : ''}`} style={{ borderTopColor: SEZIONI[sez].color }} onClick={onClick}>
      <span className="home-kpi-sez" style={{ color: SEZIONI[sez].color }}>{SEZIONI[sez].label}</span>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value" style={{ fontSize: 30, color: colore }}>{valore}</span>
      <span className="note">{nota}</span>
    </div>
  );

  return (
    <div className="view g28">
      <header className="page-head" style={{ alignItems: 'flex-end' }}>
        <div className="page-title">
          <span className="eyebrow">Situazione al {oggiLabel(today)}</span>
          <h1 className="h1">Dashboard</h1>
        </div>
      </header>

      <div className="card home-filtri">
        <div className="home-filtro">
          <span className="pg-label">Sezioni</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(Object.keys(SEZIONI) as Sezione[]).map(s => {
              const Icona = SEZIONI[s].icon;
              return (
                <button
                  key={s}
                  className={`chip${attiva(s) ? ' on' : ''}`}
                  aria-pressed={attiva(s)}
                  onClick={() => alternaSezione(s)}
                  style={attiva(s) ? { background: SEZIONI[s].bg, borderColor: SEZIONI[s].color, color: SEZIONI[s].color } : undefined}
                >
                  <Icona size={14} strokeWidth={1.75} />{SEZIONI[s].label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="home-filtro">
          <span className="pg-label">Scadenze</span>
          <div className="seg-soft">
            {[7, 30, 90].map(n => (
              <button key={n} className={filtri.periodo === n ? 'on' : ''} onClick={() => setFiltri({ ...filtri, periodo: n })}>{n}{' giorni'}</button>
            ))}
          </div>
        </div>
        {attiva('pag') && (
          <div className="home-filtro">
            <span className="pg-label">Agente</span>
            <div style={{ width: 210 }}>
              <Cerca ariaLabel="Agente" vuoto="Tutti gli agenti" value={agente} options={agenti.map(a => ({ value: a, label: a }))} onChange={(v: string) => setFiltri({ ...filtri, agente: v })} />
            </div>
          </div>
        )}
        {attiva('prog') && (
          <div className="home-filtro">
            <span className="pg-label">Progetti</span>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {STATI_PROGETTO.map(s => {
                const id = s.id as StatoProgetto;
                const on = filtri.stati.includes(id);
                return (
                  <button key={s.id} className={`chip sm${on ? ' on' : ''}`} aria-pressed={on} onClick={() => alternaStato(id)} style={on ? { background: s.bg, borderColor: s.dot, color: s.color } : undefined}>
                    <i style={{ background: s.dot, borderRadius: 999 }} />{s.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <button className="link muted" style={{ marginLeft: 'auto', alignSelf: 'center' }} onClick={() => setFiltri(FILTRI_DEFAULT)}>Azzera filtri</button>
      </div>

      {filtri.sezioni.length ? (
        <>
          <div className="home-kpis">
            {attiva('att') && kpi('att', 'Attività aperte', String(attAperte.length), `${attScadute.length} scadute · ${attOggi.length} per oggi`, attScadute.length ? 'var(--danger)' : undefined, () => ctx.vaiA('att-lista'))}
            {attiva('cv') && kpi('cv', 'Trattative in corso', String(trattative.length), `${docMancanti} documenti mancanti per la fase successiva`, undefined, () => ctx.vaiA('cv-trattative'))}
            {attiva('cv') && kpi('cv', 'Rogiti in arrivo', String(rogiti.length), rogiti.length ? `il primo il ${fmtD(rogiti[0].data)} · ${etichettaCv(rogiti[0].c)}` : `nei prossimi ${filtri.periodo} giorni`, undefined, () => ctx.vaiA('cv-trattative'))}
            {attiva('loc') && kpi('loc', 'Adempimenti da presidiare', String(adempimenti.length), `${adScaduti.length} scaduti · ${data.loc.contratti.filter(c => c.stato === 'attivo').length} contratti attivi`, adScaduti.length ? 'var(--danger)' : undefined, () => ctx.vaiA('loc-adempimenti'))}
            {attiva('loc') && kpi('loc', 'Contratti in scadenza', String(inScadenza.length), 'scadenza entro 90 giorni (o già superata)', inScadenza.some(c => c.scadenza < today) ? 'var(--danger)' : undefined, () => ctx.vaiA('loc-contratti'))}
            {attiva('pag') && kpi('pag', 'Da incassare', fmtE(somma(aperte)), `${aperte.length === 1 ? '1 voce' : `${aperte.length} voci`} non pagate${agente ? ` · ${agente}` : ''}`, undefined, () => ctx.vaiA('pratiche'))}
            {attiva('pag') && kpi('pag', 'Scaduto, non pagato', fmtE(somma(inRitardo)), inRitardo.length ? `${inRitardo.length === 1 ? '1 voce' : `${inRitardo.length} voci`} oltre la scadenza` : 'Nessun ritardo', inRitardo.length ? 'var(--danger)' : undefined)}
            {attiva('pag') && kpi('pag', `Incassato nel ${anno}`, fmtE(somma(incassate)), `utile ${fmtE(utile)} · rimborsi ${fmtE(somma(incassate) - utile)}`, undefined, () => { ctx.setAnno(anno); ctx.vaiA('report'); })}
            {attiva('prog') && kpi('prog', 'Capitale investito', fmtE(port.capitale), `${port.attivi === 1 ? '1 progetto attivo' : `${port.attivi} progetti attivi`}`, undefined, () => ctx.vaiA('prog-portafoglio'))}
            {attiva('prog') && kpi('prog', 'Plusvalenza netta attesa', eur(port.plusNetta), `ROI medio ${pct(port.roiMedio)} · fornitori da pagare ${fmtE(daPagareFornitori)}`, port.plusNetta >= 0 ? 'var(--bosco-600)' : 'var(--danger)')}
          </div>

          <div className="home-grid">
            <section className="section" style={{ minWidth: 0 }}>
              <div className="section-head">
                <h2 className="h2">Agenda</h2>
                <span className="note">Scadenze in ritardo e dei prossimi {filtri.periodo} giorni{attiva('prog') ? ' · milestone per mese' : ''}</span>
              </div>
              <div className="card">
                {gruppi.map(g => (
                  <div key={g.label}>
                    <div className="home-gruppo">
                      <span style={{ color: g.color }}>{g.label}</span>
                      <span className="mono">{g.items.length}</span>
                    </div>
                    {g.items.map(x => {
                      const gg = days(today, x.data);
                      const sez = SEZIONI[x.sez];
                      return (
                        <div key={x.key} className="home-riga" onClick={x.apri}>
                          <div className="stack" style={{ width: 96, flex: 'none' }}>
                            <span style={{ fontSize: 13 }}>{x.sez === 'prog' ? `${x.data.slice(5, 7)}/${x.data.slice(0, 4)}` : fmtD(x.data)}</span>
                            <span className="small" style={{ color: gg < 0 ? 'var(--danger)' : gg <= 3 ? 'var(--warning)' : 'var(--ink-500)' }}>
                              {x.sez === 'prog' ? (gg < 0 ? 'in ritardo' : 'nel mese') : giorniLabel(gg)}
                            </span>
                          </div>
                          <span className="home-tag" style={{ color: sez.color, background: sez.bg }}><sez.icon size={12} strokeWidth={2} />{sez.label}</span>
                          <div className="stack" style={{ flex: 1, minWidth: 0 }}>
                            <span className="ellipsis">{x.titolo}</span>
                            <span className="small muted ellipsis">{x.sotto}</span>
                          </div>
                          {x.importo != null && <span className="amount" style={{ flex: 'none' }}>{fmtE(x.importo)}</span>}
                          <div style={{ flex: 'none', minWidth: 24, display: 'flex', justifyContent: 'flex-end' }}>{x.azione}</div>
                        </div>
                      );
                    })}
                  </div>
                ))}
                {!gruppi.length && <div className="empty">Nessuna scadenza nei prossimi {filtri.periodo} giorni per le sezioni scelte.</div>}
              </div>
            </section>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: 0 }}>
              {attiva('pag') && (
                <section className="section">
                  <div className="section-head">
                    <h2 className="h2">Incassi {anno}</h2>
                    <div className="legend">
                      <span><i style={{ background: 'var(--bosco-600)' }} />Utile</span>
                      <span><i style={{ background: 'var(--bosco-200)' }} />Rimborsi</span>
                    </div>
                  </div>
                  <div className="card" style={{ padding: '20px 20px 14px' }}>
                    <div className="home-chart">
                      {mesi.map(x => (
                        <div key={x.m} title={`${x.m} ${anno}: utile ${fmtE(x.u)}, rimborsi ${fmtE(x.r)}`}>
                          <div style={{ height: `${(x.r / massimo) * 100}%`, background: 'var(--bosco-200)' }} />
                          <div style={{ height: `${(x.u / massimo) * 100}%`, background: 'var(--bosco-600)' }} />
                        </div>
                      ))}
                    </div>
                    <div className="chart-labels" style={{ marginTop: 6 }}>
                      {mesi.map(x => <span key={x.m}>{x.m.slice(0, 1)}</span>)}
                    </div>
                  </div>
                </section>
              )}
              {attiva('prog') && (
                <section className="section">
                  <div className="section-head">
                    <h2 className="h2">Progetti</h2>
                    <button className="link" onClick={() => ctx.vaiA('prog-portafoglio')}>Portafoglio</button>
                  </div>
                  <div className="card">
                    {progetti.map(p => {
                      const m = metriche(p);
                      const stato = statoMeta(p.status);
                      return (
                        <div key={p.id} className="home-prog" onClick={() => ctx.progetti.apri(p.id)}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'baseline' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <i className="nav-dot" style={{ background: stato.dot }} />
                              <span style={{ fontFamily: 'var(--font-display)', fontSize: 19 }} className="ellipsis">{p.comune || 'Senza nome'}</span>
                            </span>
                            <span className="pg-num" style={{ color: m.plusNetta >= 0 ? 'var(--success)' : 'var(--danger)' }}>{eur(m.plusNetta)}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 }}>
                            <span className="small muted" style={{ width: 128, flex: 'none' }}>{stato.label}</span>
                            <div className="pg-bar" style={{ flex: 1, height: 5 }}><div style={{ width: `${p.avanz * 100}%` }} /></div>
                            <span className="pg-num muted" style={{ fontSize: 11, width: 34, textAlign: 'right' }}>{pct(p.avanz, 0)}</span>
                          </div>
                        </div>
                      );
                    })}
                    {!progetti.length && <div className="empty">{filtri.stati.length ? 'Nessun progetto negli stati scelti.' : 'Nessuno stato selezionato nel filtro Progetti.'}</div>}
                  </div>
                </section>
              )}
              {attiva('att') && (
                <section className="section">
                  <div className="section-head">
                    <h2 className="h2">Attività per lista</h2>
                    <button className="link" onClick={() => ctx.vaiA('att-oggi')}>Oggi</button>
                  </div>
                  <div className="card" style={{ padding: '6px 0' }}>
                    {data.scad.cats.map(c => {
                      const delle = attAperte.filter(a => a.cat === c.id);
                      const meta = categoria(data.scad, c.id);
                      const scadute = delle.filter(a => dd(a, today) < 0).length;
                      return (
                        <div key={c.id} className="home-cat">
                          <i style={{ background: meta.dot }} />
                          <span style={{ flex: 1 }}>{c.label || 'Senza nome'}</span>
                          {scadute > 0 && <span className="small" style={{ color: 'var(--danger)' }}>{scadute}{' scadute'}</span>}
                          <span className="mono">{delle.length}</span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="card empty" style={{ padding: '40px 24px' }}>
          Nessuna sezione selezionata: scegli una o più sezioni qui sopra per vedere scadenze e indicatori.
        </div>
      )}
    </div>
  );
}
