// Rubrica: tutte le persone dell'archivio (anagrafiche, compravendite, pratiche) in un unico elenco,
// con la scheda di ciascuna e la modifica dei contatti propagata a tutte le schede collegate.
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowLeft, Handshake, Pencil, Plus, Printer, Search } from 'lucide-react';
import type { Ctx } from '../App';
import type { TipoSoggetto } from '../types';
import { fmtD } from '../logic';
import { etichettaImmobile, haInquilino, haProprietario } from '../locazioni';
import { MANCANZE, aggiornaPersona, chiavePersona, daRubrica, dividiNome, etichettaMancanza, mancanze, nominativo, rubrica, ruoliPersona } from '../rubrica';
import { nuovaParte } from '../compravendite';
import { DatiScheda } from './LocScheda';
import { Recapiti } from './Anagrafica';
import { PostaPersona } from './Posta';
import type { DatiPersona, Mancanza, Persona } from '../rubrica';
import { usePersistente } from '../ordinamento';
import { RUOLI, impostaCategorie, impostaRuolo, nuovaPersona, ruoliDi } from '../contatti';
import type { Ruolo } from '../contatti';

const semplifica = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const corrisponde = (q: string, ...campi: string[]) => {
  const parole = semplifica(q).split(/\s+/).filter(Boolean);
  const t = semplifica(campi.join(' '));
  return parole.every(p => t.includes(p));
};

type Filtro = 'tutti' | 'prop' | 'inq' | 'altro' | 'cv' | 'pratiche' | 'incompleti';
const FILTRI: [Filtro, string][] = [['tutti', 'Tutti'], ['prop', 'Proprietari'], ['inq', 'Inquilini'], ['altro', 'Altro'], ['cv', 'Compravendite'], ['pratiche', 'Pratiche'], ['incompleti', 'Da completare']];
/** Chiave della pagina di inserimento di una nuova persona. */
const NUOVA = '__nuova';

