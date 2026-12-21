// Locazioni · archivio: elenchi di contratti, immobili e anagrafiche (proprietari e inquilini).
import { inLocazione, inVendita, perVendita } from '../cvImmobili';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { FileUp, FolderOpen, Plus, Printer, Search } from 'lucide-react';
import type { Ctx } from '../App';
import type { Soggetto } from '../types';
import { fmtD, fmtE } from '../logic';
import { contesto, elencoNomi, haInquilino, haProprietario, indirizzoConNome, indirizzoImmobile, inquiliniDi, proprietariDi, statoContratto } from '../locazioni';
import { ThOrdina, confronta, usePersistente } from '../ordinamento';
import { mancanzeContratto, mancanzeImmobile } from '../completezza';
import type { Ordine } from '../ordinamento';

/** Testo senza accenti e minuscolo, per la ricerca. */
const semplifica = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Vero se tutte le parole cercate compaiono nei campi indicati. */
export const corrisponde = (q: string, ...campi: (string | null | undefined)[]) => {
  const parole = semplifica(q).split(/\s+/).filter(Boolean);
  const testo = semplifica(campi.filter(Boolean).join(' '));
  return parole.every(p => testo.includes(p));
};

export function Intestazione({ eyebrow, titolo, sotto, azione }: { eyebrow: string; titolo: string; sotto: string; azione: ReactNode }) {
  return (
    <header className="page-head">
      <div className="page-title">
        <span className="eyebrow">{eyebrow}</span>
        <h1 className="h1">{titolo}</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{sotto}</span>
      </div>
      {azione}
    </header>
  );
}

/** Pulsante del filtro «Da completare» con il numero di schede incomplete. */
export function FiltroDaCompletare({ attivo, n, onClick }: { attivo: boolean; n: number; onClick: () => void }) {
  return <button className={`btn btn-secondary sm da-completare${attivo ? ' on' : ''}`} onClick={onClick} title="Mostra solo le schede con dati mancanti">Da completare ({n})</button>;
}
/** Etichette dei dati mancanti, su una riga intera della tabella. */
export function RigaMancanze({ xs }: { xs: string[] }) {
  return <div className="rb-ruoli" style={{ gridColumn: '1 / -1', marginTop: 4 }}>{xs.map(x => <span key={x} className="rb-ruolo rb-manca">{x}</span>)}</div>;
}

/** Nome personalizzato dell'immobile, accanto all'indirizzo. */
export function NomeImmobile({ nome }: { nome: string }) {
  return <span className="imm-nome" title="Nome dell'immobile">{nome}</span>;
}

export function CampoCerca({ q, setQ, ph }: { q: string; setQ: (q: string) => void; ph: string }) {
  return (
    <div className="search">
      <Search size={16} strokeWidth={1.5} />
      <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder={ph} />
    </div>
  );
}

// ---------- Contratti ----------

interface FiltriContratti { tipo: string; comune: string; stato: '' | 'attivo' | 'cessato'; incompleti: boolean }

