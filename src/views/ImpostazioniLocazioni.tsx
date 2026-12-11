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
        </div>
      </section>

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
