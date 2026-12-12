// Rubrica: tutte le persone dell'archivio (anagrafiche, compravendite, pratiche) in un unico elenco,
// con la scheda di ciascuna e la modifica dei contatti propagata a tutte le schede collegate.
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, Pencil, Printer, Search } from 'lucide-react';
import type { Ctx } from '../App';
import type { TipoSoggetto } from '../types';
import { fmtD } from '../logic';
import { etichettaImmobile, haInquilino, haProprietario } from '../locazioni';
import { MANCANZE, aggiornaPersona, chiavePersona, dividiNome, etichettaMancanza, mancanze, nominativo, rubrica, ruoliPersona } from '../rubrica';
import { DatiScheda } from './LocScheda';
import { Recapiti } from './Anagrafica';
import { PostaPersona } from './Posta';
import type { DatiPersona, Mancanza, Persona } from '../rubrica';
import { usePersistente } from '../ordinamento';

const semplifica = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const corrisponde = (q: string, ...campi: string[]) => {
  const parole = semplifica(q).split(/\s+/).filter(Boolean);
  const t = semplifica(campi.join(' '));
  return parole.every(p => t.includes(p));
};

type Filtro = 'tutti' | 'loc' | 'cv' | 'pratiche' | 'incompleti';
const FILTRI: [Filtro, string][] = [['tutti', 'Tutti'], ['loc', 'Locazioni'], ['cv', 'Compravendite'], ['pratiche', 'Pratiche'], ['incompleti', 'Da completare']];

export function Rubrica({ ctx, sel, setSel }: { ctx: Ctx; sel: string | null; setSel: (k: string | null) => void }) {
  const persone = useMemo(() => rubrica(ctx.data), [ctx.data]);
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = usePersistente<Filtro>('filtro-rubrica', 'tutti');
  /** Nella vista «Da completare»: solo chi ha questo dato mancante (null = qualsiasi). */
  const [manca, setManca] = useState<Mancanza | null>(null);
  const mancanti = useMemo(() => new Map(persone.map(p => [p.chiave, mancanze(p)])), [persone]);
  const incompleti = persone.filter(p => mancanti.get(p.chiave)!.length);
  const persona = sel ? persone.find(p => p.chiave === sel) : undefined;
  if (persona)
    return <SchedaPersona key={persona.chiave} ctx={ctx} p={persona} indietro={() => setSel(null)} setSel={setSel} />;

  const righe = persone.filter(p => {
    if (filtro === 'loc' && !p.fonti.some(f => f.k === 'proprietario' || f.k === 'inquilino'))
      return false;
    if (filtro === 'cv' && !p.fonti.some(f => f.k === 'cv'))
      return false;
    if (filtro === 'pratiche' && !p.fonti.some(f => f.k === 'pratica'))
      return false;
    if (filtro === 'incompleti' && (manca ? !mancanti.get(p.chiave)!.includes(manca) : !mancanti.get(p.chiave)!.length))
      return false;
    return !q || corrisponde(q, p.nome, p.doc, ...p.telefoni, ...p.emails, p.residenza);
  });
  const griglia = { gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) minmax(0,1.2fr) minmax(0,1.3fr)' };
  return (
    <div className="view g24">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Rubrica</span>
          <h1 className="h1">Persone</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{persone.length} persone e società da locazioni, compravendite e pratiche</span>
        </div>
        <button className="btn btn-secondary pg-btn" onClick={() => ctx.stampaElenco({
          titolo: filtro === 'incompleti' ? 'Rubrica · schede da completare' : 'Rubrica', intestazione: [`${righe.length} nominativi${q ? ` · ricerca "${q}"` : ''}`],
          cols: ['Nominativo', 'C.F. / P. IVA', 'Compare come', 'Telefoni', 'Email', 'Residenza / sede', ...(filtro === 'incompleti' ? ['Da completare'] : [])],
          righe: righe.map(p => [p.nome, p.doc, ruoliPersona(p).join(', '), p.telefoni.join(', '), p.emails.join(', '), p.residenza,
            ...(filtro === 'incompleti' ? [mancanti.get(p.chiave)!.map(m => etichettaMancanza(m, p.tipo === 'Società')).join(', ')] : [])]),
        })}><Printer size={16} strokeWidth={1.5} />Stampa</button>
      </header>
      <div className="pg-tabs" style={{ marginTop: -8 }}>
        {FILTRI.map(([k, l]) => <button key={k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}>{l}{k === 'incompleti' && incompleti.length > 0 ? ` (${incompleti.length})` : ''}</button>)}
      </div>
      {filtro === 'incompleti' && (
        <div className="rb-mancanze">
          <button className={!manca ? 'on' : ''} onClick={() => setManca(null)}>Tutti i dati ({incompleti.length})</button>
          {MANCANZE.map(m => {
            const n = incompleti.filter(p => mancanti.get(p.chiave)!.includes(m)).length;
            return n > 0 && <button key={m} className={manca === m ? 'on' : ''} onClick={() => setManca(manca === m ? null : m)}>{etichettaMancanza(m, false).replace('codice fiscale', 'CF / P. IVA').replace('residenza', 'residenza / sede')} ({n})</button>;
          })}
          <span className="note">Le persone presenti solo nelle pratiche dei pagamenti non sono controllate: lì si salva solo il nominativo.</span>
        </div>
      )}
      <div className="search">
        <Search size={16} strokeWidth={1.5} />
        <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca nome, codice fiscale, telefono, email…" aria-label="Cerca nella rubrica" />
      </div>
      <div className="card scroll-x">
        <div style={{ minWidth: 820 }}>
          <div className="thead" style={griglia}>
            <span>Nominativo</span><span>Compare come</span><span>Contatti</span><span>Residenza / sede</span>
          </div>
          {righe.map(p => (
            <div key={p.chiave} className="trow click" style={griglia} onClick={() => setSel(p.chiave)}>
              <div className="stack">
                <span className="ellipsis" style={{ fontWeight: 500 }}>{p.nome || 'Senza nome'}</span>
                <span className="mono ellipsis" style={{ fontSize: 11 }}>{p.doc || '—'}</span>
              </div>
              <div className="rb-ruoli">
                {ruoliPersona(p).map(r => <span key={r} className="rb-ruolo">{r}</span>)}
                {filtro === 'incompleti' && mancanti.get(p.chiave)!.map(m => <span key={m} className="rb-ruolo rb-manca">{etichettaMancanza(m, p.tipo === 'Società')}</span>)}
              </div>
              <div className="stack">
                <span className="small ellipsis">{p.tel || '—'}{p.telefoni.length > 1 && <span className="muted"> +{p.telefoni.length - 1}</span>}</span>
                <span className="small muted ellipsis">{p.email}{p.emails.length > 1 ? ` +${p.emails.length - 1}` : ''}</span>
              </div>
              <span className="small ellipsis">{p.residenza || '—'}</span>
            </div>
          ))}
          {!righe.length && <div className="empty">{filtro === 'incompleti' && !q ? 'Tutte le schede sono complete.' : persone.length ? 'Nessun risultato.' : 'Nessuna persona in archivio: compariranno qui proprietari, inquilini e parti di compravendite e pratiche.'}</div>}
        </div>
      </div>
    </div>
  );
}

