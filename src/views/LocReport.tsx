// Locazioni · Centro report: report di una scheda, rendiconto per proprietario, elenchi da stampare.
import { useState } from 'react';
import { Printer } from 'lucide-react';
import type { Ctx } from '../App';
import { fmtD, fmtE, fmtE2 } from '../logic';
import { contesto, elencoNomi, etichettaImmobile, labelAdempimento, proprietariDi, terminiDisdetta, tuttiAdempimenti } from '../locazioni';
import { meseDi, meseSucc, nomeMeseBreve, rendiconto, riepilogoAnnuale, type RigaAnnuale } from '../incassi';
import type { KindLoc } from './LocForm';
import { Cerca } from './Cerca';

const regime = (r: RigaAnnuale) => `${r.cedolare ? 'Cedolare secca' : 'Ordinario'}${r.concordato ? ' · concordato' : ''}`;
const catasto = (r: RigaAnnuale) => [r.imm?.categoria, r.imm?.rc != null ? `rendita ${fmtE2(r.imm.rc)}` : '', [r.imm?.foglio && `Fg ${r.imm.foglio}`, r.imm?.particella && `Part. ${r.imm.particella}`, r.imm?.sub && `Sub ${r.imm.sub}`].filter(Boolean).join(' '), ...(r.imm?.pertinenze || []).map(p => `${p.descrizione || 'pertinenza'} ${[p.categoria, p.sub && `Sub ${p.sub}`, p.rc != null ? `rendita ${fmtE2(p.rc)}` : ''].filter(Boolean).join(' ')}`)].filter(Boolean).join(' · ');
const NOTA_ANNUALE = 'Canoni di competenza calcolati dai contratti registrati nel programma (canone in vigore mese per mese, a giorni nei mesi parziali), in proporzione alla quota di proprietà. '
  + 'Per i contratti seguiti dall\'agenzia sono indicati anche i canoni incassati e non incassati. I canoni abitativi non percepiti si escludono dal reddito solo alle condizioni di legge '
  + '(ingiunzione di pagamento o convalida di sfratto). Documento di supporto per il commercialista: non è un calcolo delle imposte.';

const TIPI: [KindLoc, string][] = [['contratto', 'Contratto'], ['immobile', 'Immobile'], ['proprietario', 'Proprietario'], ['inquilino', 'Inquilino']];

