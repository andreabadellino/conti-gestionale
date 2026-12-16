// Locazioni · sezioni della scheda contratto: incassi del canone, deposito cauzionale, spese accessorie, rinnovo.
import { useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, Printer, RefreshCw, Trash, Wallet, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Ctx } from '../App';
import { aggiungiAnni } from '../calcoli';
import { fmtD, fmtE2 } from '../logic';
import {
  CAUSE_SUBENTRO, cessaContratto, contesto, etichettaImmobile, nuovoSoggetto, primoConguaglio, regolaContratto, riattivaContratto, rinnovaContratto, terminiDisdetta, variaParti,
} from '../locazioni';
import { registroCessione, registroRisoluzione } from '../calcoli';
import { daRubrica, rubrica, ruoliPersona, senzaScheda } from '../rubrica';
import { Cerca } from './Cerca';
import type { OpzioneCerca } from './Cerca';
import { addDays } from '../scad';
import {
  conguagliSpese, gestito, importoRestituzione, interessiDeposito, morosita, nomeMeseBreve, pianoCanoni, registraRestituzione, salvaConguaglio, segnaInteressi,
  STATO_RATA, type Conguaglio, type Rata,
} from '../incassi';
import type { CausaSubentro, Contratto, ParteVariazione, Soggetto, VoceCosto } from '../types';
import { RegistraPagamento } from './LocIncassi';
import { Num } from './ProgettoEditor';

const aggiorna = (ctx: Ctx, id: string, fn: (c: Contratto) => Contratto, toast?: string, differito = false) =>
  ctx.mutate(d => ({ ...d, loc: { ...d.loc, contratti: d.loc.contratti.map(c => (c.id === id ? fn(c) : c)) } }), { toast, differito });

// ---------- Rinnovo e proroga ----------

