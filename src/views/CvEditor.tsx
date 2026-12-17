// Editor laterale (slide-over) di una compravendita: immobile, parti, prezzo, scadenze, mutuo e note.
import { useState, type ReactNode } from 'react';
import { Plus, Trash, X } from 'lucide-react';
import type { Ctx } from '../App';
import type { Compravendita, Immobile, ImmobileCv, ParteCv } from '../types';
import { CATEGORIE_CATASTALI, elencoNomi, indirizzoConNome, proprietariDi } from '../locazioni';
import { immobileCvDa, immobiliCandidati, venditoriDa } from '../cvImmobili';
import { nuovaParte, provvigioneProposta } from '../compravendite';
import { Num } from './ProgettoEditor';
import { Cerca } from './Cerca';
import { CampiAnagrafica } from './Anagrafica';
import { pulisciAnagrafica } from '../rubrica';

type Ruolo = ParteCv['ruolo'];

/** Campo con etichetta, eventualmente su più colonne della griglia. */
function Campo({ label, children, span }: { label: string; children: ReactNode; span?: number }) {
  return <label className="field" style={span ? { gridColumn: `span ${span}` } : undefined}>{label}{children}</label>;
}

/** Sezione dell'editor con titolo, descrizione e azione a destra. */
function Sezione({ titolo, descr, children, azione }: { titolo: string; descr?: string; children?: ReactNode; azione?: ReactNode }) {
  return (
    <section className="pe-sez">
      <div className="pe-sez-head">
        <div className="stack" style={{ gap: 2 }}>
          <h3>{titolo}</h3>
          {descr && <span className="note">{descr}</span>}
        </div>
        {azione}
      </div>
      {children}
    </section>
  );
}