interface Collegamento { id: string; gruppo: string; titolo: string; sotto: string; apri: () => void }

/** Schede collegate alla persona, raggruppate per sezione. */
function collegamenti(ctx: Ctx, p: Persona) {
  const { data } = ctx;
  const L = data.loc;
  const out: Collegamento[] = [];
  const contratti = new Set<string>();
  const cvIds = new Set<string>();
  const pratiche = new Set<string>();
  for (const f of p.fonti) {
    if (f.k === 'proprietario') {
      for (const m of L.immobili.filter(m => haProprietario(m, f.id))) {
        out.push({ id: 'm' + m.id, gruppo: 'Immobili di proprietà', titolo: etichettaImmobile(m), sotto: [m.tipologia, m.categoria].filter(Boolean).join(' · '), apri: () => ctx.loc.apri('immobile', m.id) });
        for (const c of L.contratti.filter(c => c.immobileId === m.id))
          contratti.add(c.id);
      }
    }
    else if (f.k === 'inquilino') {
      for (const c of L.contratti.filter(c => haInquilino(c, f.id)))
        contratti.add(c.id);
    }
    else if (f.k === 'cv')
      cvIds.add(f.cvId);
    else
      pratiche.add(f.praticaId);
  }
  for (const c of L.contratti.filter(c => contratti.has(c.id))) {
    const m = L.immobili.find(x => x.id === c.immobileId);
    const ruolo = p.fonti.some(f => f.k === 'inquilino' && haInquilino(c, f.id)) ? 'Inquilino' : 'Locatore';
    out.push({ id: 'c' + c.id, gruppo: 'Contratti di locazione', titolo: `${c.rif} · ${etichettaImmobile(m)}`, sotto: `${ruolo} · ${c.stato === 'attivo' ? `in corso fino al ${fmtD(c.scadenza)}` : 'cessato'}`, apri: () => ctx.loc.apri('contratto', c.id) });
  }
  for (const c of data.cv.filter(c => cvIds.has(c.id))) {
    const ruoli = [...new Set(c.parti.filter(x => p.fonti.some(f => f.k === 'cv' && f.parteId === x.id)).map(x => x.ruolo === 'venditore' ? 'Venditore' : 'Acquirente'))];
    out.push({ id: 'v' + c.id, gruppo: 'Compravendite', titolo: `${c.rif} · ${[c.immobile.indirizzo, c.immobile.civico].filter(Boolean).join(' ') || 'Immobile da indicare'}`, sotto: `${ruoli.join(', ')} · ${c.stato === 'attiva' ? 'in corso' : c.stato}`, apri: () => ctx.cv.apri(c.id) });
  }
  for (const pr of data.pratiche.filter(x => pratiche.has(x.id))) {
    const ruoli = [...new Set(p.fonti.filter(f => f.k === 'pratica' && f.praticaId === pr.id).map(f => (f as { ruolo: string }).ruolo))];
    out.push({ id: 'p' + pr.id, gruppo: 'Pratiche (pagamenti)', titolo: `${pr.rif} · ${pr.immobile}`, sotto: `${ruoli.join(', ')} · ${pr.tipo}`, apri: () => ctx.openPratica(pr.id) });
  }
  const att = data.attivita.filter(a => a.status !== 'done' && (
    (a.praticaId && pratiche.has(a.praticaId)) || (a.contrattoId && contratti.has(a.contrattoId)) || (a.compravenditaId && cvIds.has(a.compravenditaId))));
  for (const a of att.sort((x, y) => (x.date || '9999').localeCompare(y.date || '9999')))
    out.push({ id: 'a' + a.id, gruppo: 'Attività aperte', titolo: a.title, sotto: a.date ? fmtD(a.date) : 'Senza data', apri: () => ctx.apriAttivita(a.id) });
  return out;
}