/** Pulsante e pannello del rinnovo (contratti attivi che scadono entro 12 mesi o già scaduti). */
export function Rinnovo({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const regola = regolaContratto(ctx.data.locCfg, c.tipo);
  const anni = regola?.rinnovoAnni || 1;
  const dal = c.scadenza ? addDays(c.scadenza, 1) : '';
  const [aperto, setAperto] = useState(false);
  const [tipo, setTipo] = useState<'rinnovo' | 'proroga'>(regola && regola.rinnovoAnni ? 'rinnovo' : 'proroga');
  const [al, setAl] = useState(dal ? addDays(aggiungiAnni(dal, anni), -1) : '');
  const limite = `${+ctx.today.slice(0, 4) + 1}${ctx.today.slice(4)}`;
  useEffect(() => {
    if (!aperto) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setAperto(false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [aperto]);
  if (c.stato !== 'attivo' || !c.scadenza || c.scadenza > limite)
    return null;
  return (
    <>
      <button className="btn btn-secondary sm pg-btn" onClick={() => setAperto(!aperto)}><RefreshCw size={15} strokeWidth={1.5} />Rinnova o proroga</button>
      {aperto && (
        <div className="overlay" onMouseDown={() => setAperto(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Rinnovo o proroga" onMouseDown={e => e.stopPropagation()} style={{ maxWidth: 520 }}>
            <div className="modal-head">
              <div className="stack" style={{ gap: 4 }}>
                <h3>Rinnovo o proroga</h3>
                <span className="note">{regola ? (c.rinnovi?.length ? regola.scadenzeSuccessive : regola.primaScadenza) : 'Indicare la nuova scadenza.'}</span>
              </div>
              <button className="icon-btn" onClick={() => setAperto(false)} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
            </div>
            <div className="modal-body">
              <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
                {([['rinnovo', 'Rinnovo'], ['proroga', 'Proroga']] as const).map(([k, l]) => <button key={k} className={tipo === k ? 'on' : ''} onClick={() => setTipo(k)}>{l}</button>)}
              </div>
              <div className="lf-g2">
                <label className="field">Dal<input className="input" value={fmtD(dal)} disabled /></label>
                <label className="field">Nuova scadenza<input className="input" type="date" value={al} min={dal} onChange={e => setAl(e.target.value)} /></label>
              </div>
              <span className="note">Vengono chiusi i promemoria della scadenza attuale e creati la comunicazione all'Agenzia delle Entrate (modello RLI{c.cedolare ? '' : ' e imposta'}), il termine per la disdetta e la nuova scadenza.</span>
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary" onClick={() => setAperto(false)}>Annulla</button>
              <button className="btn btn-primary" disabled={!al || al <= c.scadenza} onClick={() => {
                const imm = ctx.data.loc.immobili.find(m => m.id === c.immobileId);
                aggiorna(ctx, c.id, x => rinnovaContratto(x, ctx.data.locCfg, ctx.today, { al, tipo }, ctx.data.fisco, imm), tipo === 'rinnovo' ? 'Contratto rinnovato' : 'Contratto prorogato');
                setAperto(false);
              }}>Conferma</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Finestra modale semplice dei pannelli della scheda contratto (Esc o clic fuori per chiudere). */
export function Finestra({ titolo, nota, onChiudi, children, piede, largo }: { titolo: string; nota?: ReactNode; onChiudi: () => void; children: ReactNode; piede: ReactNode; largo?: boolean }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onChiudi(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onChiudi]);
  return (
    <div className="overlay" onMouseDown={onChiudi}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={titolo} onMouseDown={e => e.stopPropagation()} style={{ maxWidth: largo ? 620 : 520 }}>
        <div className="modal-head">
          <div className="stack" style={{ gap: 4 }}>
            <h3>{titolo}</h3>
            {nota && <span className="note">{nota}</span>}
          </div>
          <button className="icon-btn" onClick={onChiudi} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-foot">{piede}</div>
      </div>
    </div>
  );
}

// ---------- Cessazione e risoluzione anticipata ----------

/** «Segna cessato» con data e risoluzione anticipata (comunicazione RLI); «Riattiva» per i cessati. */
export function Cessazione({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const [aperto, setAperto] = useState(false);
  const [data, setData] = useState('');
  const [anticipata, setAnticipata] = useState(true);
  if (c.stato !== 'attivo')
    return <button className="btn btn-secondary sm pg-btn" onClick={() => aggiorna(ctx, c.id, x => riattivaContratto(x, ctx.today), 'Contratto riattivato')}>Riattiva</button>;
  const apri = () => {
    const d = c.scadenza && c.scadenza < ctx.today ? c.scadenza : ctx.today;
    setData(d);
    setAnticipata(!c.scadenza || d < c.scadenza);
    setAperto(true);
  };
  const imposta = c.cedolare ? 0 : registroRisoluzione({}, ctx.data.fisco).imposta;
  return (
    <>
      <button className="btn btn-secondary sm pg-btn" onClick={apri}>Segna cessato</button>
      {aperto && (
        <Finestra titolo="Cessazione del contratto" nota="Indicare quando finisce il rapporto: con la risoluzione anticipata va comunicata all'Agenzia delle Entrate." onChiudi={() => setAperto(false)}
          piede={<>
            <button className="btn btn-secondary" onClick={() => setAperto(false)}>Annulla</button>
            <button className="btn btn-primary" disabled={!data} onClick={() => {
              aggiorna(ctx, c.id, x => cessaContratto(x, ctx.data.locCfg, ctx.today, { data, anticipata }, ctx.data.fisco), anticipata ? 'Risoluzione registrata' : 'Contratto segnato come cessato');
              setAperto(false);
            }}>Conferma</button>
          </>}>
          <label className="field">Data di fine del rapporto<input className="input" type="date" value={data} onChange={e => {
            setData(e.target.value);
            setAnticipata(!c.scadenza || e.target.value < c.scadenza);
          }} /></label>
          <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
            <button className={!anticipata ? 'on' : ''} onClick={() => setAnticipata(false)}>Alla scadenza</button>
            <button className={anticipata ? 'on' : ''} onClick={() => setAnticipata(true)}>Risoluzione anticipata</button>
          </div>
          <span className="note">
            {anticipata
              ? `Viene creato l'adempimento «Risoluzione anticipata (RLI)» entro ${ctx.data.locCfg.giorniRegistrazione} giorni${imposta ? ` con l'imposta di € ${imposta} (codice ${ctx.data.fisco.codici.risoluzione})` : ' (cedolare secca: nessuna imposta)'}; annualità, ISTAT, disdetta e scadenza ancora da fare dopo questa data vengono tolte.`
              : 'Il contratto finisce alla sua scadenza naturale: non serve nessuna comunicazione all\'Agenzia delle Entrate.'}
          </span>
        </Finestra>
      )}
    </>
  );
}

// ---------- Cessione del contratto e subentro ----------

const PREF_RUBRICA = 'rubrica:';
const PREF_NUOVO = 'nuovo:';

/** Pulsante e pannello per registrare una cessione del contratto o un subentro (conduttore o locatore). */
export function CessioneSubentro({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const { loc, locCfg, fisco } = ctx.data;
  const [aperto, setAperto] = useState(false);
  const [tipo, setTipo] = useState<'cessione' | 'subentro'>('cessione');
  const [parte, setParte] = useState<ParteVariazione>('conduttore');
  const [causa, setCausa] = useState<CausaSubentro>('decesso');
  const [data, setData] = useState(ctx.today);
  const [uscenti, setUscenti] = useState<string[]>([]);
  const [entranti, setEntranti] = useState<string[]>(['']);
  const [corrispettivo, setCorrispettivo] = useState<number | null>(null);
  if (c.stato !== 'attivo')
    return null;
  const imm = loc.immobili.find(m => m.id === c.immobileId);
  const attuali: Soggetto[] = parte === 'locatore'
    ? (imm?.proprietari || []).map(q => loc.proprietari.find(p => p.id === q.id)).filter((x): x is Soggetto => !!x)
    : c.inquilini.map(id => loc.inquilini.find(p => p.id === id)).filter((x): x is Soggetto => !!x);
  const elenco = parte === 'locatore' ? loc.proprietari : loc.inquilini;
  const persone = rubrica(ctx.data);
  const k = parte === 'locatore' ? 'proprietario' : 'inquilino';
  const opzioni: OpzioneCerca[] = [
    ...elenco.filter(p => !uscenti.includes(p.id)).map(p => ({ value: p.id, label: p.nome || 'Senza nome', sub: [p.doc, p.tel].filter(Boolean).join(' · ') })),
    ...senzaScheda(persone, k).map(p => ({ value: PREF_RUBRICA + p.chiave, label: p.nome, sub: [ruoliPersona(p).join(', '), p.doc].filter(Boolean).join(' · '), gruppo: 'Dalla rubrica', soloCercando: true })),
  ];
  const causeAmmesse = CAUSE_SUBENTRO.filter(x => x.parti.includes(parte));
  const reimposta = (p: ParteVariazione) => {
    setParte(p);
    const att = p === 'locatore' ? (imm?.proprietari || []).map(q => q.id) : c.inquilini;
    setUscenti(att.length === 1 ? [att[0]] : []);
    setEntranti(['']);
    if (!CAUSE_SUBENTRO.find(x => x.key === causa)?.parti.includes(p)) setCausa('decesso');
  };
  const apri = () => {
    setTipo('cessione'); setData(ctx.today); setCorrispettivo(null); setCausa('decesso');
    reimposta('conduttore');
    setAperto(true);
  };
  const scelti = entranti.filter(Boolean);
  const etichetta = (v: string) => v.startsWith(PREF_NUOVO) ? v.slice(PREF_NUOVO.length)
    : v.startsWith(PREF_RUBRICA) ? persone.find(p => PREF_RUBRICA + p.chiave === v)?.nome || ''
      : elenco.find(p => p.id === v)?.nome || '';
  const imposta = tipo === 'cessione' ? registroCessione({ corrispettivo }, fisco).imposta : 0;
  const conferma = () => {
    ctx.mutate(d => {
      // nuove schede per chi entra (dalla rubrica o solo con il nome, da completare poi)
      const nuove: Soggetto[] = [];
      const ids = scelti.map(v => {
        if (v.startsWith(PREF_NUOVO)) {
          const s = nuovoSoggetto({ nome: v.slice(PREF_NUOVO.length).trim() });
          nuove.push(s);
          return s.id;
        }
        if (v.startsWith(PREF_RUBRICA)) {
          const p = persone.find(x => PREF_RUBRICA + x.chiave === v);
          const s = nuovoSoggetto(p ? daRubrica(p, nuovoSoggetto()) as Partial<Soggetto> : {});
          nuove.push(s);
          return s.id;
        }
        return v;
      });
      const chiave = parte === 'locatore' ? 'proprietari' : 'inquilini';
      const loc1 = { ...d.loc, [chiave]: [...d.loc[chiave], ...nuove] };
      return { ...d, loc: variaParti(loc1, c.id, { data, tipo, parte, causa: tipo === 'subentro' ? causa : null, uscenti, entranti: ids, corrispettivo }, d.locCfg, ctx.today, d.fisco) };
    }, { toast: tipo === 'cessione' ? 'Cessione registrata' : 'Subentro registrato' });
    setAperto(false);
  };
  const seg = <T extends string>(val: T, set: (v: T) => void, voci: [T, string][]) => (
    <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
      {voci.map(([v, l]) => <button key={v} className={val === v ? 'on' : ''} onClick={() => set(v)}>{l}</button>)}
    </div>
  );
  return (
    <>
      <button className="btn btn-secondary sm pg-btn" onClick={apri}><ArrowRightLeft size={15} strokeWidth={1.5} />Cessione o subentro</button>
      {aperto && (
        <Finestra largo titolo="Cessione o subentro" onChiudi={() => setAperto(false)}
          nota={tipo === 'cessione'
            ? 'Cessione per accordo tra le parti (per l\'abitativo serve il consenso del locatore). Si comunica con il modello RLI e paga l\'imposta di registro, anche con la cedolare secca.'
            : 'Subentro previsto dalla legge (decesso, vendita dell\'immobile, separazione…): stesso contratto, nessuna imposta, ma va comunicato con il modello RLI.'}
          piede={<>
            <button className="btn btn-secondary" onClick={() => setAperto(false)}>Annulla</button>
            <button className="btn btn-primary" disabled={!data || !uscenti.length || !scelti.length} onClick={conferma}>Conferma</button>
          </>}>
          {seg(tipo, setTipo, [['cessione', 'Cessione del contratto'], ['subentro', 'Subentro']])}
          <div className="lf-g2">
            <div className="field">Chi cambia{seg(parte, reimposta, [['conduttore', 'Conduttore'], ['locatore', 'Locatore']])}</div>
            <label className="field">{tipo === 'cessione' ? 'Data della cessione' : "Data dell'evento"}<input className="input" type="date" value={data} onChange={e => setData(e.target.value)} /></label>
          </div>
          {tipo === 'subentro' && (
            <label className="field">Causa
              <select className="select" value={causa} onChange={e => setCausa(e.target.value as CausaSubentro)}>
                {causeAmmesse.map(x => <option key={x.key} value={x.key}>{x.label} (tipologia RLI {x.rli})</option>)}
              </select>
            </label>
          )}
          <div className="field">
            {parte === 'locatore' ? (tipo === 'cessione' ? 'Locatore cedente' : 'Locatore che esce') : (tipo === 'cessione' ? 'Conduttore cedente' : 'Conduttore che esce')}
            {attuali.length ? attuali.map(p => (
              <label key={p.id} className="check" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="checkbox" checked={uscenti.includes(p.id)} onChange={e => setUscenti(e.target.checked ? [...uscenti, p.id] : uscenti.filter(x => x !== p.id))} />
                {p.nome || 'Senza nome'}
              </label>
            )) : <span className="note">Nessuno registrato.</span>}
          </div>
          <div className="field">
            {tipo === 'cessione' ? 'Cessionario (chi subentra)' : 'Chi subentra'}
            {entranti.map((v, i) => (
              <div key={i} className="lf-intest">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Cerca ariaLabel={`Chi subentra ${i + 1}`} value={v.startsWith(PREF_NUOVO) || v.startsWith(PREF_RUBRICA) ? '' : v}
                    options={opzioni.filter(o => o.value === v || !entranti.includes(o.value))}
                    placeholder={v && !elenco.some(p => p.id === v) ? etichetta(v) : parte === 'locatore' ? 'Cerca proprietario o persona in rubrica' : 'Cerca inquilino o persona in rubrica'}
                    onChange={id => setEntranti(entranti.map((x, j) => (j === i ? id : x)))}
                    onAdd={nome => setEntranti(entranti.map((x, j) => (j === i ? PREF_NUOVO + nome : x)))}
                    addLabel="Nuova persona" />
                </div>
                {entranti.length > 1 && <button className="icon-btn" aria-label="Togli" title="Togli" onClick={() => setEntranti(entranti.filter((_, j) => j !== i))}><Trash size={15} strokeWidth={1.5} /></button>}
              </div>
            ))}
            <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setEntranti([...entranti, ''])}><Plus size={14} strokeWidth={1.5} />Aggiungi un'altra persona</button>
            {scelti.some(v => v.startsWith(PREF_NUOVO)) && <span className="note">Le persone nuove vengono create con il solo nome: si completano poi dalla Rubrica.</span>}
          </div>
          {tipo === 'cessione' && (
            <label className="field">Corrispettivo della cessione (€)
              <Num value={corrispettivo} opzionale placeholder="senza corrispettivo" onChange={n => setCorrispettivo(n == null ? null : Math.max(0, n))} />
            </label>
          )}
          <span className="note">
            {tipo === 'cessione'
              ? `Imposta di registro € ${imposta} (${corrispettivo ? '2% del corrispettivo, minimo € ' + fisco.registro.impostaFissa : 'misura fissa'}), F24 Elide codice ${fisco.codici.cessione}, con il modello RLI (quadro A, codice 3) entro ${locCfg.giorniRegistrazione} giorni.`
              : `Modello RLI (quadro A, codice 6, tipologia ${CAUSE_SUBENTRO.find(x => x.key === causa)?.rli}) entro ${locCfg.giorniRegistrazione} giorni, senza imposta.${parte === 'locatore' ? ' Il nuovo locatore può scegliere la cedolare secca nello stesso termine: viene creato anche il promemoria.' : ''}`}
            {parte === 'locatore' ? ' Le quote di chi esce passano in parti uguali a chi entra (si correggono dalla scheda immobile).' : ''}
          </span>
        </Finestra>
      )}
    </>
  );
}

/** Termine della disdetta per la scheda (testo). */
export function TestoDisdetta({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const t = terminiDisdetta(c, ctx.data.locCfg);
  if (!t || c.stato !== 'attivo')
    return <>—</>;
  const passato = t.termine < ctx.today;
  return (
    <span title={t.nota}>
      entro il {fmtD(t.termine)}
      <span className="small" style={{ color: passato ? 'var(--ink-500)' : 'var(--ink-500)' }}> · {t.regola.mesi} {t.regola.mesi === 1 ? 'mese' : 'mesi'} di preavviso{t.prima ? ', prima scadenza' : ''}{passato ? ' · termine passato' : ''}</span>
    </span>
  );
}

// ---------- Incassi ----------

export function IncassiContratto({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const [aperta, setAperta] = useState<Rata | null>(null);
  if (!gestito(c)) {
    return (
      <section className="card" style={{ padding: '16px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <span className="note">Gli incassi del canone non sono seguiti. Si attivano da Modifica › Gestione incassi (chi incassa, compenso dell'agenzia, giorno di pagamento).</span>
        <button className="btn btn-secondary sm" onClick={() => ctx.loc.modifica('contratto', c.id)}><Wallet size={15} strokeWidth={1.5} />Attiva</button>
      </section>
    );
  }
  const g = c.gestione!;
  const piano = pianoCanoni(c, ctx.today);
  const ultime = piano.slice(-6);
  const mor = morosita({ ...ctx.data.loc, contratti: [c] }, ctx.today)[0];
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="h2">Incassi del canone</h2>
        <button className="btn btn-secondary sm" onClick={() => ctx.vaiA('loc-incassi')}>Tutti gli incassi</button>
      </div>
      <div className="card lc-gest" style={{ padding: '16px 22px' }}>
        <span className="small muted">
          {g.incassa === 'agenzia' ? 'Incassa l\'agenzia e versa al proprietario' : 'Incassa direttamente il proprietario'} · compenso {g.compensoTipo === 'percentuale' ? `${String(g.compenso).replace('.', ',')}% del canone` : `${fmtE2(g.compenso)} al mese`}
          {' · '}scadenza il giorno {g.giorno}{c.accontoSpese ? ` · acconto spese ${fmtE2(c.accontoSpese)}` : ''} · seguito da {nomeMeseBreve(g.dal)}
        </span>
        {!ultime.length && <span className="small muted">Nessuna rata da seguire: il contratto è scaduto prima di {nomeMeseBreve(g.dal)} o non è ancora iniziato.</span>}
        <div className="lc-gest-rate">
          {ultime.map(r => {
            const st = STATO_RATA[r.stato];
            return (
              <div key={r.mese} style={{ cursor: r.residuo > 0 ? 'pointer' : undefined }} title={r.residuo > 0 ? 'Registra il pagamento' : undefined} onClick={() => r.residuo > 0 && setAperta(r)}>
                <span style={{ textTransform: 'capitalize' }}>{nomeMeseBreve(r.mese)}</span>
                <b>{fmtE2(r.dovuto)}</b>
                <span style={{ color: st.color }}>{st.label}{r.stato === 'parziale' ? ` (${fmtE2(r.pagato)})` : ''}</span>
              </div>
            );
          })}
        </div>
        {aperta && <RegistraPagamento ctx={ctx} c={c} r={aperta} chiudi={() => setAperta(null)} />}
        {mor && <span className="small" style={{ color: 'var(--danger)' }}>Da incassare {fmtE2(mor.totale)} ({mor.rate.map(r => nomeMeseBreve(r.mese)).join(', ')}){mor.ultimoSollecito ? ` · ultimo sollecito il ${fmtD(mor.ultimoSollecito)}` : ''}</span>}
      </div>
    </section>
  );
}

// ---------- Deposito cauzionale ----------

export function DepositoContratto({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const P = ctx.data.fisco;
  const [restituisci, setRestituisci] = useState(false);
  const [data, setData] = useState(ctx.today);
  const [trattenute, setTrattenute] = useState<VoceCosto[]>([]);
  if (!c.deposito)
    return null;
  const anni = interessiDeposito(c, ctx.today, P);
  const rest = c.depositoInfo?.restituzione;
  const prev = importoRestituzione(c, trattenute, data, P);
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="h2">Deposito cauzionale</h2>
        {!rest && <button className="btn btn-secondary sm" onClick={() => setRestituisci(!restituisci)}>Restituzione</button>}
      </div>
      <div className="card">
        <div className="pref-row" style={{ padding: '10px 20px' }}>
          <span>Deposito versato</span><b>{fmtE2(c.deposito)}</b>
        </div>
        {anni.map(a => (
          <div key={a.anno} className="pref-row" style={{ padding: '8px 20px' }}>
            <span className="stack">
              <span>Interessi legali {a.anno}</span>
              <span className="small muted">dal {fmtD(a.dal)} al {fmtD(a.al)} · art. 11 L. 392/1978</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="r">{fmtE2(a.importo)}</span>
              {a.corrisposti
                ? <span className="small" style={{ color: 'var(--success)' }}>corrisposti il {fmtD(a.corrisposti.data)}</span>
                : !rest && a.al.endsWith('-12-31') && <button className="btn btn-secondary xs" onClick={() => aggiorna(ctx, c.id, x => segnaInteressi(x, a.anno, a.importo, ctx.today), 'Interessi segnati come corrisposti')}>Segna corrisposti</button>}
            </span>
          </div>
        ))}
        {rest && (
          <div className="pref-row" style={{ padding: '10px 20px' }}>
            <span className="stack">
              <span>Restituito il {fmtD(rest.data)}</span>
              {rest.trattenute.length > 0 && <span className="small muted">Trattenute: {rest.trattenute.map(t => `${t.nome} ${fmtE2(t.importo)}`).join(' · ')}</span>}
            </span>
            <b>{fmtE2(rest.importo)}</b>
          </div>
        )}
        {restituisci && !rest && (
          <div style={{ padding: '12px 20px', display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid rgba(26, 23, 20, 0.08)' }}>
            <label className="field" style={{ maxWidth: 200 }}>Data della restituzione<input className="input h36" type="date" value={data} onChange={e => setData(e.target.value)} /></label>
            {trattenute.map((t, i) => (
              <div key={i} style={{ display: 'flex', gap: 8 }}>
                <input className="input h36" value={t.nome} placeholder="Trattenuta (es. pulizie, danni, canone non pagato)" onChange={e => setTrattenute(trattenute.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))} />
                <Num value={t.importo} w={120} onChange={n => setTrattenute(trattenute.map((x, j) => (j === i ? { ...x, importo: n ?? 0 } : x)))} />
                <button className="icon-btn" aria-label="Togli la trattenuta" onClick={() => setTrattenute(trattenute.filter((_, j) => j !== i))}><Trash size={15} strokeWidth={1.5} /></button>
              </div>
            ))}
            <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setTrattenute([...trattenute, { nome: '', importo: 0 }])}><Plus size={14} strokeWidth={1.5} />Aggiungi trattenuta</button>
            <span className="small muted">Deposito {fmtE2(c.deposito)} + interessi non corrisposti {fmtE2(prev.interessi)} − trattenute {fmtE2(prev.trattenute)} = <b style={{ color: 'var(--ink-800)' }}>{fmtE2(prev.importo)}</b></span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-primary sm" disabled={!/^\d{4}-\d{2}-\d{2}$/.test(data)} onClick={() => {
                aggiorna(ctx, c.id, x => registraRestituzione(x, data, trattenute.filter(t => t.nome || t.importo), P), 'Restituzione del deposito registrata');
                setRestituisci(false);
              }}>Registra restituzione</button>
              <button className="link muted" onClick={() => setRestituisci(false)}>Annulla</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------- Spese accessorie ----------

/** Prospetto del conguaglio da consegnare all'inquilino (giustificativo). */
export function stampaConguaglio(ctx: Ctx, c: Contratto, r: Conguaglio) {
  const cx = contesto(ctx.data.loc, c);
  const mesi = c.accontoSpese ? ` (acconto mensile ${fmtE2(c.accontoSpese)})` : '';
  const saldo = r.differenza ?? 0;
  ctx.stampaElenco({
    titolo: `Conguaglio spese del ${fmtD(r.data)}`,
    intestazione: [etichettaImmobile(cx.imm), `Locatore: ${cx.propNomi}`, `Conduttore: ${cx.inqNomi}`, `Contratto ${c.rif}${c.codiceReg ? ` · registrato ${c.codiceReg}` : ''}`, `Periodo dal ${fmtD(r.dal)} al ${fmtD(r.al)}`],
    cols: ['Voce', 'Importo'], numeriche: [1],
    righe: [
      ...r.voci.map(v => [v.voce || 'Spesa', fmtE2(v.importo)]),
      ['Totale spese effettive a carico del conduttore', fmtE2(r.consuntivo ?? 0)],
      [`Acconti versati${r.accontiManuali ? '' : mesi}`, `− ${fmtE2(r.acconti)}`],
    ],
    totali: [saldo > 0 ? 'Saldo a carico del conduttore' : saldo < 0 ? 'Saldo a credito del conduttore (da rimborsare)' : 'Saldo', fmtE2(Math.abs(saldo))],
    nota: `${r.note ? r.note + ' ' : ''}Spese effettive come da rendiconto dell'amministratore e dalle bollette, a disposizione del conduttore per la visione.${r.regolatoIl ? ` Conguaglio regolato il ${fmtD(r.regolatoIl)}.` : ''}`,
  });
}

/** Finestra di inserimento delle spese effettive di un anno. */
function ConguaglioEditor({ ctx, c, r, chiudi }: { ctx: Ctx; c: Contratto; r: Conguaglio; chiudi: () => void }) {
  const [voci, setVoci] = useState(r.voci.length ? r.voci : [{ voce: ctx.data.locCfg.vociSpese[0] || '', importo: 0 }]);
  const [acconti, setAcconti] = useState<number | null>(r.accontiManuali ? r.acconti : null);
  const [note, setNote] = useState(r.note);
  const [data, setData] = useState(r.data);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') chiudi(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [chiudi]);
  const totale = Math.round(voci.reduce((t, v) => t + v.importo, 0) * 100) / 100;
  const acc = acconti ?? r.accontiCalcolati;
  const saldo = Math.round((totale - acc) * 100) / 100;
  const setVoce = (i: number, patch: Partial<{ voce: string; importo: number }>) => setVoci(voci.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const salva = () => {
    aggiorna(ctx, c.id, x => salvaConguaglio(x, r.anno, { voci: voci.filter(v => v.voce.trim() || v.importo), acconti, note: note.trim(), data: data || r.prevista }), 'Conguaglio salvato');
    chiudi();
  };
  return (
    <div className="overlay" onMouseDown={chiudi}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={`Conguaglio spese del ${fmtD(r.data)}`} onMouseDown={e => e.stopPropagation()} style={{ maxWidth: 620 }}>
        <div className="modal-head">
          <div className="stack" style={{ gap: 4 }}>
            <h3>Conguaglio spese</h3>
            <span className="note">Periodo dal {fmtD(r.dal)} al {fmtD(r.al)}. Inserisci le spese effettive a carico dell'inquilino, voce per voce.</span>
          </div>
          <button className="icon-btn" onClick={chiudi} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
        </div>
        <div className="modal-body">
          <label className="field" style={{ maxWidth: 220 }}>Data del conguaglio<input className="input h36" type="date" value={data} onChange={e => setData(e.target.value)} /></label>
          <datalist id="voci-spese">{ctx.data.locCfg.vociSpese.map(v => <option key={v} value={v} />)}</datalist>
          <div className="cg-voci">
            {voci.map((v, i) => (
              <div key={i} className="cg-voce">
                <input className="input h36" list="voci-spese" value={v.voce} placeholder="Voce (es. Spese condominiali)" aria-label="Voce" onChange={e => setVoce(i, { voce: e.target.value })} />
                <Num value={v.importo || null} opzionale placeholder="0,00" w={130} onChange={n => setVoce(i, { importo: n ?? 0 })} />
                <button className="icon-btn" aria-label="Rimuovi voce" onClick={() => setVoci(voci.filter((_, j) => j !== i))}><Trash size={15} strokeWidth={1.5} /></button>
              </div>
            ))}
            <button className="btn btn-secondary xs" style={{ alignSelf: 'flex-start' }} onClick={() => setVoci([...voci, { voce: '', importo: 0 }])}><Plus size={14} strokeWidth={1.5} />Aggiungi voce</button>
          </div>
          <div className="cg-tot">
            <span>Totale spese effettive</span><b>{fmtE2(totale)}</b>
            <span>Acconti versati
              <span className="small muted"> · {acconti == null
                ? (c.accontoSpese ? `${fmtE2(c.accontoSpese)} al mese per il periodo` : 'nessun acconto previsto')
                : <>corretti a mano (calcolati {fmtE2(r.accontiCalcolati)}) · <button className="link" onClick={() => setAcconti(null)}>usa i calcolati</button></>}</span>
            </span>
            <Num value={acc} w={130} onChange={n => setAcconti(n == null || n === r.accontiCalcolati ? null : n)} />
            <span>{saldo > 0 ? "Saldo a carico dell'inquilino" : saldo < 0 ? "Da rimborsare all'inquilino" : 'Saldo'}</span>
            <b style={{ color: saldo > 0 ? 'var(--danger)' : saldo < 0 ? 'var(--success)' : undefined }}>{fmtE2(Math.abs(saldo))}</b>
          </div>
          <label className="field">Note (compaiono nel prospetto)<input className="input" value={note} onChange={e => setNote(e.target.value)} placeholder="es. rendiconto condominiale approvato il …" /></label>
        </div>
        <div className="modal-foot">
          <button className="btn btn-secondary" onClick={chiudi}>Annulla</button>
          <button className="btn btn-primary" onClick={salva}>Salva</button>
        </div>
      </div>
    </div>
  );
}

export function SpeseContratto({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const [aperto, setAperto] = useState<number | null>(null);
  const righe = conguagliSpese(c, ctx.today);
  const inModifica = righe.find(r => r.anno === aperto);
  if (!righe.length)
    return null;
  return (
    <section className="section">
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="h2">Spese accessorie e conguaglio</h2>
        <span className="note">
          {c.accontoSpese ? `Acconto spese ${fmtE2(c.accontoSpese)} al mese, conguagliato ogni 12 mesi (primo conguaglio il ${fmtD(primoConguaglio(c) || '')}).` : 'Nessun acconto spese mensile (si imposta da Modifica); il conguaglio si può fare comunque.'}
          {' '}Gli acconti si considerano versati per i mesi di contratto; il totale si può correggere.
        </span>
      </div>
      <div className="card">
        <div className="thead" style={{ gridTemplateColumns: GRIGLIA_SPESE, padding: '10px 20px' }}><span>Conguaglio</span><span className="r">Acconti versati</span><span className="r">Spese effettive</span><span className="r">Saldo</span><span /></div>
        {righe.map(r => (
          <div key={r.anno} className="trow" style={{ gridTemplateColumns: GRIGLIA_SPESE, padding: '8px 20px' }}>
            <span className="stack" style={{ gap: 0 }}>
              <span>{fmtD(r.data)}{!r.consuntivo && r.data > ctx.today && <span className="small muted"> · in corso</span>}</span>
              <span className="small muted">{fmtD(r.dal)} – {fmtD(r.al)}</span>
            </span>
            <span className="r">{fmtE2(r.acconti)}{r.accontiManuali && <span className="small muted"> *</span>}</span>
            <span className="r">{r.consuntivo == null ? <span className="muted">—</span> : <>{fmtE2(r.consuntivo)}<span className="small muted"> · {r.voci.length === 1 ? '1 voce' : `${r.voci.length} voci`}</span></>}</span>
            <span className="r" style={{ color: r.differenza == null || r.regolatoIl ? undefined : r.differenza > 0 ? 'var(--danger)' : 'var(--success)' }}>
              {r.differenza == null ? '—' : r.differenza > 0 ? `l'inquilino deve ${fmtE2(r.differenza)}` : r.differenza < 0 ? `da rimborsare ${fmtE2(-r.differenza)}` : 'in pari'}
            </span>
            <span style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 8 }}>
              <button className="btn btn-secondary xs" onClick={() => setAperto(r.anno)}>{r.consuntivo == null ? 'Inserisci spese' : 'Modifica'}</button>
              {r.consuntivo != null && <button className="btn btn-secondary xs" onClick={() => stampaConguaglio(ctx, c, r)} aria-label={`Stampa prospetto ${fmtD(r.data)}`}><Printer size={14} strokeWidth={1.5} />Prospetto</button>}
              {r.consuntivo != null && (r.regolatoIl
                ? <button className="link muted" title="Clic per annullare" onClick={() => aggiorna(ctx, c.id, x => salvaConguaglio(x, r.anno, { regolatoIl: null }))}>regolato il {fmtD(r.regolatoIl)}</button>
                : <button className="btn btn-secondary xs" onClick={() => aggiorna(ctx, c.id, x => salvaConguaglio(x, r.anno, { regolatoIl: ctx.today }), 'Conguaglio regolato')}>Segna regolato</button>)}
            </span>
          </div>
        ))}
      </div>
      {inModifica && <ConguaglioEditor ctx={ctx} c={c} r={inModifica} chiudi={() => setAperto(null)} />}
    </section>
  );
}
const GRIGLIA_SPESE = '190px 120px 180px minmax(0,1fr) 330px';