export function CvEditor({ ctx, iniziale, nuovo, chiudi }: { ctx: Ctx; iniziale: Compravendita; nuovo: boolean; chiudi: () => void }) {
  const { data } = ctx;
  const cfg = data.cvCfg;
  const [c, setC] = useState<Compravendita>(() => structuredClone(iniziale));
  const [errore, setErrore] = useState('');
  const set = (patch: Partial<Compravendita>) => setC(x => ({ ...x, ...patch }));
  const setImmobile = (patch: Partial<ImmobileCv>) => setC(x => ({ ...x, immobile: { ...x.immobile, ...patch } }));
  const setParte = (id: string, patch: Partial<ParteCv>) => setC(x => ({ ...x, parti: x.parti.map(p => (p.id === id ? { ...p, ...patch } : p)) }));
  const testo = (value: string, onChange: (v: string) => void, placeholder = '', type = 'text') => (
    <input className="input h36" type={type} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
  );
  const agenti = [...new Set([...data.config.agenti, c.agente].filter(Boolean))];
  // prima le pratiche di compravendita, poi le altre; le più recenti in alto
  const pratiche = [...data.pratiche].sort((a, b) => (a.tipo === 'Compravendita' ? 0 : 1) - (b.tipo === 'Compravendita' ? 0 : 1) || b.rif.localeCompare(a.rif));
  const comuni = [...new Set([...data.cv.map(x => x.immobile.comune), ...data.loc.immobili.map(i => i.comune)].filter(Boolean))].sort().map(v => ({ value: v, label: v }));
  const provvigione: number | null = provvigioneProposta(c, cfg);
  const immobili = data.loc.immobili;
  const collegato = immobili.find(m => m.id === c.immobileId);
  // immobili dell'archivio con gli stessi dati, finché la trattativa non è collegata
  const simili = collegato ? [] : immobiliCandidati(immobili, c.immobile);
  const opzImmobili = [...immobili]
    .sort((a, b) => a.comune.localeCompare(b.comune, 'it') || a.indirizzo.localeCompare(b.indirizzo, 'it') || a.civico.localeCompare(b.civico, 'it', { numeric: true }))
    .map(m => ({
      value: m.id, label: indirizzoConNome(m),
      sub: [m.comune, m.tipologia, m.sub ? `sub. ${m.sub}` : '', elencoNomi(proprietariDi(data.loc, m).map(x => x.s), '')].filter(Boolean).join(' · '),
    }));
  /** Collega la trattativa a un immobile dell'archivio: ne copia i dati e, se mancano, propone i proprietari come venditori. */
  const scegliImmobile = (m: Immobile | undefined) => setC(x => {
    if (!m)
      return { ...x, immobileId: '' };
    const haVenditori = x.parti.some(p => p.ruolo === 'venditore' && p.nome.trim());
    const venditori = haVenditori ? [] : venditoriDa(data, m);
    return {
      ...x, immobileId: m.id, immobile: immobileCvDa(m),
      parti: venditori.length ? [...venditori, ...x.parti.filter(p => p.ruolo !== 'venditore')] : x.parti,
    };
  });

  const salva = () => {
    if (!c.immobile.indirizzo.trim()) {
      setErrore('Indicare l\'indirizzo dell\'immobile.');
      return;
    }
    if (!c.parti.some(p => p.ruolo === 'venditore' && p.nome.trim())) {
      setErrore('Indicare almeno un venditore.');
      return;
    }
    const venditori = c.parti.filter(p => p.ruolo === 'venditore' && p.nome.trim());
    if (venditori.length > 1 && venditori.every(p => p.quota != null) && Math.abs(venditori.reduce((t, p) => t + (p.quota || 0), 0) - 100) > 0.01) {
      setErrore('Le quote dei venditori devono sommare 100%.');
      return;
    }
    const pulita: Compravendita = {
      ...c,
      parti: c.parti.map(pulisciAnagrafica).filter(p => p.nome),
      immobile: { ...c.immobile, indirizzo: c.immobile.indirizzo.trim(), comune: c.immobile.comune.trim() },
    };
    ctx.cv.salva(pulita, nuovo ? `Compravendita ${pulita.rif} creata` : 'Compravendita salvata');
    chiudi();
    if (nuovo) ctx.cv.apri(pulita.id);
  };

  const sezioneParti = (ruolo: Ruolo) => {
    const parti = c.parti.filter(p => p.ruolo === ruolo);
    return (
      <Sezione
        titolo={ruolo === 'venditore' ? 'Venditori' : 'Acquirenti'}
        descr={ruolo === 'acquirente' ? 'Si compilano quando la proposta viene accettata (o prima, se già noti).' : 'Con più proprietari indicare le quote.'}
        azione={<button className="btn btn-secondary xs" onClick={() => set({ parti: [...c.parti, nuovaParte(ruolo)] })}><Plus size={14} strokeWidth={1.5} />{ruolo === 'venditore' ? 'Venditore' : 'Acquirente'}</button>}
      >
        {parti.map(p => (
          <div key={p.id} className="pe-sal">
            <CampiAnagrafica data={data} v={p} onChange={patch => setParte(p.id, patch)} azioni={<>
              {ruolo === 'venditore' && <Campo label="Quota (%)"><Num value={p.quota} opzionale onChange={quota => setParte(p.id, { quota })} /></Campo>}
              <button className="icon-btn" aria-label={`Togli ${p.nome || ruolo}`} title="Togli" onClick={() => set({ parti: c.parti.filter(x => x.id !== p.id) })}><Trash size={15} strokeWidth={1.5} /></button>
            </>}
              escludi={x => x.fonti.some(f => f.k === 'cv' && f.parteId === p.id)} />
          </div>
        ))}
        {!parti.length && <span className="note">{'Nessun '}{ruolo === 'venditore' ? 'venditore' : 'acquirente'}{'.'}</span>}
      </Sezione>
    );
  };

  return (
    <div className="overlay pe-overlay" onMouseDown={chiudi}>
      <aside className="pe" role="dialog" aria-modal="true" aria-label={nuovo ? 'Nuova compravendita' : 'Modifica compravendita'} onMouseDown={e => e.stopPropagation()}>
        <div className="pe-head">
          <div className="stack" style={{ gap: 2 }}>
            <span className="eyebrow">{nuovo ? 'Nuova compravendita' : 'Modifica compravendita'}{' · '}{c.rif}</span>
            <h2 className="h2" style={{ fontSize: 26 }}>{c.immobile.indirizzo || 'Nuovo immobile'}</h2>
          </div>
          <button className="icon-btn" onClick={chiudi} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
        </div>
        <div className="pe-body">
          {errore && <span className="err">{errore}</span>}
          <Sezione titolo="Immobile">
            <div className="field">
              {'Immobile dell\'archivio'}
              <Cerca
                ariaLabel="Immobile dell'archivio" value={collegato ? collegato.id : ''} options={opzImmobili}
                vuoto="Nuovo immobile: si aggiunge all'archivio salvando" placeholder="Cerca per via, comune o proprietario"
                onChange={(id: string) => scegliImmobile(immobili.find(m => m.id === id))}
              />
              {collegato
                ? <span className="note">{'Gli stessi dati della scheda immobile (anche per le locazioni): le modifiche fatte qui valgono anche lì.'}</span>
                : simili.length > 0
                  ? (
                    <span className="note" style={{ color: 'var(--warning)' }}>
                      {simili.length === 1 ? 'Nell\'archivio c\'è già un immobile con questi dati: ' : 'Nell\'archivio ci sono già immobili con questi dati: '}
                      {simili.map((m, i) => (
                        <span key={m.id}>{i > 0 && ', '}<button className="link" onClick={() => scegliImmobile(m)}>{`usa ${indirizzoConNome(m)}${m.sub ? ` (sub. ${m.sub})` : ''}`}</button></span>
                      ))}
                    </span>
                  )
                  : <span className="note">{'Salvando, l\'immobile viene aggiunto all\'archivio Immobili, dove lo ritrovi anche per le locazioni.'}</span>}
            </div>
            <div className="pe-g4">
              <Campo label="Via / indirizzo *" span={2}>{testo(c.immobile.indirizzo, indirizzo => setImmobile({ indirizzo }), 'es. Via Vittorio Emanuele')}</Campo>
              <Campo label="Civico">{testo(c.immobile.civico, civico => setImmobile({ civico }))}</Campo>
              <div className="field">
                {'Comune'}
                <Cerca ariaLabel="Comune" testo value={c.immobile.comune} options={comuni} placeholder="Seleziona o scrivi" onChange={(comune: string) => setImmobile({ comune })} onAdd={(comune: string) => setImmobile({ comune })} />
              </div>
              <Campo label="Tipologia">
                <select className="select h36" value={c.immobile.tipologia} onChange={e => setImmobile({ tipologia: e.target.value })}>
                  {[...new Set([...cfg.tipologie, c.immobile.tipologia].filter(Boolean))].map(t => <option key={t}>{t}</option>)}
                </select>
              </Campo>
              <Campo label="Piano">{testo(c.immobile.piano, piano => setImmobile({ piano }), 'es. Piano secondo')}</Campo>
              <Campo label="Superficie (mq)"><Num value={c.immobile.mq} opzionale onChange={mq => setImmobile({ mq })} /></Campo>
              <Campo label="Vani">{testo(c.immobile.vani, vani => setImmobile({ vani }))}</Campo>
              <Campo label="Classe energetica">{testo(c.immobile.classe, classe => setImmobile({ classe }), 'es. D')}</Campo>
              <Campo label="Categoria catastale">
                <select className="select h36" value={c.immobile.categoria} onChange={e => setImmobile({ categoria: e.target.value })}>
                  <option value="">{'—'}</option>
                  {CATEGORIE_CATASTALI.map(cat => <option key={cat}>{cat}</option>)}
                </select>
              </Campo>
              <Campo label="Rendita (€)"><Num value={c.immobile.rc} opzionale onChange={rc => setImmobile({ rc })} /></Campo>
              <Campo label="Foglio">{testo(c.immobile.foglio, foglio => setImmobile({ foglio }))}</Campo>
              <Campo label="Particella">{testo(c.immobile.particella, particella => setImmobile({ particella }))}</Campo>
              <Campo label="Subalterno">{testo(c.immobile.sub, sub => setImmobile({ sub }))}</Campo>
            </div>
          </Sezione>
          {sezioneParti('venditore')}
          {sezioneParti('acquirente')}
          <Sezione titolo="Prezzo e provvigioni" descr={provvigione ? `Provvigione proposta al ${String(cfg.provvigionePct).replace('.', ',')}% del prezzo: € ${provvigione.toLocaleString('it-IT')}` : undefined}>
            <div className="pe-g4">
              <Campo label="Prezzo richiesto (€)"><Num value={c.prezzoRichiesto} opzionale onChange={prezzoRichiesto => set({ prezzoRichiesto })} /></Campo>
              <Campo label="Prezzo concordato (€)"><Num value={c.prezzoTrattato} opzionale onChange={prezzoTrattato => set({ prezzoTrattato })} /></Campo>
              <Campo label="Provvigione venditore (€)"><Num value={c.provvigioneVenditore} opzionale placeholder={provvigione ? String(provvigione) : '—'} onChange={provvigioneVenditore => set({ provvigioneVenditore })} /></Campo>
              <Campo label="Provvigione acquirente (€)"><Num value={c.provvigioneAcquirente} opzionale placeholder={provvigione ? String(provvigione) : '—'} onChange={provvigioneAcquirente => set({ provvigioneAcquirente })} /></Campo>
            </div>
            {provvigione != null && (c.provvigioneVenditore == null || c.provvigioneAcquirente == null) && (
              <button className="link xs" style={{ alignSelf: 'flex-start' }} onClick={() => set({ provvigioneVenditore: c.provvigioneVenditore ?? provvigione, provvigioneAcquirente: c.provvigioneAcquirente ?? provvigione })}>
                {'Usa la provvigione proposta'}
              </button>
            )}
            <div className="pe-g4">
              <div className="field">
                {'Agente'}
                <Cerca ariaLabel="Agente" vuoto="Nessun agente" value={c.agente} options={agenti.map(a => ({ value: a, label: a }))} onChange={(agente: string) => set({ agente })} />
              </div>
              <div className="field" style={{ gridColumn: 'span 3' }}>
                {'Pratica collegata (Pagamenti)'}
                <Cerca
                  ariaLabel="Pratica collegata"
                  vuoto="Nessuna — verrà creata con le provvigioni"
                  value={c.praticaId}
                  onChange={(praticaId: string) => set({ praticaId })}
                  options={pratiche.map(p => ({
                    value: p.id,
                    label: `Rif. ${p.rif} — ${p.immobile}`,
                    sub: `${p.tipo} · ${p.parti.map(x => x.nome).filter(Boolean).join(', ')}`,
                    gruppo: p.tipo === 'Compravendita' ? 'Pratiche di compravendita' : 'Altre pratiche',
                  }))}
                />
              </div>
            </div>
          </Sezione>
          <Sezione titolo="Incarico, compromesso e rogito">
            <div className="pe-g4">
              <Campo label="Scadenza incarico">{testo(c.incarico.scadenza, scadenza => set({ incarico: { ...c.incarico, scadenza } }), '', 'date')}</Campo>
              <div className="field">
                {'Esclusiva'}
                <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
                  {[true, false].map(esclusiva => (
                    <button key={String(esclusiva)} className={c.incarico.esclusiva === esclusiva ? 'on' : ''} onClick={() => set({ incarico: { ...c.incarico, esclusiva } })}>{esclusiva ? 'Sì' : 'No'}</button>
                  ))}
                </div>
              </div>
              <Campo label="Compromesso firmato il">{testo(c.compromesso.data, data => set({ compromesso: { ...c.compromesso, data } }), '', 'date')}</Campo>
              <Campo label="Compromesso registrato il">{testo(c.compromesso.registratoIl, registratoIl => set({ compromesso: { ...c.compromesso, registratoIl } }), '', 'date')}</Campo>
              <Campo label="Caparra confirmatoria (€)"><Num value={c.compromesso.caparra} opzionale onChange={caparra => set({ compromesso: { ...c.compromesso, caparra } })} /></Campo>
              <Campo label="Acconti sul prezzo (€)"><Num value={c.compromesso.acconti} opzionale onChange={acconti => set({ compromesso: { ...c.compromesso, acconti } })} /></Campo>
              <Campo label="Rogito entro il">{testo(c.compromesso.rogitoEntro, rogitoEntro => set({ compromesso: { ...c.compromesso, rogitoEntro } }), '', 'date')}</Campo>
              <Campo label="Data del rogito">{testo(c.rogito.data, data => set({ rogito: { ...c.rogito, data } }), '', 'date')}</Campo>
              <Campo label="Ora">{testo(c.rogito.ora, ora => set({ rogito: { ...c.rogito, ora } }), '', 'time')}</Campo>
              <Campo label="Notaio" span={2}>{testo(c.rogito.notaio, notaio => set({ rogito: { ...c.rogito, notaio } }), 'es. Dott. Rossi, Bra')}</Campo>
            </div>
          </Sezione>
          <Sezione
            titolo="Mutuo"
            azione={(
              <label className="pe-check" style={{ margin: 0 }}>
                <input type="checkbox" checked={c.mutuo.necessario} onChange={e => set({ mutuo: { ...c.mutuo, necessario: e.target.checked } })} />
                {'L\'acquirente chiede un mutuo'}
              </label>
            )}
          >
            {c.mutuo.necessario && (
              <div className="pe-g4">
                <Campo label="Banca" span={2}>{testo(c.mutuo.banca, banca => set({ mutuo: { ...c.mutuo, banca } }))}</Campo>
                <Campo label="Importo (€)"><Num value={c.mutuo.importo} opzionale onChange={importo => set({ mutuo: { ...c.mutuo, importo } })} /></Campo>
                <Campo label="Delibera attesa entro">{testo(c.mutuo.scadenzaDelibera, scadenzaDelibera => set({ mutuo: { ...c.mutuo, scadenzaDelibera } }), '', 'date')}</Campo>
              </div>
            )}
          </Sezione>
          <Sezione titolo="Note">
            <textarea className="input" rows={3} value={c.note} onChange={e => set({ note: e.target.value })} />
          </Sezione>
        </div>
        <div className="pe-foot">
          {errore && <span className="err" style={{ marginRight: 'auto' }}>{errore}</span>}
          <button className="btn btn-secondary" onClick={chiudi}>{'Annulla'}</button>
          <button className="btn btn-primary" style={{ padding: '0 18px' }} onClick={salva}>{nuovo ? 'Crea compravendita' : 'Salva'}</button>
        </div>
      </aside>
    </div>
  );
}
