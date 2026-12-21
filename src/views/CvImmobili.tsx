// Compravendite · Immobili in vendita: gli immobili dell'archivio con la destinazione «Vendita»,
// con la trattativa in corso (o l'ultima) e il prezzo.
import { useState } from 'react';
import { Handshake, Plus } from 'lucide-react';
import type { Ctx } from '../App';
import { fmtE } from '../logic';
import { elencoNomi, indirizzoImmobile, proprietariDi } from '../locazioni';
import { STATO_CV, labelFase, nomiParti, nuovaParte, prezzoCv } from '../compravendite';
import { immobileCvDa, perVendita, trattativeImmobile, venditoriDa } from '../cvImmobili';
import { usePersistente } from '../ordinamento';
import { CampoCerca, Intestazione, NomeImmobile, corrisponde } from './LocElenchi';
import type { Immobile } from '../types';

type Filtro = '' | 'trattativa' | 'libero' | 'venduto';

export function CvImmobili({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = usePersistente<Filtro>('filtro-cv-immobili', '');
  const tutti = data.loc.immobili.filter(perVendita).map(m => {
    const tr = trattativeImmobile(data, m.id);
    const attiva = tr.find(c => c.stato === 'attiva');
    const ultima = attiva || tr[0];
    const venditori = ultima ? nomiParti(ultima, 'venditore', '') : elencoNomi(proprietariDi(data.loc, m).map(x => x.s), '');
    return { m, attiva, ultima, venditori, venduto: !attiva && ultima?.stato === 'conclusa' };
  });
  const righe = tutti
    .filter(x => !filtro || (filtro === 'trattativa' ? !!x.attiva : filtro === 'venduto' ? x.venduto : !x.attiva && !x.venduto))
    .filter(x => !q || corrisponde(q, x.m.nome, x.m.indirizzo, x.m.civico, x.m.comune, x.m.tipologia, x.venditori, x.ultima?.rif))
    .sort((a, b) => Number(!!b.attiva) - Number(!!a.attiva) || a.m.comune.localeCompare(b.m.comune, 'it') || a.m.indirizzo.localeCompare(b.m.indirizzo, 'it'));
  const conTrattativa = tutti.filter(x => x.attiva).length;
  const griglia = { gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,0.8fr) 70px minmax(0,1fr) minmax(0,1.1fr) 120px' };
  const vendi = (m: Immobile) => {
    const venditori = venditoriDa(data, m);
    ctx.cv.nuova({ immobileId: m.id, immobile: immobileCvDa(m), parti: venditori.length ? venditori : [nuovaParte('venditore')] });
  };

  return (
    <div className="view g24">
      <Intestazione eyebrow="Compravendite · immobili" titolo="Immobili in vendita" sotto={`${tutti.length} immobili · ${conTrattativa} con trattativa in corso`} azione={
        <button className="btn btn-primary" onClick={() => ctx.loc.nuovo('immobile', { destinazione: { locazione: false, vendita: true } })}><Plus size={16} strokeWidth={1.5} />Nuovo immobile</button>
      } />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <CampoCerca q={q} setQ={setQ} ph="Cerca via, comune, venditore…" />
        <div className="seg">
          {([['', 'Tutti'], ['trattativa', 'In trattativa'], ['libero', 'Senza trattativa'], ['venduto', 'Venduti']] as [Filtro, string][]).map(([k, label]) => (
            <button key={k} className={filtro === k ? 'on' : ''} onClick={() => setFiltro(k)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="card scroll-x">
        <div style={{ minWidth: 900 }}>
          <div className="thead" style={griglia}><span>Immobile</span><span>Tipologia</span><span className="r">Mq</span><span>Venditore</span><span>Trattativa</span><span className="r">Prezzo</span></div>
          {righe.map(({ m, attiva, ultima, venditori, venduto }) => (
            <div key={m.id} className="trow click" style={griglia} onClick={() => ctx.loc.apri('immobile', m.id, 'cv-immobili')}>
              <div className="stack">
                <span className="ellipsis" style={{ fontWeight: 500 }}>{indirizzoImmobile(m)}{m.nome && <NomeImmobile nome={m.nome} />}</span>
                <span className="small muted ellipsis">{[m.comune, m.piano, m.categoria].filter(Boolean).join(' · ')}</span>
              </div>
              <span className="small">{m.tipologia}</span>
              <span className="r small">{m.mq ?? '—'}</span>
              <span className="ellipsis" title={venditori}>{venditori || '—'}</span>
              <span>
                {ultima ? (
                  <span className="stack">
                    <span className="pill" style={{ alignSelf: 'flex-start', color: STATO_CV[ultima.stato].color, background: STATO_CV[ultima.stato].bg }}>
                      {attiva ? labelFase(data.cvCfg, attiva.fase) : venduto ? 'Venduto' : STATO_CV[ultima.stato].label}
                    </span>
                    <button className="link small" style={{ alignSelf: 'flex-start' }} onClick={e => { e.stopPropagation(); ctx.cv.apri(ultima.id); }}>{ultima.rif}{attiva ? '' : ' (ultima)'}</button>
                  </span>
                ) : null}
                {!attiva && !venduto && (
                  <button className="link small" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: ultima ? 2 : 0 }} onClick={e => { e.stopPropagation(); vendi(m); }}>
                    <Handshake size={13} strokeWidth={1.5} />Apri trattativa
                  </button>
                )}
              </span>
              <span className="r">{ultima && prezzoCv(ultima) != null ? fmtE(prezzoCv(ultima) as number) : '—'}</span>
            </div>
          ))}
          {!righe.length && <div className="empty">{tutti.length ? 'Nessun immobile corrisponde ai filtri.' : 'Nessun immobile in vendita. Si aggiungono da qui, dalla scheda di un immobile («Metti in vendita») o aprendo una trattativa.'}</div>}
        </div>
      </div>
    </div>
  );
}