export function Rubrica({ ctx, sel, setSel }: { ctx: Ctx; sel: string | null; setSel: (k: string | null) => void }) {
  const persone = useMemo(() => rubrica(ctx.data), [ctx.data]);
  const [q, setQ] = useState('');
  const [filtroSalvato, setFiltro] = usePersistente<Filtro>('filtro-rubrica', 'tutti');
  // «Locazioni» delle versioni precedenti: ora ci sono Proprietari e Inquilini
  const filtro: Filtro = FILTRI.some(([k]) => k === filtroSalvato) ? filtroSalvato : 'tutti';
  /** Nella vista «Altro»: solo questa sottocategoria (null = tutte). */
  const [cat, setCat] = useState<string | null>(null);
  /** Nella vista «Da completare»: solo chi ha questo dato mancante (null = qualsiasi). */
  const [manca, setManca] = useState<Mancanza | null>(null);
  const mancanti = useMemo(() => new Map(persone.map(p => [p.chiave, mancanze(p)])), [persone]);
  const incompleti = persone.filter(p => mancanti.get(p.chiave)!.length);
  const persona = sel ? persone.find(p => p.chiave === sel) : undefined;
  if (sel === NUOVA)
    return <NuovaPersona ctx={ctx} indietro={() => setSel(null)} setSel={setSel} />;
  if (persona)
    return <SchedaPersona key={persona.chiave} ctx={ctx} p={persona} indietro={() => setSel(null)} setSel={setSel} />;

  const righe = persone.filter(p => {
    if (filtro === 'prop' && !p.fonti.some(f => f.k === 'proprietario'))
      return false;
    if (filtro === 'inq' && !p.fonti.some(f => f.k === 'inquilino'))
      return false;
    if (filtro === 'altro' && (!p.fonti.some(f => f.k === 'contatto') || (cat && !p.categorie.includes(cat))))
      return false;
    if (filtro === 'cv' && !p.fonti.some(f => f.k === 'cv' || f.k === 'visita'))
      return false;
    if (filtro === 'pratiche' && !p.fonti.some(f => f.k === 'pratica'))
      return false;
    if (filtro === 'incompleti' && (manca ? !mancanti.get(p.chiave)!.includes(manca) : !mancanti.get(p.chiave)!.length))
      return false;
    return !q || corrisponde(q, p.nome, p.doc, ...p.telefoni, ...p.emails, p.residenza, ...p.categorie);
  });
  const altri = persone.filter(p => p.fonti.some(f => f.k === 'contatto'));
  const categorie = [...new Set([...ctx.data.rubricaCfg.categorie, ...altri.flatMap(p => p.categorie)])];
  const griglia = { gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) minmax(0,1.2fr) minmax(0,1.3fr)' };
  return (
    <div className="view g24">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Rubrica</span>
          <h1 className="h1">Persone</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{persone.length} persone e società da locazioni, compravendite, pratiche e contatti</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn btn-primary pg-btn" onClick={() => setSel(NUOVA)}><Plus size={16} strokeWidth={1.5} />Nuovo contatto</button>
        <button className="btn btn-secondary pg-btn" onClick={() => ctx.stampaElenco({
          titolo: filtro === 'incompleti' ? 'Rubrica · schede da completare' : `Rubrica${filtro === 'tutti' ? '' : ` · ${cat || FILTRI.find(([k]) => k === filtro)![1]}`}`, intestazione: [`${righe.length} nominativi${q ? ` · ricerca "${q}"` : ''}`],
          cols: ['Nominativo', 'C.F. / P. IVA', 'Compare come', 'Telefoni', 'Email', 'Residenza / sede', ...(filtro === 'incompleti' ? ['Da completare'] : [])],
          righe: righe.map(p => [p.nome, p.doc, ruoliPersona(p).join(', '), p.telefoni.join(', '), p.emails.join(', '), p.residenza,
            ...(filtro === 'incompleti' ? [mancanti.get(p.chiave)!.map(m => etichettaMancanza(m, p.tipo === 'Società')).join(', ')] : [])]),
        })}><Printer size={16} strokeWidth={1.5} />Stampa</button>
        </div>
      </header>
      <div className="pg-tabs" style={{ marginTop: -8 }}>
        {FILTRI.map(([k, l]) => <button key={k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}>{l}{k === 'incompleti' && incompleti.length > 0 ? ` (${incompleti.length})` : ''}</button>)}
      </div>
      {filtro === 'altro' && (
        <div className="rb-mancanze">
          <button className={!cat ? 'on' : ''} onClick={() => setCat(null)}>Tutte ({altri.length})</button>
          {categorie.map(c => <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(cat === c ? null : c)}>{c} ({altri.filter(p => p.categorie.includes(c)).length})</button>)}
          <span className="note">Le sottocategorie si cambiano in Impostazioni › Rubrica.</span>
        </div>
      )}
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
        <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca nome, codice fiscale, telefono, email, categoria…" aria-label="Cerca nella rubrica" />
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
    else if (f.k === 'cv' || f.k === 'visita')
      cvIds.add(f.cvId);
    else if (f.k === 'pratica')
      pratiche.add(f.praticaId);
  }
  for (const c of L.contratti.filter(c => contratti.has(c.id))) {
    const m = L.immobili.find(x => x.id === c.immobileId);
    const ruolo = p.fonti.some(f => f.k === 'inquilino' && haInquilino(c, f.id)) ? 'Inquilino' : 'Locatore';
    out.push({ id: 'c' + c.id, gruppo: 'Contratti di locazione', titolo: `${c.rif} · ${etichettaImmobile(m)}`, sotto: `${ruolo} · ${c.stato === 'attivo' ? `in corso fino al ${fmtD(c.scadenza)}` : 'cessato'}`, apri: () => ctx.loc.apri('contratto', c.id) });
  }
  for (const c of data.cv.filter(c => cvIds.has(c.id))) {
    const ruoli: string[] = [...new Set(c.parti.filter(x => p.fonti.some(f => f.k === 'cv' && f.parteId === x.id)).map(x => x.ruolo === 'venditore' ? 'Venditore' : 'Acquirente'))];
    const visite = c.visite.filter(v => p.fonti.some(f => f.k === 'visita' && f.visitaId === v.id));
    if (visite.length)
      ruoli.push(visite.length === 1 ? `visita del ${fmtD(visite[0].data)}` : `${visite.length} visite`);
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
  const conNote = p.fonti.some(x => x.k === 'proprietario' || x.k === 'inquilino' || x.k === 'contatto');
  const ruoli = ruoliDi(p);
  /** Stesso codice fiscale in schede con nomi diversi: niente modifiche uniche finché non si corregge. */
  const conflitto = p.nomi.length > 1;
  /** Motivo per cui un ruolo non si è potuto togliere (resta visibile sotto le spunte). */
  const [avviso, setAvviso] = useState('');
  const cambiaRuolo = (r: Ruolo, on: boolean) => {
    setAvviso('');
    const label = RUOLI.find(([k]) => k === r)![1];
    // prima si controlla se il ruolo si può togliere, poi (se era l'unica scheda) si chiede conferma
    const x = impostaRuolo(ctx.data, p, datiDi(p), r, on);
    if (typeof x === 'string')
      return setAvviso(x);
    const ultimo = !on && p.fonti.every(f => f.k === (r === 'altro' ? 'contatto' : r));
    const esegui = () => {
      ctx.commit(x, on ? `Ruolo ${label} aggiunto` : `Ruolo ${label} tolto`);
      if (ultimo)
        indietro();
    };
    // togliendo l'unica scheda la persona sparisce dalla rubrica
    if (ultimo)
      return ctx.openModal({ kind: 'conferma', f: { titolo: `Togliere il ruolo ${label}?`, ok: 'Togli', testo: `${p.nome || 'La persona'} non ha altri ruoli né altre schede: verrà tolta dalla rubrica.` }, azione: esegui });
    esegui();
  };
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
  return (
    <div className="view g24">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="link" onClick={indietro} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><ArrowLeft size={15} strokeWidth={1.5} />Rubrica</button>
        {p.nome.trim() && (
          <button className="btn btn-secondary sm pg-btn" title="Nuova compravendita con questa persona come venditore"
            onClick={() => ctx.cv.nuova({ parti: [nuovaParte('venditore', daRubrica(p, nuovaParte('venditore')))] })}>
            <Handshake size={15} strokeWidth={1.5} />Nuova vendita
          </button>
        )}
      </div>
      <div className="stack" style={{ gap: 0 }}>
        <span className="eyebrow">{ruoliPersona(p).join(' · ')}</span>
        <h1 className="h1" style={{ margin: '8px 0 2px' }}>{p.nome || 'Senza nome'}</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{p.tipo} · {schede === 1 ? 'compare in 1 scheda' : `compare in ${schede} schede`}</span>
        {!f && mancanze(p).length > 0 && (
          <div className="rb-ruoli" style={{ marginTop: 10, alignItems: 'center' }}>
            {mancanze(p).map(m => <span key={m} className="rb-ruolo rb-manca">{etichettaMancanza(m, societa)}</span>)}
            {!conflitto && <button className="link small" style={{ marginLeft: 4 }} onClick={() => setF(datiDi(p))}>Completa</button>}
          </div>
        )}
      </div>

      {conflitto && (
        <div className="card" role="alert" style={{ padding: '14px 20px', borderColor: 'var(--danger)', background: 'var(--danger-bg)', color: 'var(--danger)', fontSize: 14 }}>
          {p.tipo === 'Società' ? 'La stessa P. IVA' : 'Lo stesso codice fiscale'} <span className="mono">{p.doc}</span> compare in schede con nomi diversi: <strong>{p.nomi.join(', ')}</strong>.
          {' '}Per la Rubrica sono una sola persona, quindi le spunte e la modifica qui sono bloccate. Probabilmente il codice è stato copiato per errore: correggilo nella scheda sbagliata (Locazioni › Anagrafiche, oppure nella compravendita), poi torna qui.
        </div>
      )}

      {!f ? (
        <section className="card" style={{ padding: '20px 24px', display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="parte-ruolo">{societa ? 'Dati della società' : 'Dati anagrafici'}</span>
            <button className="btn btn-secondary sm pg-btn" disabled={conflitto} title={conflitto ? 'Correggere prima il codice fiscale nella scheda sbagliata' : undefined} onClick={() => setF(datiDi(p))}><Pencil size={15} strokeWidth={1.5} />Modifica</button>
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
          <CampiPersona f={f} setF={setF} conNote={conNote} />
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'flex-end' }}>
            <span className="small muted" style={{ marginRight: 'auto' }}>
              {schede > 1 ? `Le modifiche vengono scritte in tutte le ${schede} schede in cui compare${p.fonti.some(x => x.k === 'pratica') ? ' (nelle pratiche solo il nominativo)' : p.fonti.some(x => x.k === 'visita') ? ' (nelle visite solo nominativo e telefono)' : ''}.` : 'Le modifiche vengono scritte nella scheda di origine.'}
            </span>
            <button className="btn btn-secondary" onClick={() => setF(null)}>Annulla</button>
            <button className="btn btn-primary" onClick={salva}>Salva</button>
          </div>
        </section>
      )}

      <section className="card" style={{ padding: '20px 24px', display: 'grid', gap: 14 }}>
        <span className="parte-ruolo">Ruoli</span>
        <EditorRuoli disabilitato={conflitto} ruoli={ruoli} categorie={p.categorie} tutte={ctx.data.rubricaCfg.categorie} onRuolo={cambiaRuolo}
          onCategorie={cs => ctx.commit(impostaCategorie(ctx.data, p, cs), 'Sottocategorie aggiornate')} />
        {avviso && <span className="err" role="alert">{avviso}</span>}
      </section>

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

/** Campi anagrafici della persona (modifica e nuovo contatto). */
function CampiPersona({ f, setF, conNote }: { f: DatiPersona; setF: (f: DatiPersona) => void; conNote: boolean }) {
  const testo = (k: 'nome' | 'cognome' | 'nomeProprio' | 'doc' | 'residenza' | 'note', label: string, ph = '', auto = false) => (
    <label className="field">{label}<input className="input" value={f[k]} placeholder={ph} autoFocus={auto} onChange={e => setF({ ...f, [k]: e.target.value })} /></label>
  );
  return (
    <>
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
    </>
  );
}

/** Spunte Proprietario / Inquilino / Altro e, per «Altro», le sottocategorie. */
function EditorRuoli({ ruoli, categorie, tutte, onRuolo, onCategorie, disabilitato }: {
  disabilitato?: boolean;
  ruoli: Set<Ruolo>;
  categorie: string[];
  /** Sottocategorie delle impostazioni. */
  tutte: string[];
  onRuolo: (r: Ruolo, attivo: boolean) => void;
  onCategorie: (c: string[]) => void;
}) {
  const elenco = [...new Set([...tutte, ...categorie])];
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        {RUOLI.map(([r, label]) => (
          <label key={r} className="check-row" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, cursor: 'pointer' }}>
            <input type="checkbox" disabled={disabilitato} checked={ruoli.has(r)} onChange={e => onRuolo(r, e.target.checked)} />{label}
          </label>
        ))}
      </div>
      {ruoli.has('altro') && (
        <div className="rb-mancanze" style={{ marginTop: 0 }}>
          {elenco.map(c => {
            const on = categorie.includes(c);
            return <button key={c} type="button" disabled={disabilitato} className={on ? 'on' : ''} aria-pressed={on} onClick={() => onCategorie(on ? categorie.filter(x => x !== c) : [...categorie, c])}>{c}</button>;
          })}
          <span className="note">{elenco.length ? 'Sottocategorie (una o più), usate nei filtri della Rubrica e nella ricerca. Si cambiano in Impostazioni › Rubrica.' : 'Nessuna sottocategoria: si aggiungono in Impostazioni › Rubrica.'}</span>
        </div>
      )}
      <span className="note">Proprietario e Inquilino creano o tolgono la scheda nelle anagrafiche delle locazioni, con gli stessi dati. Il ruolo non si toglie finché la scheda è usata in un immobile o in un contratto.</span>
    </div>
  );
}