export function LocContratti({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const loc = data.loc;
  const [filtri, setFiltri] = usePersistente<FiltriContratti>('filtri-contratti', { tipo: '', comune: '', stato: 'attivo', incompleti: false });
  const [q, setQ] = useState('');
  const [ordine, setOrdine] = usePersistente<Ordine>('ordine-contratti', { chiave: 'scad', desc: false });
  const righe = loc.contratti
    .map(c => ({ c, ...contesto(loc, c), st: statoContratto(c, today), manca: mancanzeContratto(c, loc) }))
    .filter(x => !filtri.incompleti || x.manca.length)
    .filter(x => (!filtri.stato || x.c.stato === filtri.stato) && (!filtri.tipo || x.c.tipo === filtri.tipo) && (!filtri.comune || x.imm?.comune === filtri.comune))
    .filter(x => !q || corrisponde(q, x.propNomi, x.inqNomi, x.imm?.nome, x.imm?.indirizzo, x.imm?.civico, x.imm?.comune, x.c.codiceReg, x.c.rif, x.c.tipo));
  type Riga = (typeof righe)[number];
  const valore = (x: Riga): string | number => ({
    prop: x.prop ? x.propNomi : '',
    inq: x.inq ? x.inqNomi : '',
    imm: `${x.imm?.comune} ${x.imm?.indirizzo}`,
    reg: x.c.codiceReg,
    tipo: x.c.tipo,
    canone: x.c.canone,
    scad: x.c.scadenza,
    stato: x.st.label,
  } as Record<string, string | number>)[ordine.chiave];
  righe.sort((x, y) => (ordine.desc ? -1 : 1) * confronta(valore(x), valore(y)) || confronta(x.c.scadenza, y.c.scadenza));
  const tipi = [...new Set(loc.contratti.map(c => c.tipo).filter(Boolean))].sort();
  const comuni = [...new Set(loc.immobili.map(m => m.comune).filter(Boolean))].sort();
  const griglia = { gridTemplateColumns: 'minmax(0,1.1fr) minmax(0,1fr) minmax(0,1.3fr) 130px minmax(0,0.9fr) 100px 100px 150px' };
  const th = (k: string, label: string, destra = false) => <span><ThOrdina k={k} label={label} ordine={ordine} setOrdine={setOrdine} destra={destra} /></span>;
  const stampa = () => ctx.stampaElenco({
    titolo: filtri.incompleti ? 'Contratti di locazione da completare' : 'Contratti di locazione', intestazione: [`${righe.length} contratti${filtri.stato ? ` ${filtri.stato === 'attivo' ? 'attivi' : 'cessati'}` : ''}${filtri.tipo ? ` · ${filtri.tipo}` : ''}${filtri.comune ? ` · ${filtri.comune}` : ''}${q ? ` · ricerca "${q}"` : ''}`],
    cols: ['Proprietario', 'Inquilino', 'Immobile', 'Cod. reg.', 'Tipologia', 'Canone', 'Scadenza', 'Stato', ...(filtri.incompleti ? ['Da completare'] : [])], numeriche: [5],
    righe: righe.map(x => [x.propNomi, x.inqNomi, `${indirizzoConNome(x.imm)}${x.imm?.comune ? `, ${x.imm.comune}` : ''}`, x.c.codiceReg, x.c.tipo, fmtE(x.c.canone), fmtD(x.c.scadenza), x.st.label, ...(filtri.incompleti ? [x.manca.join(', ')] : [])]),
  });

  return (
    <div className="view g24">
      <Intestazione eyebrow="Locazioni · archivio" titolo="Contratti" sotto={`${righe.length} di ${loc.contratti.length} contratti`} azione={
        <div style={{ display: 'flex', gap: 8 }}>
<button className="btn btn-secondary pg-btn" onClick={stampa}><Printer size={16} strokeWidth={1.5} />Stampa</button>
          <button className="btn btn-secondary pg-btn" onClick={() => ctx.loc.importa()}><FileUp size={16} strokeWidth={1.5} />Importa da PDF</button>
          <button className="btn btn-secondary pg-btn" onClick={() => ctx.loc.importaCartella()}><FolderOpen size={16} strokeWidth={1.5} />Importa cartella</button>
          <button className="btn btn-primary" onClick={() => ctx.loc.nuovo('contratto')}><Plus size={16} strokeWidth={1.5} />Nuovo contratto</button>
        </div>
      } />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <CampoCerca q={q} setQ={setQ} ph="Cerca proprietario, inquilino, via, cod. registrazione, Rif." />
        <select className="select sm" value={filtri.tipo} onChange={e => setFiltri({ ...filtri, tipo: e.target.value })}>
          <option value="">Tutte le tipologie</option>
          {tipi.map(t => <option key={t}>{t}</option>)}
        </select>
        <select className="select sm" value={filtri.comune} onChange={e => setFiltri({ ...filtri, comune: e.target.value })}>
          <option value="">Tutti i comuni</option>
          {comuni.map(c => <option key={c}>{c}</option>)}
        </select>
        <div className="seg">
          {([['attivo', 'Attivi'], ['cessato', 'Cessati'], ['', 'Tutti']] as [FiltriContratti['stato'], string][]).map(([k, label]) => (
            <button key={k} className={filtri.stato === k ? 'on' : ''} onClick={() => setFiltri({ ...filtri, stato: k })}>{label}</button>
          ))}
        </div>
        <FiltroDaCompletare attivo={filtri.incompleti} n={loc.contratti.filter(c => mancanzeContratto(c, loc).length).length} onClick={() => setFiltri({ ...filtri, incompleti: !filtri.incompleti })} />
      </div>
      <div className="card scroll-x">
        <div style={{ minWidth: 1100 }}>
          <div className="thead" style={griglia}>
            {th('prop', 'Proprietario')}
            {th('inq', 'Inquilino')}
            {th('imm', 'Immobile')}
            {th('reg', 'Cod. reg.')}
            {th('tipo', 'Tipologia')}
            {th('canone', 'Canone', true)}
            {th('scad', 'Scadenza', true)}
            {th('stato', 'Stato')}
          </div>
          {righe.map(({ c, imm, propNomi, inqNomi, st, manca }) => (
            <div key={c.id} className="trow click" style={griglia} onClick={() => ctx.loc.apri('contratto', c.id)}>
              <span className="ellipsis" style={{ fontWeight: 500 }} title={propNomi}>{propNomi}</span>
              <span className="ellipsis" title={inqNomi}>{inqNomi}</span>
              <div className="stack">
                <span className="ellipsis">{indirizzoImmobile(imm)}{imm?.nome && <NomeImmobile nome={imm.nome} />}</span>
                <span className="small muted">{imm?.comune}{imm?.sub ? ` · Sub ${imm.sub}` : ''}</span>
              </div>
              <span className="mono" style={{ fontSize: 11.5 }}>{c.codiceReg || '—'}</span>
              <span className="ellipsis small">{c.tipo}</span>
              <span className="r">{fmtE(c.canone)}</span>
              <span className="r" style={{ fontSize: 13 }}>{fmtD(c.scadenza)}</span>
              <span><span className="pill" style={{ color: st.color, background: st.bg }}>{st.label}</span></span>
              {filtri.incompleti && <RigaMancanze xs={manca} />}
            </div>
          ))}
          {!righe.length && (
            <div className="empty">
              {loc.contratti.length
                ? 'Nessun contratto corrisponde ai filtri.'
                : <>Nessun contratto in archivio. <button className="link" onClick={() => ctx.loc.esempi()}>Carica dati di esempio</button></>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Immobili ----------

interface FiltriImmobili { tipo: string; comune: string; loc: '' | 'locato' | 'sfitto' | 'vendita'; incompleti: boolean }

/** Elenco degli immobili: tutto l'archivio (sezione Immobili) o solo quelli per la locazione. */
export function LocImmobili({ ctx, ambito = 'locazione' }: { ctx: Ctx; ambito?: 'tutti' | 'locazione' }) {
  const loc = { ...ctx.data.loc, immobili: ambito === 'tutti' ? ctx.data.loc.immobili : ctx.data.loc.immobili.filter(inLocazione) };
  const [filtri, setFiltri] = usePersistente<FiltriImmobili>(ambito === 'tutti' ? 'filtri-archivio-immobili' : 'filtri-immobili', { tipo: '', comune: '', loc: '', incompleti: false });
  const [q, setQ] = useState('');
  const [ordine, setOrdine] = usePersistente<Ordine>('ordine-immobili', { chiave: 'imm', desc: false });
  const righe = loc.immobili
    .map(m => {
      const att = loc.contratti.find(c => c.immobileId === m.id && c.stato === 'attivo');
      return { m, att, loca: inLocazione(m), vend: inVendita(ctx.data, m.id), prop: elencoNomi(proprietariDi(loc, m).map(x => x.s), ''), inq: att ? elencoNomi(inquiliniDi(loc, att), '') : '', manca: mancanzeImmobile(m) };
    })
    .filter(x => !filtri.incompleti || x.manca.length)
    .filter(x => (!filtri.tipo || x.m.tipologia === filtri.tipo) && (!filtri.comune || x.m.comune === filtri.comune) && (!filtri.loc || (filtri.loc === 'vendita' ? x.vend : x.loca && (filtri.loc === 'locato') === !!x.att)))
    .filter(x => !q || corrisponde(q, x.m.nome, x.m.indirizzo, x.m.civico, x.m.comune, x.prop, x.inq, x.m.tipologia, `fg ${x.m.foglio} part ${x.m.particella} sub ${x.m.sub}`, ...x.m.pertinenze.map(p => `${p.descrizione} sub ${p.sub}`), ...x.m.utenze.map(u => u.codice)));
  type Riga = (typeof righe)[number];
  const valore = (x: Riga): string | number => ({
    imm: `${x.m.comune} ${x.m.indirizzo} ${x.m.civico}`,
    tipo: x.m.tipologia,
    mq: x.m.mq ?? 0,
    prop: x.prop,
    loc: +!x.att,
    canone: x.att?.canone ?? 0,
  } as Record<string, string | number>)[ordine.chiave];
  righe.sort((x, y) => (ordine.desc ? -1 : 1) * confronta(valore(x), valore(y)));
  const tipologie = [...new Set(loc.immobili.map(m => m.tipologia).filter(Boolean))].sort();
  const comuni = [...new Set(loc.immobili.map(m => m.comune).filter(Boolean))].sort();
  const griglia = { gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,0.8fr) 80px minmax(0,1fr) minmax(0,1fr) 100px' };
  const th = (k: string, label: string, destra = false) => <span><ThOrdina k={k} label={label} ordine={ordine} setOrdine={setOrdine} destra={destra} /></span>;
  const sfitti = loc.immobili.filter(m => inLocazione(m) && !loc.contratti.some(c => c.immobileId === m.id && c.stato === 'attivo')).length;

  return (
    <div className="view g24">
      <Intestazione eyebrow={ambito === 'tutti' ? 'Archivio · locazione e vendita' : 'Locazioni · immobili'} titolo="Immobili" sotto={`${righe.length} di ${loc.immobili.length} immobili · ${sfitti} sfitti`} azione={
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary pg-btn" onClick={() => ctx.stampaElenco({
            titolo: filtri.incompleti ? 'Immobili da completare' : 'Immobili', intestazione: [`${righe.length} immobili${filtri.tipo ? ` · ${filtri.tipo}` : ''}${filtri.comune ? ` · ${filtri.comune}` : ''}${filtri.loc ? ` · ${filtri.loc === 'locato' ? 'locati' : filtri.loc === 'vendita' ? 'in vendita' : 'sfitti'}` : ''}${q ? ` · ricerca "${q}"` : ''}`],
            cols: ['Immobile', 'Tipologia', 'm²', 'Dati catastali', 'Proprietari', 'Inquilino', 'Canone', ...(filtri.incompleti ? ['Da completare'] : [])], numeriche: [2, 6],
            righe: righe.map(x => [`${indirizzoConNome(x.m)}${x.m.comune ? `, ${x.m.comune}` : ''}`, x.m.tipologia, x.m.mq == null ? '' : String(x.m.mq), [x.m.foglio && `Fg ${x.m.foglio}`, x.m.particella && `Part. ${x.m.particella}`, x.m.sub && `Sub ${x.m.sub}`, x.m.categoria, ...x.m.pertinenze.map(p => `+ ${p.descrizione || 'pertinenza'}${p.sub ? ` sub ${p.sub}` : ''}`)].filter(Boolean).join(' · '), x.prop, (x.loca ? x.inq || 'sfitto' : '') + (x.vend ? `${x.loca ? ' · ' : ''}in vendita` : ''), x.att ? fmtE(x.att.canone) : '', ...(filtri.incompleti ? [x.manca.join(', ')] : [])]),
          })}><Printer size={16} strokeWidth={1.5} />Stampa</button>
          <button className="btn btn-primary" onClick={() => ctx.loc.nuovo('immobile', { destinazione: { locazione: true, vendita: false } })}><Plus size={16} strokeWidth={1.5} />Nuovo immobile</button>
        </div>
      } />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <CampoCerca q={q} setQ={setQ} ph="Cerca via, comune, proprietario, inquilino…" />
        <select className="select sm" value={filtri.tipo} onChange={e => setFiltri({ ...filtri, tipo: e.target.value })}>
          <option value="">Tutte le tipologie</option>
          {tipologie.map(t => <option key={t}>{t}</option>)}
        </select>
        <select className="select sm" value={filtri.comune} onChange={e => setFiltri({ ...filtri, comune: e.target.value })}>
          <option value="">Tutti i comuni</option>
          {comuni.map(c => <option key={c}>{c}</option>)}
        </select>
        <div className="seg">
          {([['', 'Tutti'], ['locato', 'Locati'], ['sfitto', 'Sfitti'], ['vendita', 'In vendita']] as [FiltriImmobili['loc'], string][]).map(([k, label]) => (
            <button key={k} className={filtri.loc === k ? 'on' : ''} onClick={() => setFiltri({ ...filtri, loc: k })}>{label}</button>
          ))}
        </div>
        <FiltroDaCompletare attivo={filtri.incompleti} n={loc.immobili.filter(m => mancanzeImmobile(m).length).length} onClick={() => setFiltri({ ...filtri, incompleti: !filtri.incompleti })} />
      </div>
      <div className="card scroll-x">
        <div style={{ minWidth: 900 }}>
          <div className="thead" style={griglia}>
            {th('imm', 'Immobile')}
            {th('tipo', 'Tipologia')}
            {th('mq', 'Mq', true)}
            {th('prop', 'Proprietario')}
            {th('loc', ambito === 'tutti' ? 'Uso' : 'Locazione')}
            {th('canone', 'Canone', true)}
          </div>
          {righe.map(({ m, att, loca, vend, prop, inq, manca }) => (
            <div key={m.id} className="trow click" style={griglia} onClick={() => ctx.loc.apri('immobile', m.id)}>
              <div className="stack">
                <span className="ellipsis" style={{ fontWeight: 500 }}>{indirizzoImmobile(m)}{m.nome && <NomeImmobile nome={m.nome} />}</span>
                <span className="small muted ellipsis">
                  {[m.comune, m.piano, m.foglio && `Fg ${m.foglio} · Part. ${m.particella}${m.sub ? ` · Sub ${m.sub}` : ''}`, m.pertinenze.length && `+ ${m.pertinenze.map(p => (p.descrizione || 'pertinenza').toLowerCase()).join(', ')}`].filter(Boolean).join(' · ')}
                </span>
              </div>
              <span className="small">{m.tipologia}</span>
              <span className="r small">{m.mq ?? '—'}</span>
              <span className="ellipsis" title={prop}>{prop || '—'}</span>
              <span>
                {att ? (
                  <span className="stack">
                    <span className="pill" style={{ color: 'var(--success)', background: 'var(--success-bg)', alignSelf: 'flex-start' }}>Locato</span>
                    <span className="small muted ellipsis">{inq}</span>
                  </span>
                ) : loca ? (
                  <span className="pill" style={{ color: 'var(--warning)', background: 'var(--warning-bg)' }}>Sfitto</span>
                ) : null}
                {vend && <span className="pill" style={{ color: 'var(--info)', background: 'var(--info-bg)', marginLeft: att || !loca ? 0 : 6, marginTop: att ? 4 : 0, display: 'inline-block' }}>In vendita</span>}
                {!loca && !vend && perVendita(m) && <span className="small muted">Vendita</span>}
              </span>
              <span className="r">{att ? fmtE(att.canone) : '—'}</span>
              {filtri.incompleti && <RigaMancanze xs={manca} />}
            </div>
          ))}
          {!righe.length && <div className="empty">{loc.immobili.length ? 'Nessun immobile corrisponde ai filtri.' : ambito === 'tutti' ? 'Nessun immobile in archivio.' : 'Nessun immobile per la locazione: quelli solo in vendita sono nella sezione Immobili e in Compravendite.'}</div>}
        </div>
      </div>
    </div>
  );
}

// ---------- Anagrafiche ----------

type TabAnagrafiche = 'proprietario' | 'inquilino';

export function LocAnagrafiche({ ctx }: { ctx: Ctx }) {
  const loc = ctx.data.loc;
  const [filtri, setFiltri] = usePersistente<{ tab: TabAnagrafiche }>('filtri-anagrafiche', { tab: 'proprietario' });
  const [q, setQ] = useState('');
  const [ordine, setOrdine] = usePersistente<Ordine>('ordine-anagrafiche', { chiave: 'nome', desc: false });
  const proprietari = filtri.tab === 'proprietario';
  const soggetti = proprietari ? loc.proprietari : loc.inquilini;
  /** Immobili e contratti collegati al soggetto. */
  const conteggi = (s: Soggetto): { imm: number; att: number; tot?: number } => {
    if (proprietari) {
      return {
        imm: loc.immobili.filter(m => haProprietario(m, s.id)).length,
        att: loc.contratti.filter(c => c.stato === 'attivo' && loc.immobili.some(m => m.id === c.immobileId && haProprietario(m, s.id))).length,
      };
    }
    return {
      imm: 0,
      att: loc.contratti.filter(c => haInquilino(c, s.id) && c.stato === 'attivo').length,
      tot: loc.contratti.filter(c => haInquilino(c, s.id)).length,
    };
  };
  const righe = soggetti.map(s => ({ s, n: conteggi(s) })).filter(x => !q || corrisponde(q, x.s.nome, x.s.doc, x.s.tel, x.s.email, x.s.residenza));
  type Riga = (typeof righe)[number];
  const valore = (x: Riga): string | number => {
    if (ordine.chiave === 'nome') return x.s.nome;
    if (ordine.chiave === 'tipo') return x.s.tipo;
    if (proprietari) return x.n.imm;
    return x.n.att;
  };
  righe.sort((x, y) => (ordine.desc ? -1 : 1) * confronta(valore(x), valore(y)) || confronta(x.s.nome, y.s.nome));
  const griglia = { gridTemplateColumns: 'minmax(0,1.3fr) 130px 120px minmax(0,1.3fr) minmax(0,1.3fr)' };

  return (
    <div className="view g24">
      <Intestazione eyebrow="Locazioni · anagrafiche" titolo={proprietari ? 'Proprietari' : 'Inquilini'} sotto={`${loc.proprietari.length} proprietari · ${loc.inquilini.length} inquilini`} azione={
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary pg-btn" onClick={() => ctx.stampaElenco({
            titolo: proprietari ? 'Proprietari' : 'Inquilini', intestazione: [`${righe.length} anagrafiche${q ? ` · ricerca "${q}"` : ''}`],
            cols: ['Nominativo', 'Tipo', 'C.F. / P. IVA', 'Telefono', 'Email', 'Residenza / sede'],
            righe: righe.map(x => [x.s.nome, x.s.tipo, x.s.doc, x.s.tel, x.s.email, x.s.residenza]),
          })}><Printer size={16} strokeWidth={1.5} />Stampa</button>
          <button className="btn btn-primary" onClick={() => ctx.loc.nuovo(filtri.tab)}><Plus size={16} strokeWidth={1.5} />{proprietari ? 'Nuovo proprietario' : 'Nuovo inquilino'}</button>
        </div>
      } />
      <div className="pg-tabs" style={{ marginTop: -8 }}>
        <button className={proprietari ? 'on' : ''} onClick={() => setFiltri({ ...filtri, tab: 'proprietario' })}>Proprietari ({loc.proprietari.length})</button>
        <button className={proprietari ? '' : 'on'} onClick={() => setFiltri({ ...filtri, tab: 'inquilino' })}>Inquilini ({loc.inquilini.length})</button>
      </div>
      <CampoCerca q={q} setQ={setQ} ph="Cerca nominativo, codice fiscale, telefono, email…" />
      <div className="card scroll-x">
        <div style={{ minWidth: 860 }}>
          <div className="thead" style={griglia}>
            <span><ThOrdina k="nome" label="Nominativo" ordine={ordine} setOrdine={setOrdine} /></span>
            <span><ThOrdina k="tipo" label="Tipo" ordine={ordine} setOrdine={setOrdine} /></span>
            <span><ThOrdina k="n" label={proprietari ? 'Immobili' : 'Contratti'} ordine={ordine} setOrdine={setOrdine} descPrima /></span>
            <span>Contatti</span>
            <span>{proprietari ? 'Residenza / sede' : 'Residenza'}</span>
          </div>
          {righe.map(({ s, n }) => (
            <div key={s.id} className="trow click" style={griglia} onClick={() => ctx.loc.apri(filtri.tab, s.id)}>
              <div className="stack">
                <span className="ellipsis" style={{ fontWeight: 500 }}>{s.nome || 'Senza nome'}</span>
                <span className="mono ellipsis" style={{ fontSize: 11 }}>{s.doc || '—'}</span>
              </div>
              <span className="small">{s.tipo}</span>
              <span className="small">{proprietari ? `${n.imm} · ${n.att} locati` : `${n.att} attivi${n.tot !== undefined && n.tot > n.att ? ` · ${n.tot} tot.` : ''}`}</span>
              <div className="stack">
                <span className="small ellipsis">{s.tel || '—'}</span>
                <span className="small muted ellipsis">{s.email}</span>
              </div>
              <span className="small ellipsis">{s.residenza || '—'}</span>
            </div>
          ))}
          {!righe.length && <div className="empty">{soggetti.length ? 'Nessun risultato.' : `Nessun ${proprietari ? 'proprietario' : 'inquilino'} in archivio.`}</div>}
        </div>
      </div>
    </div>
  );
}