export function LocReport({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const loc = data.loc;
  const [kind, setKind] = useState<KindLoc>('contratto');
  const [id, setId] = useState('');
  const [prop, setProp] = useState('');
  const [dal, setDal] = useState(`${today.slice(0, 4)}-01`);
  const [al, setAl] = useState(meseDi(today));

  const opzioni = kind === 'contratto'
    ? loc.contratti.map(c => { const cx = contesto(loc, c); return { value: c.id, label: `${c.rif} · ${etichettaImmobile(cx.imm)}`, sub: `${cx.propNomi} → ${cx.inqNomi}${c.stato === 'cessato' ? ' · cessato' : ''}` }; })
    : kind === 'immobile'
      ? loc.immobili.map(m => ({ value: m.id, label: [etichettaImmobile(m), m.nome].filter(Boolean).join(' · '), sub: elencoNomi(proprietariDi(loc, m).map(p => p.s)) }))
      : (kind === 'proprietario' ? loc.proprietari : loc.inquilini).map(s => ({ value: s.id, label: s.nome || 'Senza nome', sub: s.doc }));

  const rend = prop ? rendiconto(loc, prop, dal, al, today) : null;
  const proprietario = loc.proprietari.find(s => s.id === prop);
  const periodo = `${nomeMeseBreve(dal)} – ${nomeMeseBreve(al)}`;
  const stampaRendiconto = () => rend && proprietario && ctx.stampaElenco({
    titolo: 'Rendiconto locazioni',
    intestazione: [proprietario.nome, `Periodo: ${periodo}`, ...(proprietario.doc ? [proprietario.doc] : [])],
    cols: ['Mese', 'Immobile', 'Contratto', 'Quota', 'Incassato', 'Compenso agenzia', 'Netto', 'Versato'], numeriche: [3, 4, 5, 6, 7],
    righe: rend.righe.map(r => {
      const cx = contesto(loc, r.c);
      return [nomeMeseBreve(r.mese), etichettaImmobile(cx.imm), `${r.c.rif} · ${cx.inqNomi}`, `${r.quota}%`, fmtE2(r.incassato), fmtE2(r.compenso), r.agenzia ? fmtE2(r.netto) : '—', r.agenzia ? fmtE2(r.versato) : '—'];
    }),
    totali: ['Totale', '', '', '', fmtE2(rend.incassato), fmtE2(rend.compenso), fmtE2(rend.netto), fmtE2(rend.versato)],
    nota: rend.daVersare > 0 ? `Restano da versare al proprietario ${fmtE2(rend.daVersare)}.` : 'Compenso dell\'agenzia calcolato sui canoni incassati; per i contratti in cui incassa direttamente il proprietario il netto non è indicato.',
  });

  const [propA, setPropA] = useState('');
  const [anno, setAnno] = useState(+today.slice(0, 4) - 1);
  const annuale = propA ? riepilogoAnnuale(loc, propA, anno, today, data.fisco) : null;
  const propAnnuale = loc.proprietari.find(s => s.id === propA);
  const seguiti = !!annuale?.righe.some(r => r.mesiSeguiti);
  const stampaAnnuale = () => annuale && propAnnuale && ctx.stampaElenco({
    titolo: `Riepilogo locazioni ${anno}`,
    intestazione: [propAnnuale.nome, ...(propAnnuale.doc ? [propAnnuale.doc] : []), `Canoni di competenza ${anno}: ${fmtE2(annuale.competenza)} (cedolare secca ${fmtE2(annuale.competenzaCedolare)} · regime ordinario ${fmtE2(annuale.competenzaOrdinaria)})`,
      ...(annuale.interessiDeposito ? [`Interessi legali maturati sui depositi cauzionali: ${fmtE2(annuale.interessiDeposito)}`] : [])],
    cols: ['Immobile', 'Dati catastali', 'Contratto', 'Quota', 'Periodo', 'Giorni', 'Regime', 'Canoni di competenza', ...(seguiti ? ['Incassati', 'Non incassati'] : [])],
    numeriche: [3, 5, 7, 8, 9],
    righe: annuale.righe.map(r => [etichettaImmobile(r.imm), catasto(r), `${r.c.rif}${r.c.codiceReg ? ` · ${r.c.codiceReg}` : ''}`, `${r.quota}%`, `${fmtD(r.dal)} – ${fmtD(r.al)}`, String(r.giorni), regime(r), fmtE2(r.competenza),
      ...(seguiti ? (r.mesiSeguiti ? [fmtE2(r.incassato), fmtE2(r.nonIncassato)] : ['—', '—']) : [])]),
    totali: ['Totale', '', '', '', '', '', '', fmtE2(annuale.competenza), ...(seguiti ? [fmtE2(annuale.incassato), fmtE2(annuale.nonIncassato)] : [])],
    nota: NOTA_ANNUALE,
  });

  const contrattiAttivi = () => ctx.stampaElenco({
    titolo: 'Contratti di locazione attivi', intestazione: [`Situazione al ${fmtD(today)}`],
    cols: ['Rif.', 'Immobile', 'Proprietari', 'Inquilini', 'Tipologia', 'Canone', 'Scadenza'], numeriche: [5],
    righe: loc.contratti.filter(c => c.stato === 'attivo').sort((a, b) => a.scadenza.localeCompare(b.scadenza)).map(c => {
      const cx = contesto(loc, c);
      return [c.rif, etichettaImmobile(cx.imm), cx.propNomi, cx.inqNomi, c.tipo, fmtE(c.canone), fmtD(c.scadenza)];
    }),
  });
  const disdette = () => {
    const limite = `${+today.slice(0, 4) + 1}${today.slice(4)}`;
    const righe = loc.contratti.filter(c => c.stato === 'attivo').map(c => ({ c, t: terminiDisdetta(c, data.locCfg), cx: contesto(loc, c) }))
      .filter(x => x.c.scadenza && x.c.scadenza <= limite).sort((a, b) => a.c.scadenza.localeCompare(b.c.scadenza));
    ctx.stampaElenco({
      titolo: 'Scadenze e disdette dei prossimi 12 mesi', intestazione: [`Dal ${fmtD(today)} al ${fmtD(limite)}`],
      cols: ['Scadenza', 'Disdetta entro', 'Immobile', 'Proprietari', 'Inquilini', 'Tipologia'],
      righe: righe.map(x => [fmtD(x.c.scadenza), x.t ? fmtD(x.t.termine) : '—', etichettaImmobile(x.cx.imm), x.cx.propNomi, x.cx.inqNomi, x.c.tipo]),
    });
  };
  const adempimenti = () => ctx.stampaElenco({
    titolo: 'Adempimenti aperti', intestazione: [`Situazione al ${fmtD(today)}`],
    cols: ['Scadenza', 'Adempimento', 'Contratto', 'Immobile', 'Note'],
    righe: tuttiAdempimenti(loc).filter(r => r.a.stato !== 'completato' && r.c.stato === 'attivo').sort((a, b) => a.a.scadenza.localeCompare(b.a.scadenza))
      .map(r => [fmtD(r.a.scadenza), labelAdempimento(data.locCfg, r.a), r.c.rif, etichettaImmobile(r.imm), r.a.note]),
  });

  return (
    <div className="view g24">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Locazioni · strumenti</span>
          <h1 className="h1">Report locazioni</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>Report delle schede, rendiconti per i proprietari ed elenchi da stampare.</span>
        </div>
      </header>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}><h2 className="h2">Report di una scheda</h2><span className="note">Situazione attuale o storico completo di un contratto, un immobile, un proprietario o un inquilino.</span></div>
        <div className="card" style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
            {TIPI.map(([k, l]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setId(''); }}>{l}</button>)}
          </div>
          <Cerca ariaLabel="Scheda del report" value={id} vuoto="—" placeholder="Cerca…" options={opzioni} onChange={setId} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary sm" disabled={!id} onClick={() => ctx.loc.stampa(kind, id, 'situazione')}><Printer size={15} strokeWidth={1.5} />Situazione attuale</button>
            <button className="btn btn-secondary sm" disabled={!id} onClick={() => ctx.loc.stampa(kind, id, 'storico')}><Printer size={15} strokeWidth={1.5} />Storico completo</button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}><h2 className="h2">Rendiconto per proprietario</h2><span className="note">Canoni incassati dei contratti seguiti, compenso dell'agenzia e importi versati, in proporzione alla quota di proprietà.</span></div>
        <div className="card" style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) 160px 160px', gap: 12, alignItems: 'end' }}>
            <div className="field">Proprietario
              <Cerca ariaLabel="Proprietario del rendiconto" value={prop} vuoto="—" placeholder="Cerca proprietario…" onChange={setProp}
                options={loc.proprietari.map(s => ({ value: s.id, label: s.nome || 'Senza nome', sub: s.doc }))} />
            </div>
            <label className="field">Dal mese<input className="input h36" type="month" value={dal} onChange={e => e.target.value && setDal(e.target.value)} /></label>
            <label className="field">Al mese<input className="input h36" type="month" value={al} onChange={e => e.target.value && setAl(e.target.value)} /></label>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {[['Mese scorso', meseSucc(meseDi(today), -1), meseSucc(meseDi(today), -1)], ['Anno in corso', `${today.slice(0, 4)}-01`, meseDi(today)], ['Anno scorso', `${+today.slice(0, 4) - 1}-01`, `${+today.slice(0, 4) - 1}-12`]].map(([l, a, b]) => (
              <button key={l} className="btn btn-secondary xs" onClick={() => { setDal(a); setAl(b); }}>{l}</button>
            ))}
          </div>
          {rend && (
            <>
              <div className="rend-tot">
                <div><span>Incassato</span><b>{fmtE2(rend.incassato)}</b></div>
                <div><span>Compenso agenzia</span><b>{fmtE2(rend.compenso)}</b></div>
                <div><span>Netto</span><b>{fmtE2(rend.netto)}</b></div>
                <div><span>Da versare</span><b style={{ color: rend.daVersare > 0 ? 'var(--danger)' : undefined }}>{fmtE2(rend.daVersare)}</b></div>
              </div>
              <div className="rend-righe">
                {rend.righe.map((r, i) => (
                  <div key={i}>
                    <span>{nomeMeseBreve(r.mese)}</span>
                    <span className="ellipsis">{etichettaImmobile(contesto(loc, r.c).imm)} <span className="small muted">· {r.quota}%</span></span>
                    <span className="r">{fmtE2(r.incassato)}</span>
                    <span className="r small muted">− {fmtE2(r.compenso)}</span>
                    <span className="r">{r.agenzia ? fmtE2(r.netto) : <span className="small muted">incassa il proprietario</span>}</span>
                  </div>
                ))}
                {!rend.righe.length && <span className="note">Nessun incasso nel periodo per i contratti seguiti.</span>}
              </div>
              <button className="btn btn-primary sm" style={{ alignSelf: 'flex-start' }} disabled={!rend.righe.length} onClick={stampaRendiconto}><Printer size={15} strokeWidth={1.5} />Stampa rendiconto</button>
            </>
          )}
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}><h2 className="h2">Riepilogo annuale per la dichiarazione</h2><span className="note">Per ogni immobile del proprietario: periodo locato, regime (cedolare secca o ordinario) e canoni di competenza dell'anno, da consegnare per il 730 o il modello Redditi.</span></div>
        <div className="card" style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,2fr) 160px', gap: 12, alignItems: 'end' }}>
            <div className="field">Proprietario
              <Cerca ariaLabel="Proprietario del riepilogo annuale" value={propA} vuoto="—" placeholder="Cerca proprietario…" onChange={setPropA}
                options={loc.proprietari.map(s => ({ value: s.id, label: s.nome || 'Senza nome', sub: s.doc }))} />
            </div>
            <label className="field">Anno
              <select className="input h36" value={anno} onChange={e => setAnno(+e.target.value)}>
                {Array.from({ length: 6 }, (_, i) => +today.slice(0, 4) - i).map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </label>
          </div>
          {annuale && (
            <>
              <div className="rend-tot">
                <div><span>Canoni di competenza</span><b>{fmtE2(annuale.competenza)}</b></div>
                <div><span>di cui cedolare secca</span><b>{fmtE2(annuale.competenzaCedolare)}</b></div>
                <div><span>di cui regime ordinario</span><b>{fmtE2(annuale.competenzaOrdinaria)}</b></div>
                <div><span>Non incassati (seguiti)</span><b style={{ color: annuale.nonIncassato > 0 ? 'var(--danger)' : undefined }}>{seguiti ? fmtE2(annuale.nonIncassato) : '—'}</b></div>
              </div>
              <div className="rend-righe">
                {annuale.righe.map((r, i) => (
                  <div key={i}>
                    <span className="small">{fmtD(r.dal)} – {fmtD(r.al)}</span>
                    <span className="ellipsis">{etichettaImmobile(r.imm)} <span className="small muted">· {r.quota}% · {r.c.rif}</span></span>
                    <span className="small muted">{regime(r)}</span>
                    <span className="r small muted">{r.mesiSeguiti ? `incassati ${fmtE2(r.incassato)}` : ''}</span>
                    <span className="r">{fmtE2(r.competenza)}</span>
                  </div>
                ))}
                {!annuale.righe.length && <span className="note">Nessun contratto sugli immobili del proprietario nel {anno}.</span>}
              </div>
              <span className="note">{NOTA_ANNUALE}</span>
              <button className="btn btn-primary sm" style={{ alignSelf: 'flex-start' }} disabled={!annuale.righe.length} onClick={stampaAnnuale}><Printer size={15} strokeWidth={1.5} />Stampa riepilogo {anno}</button>
            </>
          )}
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}><h2 className="h2">Elenchi</h2><span className="note">Ogni elenco delle Locazioni (contratti, immobili, anagrafiche, adempimenti) ha anche un pulsante Stampa che stampa le righe filtrate.</span></div>
        <div className="card" style={{ padding: '14px 22px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary sm" onClick={contrattiAttivi}><Printer size={15} strokeWidth={1.5} />Contratti attivi</button>
          <button className="btn btn-secondary sm" onClick={disdette}><Printer size={15} strokeWidth={1.5} />Scadenze e disdette (12 mesi)</button>
          <button className="btn btn-secondary sm" onClick={adempimenti}><Printer size={15} strokeWidth={1.5} />Adempimenti aperti</button>
        </div>
      </section>
    </div>
  );
}