const VUOTA: DatiPersona = { tipo: 'Persona fisica', nome: '', cognome: '', nomeProprio: '', doc: '', telefoni: [''], emails: [''], residenza: '', note: '' };

/** Nuovo contatto inserito dalla rubrica, con i suoi ruoli. */
function NuovaPersona({ ctx, indietro, setSel }: { ctx: Ctx; indietro: () => void; setSel: (k: string | null) => void }) {
  const [f, setF] = useState<DatiPersona>(VUOTA);
  const [ruoli, setRuoli] = useState<Set<Ruolo>>(new Set(['altro']));
  const [categorie, setCategorie] = useState<string[]>([]);
  const salva = () => {
    const nome = nominativo(f);
    if (!nome)
      return ctx.toast(f.tipo === 'Società' ? 'Indicare il nominativo.' : 'Indicare cognome e nome.');
    if (!ruoli.size)
      return ctx.toast('Scegliere almeno un ruolo.');
    ctx.commit(nuovaPersona(ctx.data, { ...f, nome }, ruoli, ruoli.has('altro') ? categorie : []), 'Contatto aggiunto alla rubrica');
    setSel(chiavePersona({ nome, doc: f.doc }));
  };
  return (
    <div className="view g24">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button className="link" onClick={indietro} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><ArrowLeft size={15} strokeWidth={1.5} />Rubrica</button>
      </div>
      <div className="stack" style={{ gap: 0 }}>
        <span className="eyebrow">Rubrica</span>
        <h1 className="h1" style={{ margin: '8px 0 2px' }}>Nuovo contatto</h1>
      </div>
      <section className="card" style={{ padding: '20px 24px', display: 'grid', gap: 14 }}>
        <span className="parte-ruolo">Dati anagrafici</span>
        <CampiPersona f={f} setF={setF} conNote />
      </section>
      <section className="card" style={{ padding: '20px 24px', display: 'grid', gap: 14 }}>
        <span className="parte-ruolo">Ruoli</span>
        <EditorRuoli ruoli={ruoli} categorie={categorie} tutte={ctx.data.rubricaCfg.categorie}
          onRuolo={(r, on) => {
            const n = new Set(ruoli);
            if (on)
              n.add(r);
            else
              n.delete(r);
            setRuoli(n);
          }}
          onCategorie={setCategorie} />
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={indietro}>Annulla</button>
          <button className="btn btn-primary" onClick={salva}>Salva</button>
        </div>
      </section>
    </div>
  );
}
