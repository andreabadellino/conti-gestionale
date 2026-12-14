// Calcolatrice imposte annue di un immobile in locazione: IMU e cedolare secca / registro e bollo.
import type { ReactNode } from 'react';
import { Printer, RotateCcw } from 'lucide-react';
import type { Ctx } from '../App';
import { fmtE2 } from '../logic';
import { aliquotaComune, descrizionePerCategoria, registroContratto, categoriaPerTipologia, CATEGORIE_CATASTALI, contesto, elencoNomi, etichettaImmobile, fmtQuota, indirizzoConNome, indirizzoImmobile, moltiplicatore, proprietariDi } from '../locazioni';
import { calcolaImposte, DESCR_CATEGORIE, ripartisciImposte, type DatiCalcolo, type PertinenzaCalcolo } from '../documenti';
import { Cerca } from './Cerca';
import { Num } from './ProgettoEditor';

export interface StatoCalcolo extends DatiCalcolo {
  /** Dati presi da un immobile/contratto dell'archivio o inseriti a mano. */
  modo: 'archivio' | 'manuale';
  immobileId: string;
  contrattoId: string;
  comune: string;
}

const euro = fmtE2;

export const calcoloVuoto = (): StatoCalcolo => ({
  modo: 'archivio',
  immobileId: '',
  contrattoId: '',
  comune: '',
  rc: 0,
  categoria: 'A/2',
  aliquota: 0,
  canoneAnnuo: 0,
  regime: 'cedolare',
  cedolareAliq: 21,
  copie: 2,
  pagine: 4,
  concordato: false,
});

/** Precompila il calcolo dall'immobile (rendita, comune, categoria, aliquota IMU) e dal contratto indicato o da quello attivo. */
export function precompila(ctx: Ctx, stato: StatoCalcolo, immobileId: string, contrattoId?: string): StatoCalcolo {
  const loc = ctx.data.loc;
  const imm = loc.immobili.find(m => m.id === immobileId);
  let s: StatoCalcolo = { ...stato, immobileId, contrattoId: '' };
  if (imm) {
    s = {
      ...s, rc: imm.rc ?? 0, comune: imm.comune, categoria: imm.categoria || categoriaPerTipologia(imm.tipologia) || s.categoria,
      pertinenze: imm.pertinenze.map(p => ({ descrizione: [p.descrizione || 'Pertinenza', p.sub && `sub ${p.sub}`].filter(Boolean).join(' '), categoria: p.categoria || 'C/6', rc: p.rc ?? 0 })),
    };
    const c = loc.contratti.find(x => x.id === contrattoId) || loc.contratti.find(x => x.immobileId === imm.id && x.stato === 'attivo');
    const rg = c ? registroContratto(c, imm) : null;
    s.concordato = !!rg && rg.tipo === 'abitativo' && rg.concordato;
    const aliquota = aliquotaComune(ctx.data.locCfg, imm.comune, s.concordato);
    if (aliquota != null) s.aliquota = aliquota;
    if (c) s = { ...s, contrattoId: c.id, canoneAnnuo: c.canone * 12, regime: c.cedolare ? 'cedolare' : 'ordinario' };
  }
  return s;
}

