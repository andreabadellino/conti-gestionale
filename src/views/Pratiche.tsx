// Pagamenti › Pratiche: archivio delle pratiche dell'anno con ricerca, filtri e ordinamento.
import { Plus, Search } from 'lucide-react';
import type { Ctx } from '../App';
import { TIPI, fmtD, fmtE, pill, praticheAnno, statoParte, statoVoce } from '../logic';
import { ThOrdina, confronta, usePersistente } from '../ordinamento';
import type { Ordine } from '../ordinamento';
import type { Pratica, TipoPratica } from '../types';
import { SceltaAnno } from './Dashboard';

export type FiltroStato = 'Tutti' | 'dafatturare' | 'fatturata' | 'incassata';
/** Filtro per tipo di pratica: 'Tutte' oppure un tipo. */
export type FiltroTipo = 'Tutte' | TipoPratica | (string & {});
type ColonnaPratiche = 'rif' | 'immobile' | 'parti' | 'agente' | 'prov' | 'res';

export function Pratiche({ ctx, q, setQ, fTipo, setFTipo, fStato, setFStato }: {
  ctx: Ctx;
  q: string;
  setQ: (q: string) => void;
  fTipo: string;
  setFTipo: (t: string) => void;
  fStato: FiltroStato;
  setFStato: (s: FiltroStato) => void;
}) {
  const { data, today } = ctx;
  const { nascondiConcluse, mostraAgente, usaFatture } = data.preferenze;
  const griglia = { gridTemplateColumns: `90px minmax(0,1.6fr) minmax(0,1.6fr) ${mostraAgente ? '90px' : '0px'} 110px 120px` };
  const cerca = q.trim().toLowerCase();
  const [ordine, setOrdine] = usePersistente<Ordine<ColonnaPratiche>>('ordine-pratiche', { chiave: 'rif', desc: true });
  /** Importo ancora da fatturare (o da incassare). */
  const residuo = (p: Pratica) => p.parti.reduce((t, pt) => t + pt.rate.filter(r => (usaFatture ? !r.fattura : !r.incasso)).reduce((s, r) => s + r.importo, 0), 0);
  const valore = (p: Pratica): string | number => {
    switch (ordine.chiave) {
      case 'immobile': return p.immobile;
      case 'parti': return p.parti.map(pt => pt.nome).join(' ');
      case 'agente': return p.agente;
      case 'prov': return p.parti.reduce((t, pt) => t + pt.prov, 0);
      case 'res': return residuo(p);
      default: return p.rif;
    }
  };
  const dellAnno = praticheAnno(data.pratiche, ctx.anno);
  const elenco = dellAnno.filter(p => {
    const stati = p.parti.map(pt => statoParte(pt, today, usaFatture));
    return !(
      (nascondiConcluse && stati.every(s => s === 'incassata'))
      || (fTipo !== 'Tutte' && p.tipo !== fTipo)
      || (fStato === 'dafatturare' && !stati.some(s => s === 'dafatturare' || s === 'ritardo'))
      || (fStato === 'fatturata' && usaFatture && !p.parti.some(pt => pt.rate.some(r => statoVoce(r, today) === 'fatturata')))
      || (fStato === 'incassata' && !stati.every(s => s === 'incassata'))
      || (cerca && ![p.rif, p.immobile, ...p.parti.map(pt => pt.nome)].join(' ').toLowerCase().includes(cerca))
    );
  }).sort((a, b) => (ordine.desc ? -1 : 1) * confronta(valore(a), valore(b)) || confronta(b.rif, a.rif));
  return (
    <div className="view g24">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Pagamenti · archivio {ctx.anno}</span>
          <h1 className="h1">Pratiche</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <SceltaAnno ctx={ctx} />
          <button
            className="btn btn-primary"
            onClick={() => ctx.openModal({
              kind: 'nuova',
              f: { tipo: 'Compravendita', agente: data.config.agenti[0] || '', immobile: '', nomeA: '', provA: '', nomeB: '', provB: '', scadenza: today },
            })}
          >
            <Plus size={16} strokeWidth={1.5} />Nuova pratica
          </button>
        </div>
      </header>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="search">
          <Search size={16} strokeWidth={1.5} />
          <input className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca per rif., immobile o cliente" />
        </div>
        <div className="seg">
          {(['Tutte', ...TIPI] as FiltroTipo[]).map(t => <button key={t} className={fTipo === t ? 'on' : ''} onClick={() => setFTipo(t)}>{t}</button>)}
        </div>
        <select className="select sm" value={fStato} onChange={e => setFStato(e.target.value as FiltroStato)}>
          <option value="Tutti">Tutti gli stati</option>
          <option value="dafatturare">{usaFatture ? 'Con rate da fatturare' : 'Con rate da pagare'}</option>
          {usaFatture && <option value="fatturata">Con fatture da incassare</option>}
          <option value="incassata">Interamente incassate</option>
        </select>
      </div>
      <div className="card scroll-x">
        <div style={{ minWidth: 880 }}>
          <div className="thead" style={griglia}>
            <span><ThOrdina k="rif" label="Rif." ordine={ordine} setOrdine={setOrdine} descPrima /></span>
            <span><ThOrdina k="immobile" label="Pratica" ordine={ordine} setOrdine={setOrdine} /></span>
            <span><ThOrdina k="parti" label="Parti" ordine={ordine} setOrdine={setOrdine} /></span>
            <span>{mostraAgente && <ThOrdina k="agente" label="Agente" ordine={ordine} setOrdine={setOrdine} />}</span>
            <span><ThOrdina k="prov" label="Provvigione" ordine={ordine} setOrdine={setOrdine} destra descPrima /></span>
            <span><ThOrdina k="res" label={usaFatture ? 'Da fatturare' : 'Da incassare'} ordine={ordine} setOrdine={setOrdine} destra descPrima /></span>
          </div>
          {elenco.map(p => {
            const res = residuo(p);
            return (
              <div key={p.id} className="trow click" style={{ ...griglia, padding: '14px 20px' }} onClick={() => ctx.openPratica(p.id)}>
                <span className="mono" style={{ color: 'var(--ink-600)' }}>{p.rif}</span>
                <div className="stack">
                  <span className="ellipsis">{p.immobile}</span>
                  <span className="small muted">{p.tipo} · aperta il {fmtD(p.aperta)}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                  {p.parti.map((pt, i) => {
                    const st = pill(statoParte(pt, today, usaFatture), usaFatture);
                    return (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span className="pill" style={{ background: st.bg, color: st.fg }}>{st.label}</span>
                        <span className="ellipsis" style={{ fontSize: 13 }}>{pt.nome}</span>
                      </div>
                    );
                  })}
                </div>
                <span className="ellipsis" style={{ fontSize: 13, color: 'var(--ink-600)' }}>{mostraAgente ? p.agente : ''}</span>
                <span style={{ textAlign: 'right' }}>{fmtE(p.parti.reduce((t, pt) => t + pt.prov, 0))}</span>
                <span className="amount" style={{ color: res ? 'var(--terracotta-600)' : 'var(--ink-300)' }}>{res ? fmtE(res) : '—'}</span>
              </div>
            );
          })}
          {elenco.length === 0 && (
            <div className="empty">
              {data.pratiche.length === 0
                ? 'Nessuna pratica in archivio. Usare "Nuova pratica" per registrare la prima.'
                : dellAnno.length === 0
                  ? `Nessuna pratica nel ${ctx.anno}. Le pratiche degli altri anni si trovano scegliendo l'anno qui sopra.`
                  : 'Nessuna pratica corrisponde ai filtri.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
