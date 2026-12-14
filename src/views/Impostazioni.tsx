// Impostazioni: schede per Pagamenti, Scadenziario, Compravendite, Locazioni, Progetti, Parametri fiscali, Posta, Assistente AI e Dati.
import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Plus, UserRound, Wallet } from 'lucide-react';
import type { Ctx } from '../App';
import { api, isDesktop } from '../api';
import type { Api, EsitoControllo } from '../api';
import { Sposta, sposta } from './Sposta';
import { seedCompravendite } from '../compravendite';
import { seedLocazioni } from '../locazioni';
import { TIPI, defConfig, rinominaAgente, rinominaModalita, rinominaVoce, usoAgente, usoModalita } from '../logic';
import { usePersistente } from '../ordinamento';
import { seedProgetti } from '../progetti';
import { seedAttivita } from '../scad';
import { seed } from '../seed';
import type { AppData, Preferenze, TipoPratica } from '../types';
import { ImpostazioniAssistente } from './Assistente';
import { ImpostazioniPosta } from './Posta';
import { ImpostazioniCompravendite } from './ImpostazioniCompravendite';
import { ImpostazioniFisco } from './ImpostazioniFisco';
import { ImpostazioniLocazioni } from './ImpostazioniLocazioni';
import { Elenco, ImpostazioniProgetti, Riga } from './ImpostazioniProgetti';
import { ImpostazioniScadenziario } from './ImpostazioniScadenziario';
import { Num } from './ProgettoEditor';

type TabImpostazioni = 'rubrica' | 'pratiche' | 'scadenziario' | 'compravendite' | 'locazioni' | 'progetti' | 'fisco' | 'posta' | 'ai' | 'dati';

/** Voce in corso di rinomina (agente, modalità di pagamento o voce di addebito di un tipo di pratica). */
type Rinomina =
  | { kind: 'agente'; old: string; val: string }
  | { kind: 'modalita'; old: string; val: string }
  | { kind: 'voce'; tipo: TipoPratica; old: string; val: string };

