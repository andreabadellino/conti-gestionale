// Impostazioni → Locazioni: tipi di adempimento, opzioni, elenchi, aliquote IMU, modelli di contratto e dati.
import { useState } from 'react';
import { Plus, Trash } from 'lucide-react';
import type { Ctx } from '../App';
import { uid } from '../logic';
import { locCfgDefault, locVuote } from '../locazioni';
import type { LocazioniCfg } from '../types';
import { Num } from './ProgettoEditor';
import { Elenco, Riga } from './ImpostazioniProgetti';
import { ImpostazioniModelli } from './ImpostazioniModelli';

type AliquotaImu = LocazioniCfg['aliquoteImu'][number];

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

const MESI_NOMI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI_MESE = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const GRIGLIA_ALIQUOTE = 'minmax(0,1fr) 110px 130px 40px';

export function ImpostazioniLocazioni({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const cfg = data.locCfg;
  const loc = data.loc;
  const [nuovoTipo, setNuovoTipo] = useState('');
  const salva = (patch: Partial<LocazioniCfg>, differito = true, toast?: string) =>
    ctx.mutate((d) => ({ ...d, locCfg: { ...d.locCfg, ...patch } }), { differito, toast });

  /** Adempimenti registrati di un tipo, in tutti i contratti. */
  const usati = (key: string) => loc.contratti.reduce((n, c) => n + c.adempimenti.filter((a) => a.tipo === key).length, 0);
  /** Elimina un tipo: gli adempimenti registrati diventano personalizzati con la stessa descrizione. */
  const eliminaTipo = (key: string, etichetta: string) =>
    ctx.mutate(
      (d) => ({
        ...d,
        locCfg: { ...d.locCfg, adempimenti: d.locCfg.adempimenti.filter((a) => a.key !== key) },
        loc: {
          ...d.loc,
          contratti: d.loc.contratti.map((c) => ({
            ...c,
            adempimenti: c.adempimenti.map((a) => (a.tipo === key ? { ...a, tipo: 'custom', etichetta } : a)),
          })),
        },
      }),
      { toast: `Tipo "${etichetta}" eliminato` },
    );
  const aggiungiTipo = () => {
    const label = nuovoTipo.trim();
    if (label && !cfg.adempimenti.some((a) => a.label.toLowerCase() === label.toLowerCase())) {
      salva({ adempimenti: [...cfg.adempimenti, { key: `k${uid().slice(0, 8)}`, label }] }, false);
      setNuovoTipo('');
    }
  };
  const aggiornaAliquota = (indice: number, patch: Partial<AliquotaImu>) =>
    salva({ aliquoteImu: cfg.aliquoteImu.map((a, i) => (i === indice ? { ...a, ...patch } : a)) });

  return (
    <>
      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Locazioni — Adempimenti'}</h2>
          <span className="note">{'Tipi proposti quando si aggiunge un adempimento a un contratto. Eliminando un tipo, gli adempimenti già registrati conservano la descrizione.'}</span>
        </div>
        <div className="card">
          {cfg.adempimenti.map((t, i) => {
            const n = usati(t.key);
            return (
              <div key={t.key} className="pref-row" style={{ padding: '8px 20px' }}>
                <input
                  className="input h36"
                  style={{ flex: 1 }}
                  value={t.label}
                  placeholder="Descrizione"
                  onChange={(e) => salva({ adempimenti: cfg.adempimenti.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                />
                <span className="pill" style={{ background: 'var(--paper-100)', color: 'var(--ink-600)', width: 110, textAlign: 'center' }}>
                  {n === 1 ? '1 registrato' : `${n} registrati`}
                </span>
                <button className="icon-btn" aria-label={`Elimina ${t.label}`} title="Elimina" disabled={cfg.adempimenti.length <= 1} onClick={() => eliminaTipo(t.key, t.label)}>
                  <Trash size={15} strokeWidth={1.5} />
                </button>
              </div>
            );
          })}
          <div className="set-foot">
            <input className="input h36" value={nuovoTipo} onChange={(e) => setNuovoTipo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && aggiungiTipo()} placeholder="Nuovo tipo di adempimento" />
            <button className="btn btn-primary md" onClick={aggiungiTipo}>
              <Plus size={16} strokeWidth={1.5} />
              {'Aggiungi'}
            </button>
          </div>
        </div>
        <div className="card">
          <Riga titolo="Termine per la registrazione" descr="Giorni dalla decorrenza entro cui va registrato un nuovo contratto (adempimento creato in automatico).">
            <Num value={cfg.giorniRegistrazione} w={80} onChange={(n) => salva({ giorniRegistrazione: Math.max(0, Math.min(365, Math.round(n ?? 0))) })} />
            <span className="note">{'giorni'}</span>
          </Riga>
          <Riga
            titolo="Annualità automatiche"
            descr="Completando l'imposta di registro annuale o l'adeguamento ISTAT viene creata l'annualità successiva (fino alla scadenza del contratto)."
          >
            <Switch label="Annualità automatiche" on={cfg.ricorrenti} onChange={(ricorrenti) => salva({ ricorrenti }, false)} />
          </Riga>
          <Riga titolo="Notifiche di Windows" descr="Avviso il giorno della scadenza e 7 giorni prima. Usa le impostazioni di avvio dello Scadenziario.">
            <Switch
              label="Notifiche adempimenti"
              on={cfg.notifiche}
              onChange={(v) => salva({ notifiche: v }, false, v ? 'Notifiche adempimenti attivate' : 'Notifiche adempimenti disattivate')}
            />
          </Riga>
          <Riga titolo="Riepilogo all'apertura" descr="Al primo avvio della giornata mostra canoni non pagati, disdette da inviare entro 30 giorni e imposte o registrazioni da fare entro la settimana.">
            <Switch label="Riepilogo all'apertura" on={cfg.avvisoAvvio} onChange={(avvisoAvvio) => salva({ avvisoAvvio }, false)} />
          </Riga>
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Locazioni — Disdetta e rinnovi'}</h2>
          <span className="note">Per ogni tipologia di contratto: mesi di preavviso per la disdetta (il promemoria "Termine per la disdetta" cade a questa distanza dalla scadenza) e durata del rinnovo proposto. Una tipologia senza riga trova la regola per somiglianza (4+4, 3+2, transitorio, commerciale, foresteria, box).</span>
        </div>
        <div className="card">
          <div className="thead" style={{ gridTemplateColumns: 'minmax(0,1fr) 110px 120px 40px', padding: '10px 20px' }}><span>Tipologia</span><span>Preavviso (mesi)</span><span>Rinnovo (anni)</span><span /></div>
          {cfg.regole.map((r, i) => (
            <div key={i} className="trow" style={{ gridTemplateColumns: 'minmax(0,1fr) 110px 120px 40px', padding: '6px 20px' }}>
              <input className="input h36" value={r.tipo} title={r.primaScadenza} onChange={e => salva({ regole: cfg.regole.map((x, j) => (j === i ? { ...x, tipo: e.target.value } : x)) })} />
              <Num value={r.mesi} w={90} onChange={n => salva({ regole: cfg.regole.map((x, j) => (j === i ? { ...x, mesi: Math.max(0, Math.min(24, Math.round(n ?? 0))) } : x)) })} />
              <Num value={r.rinnovoAnni} w={90} onChange={n => salva({ regole: cfg.regole.map((x, j) => (j === i ? { ...x, rinnovoAnni: Math.max(0, Math.min(12, Math.round(n ?? 0))) } : x)) })} />
              <button className="icon-btn" aria-label={`Togli ${r.tipo}`} onClick={() => salva({ regole: cfg.regole.filter((_, j) => j !== i) }, false)}><Trash size={15} strokeWidth={1.5} /></button>
            </div>
          ))}
          <div className="set-foot">
            <button className="btn btn-secondary md" onClick={() => salva({ regole: [...cfg.regole, { tipo: '', mesi: 3, rinnovoAnni: 0, primaScadenza: 'Verificare il preavviso previsto dal contratto.', scadenzeSuccessive: 'Verificare il preavviso previsto dal contratto.' }] }, false)}>
              <Plus size={16} strokeWidth={1.5} />Aggiungi tipologia
            </button>
            <button className="link muted" onClick={() => salva({ regole: locCfgDefault().regole }, false, 'Regole predefinite ripristinate')}>Ripristina predefinite</button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Locazioni — Gestione degli incassi'}</h2>
          <span className="note">Valori proposti quando si attiva la gestione degli incassi in un contratto (modificabili contratto per contratto).</span>
        </div>
        <div className="card">
          <Riga titolo="Compenso dell'agenzia" descr="Percentuale sul canone incassato oppure importo fisso mensile.">
            <select className="select sm" value={cfg.gestioneDefault.compensoTipo} onChange={e => salva({ gestioneDefault: { ...cfg.gestioneDefault, compensoTipo: e.target.value as 'percentuale' | 'fisso' } }, false)}>
              <option value="percentuale">% del canone</option>
              <option value="fisso">€ al mese</option>
            </select>
            <Num value={cfg.gestioneDefault.compenso} w={80} onChange={n => salva({ gestioneDefault: { ...cfg.gestioneDefault, compenso: Math.max(0, n ?? 0) } })} />
          </Riga>
          <Riga titolo="Giorno di pagamento" descr="Il canone si considera scaduto dopo questo giorno del mese.">
            <Num value={cfg.gestioneDefault.giorno} w={80} onChange={n => salva({ gestioneDefault: { ...cfg.gestioneDefault, giorno: Math.max(1, Math.min(28, Math.round(n ?? 5))) } })} />
          </Riga>
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Locazioni — Spese e conguaglio'}</h2>
          <span className="note">L'acconto spese mensile si imposta nel contratto; il conguaglio si fa per anno solare dalla scheda del contratto.</span>
        </div>
        <div className="card">
          <Riga titolo="Promemoria del conguaglio" descr="Per i contratti con acconto spese crea l'adempimento «Conguaglio spese» dell'anno, con scadenza in questo giorno dell'anno successivo.">
            <span className="note">entro il</span>
            <Num value={+cfg.conguaglioEntro.slice(3)} w={64} onChange={n => {
              const g = Math.max(1, Math.min(31, Math.round(n ?? 31)));
              salva({ conguaglioEntro: `${cfg.conguaglioEntro.slice(0, 2)}-${String(Math.min(g, GIORNI_MESE[+cfg.conguaglioEntro.slice(0, 2) - 1])).padStart(2, '0')}` });
            }} />
            <select className="select sm" value={cfg.conguaglioEntro.slice(0, 2)} onChange={e => {
              const g = Math.min(+cfg.conguaglioEntro.slice(3), GIORNI_MESE[+e.target.value - 1]);
              salva({ conguaglioEntro: `${e.target.value}-${String(g).padStart(2, '0')}` }, false);
            }}>
              {MESI_NOMI.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
            </select>
          </Riga>
        </div>
      </section>
      <Elenco
        titolo="Locazioni — Voci delle spese"
        placeholder="Nuova voce (es. Manutenzione verde)"
        descr="Proposte quando si inseriscono le spese effettive del conguaglio (si può sempre scrivere una voce diversa)."
        voci={cfg.vociSpese}
        onChange={(vociSpese, digitazione) => salva({ vociSpese }, !!digitazione)}
      />

      <Elenco
        titolo="Locazioni — Tipologie di contratto"
        placeholder="Nuova tipologia (es. Residenziale 4+4)"
        minimo={1}
        descr={'Scelte nel modulo del contratto. Se il nome contiene "4+4", "3+2" o "18 mesi" la scadenza viene proposta in automatico.'}
        voci={cfg.tipiContratto}
        onChange={(tipiContratto, digitazione) => salva({ tipiContratto }, !!digitazione)}
      />
      <Elenco
        titolo="Locazioni — Tipologie di immobile"
        placeholder="Nuova tipologia"
        minimo={1}
        descr="Scelte nel modulo dell'immobile."
        voci={cfg.tipologieImmobile}
        onChange={(tipologieImmobile, digitazione) => salva({ tipologieImmobile }, !!digitazione)}
      />
      <Elenco
        titolo="Locazioni — Classi energetiche"
        placeholder="Nuova classe"
        minimo={1}
        descr="Scelte nel modulo dell'immobile."
        voci={cfg.classiEnergetiche}
        onChange={(classiEnergetiche, digitazione) => salva({ classiEnergetiche }, !!digitazione)}
      />

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Locazioni — Aliquote IMU'}</h2>
          <span className="note">{"Aliquota per comune e anno (‰). Usata per stimare l'IMU degli immobili; con più anni per lo stesso comune vale il più recente."}</span>
        </div>
        <div className="card">
          <div className="thead plain" style={{ gridTemplateColumns: GRIGLIA_ALIQUOTE, padding: '10px 20px' }}>
            <span>{'Comune'}</span>
            <span>{'Anno'}</span>
            <span>{'Aliquota ‰'}</span>
            <span />
          </div>
          {cfg.aliquoteImu.map((a, i) => (
            <div key={i} className="trow" style={{ gridTemplateColumns: GRIGLIA_ALIQUOTE, padding: '8px 20px' }}>
              <input className="input h36" value={a.comune} onChange={(e) => aggiornaAliquota(i, { comune: e.target.value })} placeholder="Comune" />
              <Num value={a.anno} onChange={(n) => aggiornaAliquota(i, { anno: Math.round(n ?? 0) })} />
              <Num value={a.aliquota} onChange={(n) => aggiornaAliquota(i, { aliquota: n ?? 0 })} />
              <button className="icon-btn" aria-label="Rimuovi aliquota" onClick={() => salva({ aliquoteImu: cfg.aliquoteImu.filter((_, j) => j !== i) }, false)}>
                <Trash size={15} strokeWidth={1.5} />
              </button>
            </div>
          ))}
          <div className="set-foot">
            <button className="btn btn-secondary md" onClick={() => salva({ aliquoteImu: [...cfg.aliquoteImu, { comune: '', anno: +today.slice(0, 4), aliquota: 10.6 }] }, false)}>
              <Plus size={16} strokeWidth={1.5} />
              {'Aggiungi aliquota'}
            </button>
          </div>
        </div>
      </section>

      <ImpostazioniModelli ctx={ctx} />

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Locazioni — Dati'}</h2>
          <span className="note">{'Contratti, immobili e anagrafiche sono salvati nello stesso archivio delle pratiche e inclusi nei backup.'}</span>
        </div>
        <div className="card">
          {loc.contratti.length + loc.immobili.length + loc.proprietari.length + loc.inquilini.length === 0 ? (
            <Riga titolo="Dati di esempio" descr="Proprietari, immobili, inquilini e contratti dimostrativi per provare la sezione.">
              <button className="btn btn-secondary sm" onClick={() => ctx.loc.esempi()}>{'Carica esempi'}</button>
            </Riga>
          ) : (
            <Riga
              titolo="Elimina tutte le locazioni"
              descr={`${loc.contratti.length} contratti, ${loc.immobili.length} immobili, ${loc.proprietari.length} proprietari, ${loc.inquilini.length} inquilini.`}
            >
              <button
                className="btn btn-secondary sm"
                style={{ color: 'var(--danger)' }}
                onClick={() =>
                  ctx.openModal({
                    kind: 'conferma',
                    f: {
                      titolo: 'Eliminare tutte le locazioni?',
                      ok: 'Elimina tutto',
                      testo: "Contratti, adempimenti, immobili e anagrafiche verranno eliminati definitivamente. Il backup giornaliero conserva lo stato all'ultimo avvio.",
                    },
                    azione: () =>
                      ctx.mutate(
                        (d) => ({ ...d, loc: locVuote(), attivita: d.attivita.map((a) => (a.contrattoId ? { ...a, contrattoId: '' } : a)) }),
                        { toast: 'Locazioni eliminate' },
                      ),
                  })
                }
              >
                {'Elimina tutto…'}
              </button>
            </Riga>
          )}
          <Riga titolo="Impostazioni predefinite" descr="Riporta elenchi, aliquote e opzioni delle locazioni ai valori iniziali (i modelli di contratto restano).">
            <button
              className="btn btn-secondary sm"
              onClick={() =>
                ctx.mutate(
                  (d) => {
                    const def = locCfgDefault();
                    const etichette = new Map(d.locCfg.adempimenti.map((a) => [a.key, a.label]));
                    const chiavi = new Set(def.adempimenti.map((a) => a.key));
                    // gli adempimenti di tipi non più previsti diventano personalizzati
                    return {
                      ...d,
                      locCfg: { ...def, modelli: d.locCfg.modelli },
                      loc: {
                        ...d.loc,
                        contratti: d.loc.contratti.map((c) => ({
                          ...c,
                          adempimenti: c.adempimenti.map((a) =>
                            a.tipo !== 'custom' && !chiavi.has(a.tipo) ? { ...a, tipo: 'custom', etichetta: etichette.get(a.tipo) || a.tipo } : a,
                          ),
                        })),
                      },
                    };
                  },
                  { toast: 'Impostazioni delle locazioni ripristinate' },
                )
              }
            >
              {'Ripristina'}
            </button>
          </Riga>
        </div>
      </section>
    </>
  );
}
