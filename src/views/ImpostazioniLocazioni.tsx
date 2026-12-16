// Impostazioni → Locazioni: tipi di adempimento, opzioni, elenchi, aliquote IMU, modelli di contratto e dati.
import { useState } from 'react';
import { Plus, Trash } from 'lucide-react';
import type { Ctx } from '../App';
import { uid } from '../logic';
import { ALIQUOTE_IMU_ZONA, aggiornaAliquote, locCfgDefault, locVuote } from '../locazioni';
import type { LocazioniCfg } from '../types';
import { Num } from './ProgettoEditor';
import { Sposta, sposta } from './Sposta';
import { Elenco, Riga } from './ImpostazioniProgetti';
import { ImpostazioniModelli } from './ImpostazioniModelli';
import { ufficiTerritoriali } from '../rli/rli';

type AliquotaImu = LocazioniCfg['aliquoteImu'][number];

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

const GRIGLIA_ALIQUOTE = 'minmax(0,1fr) 110px 130px 150px 96px';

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
  const salvaRli = (patch: Partial<LocazioniCfg['rli']>, differito = true) => salva({ rli: { ...cfg.rli, ...patch } }, differito);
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
                <Sposta i={i} n={cfg.adempimenti.length} nome={t.label} onSposta={delta => salva({ adempimenti: sposta(cfg.adempimenti, i, delta) }, false)}>
                  <button className="icon-btn" aria-label={`Elimina ${t.label}`} title="Elimina" disabled={cfg.adempimenti.length <= 1} onClick={() => eliminaTipo(t.key, t.label)}>
                    <Trash size={15} strokeWidth={1.5} />
                  </button>
                </Sposta>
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
          <div className="thead" style={{ gridTemplateColumns: 'minmax(0,1fr) 110px 120px 96px', padding: '10px 20px' }}><span>Tipologia</span><span>Preavviso (mesi)</span><span>Rinnovo (anni)</span><span /></div>
          {cfg.regole.map((r, i) => (
            <div key={i} className="trow" style={{ gridTemplateColumns: 'minmax(0,1fr) 110px 120px 96px', padding: '6px 20px' }}>
              <input className="input h36" value={r.tipo} title={r.primaScadenza} onChange={e => salva({ regole: cfg.regole.map((x, j) => (j === i ? { ...x, tipo: e.target.value } : x)) })} />
              <Num value={r.mesi} w={90} onChange={n => salva({ regole: cfg.regole.map((x, j) => (j === i ? { ...x, mesi: Math.max(0, Math.min(24, Math.round(n ?? 0))) } : x)) })} />
              <Num value={r.rinnovoAnni} w={90} onChange={n => salva({ regole: cfg.regole.map((x, j) => (j === i ? { ...x, rinnovoAnni: Math.max(0, Math.min(12, Math.round(n ?? 0))) } : x)) })} />
              <Sposta i={i} n={cfg.regole.length} nome={r.tipo} onSposta={delta => salva({ regole: sposta(cfg.regole, i, delta) }, false)}>
                <button className="icon-btn" aria-label={`Togli ${r.tipo}`} onClick={() => salva({ regole: cfg.regole.filter((_, j) => j !== i) }, false)}><Trash size={15} strokeWidth={1.5} /></button>
              </Sposta>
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
          <h2 className="h2">{'Locazioni — Invio telematico RLI'}</h2>
          <span className="note">Dati usati per creare il file del modello RLI dalla scheda del contratto. Il file si controlla, autentica e invia con Desktop Telematico.</span>
        </div>
        <div className="card">
          <Riga titolo="Chi invia" descr="Codice fiscale dell'intermediario abilitato a Entratel (agenzia o titolare), oppure del contribuente se invia in proprio.">
            <select className="select sm" value={cfg.rli.tipoFornitore} onChange={e => salvaRli({ tipoFornitore: e.target.value === '1' ? '1' : '10' }, false)}>
              <option value="10">Intermediario (10)</option>
              <option value="1">In proprio (1)</option>
            </select>
            <input className="input h36 mono" style={{ width: 190 }} placeholder="Codice fiscale" value={cfg.rli.cfFornitore} onChange={e => salvaRli({ cfFornitore: e.target.value.toUpperCase().trim() })} />
          </Riga>
          <Riga titolo="Ufficio territoriale" descr="Ufficio dell'Agenzia delle Entrate indicato nelle prime registrazioni (di solito quello della zona dell'agenzia). Sono elencati solo gli uffici attivi.">
            <select className="select sm" value={cfg.rli.ufficio} onChange={e => salvaRli({ ufficio: e.target.value }, false)}>
              <option value="">Scegli…</option>
              {ufficiTerritoriali().filter(u => !u.chiuso || u.codice === cfg.rli.ufficio).map(u => <option key={u.codice} value={u.codice}>{u.citta} ({u.prov}) · {u.codice}{u.chiuso ? ` · soppresso dal ${u.chiuso.split('-').reverse().join('/')}` : ''}</option>)}
            </select>
          </Riga>
          <Riga titolo="Conto di addebito (facoltativo)" descr="Proposto quando il file RLI ha qualcosa da pagare (imposta, bollo, sanzioni): solo in quel caso la finestra File RLI chiede l'IBAN, e lì si può cambiare. Con la cedolare secca o per il subentro non serve.">
            <input className="input h36 mono" style={{ width: 250 }} placeholder="IBAN" value={cfg.rli.iban} onChange={e => salvaRli({ iban: e.target.value.toUpperCase().replace(/\s/g, '') })} />
            <input className="input h36 mono" style={{ width: 190 }} placeholder="CF del titolare" value={cfg.rli.cfTitolareIban} onChange={e => salvaRli({ cfTitolareIban: e.target.value.toUpperCase().trim() })} />
          </Riga>
          <Riga titolo="Recapiti dell'agenzia" descr="Email e telefono usati quando nella scheda di chi presenta la richiesta mancano.">
            <input className="input h36" style={{ width: 220 }} placeholder="Email" value={cfg.rli.email} onChange={e => salvaRli({ email: e.target.value.trim() })} />
            <input className="input h36" style={{ width: 140 }} placeholder="Telefono" value={cfg.rli.telefono} onChange={e => salvaRli({ telefono: e.target.value })} />
          </Riga>
          <Riga titolo="Numero REA (facoltativo)" descr="Di solito resta vuoto. Serve solo se l'agenzia vuole presentare la registrazione come mediatore del contratto: con il numero compilato, nella finestra File RLI compare anche questa scelta.">
            <input className="input h36" style={{ width: 140 }} value={cfg.rli.rea} onChange={e => salvaRli({ rea: e.target.value.trim() })} />
          </Riga>
          <Riga titolo="Copie firmate" descr="Esemplari originali del contratto proposti per il calcolo del bollo (16 € per foglio e per copia).">
            <Num value={cfg.rli.copie} w={80} onChange={n => salvaRli({ copie: Math.max(1, Math.min(99, Math.round(n ?? 2))) })} />
          </Riga>
        </div>
      </section>

      <Elenco
        titolo="Locazioni — Voci delle spese"
        placeholder="Nuova voce (es. Manutenzione verde)"
        descr="Proposte quando si inseriscono le spese effettive del conguaglio (si può sempre scrivere una voce diversa). L'acconto spese e la data del primo conguaglio si impostano nel contratto."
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
          <span className="note">{"Aliquota «altri fabbricati» per comune e anno (‰). Usata per stimare l'IMU degli immobili; con più anni per lo stesso comune vale il più recente. Le aliquote 2026 proposte vengono dai prospetti ufficiali del Dipartimento delle Finanze; nella colonna «Concordato» l'eventuale aliquota agevolata per le abitazioni locate a canone concordato (Bra 5,5‰, Alba 5,3‰; vuota = la stessa). Per i contratti concordati la stima applica anche la riduzione di legge del 25%."}</span>
        </div>
        <div className="card">
          <div className="thead plain" style={{ gridTemplateColumns: GRIGLIA_ALIQUOTE, padding: '10px 20px' }}>
            <span>{'Comune'}</span>
            <span>{'Anno'}</span>
            <span>{'Aliquota ‰'}</span>
            <span>{'Concordato ‰'}</span>
            <span />
          </div>
          {cfg.aliquoteImu.map((a, i) => (
            <div key={i} className="trow" style={{ gridTemplateColumns: GRIGLIA_ALIQUOTE, padding: '8px 20px' }}>
              <input className="input h36" value={a.comune} onChange={(e) => aggiornaAliquota(i, { comune: e.target.value })} placeholder="Comune" />
              <Num value={a.anno} onChange={(n) => aggiornaAliquota(i, { anno: Math.round(n ?? 0) })} />
              <Num value={a.aliquota} onChange={(n) => aggiornaAliquota(i, { aliquota: n ?? 0 })} />
              <Num value={a.concordato} onChange={(n) => aggiornaAliquota(i, { concordato: n })} opzionale placeholder="Come ordinaria" />
              <Sposta i={i} n={cfg.aliquoteImu.length} nome={a.comune} onSposta={delta => salva({ aliquoteImu: sposta(cfg.aliquoteImu, i, delta) }, false)}>
                <button className="icon-btn" aria-label="Rimuovi aliquota" onClick={() => salva({ aliquoteImu: cfg.aliquoteImu.filter((_, j) => j !== i) }, false)}>
                  <Trash size={15} strokeWidth={1.5} />
                </button>
              </Sposta>
            </div>
          ))}
          <div className="set-foot">
            <button className="btn btn-secondary md" onClick={() => salva({ aliquoteImu: [...cfg.aliquoteImu, { comune: '', anno: +today.slice(0, 4), aliquota: 10.6, concordato: null }] }, false)}>
              <Plus size={16} strokeWidth={1.5} />
              {'Aggiungi aliquota'}
            </button>
            <button className="link" onClick={() => {
              const r = aggiornaAliquote(cfg.aliquoteImu, ALIQUOTE_IMU_ZONA);
              salva({ aliquoteImu: r.aliquote }, false, r.cambiate || r.aggiunte ? `Aliquote 2026: ${r.cambiate} aggiornate, ${r.aggiunte} aggiunte` : 'Aliquote già aggiornate');
            }}>Aggiorna con le aliquote 2026 di Bra, Alba e dintorni</button>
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