export function Impostazioni({ ctx, dbPath, replaceData }: { ctx: Ctx; dbPath: string; replaceData: (d: AppData) => void }) {
  const { data } = ctx;
  const config = data.config;
  const [tipoVoci, setTipoVoci] = useState<TipoPratica>('Compravendita');
  const [rinomina, setRinomina] = useState<Rinomina | null>(null);
  const [nuovoAgente, setNuovoAgente] = useState('');
  const [nuovaVoce, setNuovaVoce] = useState('');
  const [nuovaModalita, setNuovaModalita] = useState('');
  const [giorni, setGiorni] = useState(String(data.preferenze.giorniAvviso));
  const [{ tab }, setTab] = usePersistente<{ tab: TabImpostazioni }>('tab-impostazioni', { tab: 'pratiche' });

  const salva = (patch: Partial<AppData>, toast?: string) => {
    setRinomina(null);
    ctx.commit({ ...data, ...patch }, toast);
  };
  const aggiungiAgente = () => {
    const t = nuovoAgente.trim();
    if (!t)
      return;
    if (config.agenti.includes(t))
      return ctx.toast(`L'agente ${t} è già presente`);
    setNuovoAgente('');
    salva({ config: { ...config, agenti: [...config.agenti, t] } }, `Agente ${t} aggiunto`);
  };
  const aggiungiModalita = () => {
    const t = nuovaModalita.trim();
    if (!t)
      return;
    if (config.modalita.includes(t))
      return ctx.toast(`La modalità "${t}" è già presente`);
    setNuovaModalita('');
    salva({ config: { ...config, modalita: [...config.modalita, t] } }, `Modalità "${t}" aggiunta`);
  };
  const aggiungiVoce = () => {
    const t = nuovaVoce.trim();
    if (!t)
      return;
    if (config.voci[tipoVoci].includes(t))
      return ctx.toast(`La voce "${t}" è già presente`);
    setNuovaVoce('');
    salva({ config: { ...config, voci: { ...config.voci, [tipoVoci]: [...config.voci[tipoVoci], t] } } }, `Voce "${t}" aggiunta a ${tipoVoci}`);
  };
  /** Conferma la rinomina, aggiornando anche le pratiche già registrate. */
  const confermaRinomina = () => {
    if (!rinomina)
      return;
    const t = rinomina.val.trim();
    if (!t || t === rinomina.old)
      return setRinomina(null);
    const sostituisci = (l: string[]) => l.map(x => (x === rinomina.old ? t : x));
    if (rinomina.kind === 'agente') {
      if (config.agenti.includes(t))
        return ctx.toast(`L'agente ${t} è già presente`);
      return salva({ config: { ...config, agenti: sostituisci(config.agenti) }, pratiche: rinominaAgente(data.pratiche, rinomina.old, t) }, 'Agente rinominato');
    }
    if (rinomina.kind === 'modalita') {
      if (config.modalita.includes(t))
        return ctx.toast(`La modalità "${t}" è già presente`);
      return salva({ config: { ...config, modalita: sostituisci(config.modalita) }, pratiche: rinominaModalita(data.pratiche, rinomina.old, t) }, 'Modalità rinominata');
    }
    const tipo = rinomina.tipo;
    if (config.voci[tipo].includes(t))
      return ctx.toast(`La voce "${t}" è già presente`);
    salva({ config: { ...config, voci: { ...config.voci, [tipo]: sostituisci(config.voci[tipo]) } }, pratiche: rinominaVoce(data.pratiche, tipo, rinomina.old, t) }, 'Voce rinominata');
  };
  const tastiRinomina = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter')
      confermaRinomina();
    if (e.key === 'Escape') {
      e.stopPropagation();
      setRinomina(null);
    }
  };
  const salvaPreferenze = (patch: Partial<Preferenze>) => ctx.commit({ ...data, preferenze: { ...data.preferenze, ...patch } }, 'Preferenze salvate');
  const salvaGiorni = () => {
    const giorniAvviso = Math.min(365, Math.max(0, parseInt(giorni) || 0));
    setGiorni(String(giorniAvviso));
    if (giorniAvviso !== data.preferenze.giorniAvviso)
      salvaPreferenze({ giorniAvviso });
  };
  /** Quante volte una voce di addebito è usata nelle pratiche del tipo. */
  const usoVoce = (tipo: TipoPratica, voce: string) => {
    let n = 0;
    data.pratiche.forEach(p => {
      if (p.tipo === tipo)
        p.parti.forEach(pt => pt.rate.forEach(r => {
          if (r.voce === voce)
            n++;
        }));
    });
    return n;
  };
  const campoRinomina = (r: Rinomina) => (
    <>
      <input className="input h36" style={{ flex: 1 }} autoFocus value={r.val} onChange={e => setRinomina({ ...r, val: e.target.value })} onKeyDown={tastiRinomina} />
      <button className="btn btn-secondary sm" style={{ padding: '0 12px' }} onClick={() => setRinomina(null)}>Annulla</button>
      <button className="btn btn-primary sm" onClick={confermaRinomina}>Salva</button>
    </>
  );
  const ripristinaBackup = async () => {
    const r = await api.importBackup();
    if (!r)
      return;
    if ('error' in r)
      return ctx.toast(r.error);
    const { dbPath: _percorso, ...dati } = r;
    replaceData(dati);
    ctx.toast('Archivio ripristinato dal backup');
  };
  const tabs: [TabImpostazioni, string][] = [
    ['pratiche', 'Pagamenti'],
    ['scadenziario', 'Attività'],
    ['compravendite', 'Compravendite'],
    ['locazioni', 'Locazioni'],
    ['progetti', 'Progetti'],
    ['rubrica', 'Rubrica'],
    ['fisco', 'Parametri fiscali'],
    ...(isDesktop ? [['posta', 'Posta'] as [TabImpostazioni, string]] : []),
    ...(isDesktop ? [['ai', 'Assistente AI'] as [TabImpostazioni, string]] : []),
    ['dati', 'Dati e backup'],
  ];
  return (
    <div className="view narrow">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Configurazione</span>
          <h1 className="h1">Impostazioni</h1>
        </div>
        {tab === 'pratiche' && <button className="link muted" onClick={() => salva({ config: defConfig() }, 'Impostazioni predefinite ripristinate')}>Ripristina predefinite</button>}
      </header>
      <div className="pg-tabs" style={{ marginTop: -8 }}>
        {tabs.map(([k, label]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab({ tab: k })}>{label}</button>)}
      </div>
      {tab === 'pratiche' && (
        <>
          <section className="section">
            <div className="stack" style={{ gap: 4 }}>
              <h2 className="h2">Agenti</h2>
              <span className="note">Elenco proposto alla creazione di una pratica. Rinominando un agente si aggiornano anche le pratiche e i pagamenti già registrati.</span>
            </div>
            <div className="card">
              {config.agenti.map((a, i) => {
                const r = rinomina?.kind === 'agente' && rinomina.old === a ? rinomina : null;
                const uso = usoAgente(data.pratiche, a);
                return (
                  <div key={a} className="set-row">
                    {r ? campoRinomina(r) : (
                      <>
                        <div className="avatar"><UserRound size={16} strokeWidth={1.5} /></div>
                        <span className="set-name">{a}</span>
                        <span className="small muted">{uso.pr === 1 ? '1 pratica' : `${uso.pr} pratiche`}{uso.pag ? ` · ${uso.pag === 1 ? '1 pagamento' : `${uso.pag} pagamenti`}` : ''}</span>
                        <button className="link" onClick={() => setRinomina({ kind: 'agente', old: a, val: a })}>Rinomina</button>
                        {config.agenti.length > 1 && <button className="link muted" onClick={() => salva({ config: { ...config, agenti: config.agenti.filter(x => x !== a) } }, `Agente ${a} rimosso`)}>Rimuovi</button>}
                        <Sposta i={i} n={config.agenti.length} nome={a} onSposta={delta => salva({ config: { ...config, agenti: sposta(config.agenti, i, delta) } })} />
                      </>
                    )}
                  </div>
                );
              })}
              <div className="set-foot">
                <input className="input h36" value={nuovoAgente} onChange={e => setNuovoAgente(e.target.value)} onKeyDown={e => e.key === 'Enter' && aggiungiAgente()} placeholder="Nome nuovo agente, es. F. Rosso" />
                <button className="btn btn-primary md" onClick={aggiungiAgente}><Plus size={16} strokeWidth={1.5} />Aggiungi agente</button>
              </div>
            </div>
          </section>
          <section className="section">
            <div className="stack" style={{ gap: 4 }}>
              <h2 className="h2">Modalità di pagamento</h2>
              <span className="note">Proposte in "Segna pagata". Rinominando una modalità si aggiornano anche i pagamenti già registrati; rimuovendola, quei pagamenti la conservano.</span>
            </div>
            <div className="card">
              {config.modalita.map((m, i) => {
                const r = rinomina?.kind === 'modalita' && rinomina.old === m ? rinomina : null;
                const n = usoModalita(data.pratiche, m);
                return (
                  <div key={m} className="set-row">
                    {r ? campoRinomina(r) : (
                      <>
                        <div className="avatar"><Wallet size={16} strokeWidth={1.5} /></div>
                        <span className="set-name">{m}</span>
                        <span className="small muted">{n === 1 ? '1 pagamento' : n ? `${n} pagamenti` : 'non ancora usata'}</span>
                        <button className="link" onClick={() => setRinomina({ kind: 'modalita', old: m, val: m })}>Rinomina</button>
                        <button className="link muted" onClick={() => salva({ config: { ...config, modalita: config.modalita.filter(x => x !== m) } }, `Modalità "${m}" rimossa`)}>Rimuovi</button>
                        <Sposta i={i} n={config.modalita.length} nome={m} onSposta={delta => salva({ config: { ...config, modalita: sposta(config.modalita, i, delta) } })} />
                      </>
                    )}
                  </div>
                );
              })}
              {config.modalita.length === 0 && <div className="set-row"><span className="note">Nessuna modalità: i pagamenti verranno registrati come "Non indicata".</span></div>}
              <div className="set-foot">
                <input className="input h36" value={nuovaModalita} onChange={e => setNuovaModalita(e.target.value)} onKeyDown={e => e.key === 'Enter' && aggiungiModalita()} placeholder="Nuova modalità, es. PayPal" />
                <button className="btn btn-primary md" onClick={aggiungiModalita}><Plus size={16} strokeWidth={1.5} />Aggiungi modalità</button>
              </div>
            </div>
          </section>
          <section className="section">
            <div className="stack" style={{ gap: 4 }}>
              <h2 className="h2">Voci di addebito</h2>
              <span className="note">Voci proposte in "Aggiungi voce", distinte per tipo di pratica. Le voci rimosse restano sulle pratiche già registrate.</span>
            </div>
            <div className="seg start">
              {TIPI.map(t => <button key={t} className={`wide${tipoVoci === t ? ' on' : ''}`} onClick={() => {
                setTipoVoci(t);
                setRinomina(null);
              }}>{t}</button>)}
            </div>
            <div className="card">
              {config.voci[tipoVoci].map((v, i) => {
                const r = rinomina?.kind === 'voce' && rinomina.tipo === tipoVoci && rinomina.old === v ? rinomina : null;
                const n = usoVoce(tipoVoci, v);
                return (
                  <div key={v} className="set-row v">
                    {r ? campoRinomina(r) : (
                      <>
                        <span className="set-name">{v}</span>
                        {i === 0 && <span className="pill" style={{ background: 'var(--bosco-50)', color: 'var(--bosco-600)' }}>Voce principale</span>}
                        <span className="small muted">{n === 1 ? 'usata 1 volta' : n ? `usata ${n} volte` : 'non ancora usata'}</span>
                        {i !== 0 && (
                          <>
                            <button className="link" onClick={() => setRinomina({ kind: 'voce', tipo: tipoVoci, old: v, val: v })}>Rinomina</button>
                            <button className="link muted" onClick={() => salva({ config: { ...config, voci: { ...config.voci, [tipoVoci]: config.voci[tipoVoci].filter(x => x !== v) } } }, `Voce "${v}" rimossa`)}>Rimuovi</button>
                            <Sposta i={i} n={config.voci[tipoVoci].length} primo={1} nome={v} onSposta={delta => salva({ config: { ...config, voci: { ...config.voci, [tipoVoci]: sposta(config.voci[tipoVoci], i, delta) } } })} />
                          </>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
              <div className="set-foot">
                <input className="input h36" value={nuovaVoce} onChange={e => setNuovaVoce(e.target.value)} onKeyDown={e => e.key === 'Enter' && aggiungiVoce()} placeholder={`Nuova voce per ${tipoVoci}, es. Tessera associativa`} />
                <button className="btn btn-primary md" onClick={aggiungiVoce}><Plus size={16} strokeWidth={1.5} />Aggiungi voce</button>
              </div>
            </div>
            <span className="small muted">La voce principale (Provvigione o Onorario) è quella su cui si calcola la provvigione concordata e non può essere modificata.</span>
          </section>
          <section className="section">
            <div className="stack" style={{ gap: 4 }}>
              <h2 className="h2">Preferenze</h2>
              <span className="note">Promemoria in Panoramica, elenco pratiche e gestione delle fatture.</span>
            </div>
            <div className="card">
              <div className="pref-row">
                <span style={{ fontSize: 15 }}>Giorni di preavviso per le rate da fatturare</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input className="input h36" style={{ width: 72, textAlign: 'right' }} inputMode="numeric" value={giorni} onChange={e => setGiorni(e.target.value.replace(/\D/g, ''))} onBlur={salvaGiorni} onKeyDown={e => e.key === 'Enter' && salvaGiorni()} />
                  <span className="note">gg</span>
                </div>
              </div>
              <div className="pref-row">
                <label className="check"><input type="checkbox" checked={data.preferenze.nascondiConcluse} onChange={e => salvaPreferenze({ nascondiConcluse: e.target.checked })} />Nascondi dall'elenco le pratiche interamente incassate</label>
              </div>
              <div className="pref-row">
                <label className="check"><input type="checkbox" checked={data.preferenze.mostraAgente} onChange={e => salvaPreferenze({ mostraAgente: e.target.checked })} />Mostra la colonna Agente nell'elenco pratiche</label>
              </div>
              <div className="pref-row">
                <label className="check" style={{ alignItems: 'flex-start' }}>
                  <input type="checkbox" style={{ marginTop: 3 }} checked={data.preferenze.usaFatture} onChange={e => ctx.commit({ ...data, preferenze: { ...data.preferenze, usaFatture: e.target.checked } }, e.target.checked ? 'Gestione fatture attivata' : 'Gestione fatture disattivata')} />
                  <span className="stack" style={{ gap: 2 }}>
                    <span>Registra anche le fatture (numero e data)</span>
                    <span className="note">Disattivato: ogni voce è solo "Da pagare" o "Pagata". Attivato: da fatturare → fatturata → incassata.</span>
                  </span>
                </label>
              </div>
            </div>
          </section>
        </>
      )}
      {tab === 'scadenziario' && <ImpostazioniScadenziario ctx={ctx} />}
      {tab === 'progetti' && <ImpostazioniProgetti ctx={ctx} />}
      {tab === 'rubrica' && (
        <Elenco
          titolo="Rubrica — Sottocategorie dei contatti «Altro»"
          placeholder="Nuova sottocategoria (es. Amministratore di condominio)"
          descr="Si assegnano nella scheda della persona quando ha il ruolo «Altro» e servono a filtrare la Rubrica e nella ricerca (Ctrl+K). Rinominare o togliere una sottocategoria non cambia i contatti già classificati."
          voci={ctx.data.rubricaCfg.categorie}
          onChange={(categorie, digitazione) => ctx.mutate(d => ({ ...d, rubricaCfg: { ...d.rubricaCfg, categorie } }), { differito: !!digitazione })}
        />
      )}
      {tab === 'locazioni' && <ImpostazioniLocazioni ctx={ctx} />}
      {tab === 'compravendite' && <ImpostazioniCompravendite ctx={ctx} />}
      {tab === 'fisco' && <ImpostazioniFisco ctx={ctx} />}
      {tab === 'posta' && <ImpostazioniPosta ctx={ctx} />}
      {tab === 'ai' && <ImpostazioniAssistente ctx={ctx} />}
      {tab === 'dati' && (
        <section className="section">
          <div className="stack" style={{ gap: 4 }}>
            <h2 className="h2">Dati</h2>
            <span className="note">L'archivio è un file SQLite sul computer. Ogni giorno, all'avvio, ne viene salvata una copia nella cartella backup (conservate le ultime 30); al primo avvio dopo un aggiornamento del programma ne viene salvata un'altra in backup\aggiornamenti (conservate le ultime 10).</span>
          </div>
          <div className="card">
            <div className="pref-row">
              <div className="stack">
                <span style={{ fontSize: 15 }}>File dati</span>
                <span className="mono" style={{ wordBreak: 'break-all' }}>{dbPath}</span>
              </div>
              {isDesktop && <button className="btn btn-secondary sm" onClick={() => api.openDataFolder()}>Apri cartella</button>}
            </div>
            {isDesktop && (
              <div className="pref-row" style={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                <button className="btn btn-primary sm" onClick={async () => {
                  if (await api.exportBackup())
                    ctx.toast('Backup salvato');
                }}>Esporta backup…</button>
                <button className="btn btn-secondary sm" onClick={ripristinaBackup}>Ripristina da backup…</button>
                <button className="btn btn-secondary sm" onClick={async () => {
                  if (await api.exportCsv())
                    ctx.toast('Esportazione CSV completata');
                }}>Esporta voci in CSV…</button>
              </div>
            )}
            {data.pratiche.length === 0 && (
              <div className="pref-row">
                <span className="note">L'archivio è vuoto. Per provare l'applicazione si possono caricare pratiche, attività, progetti e locazioni di esempio.</span>
                <button className="btn btn-secondary sm" onClick={() => {
                  const pratiche = seed();
                  ctx.commit({
                    ...data,
                    pratiche,
                    progetti: data.progetti.length ? data.progetti : seedProgetti(),
                    loc: data.loc.contratti.length ? data.loc : seedLocazioni(ctx.today),
                    cv: data.cv.length ? data.cv : seedCompravendite(ctx.today, data.cvCfg),
                    attivita: data.attivita.length ? data.attivita : seedAttivita(pratiche, ctx.today),
                  }, 'Dati di esempio caricati');
                }}>Carica dati di esempio</button>
              </div>
            )}
          </div>
        </section>
      )}
      {tab === 'dati' && isDesktop && api.aggiornamenti && <Aggiornamenti ctx={ctx} />}
      {tab === 'dati' && isDesktop && api.backupAuto && <BackupAutomatico ctx={ctx} />}
    </div>
  );
}

type ApiBackupAuto = NonNullable<Api['backupAuto']>;
type StatoBackup = Awaited<ReturnType<ApiBackupAuto['get']>>;

/** Backup automatico in una cartella scelta (OneDrive, Dropbox, disco esterno…). */
/** Versione in uso e controllo manuale degli aggiornamenti. */
function Aggiornamenti({ ctx }: { ctx: Ctx }) {
  const [esito, setEsito] = useState<EsitoControllo | null>(null);
  const [inCorso, setInCorso] = useState(false);
  const controlla = async () => {
    if (!api.aggiornamenti)
      return;
    setInCorso(true);
    const r = await api.aggiornamenti.controlla();
    setEsito(r);
    setInCorso(false);
    if (r.nuovo)
      ctx.mostraAggiornamento(r.nuovo);
  };
  useEffect(() => {
    void controlla();
  }, []);
  return (
    <section className="section">
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="h2">Aggiornamenti</h2>
        <span className="note">All'avvio e più volte al giorno il programma controlla se è uscita una nuova versione e la propone; l'installazione salva prima una copia dell'archivio.</span>
      </div>
      <div className="card">
        <div className="pref-row">
          <div className="stack">
            <span style={{ fontSize: 15 }}>Versione in uso{esito ? ` · ${esito.versione}` : ''}</span>
            <span className="small muted">
              {inCorso ? 'Controllo in corso…' : esito?.errore ? esito.errore : esito?.nuovo ? `Disponibile la versione ${esito.nuovo.versione}.` : esito ? 'È installata l\'ultima versione.' : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {esito?.nuovo && <button className="btn btn-primary sm" onClick={() => esito.nuovo && ctx.mostraAggiornamento(esito.nuovo)}>Installa la {esito.nuovo.versione}</button>}
            <button className="btn btn-secondary sm" disabled={inCorso} onClick={controlla}>Controlla ora</button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function BackupAutomatico({ ctx }: { ctx: Ctx }) {
  const [stato, setStato] = useState<StatoBackup | null>(null);
  const [inCorso, setInCorso] = useState(false);
  const backup = api.backupAuto;
  useEffect(() => {
    api.backupAuto?.get().then(setStato);
  }, []);
  if (!stato || !backup)
    return null;
  const imposta = async (patch: Parameters<ApiBackupAuto['set']>[0]) => setStato(await backup.set(patch));
  const scegliCartella = async () => {
    const cartella = await backup.cartella();
    // alla prima scelta della cartella il backup si attiva da solo
    if (cartella)
      await imposta({ cartella, ...(stato.cartella ? {} : { attivo: true }) });
  };
  const esegui = async () => {
    setInCorso(true);
    const r = await backup.esegui();
    setStato(r);
    setInCorso(false);
    ctx.toast(r.errore ? 'Backup non riuscito' : 'Backup eseguito');
  };
  const ultimo = stato.ultimo ? new Date(stato.ultimo).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;
  return (
    <section className="section">
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="h2">Backup automatico</h2>
        <span className="note">Una copia completa dell'archivio viene salvata da sola nella cartella scelta, ad esempio in OneDrive o Dropbox (così resta al sicuro anche se il computer si guasta) o su un disco esterno. Funziona anche con il programma ridotto nell'area di notifica.</span>
      </div>
      <div className="card">
        <Riga titolo="Backup automatico" descr={stato.attivo ? 'Attivo' : 'Disattivato'}>
          <button className={`switch${stato.attivo ? ' on' : ''}`} role="switch" aria-checked={stato.attivo} aria-label="Backup automatico" disabled={!stato.cartella} style={stato.cartella ? undefined : { opacity: 0.4, cursor: 'default' }} onClick={() => imposta({ attivo: !stato.attivo })}><span /></button>
        </Riga>
        <Riga titolo="Cartella" descr={stato.cartella ? (stato.esiste ? stato.cartella : `${stato.cartella} — non raggiungibile`) : 'Nessuna cartella scelta'}>
          {stato.cartella && stato.esiste && <button className="btn btn-secondary sm" onClick={() => backup.apri()}>Apri</button>}
          <button className="btn btn-secondary sm" onClick={scegliCartella}>{stato.cartella ? 'Cambia…' : 'Scegli cartella…'}</button>
        </Riga>
        <Riga titolo="Frequenza">
          <div className="seg-soft">
            {(['giornaliero', 'settimanale'] as const).map(f => <button key={f} className={stato.frequenza === f ? 'on' : ''} onClick={() => imposta({ frequenza: f })}>{f === 'giornaliero' ? 'Ogni giorno' : 'Ogni settimana'}</button>)}
          </div>
        </Riga>
        <Riga titolo="Copie da conservare" descr="Le più vecchie vengono eliminate dalla cartella.">
          <Num value={stato.copie} w={80} onChange={v => v != null && v >= 1 && imposta({ copie: Math.round(v) })} />
        </Riga>
        <Riga titolo="Ultimo backup" descr={stato.errore ? `Non riuscito: ${stato.errore}` : ultimo ? `Eseguito il ${ultimo}` : 'Non ancora eseguito'}>
          <button className="btn btn-primary sm" disabled={!stato.cartella || inCorso} onClick={esegui}>Esegui ora</button>
        </Riga>
      </div>
    </section>
  );
}