const datiDi = (p: Persona): DatiPersona => ({
  tipo: p.tipo, nome: p.nome, cognome: p.cognome, nomeProprio: p.nomeProprio, doc: p.doc,
  telefoni: p.telefoni.length ? p.telefoni : [''], emails: p.emails.length ? p.emails : [''], residenza: p.residenza, note: p.note,
});

function SchedaPersona({ ctx, p, indietro, setSel }: { ctx: Ctx; p: Persona; indietro: () => void; setSel: (k: string | null) => void }) {
  const [f, setF] = useState<DatiPersona | null>(null);
  const link = collegamenti(ctx, p);
  const gruppi = [...new Set(link.map(l => l.gruppo))];
  const schede = p.fonti.length;
  const conNote = p.fonti.some(x => x.k === 'proprietario' || x.k === 'inquilino');
  const salva = () => {
    if (!f)
      return;
    const nome = nominativo(f);
    if (!nome)
      return ctx.toast(f.tipo === 'Società' ? 'Indicare il nominativo.' : 'Indicare cognome e nome.');
    ctx.mutate(d => aggiornaPersona(d, p.fonti, { ...f, nome }), { toast: schede > 1 ? `Dati aggiornati in ${schede} schede` : 'Dati aggiornati' });
    setF(null);
    setSel(chiavePersona({ nome, doc: f.doc }));
  };
  const elencoRecapiti = (xs: string[], tipo: 'tel' | 'email') => xs.length
    ? <span className="stack" style={{ gap: 2 }}>{xs.map(x => tipo === 'email' ? <a key={x} className="link" href={`mailto:${x}`}>{x}</a> : <span key={x}>{x}</span>)}</span>
    : '';
  const societa = (f ?? p).tipo === 'Società';
  const testo = (k: 'nome' | 'cognome' | 'nomeProprio' | 'doc' | 'residenza' | 'note', label: string, ph = '', auto = false) => f && (
    <label className="field">{label}<input className="input" value={f[k]} placeholder={ph} autoFocus={auto} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <div className="view g24">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="link" onClick={indietro} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><ArrowLeft size={15} strokeWidth={1.5} />Rubrica</button>
      </div>
      <div className="stack" style={{ gap: 0 }}>
        <span className="eyebrow">{ruoliPersona(p).join(' · ')}</span>
        <h1 className="h1" style={{ margin: '8px 0 2px' }}>{p.nome || 'Senza nome'}</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{p.tipo} · {schede === 1 ? 'compare in 1 scheda' : `compare in ${schede} schede`}</span>
        {!f && mancanze(p).length > 0 && (
          <div className="rb-ruoli" style={{ marginTop: 10, alignItems: 'center' }}>
            {mancanze(p).map(m => <span key={m} className="rb-ruolo rb-manca">{etichettaMancanza(m, societa)}</span>)}
            <button className="link small" style={{ marginLeft: 4 }} onClick={() => setF(datiDi(p))}>Completa</button>
          </div>
        )}
      </div>

      {!f ? (
        <section className="card" style={{ padding: '20px 24px', display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="parte-ruolo">{societa ? 'Dati della società' : 'Dati anagrafici'}</span>
            <button className="btn btn-secondary sm pg-btn" onClick={() => setF(datiDi(p))}><Pencil size={15} strokeWidth={1.5} />Modifica</button>
          </div>
          <DatiScheda righe={[
            ...(societa
              ? [['Nominativo', p.nome], ['P. IVA', p.doc]] as [string, ReactNode][]
              : [['Cognome', p.cognome], ['Nome', p.nomeProprio], ['Codice fiscale', <span className="mono">{p.doc}</span>]] as [string, ReactNode][]),
            [p.telefoni.length > 1 ? 'Telefoni' : 'Telefono', elencoRecapiti(p.telefoni, 'tel')],
            ['Email', elencoRecapiti(p.emails, 'email')],
            [societa ? 'Sede' : 'Residenza', p.residenza],
            ...(conNote && p.note ? [['Note', p.note] as [string, ReactNode]] : []),
          ]} />
        </section>
      ) : (
        <section className="card" style={{ padding: '20px 24px', display: 'grid', gap: 14 }}>
          <span className="parte-ruolo">Modifica dati</span>
          <div className="grid2">
            <label className="field">Tipo
              <select className="select" value={f.tipo} onChange={e => {
                const tipo = e.target.value as TipoSoggetto;
                // passando da società a persona fisica si propone la divisione del nominativo, e viceversa
                setF(tipo === 'Società' ? { ...f, tipo, nome: nominativo(f) } : { ...f, tipo, ...dividiNome(f.nome, f.cognome, f.nomeProprio) });
              }}>
                <option>Persona fisica</option><option>Società</option>
              </select>
            </label>
            <span />
            {f.tipo === 'Società' ? <>
              {testo('nome', 'Nominativo', 'Ragione sociale', true)}
              {testo('doc', 'P. IVA')}
            </> : <>
              {testo('cognome', 'Cognome', '', true)}
              {testo('nomeProprio', 'Nome')}
              {testo('doc', 'Codice fiscale')}
              <span />
            </>}
            <Recapiti label="Telefono" tipo="tel" valori={f.telefoni} onChange={telefoni => setF({ ...f, telefoni })} aggiungi="Aggiungi telefono" />
            <Recapiti label="Email" tipo="email" valori={f.emails} onChange={emails => setF({ ...f, emails })} aggiungi="Aggiungi email" />
            {testo('residenza', f.tipo === 'Società' ? 'Sede' : 'Residenza', 'Via, civico, comune')}
          </div>
          {conNote && testo('note', 'Note')}
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'flex-end' }}>
            <span className="small muted" style={{ marginRight: 'auto' }}>
              {schede > 1 ? `Le modifiche vengono scritte in tutte le ${schede} schede in cui compare${p.fonti.some(x => x.k === 'pratica') ? ' (nelle pratiche solo il nominativo)' : ''}.` : 'Le modifiche vengono scritte nella scheda di origine.'}
            </span>
            <button className="btn btn-secondary" onClick={() => setF(null)}>Annulla</button>
            <button className="btn btn-primary" onClick={salva}>Salva</button>
          </div>
        </section>
      )}

      {gruppi.map(g => (
        <section key={g} className="section">
          <div className="section-head"><h2 className="h2">{g}</h2></div>
          <div className="card">
            {link.filter(l => l.gruppo === g).map(l => (
              <div key={l.id} className="trow click" style={{ gridTemplateColumns: 'minmax(0,1fr)' }} onClick={l.apri}>
                <div className="stack">
                  <span className="ellipsis" style={{ fontWeight: 500 }}>{l.titolo}</span>
                  <span className="small muted ellipsis">{l.sotto}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <PostaPersona ctx={ctx} emails={p.emails} />
    </div>
  );
}