export function LocCalcolatrice({ ctx, stato, setStato }: { ctx: Ctx; stato: StatoCalcolo; setStato: (s: StatoCalcolo) => void }) {
  const { data } = ctx;
  const loc = data.loc;
  const s = stato;
  const upd = (p: Partial<StatoCalcolo>) => setStato({ ...s, ...p });
  const r = calcolaImposte(s, data.fisco);
  const imm = loc.immobili.find(m => m.id === s.immobileId);
  const archivio = s.modo === 'archivio';
  const comuni = [...new Set([...loc.immobili.map(m => m.comune), ...data.locCfg.aliquoteImu.map(a => a.comune)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'it'));
  const contratti = loc.contratti.filter(c => !s.immobileId || c.immobileId === s.immobileId);
  const molt = moltiplicatore(s.categoria) ?? 160;
  const proprietari = archivio ? proprietariDi(loc, imm) : [];
  const pertinenze = s.pertinenze || [];
  const cambiaPert = (i: number, patch: Partial<PertinenzaCalcolo>) => upd({ pertinenze: pertinenze.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const ripartizione = proprietari.length > 1 ? ripartisciImposte(proprietari.map(p => ({ nome: p.s.nome, quota: p.quota })), s) : [];

  const seg = (on: boolean, label: string, onClick: () => void) => <button className={on ? 'on' : ''} onClick={onClick}>{label}</button>;
  const riga = (label: ReactNode, valore: ReactNode, forte = false) => (
    <div className="calc-riga"><span>{label}</span><span className={forte ? 'forte' : ''}>{valore}</span></div>
  );

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="calc-azioni">
        <button className="btn btn-secondary sm pg-btn" onClick={() => setStato({ ...calcoloVuoto(), modo: s.modo })}><RotateCcw size={15} strokeWidth={1.5} />Azzera</button>
        <button className="btn btn-primary sm" onClick={() => ctx.loc.stampaCalcolo(s)}><Printer size={15} strokeWidth={1.5} />Stampa prospetto</button>
      </div>
      <div className="calc-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card calc-box">
            <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
              {seg(archivio, 'Da archivio', () => upd({ modo: 'archivio' }))}
              {seg(!archivio, 'Inserimento manuale', () => upd({ modo: 'manuale', immobileId: '', contrattoId: '' }))}
            </div>
            {archivio && (
              <div className="lf-g2">
                <div className="field">
                  Immobile
                  <Cerca
                    ariaLabel="Immobile"
                    value={s.immobileId}
                    placeholder="Cerca per via, comune, proprietario…"
                    onChange={id => setStato(precompila(ctx, s, id))}
                    options={loc.immobili.map(m => ({
                      value: m.id,
                      label: [indirizzoImmobile(m), m.nome, m.piano, m.sub ? `Sub ${m.sub}` : ''].filter(Boolean).join(' · '),
                      sub: [m.comune, m.tipologia, m.rc == null ? 'rendita non indicata' : `R.C. ${euro(m.rc)}`, elencoNomi(proprietariDi(loc, m).map(p => p.s), '')].filter(Boolean).join(' · '),
                    }))}
                  />
                </div>
                <div className="field">
                  Contratto
                  <Cerca
                    ariaLabel="Contratto"
                    value={s.contrattoId}
                    vuoto="Nessun contratto"
                    placeholder="Seleziona contratto"
                    onChange={id => {
                      const c = loc.contratti.find(x => x.id === id);
                      upd(c ? { contrattoId: id, canoneAnnuo: c.canone * 12, regime: c.cedolare ? 'cedolare' : 'ordinario' } : { contrattoId: '' });
                    }}
                    options={contratti.map(c => {
                      const cx = contesto(loc, c);
                      return {
                        value: c.id,
                        label: `${cx.inqNomi} · ${indirizzoConNome(cx.imm)}`,
                        sub: `${c.rif} · € ${c.canone}/mese · ${c.tipo}${c.stato === 'cessato' ? ' · cessato' : ''}`,
                      };
                    })}
                  />
                </div>
              </div>
            )}
          </section>
          <section className="card calc-box">
            <h3 className="calc-h">IMU</h3>
            <div className="lf-g2">
              <label className="field">Rendita catastale (€)<Num value={s.rc} onChange={v => upd({ rc: v ?? 0 })} /></label>
              <label className="field">
                Categoria catastale
                <select className="select" value={s.categoria} onChange={e => upd({ categoria: e.target.value })}>
                  {CATEGORIE_CATASTALI.map(cat => <option key={cat} value={cat}>{cat} — {(DESCR_CATEGORIE as Record<string, string>)[cat] || ''} (×{moltiplicatore(cat)})</option>)}
                </select>
              </label>
              <div className="field">
                Comune
                <Cerca
                  ariaLabel="Comune"
                  testo
                  value={s.comune}
                  placeholder="Seleziona o scrivi il comune"
                  options={comuni.map(comune => {
                    const a = aliquotaComune(data.locCfg, comune, !!s.concordato);
                    return { value: comune, label: comune, sub: a == null ? 'aliquota non impostata' : `Aliquota ${String(a).replace('.', ',')}‰` };
                  })}
                  onChange={comune => {
                    const a = aliquotaComune(data.locCfg, comune, !!s.concordato);
                    upd({ comune, ...(a == null ? {} : { aliquota: a }) });
                  }}
                  onAdd={comune => upd({ comune })}
                />
              </div>
              <label className="field">Aliquota IMU (‰)<Num value={s.aliquota} onChange={v => upd({ aliquota: v ?? 0 })} /></label>
            </div>
            <div className="stack" style={{ gap: 8 }}>
              {pertinenze.map((p, i) => (
                <div key={i} className="calc-pert">
                  <input className="input" aria-label={`Pertinenza ${i + 1}`} value={p.descrizione} placeholder="Pertinenza" onChange={e => cambiaPert(i, { descrizione: e.target.value })} />
                  <select className="select" aria-label={`Categoria pertinenza ${i + 1}`} value={p.categoria} onChange={e => cambiaPert(i, { categoria: e.target.value })}>
                    {CATEGORIE_CATASTALI.map(cat => <option key={cat} value={cat}>{cat} (×{moltiplicatore(cat)})</option>)}
                  </select>
                  <Num value={p.rc} onChange={v => cambiaPert(i, { rc: v ?? 0 })} />
                  <button className="link muted" onClick={() => upd({ pertinenze: pertinenze.filter((_, j) => j !== i) })}>{'Togli'}</button>
                </div>
              ))}
              <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => upd({ pertinenze: [...pertinenze, { descrizione: descrizionePerCategoria('C/6'), categoria: 'C/6', rc: 0 }] })}>{'+ pertinenza (box, cantina…)'}</button>
            </div>
            <label className="check">
              <input type="checkbox" checked={!!s.concordato} onChange={e => {
                const concordato = e.target.checked;
                const a = aliquotaComune(data.locCfg, s.comune, concordato);
                upd({ concordato, ...(a == null ? {} : { aliquota: a }) });
              }} />
              {'Abitazione locata a canone concordato (aliquota agevolata del comune e IMU ridotta del 25%)'}
            </label>
            <span className="note">Le aliquote per comune si impostano in Impostazioni → Locazioni e si precompilano scegliendo il comune.</span>
          </section>
          <section className="card calc-box">
            <h3 className="calc-h">Locazione</h3>
            <div className="lf-g2">
              <label className="field">Canone annuo (€)<Num value={s.canoneAnnuo} onChange={v => upd({ canoneAnnuo: v ?? 0 })} /></label>
              <div className="field">
                Regime fiscale
                <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
                  {seg(s.regime === 'cedolare', 'Cedolare secca', () => upd({ regime: 'cedolare' }))}
                  {seg(s.regime === 'ordinario', 'Ordinario', () => upd({ regime: 'ordinario' }))}
                </div>
              </div>
              {s.regime === 'cedolare' ? (
                <label className="field">
                  Aliquota cedolare
                  <select className="select" value={s.cedolareAliq} onChange={e => upd({ cedolareAliq: +e.target.value })}>
                    <option value={21}>21% — canone libero</option>
                    <option value={10}>10% — canone concordato</option>
                  </select>
                </label>
              ) : (
                <>
                  <label className="field">Copie da registrare<Num value={s.copie} onChange={v => upd({ copie: Math.max(0, Math.round(v ?? 0)) })} /></label>
                  <label className="field">Pagine per copia<Num value={s.pagine} onChange={v => upd({ pagine: Math.max(0, Math.round(v ?? 0)) })} /></label>
                </>
              )}
            </div>
          </section>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="calc-totale">
            <span className="pg-label" style={{ color: 'var(--bosco-200)' }}>Riepilogo costi annui</span>
            <span className="calc-tot-v">{euro(r.totale)}</span>
            <div className="calc-tot-r"><span>IMU</span><span>{euro(r.imu)}</span></div>
            <div className="calc-tot-r"><span>{s.regime === 'cedolare' ? `Cedolare secca (${s.cedolareAliq}%)` : 'Imposta di registro + bollo'}</span><span>{euro(r.locazione)}</span></div>
            {imm && <span className="calc-rif">{etichettaImmobile(imm)}{imm.sub ? ` · Sub ${imm.sub}` : ''}</span>}
          </section>
          <section className="card calc-box">
            <h3 className="calc-h">Dettaglio IMU</h3>
            {pertinenze.length ? <>
              {r.unita.map((u, i) => riga(`${i ? u.descrizione || 'Pertinenza' : 'Immobile'} · ${u.categoria}: ${euro(u.rc)} × 1,05 × ${u.molt}`, euro(u.base)))}
              {riga('Base imponibile totale', euro(r.base))}
            </> : <>
              {riga('Rendita catastale', euro(s.rc))}
              {riga('Rivalutazione 5%', euro(s.rc * 1.05))}
              {riga(`Moltiplicatore ${s.categoria}`, `× ${molt}`)}
              {riga('Base imponibile', euro(r.base))}
            </>}
            {s.concordato ? <>
              {riga(`Aliquota ${String(s.aliquota).replace('.', ',')}‰`, euro(r.imuPiena))}
              {riga('Riduzione canone concordato (−25%)', `− ${euro(r.riduzione)}`)}
              {riga('IMU dovuta', euro(r.imu), true)}
            </> : riga(`Aliquota ${String(s.aliquota).replace('.', ',')}‰`, euro(r.imu), true)}
          </section>
          <section className="card calc-box">
            <h3 className="calc-h">Dettaglio locazione</h3>
            {s.regime === 'cedolare' ? (
              <>
                {riga('Canone annuo', euro(s.canoneAnnuo))}
                {riga(`Cedolare secca ${s.cedolareAliq}%`, euro(r.cedolare), true)}
              </>
            ) : (
              <>
                {riga('Canone annuo', euro(s.canoneAnnuo))}
                {riga(`Imposta di registro (${String(data.fisco.registro.abitativo).replace('.', ',')}%, 1ª annualità min. € ${data.fisco.registro.minimo})`, euro(r.registro))}
                {riga(`Bollo (€ ${data.fisco.registro.bolloFoglio} × ${s.copie} copie × ${Math.max(1, Math.ceil(s.pagine / data.fisco.registro.facciateFoglio))})`, euro(r.bollo))}
                {riga('Totale', euro(r.locazione), true)}
              </>
            )}
            <span className="note" style={{ marginTop: 6 }}>La cedolare secca sostituisce imposta di registro e bollo; l'IMU è sempre dovuta a parte. Stime indicative.</span>
          </section>
          {ripartizione.length > 0 && (
            <section className="card calc-box">
              <h3 className="calc-h">Ripartizione per proprietario</h3>
              {ripartizione.map(p => (
                <div key={p.nome} className="calc-rip">
                  <span className="calc-rip-nome">{p.nome} <span className="small muted">· {fmtQuota(p.quota)}</span></span>
                  <span className="small muted">IMU {euro(p.imu)} · canone imputato {euro(p.canone)}{s.regime === 'cedolare' ? ` · cedolare ${euro(p.cedolare)}` : ''}</span>
                </div>
              ))}
              <span className="note" style={{ marginTop: 6 }}>IMU e redditi da locazione sono dovuti da ciascun proprietario in proporzione alla quota{s.regime === 'ordinario' ? '; registro e bollo restano unici per il contratto' : ''}.</span>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
