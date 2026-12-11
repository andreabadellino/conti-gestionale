// Impostazioni → Attività: liste e sezioni, valori proposti, etichette, modelli, regole, notifiche e dati.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import { ImpostazioniAutomazioni } from './ImpostazioniAutomazioni';
import { importaTodoManuale } from './ImportaTodo';
import type { Ctx } from '../App';
import { api, isDesktop } from '../api';
import { uid } from '../logic';
import { PALETTE, PALETTE_KEYS, PRIO, PRIO_KEYS, REM_KEYS, esportaJson, importaJson } from '../scad';
import type { PaletteKey, ScadenziarioCfg } from '../types';

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

function RigaPref({ titolo, descr, children }: { titolo: string; descr?: string; children?: ReactNode }) {
  return (
    <div className="pref-row">
      <div className="stack" style={{ gap: 2 }}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>{titolo}</span>
        {descr && <span className="note">{descr}</span>}
      </div>
      <div style={{ flex: 'none' }}>{children}</div>
    </div>
  );
}

/** Pulsanti con conferma a doppio clic: il primo arma l'azione (per 4 secondi), il secondo la esegue. */
function useConferma() {
  const [armato, setArmato] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (chiave: string, azione: () => void) => ({
    attiva: armato === chiave,
    click: () => {
      if (armato === chiave) {
        setArmato(null);
        azione();
      } else {
        setArmato(chiave);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setArmato(null), 4000);
      }
    },
  });
}

const GRIGLIA_CATEGORIE = '196px minmax(0,1fr) 330px';

export function ImpostazioniScadenziario({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const cfg = data.scad;
  const [nuova, setNuova] = useState('');
  const [aperta, setAperta] = useState<string | null>(null);
  const [nuovaSez, setNuovaSez] = useState('');
  const conferma = useConferma();
  const salva = (patch: Partial<ScadenziarioCfg>, differito = false, toast?: string) =>
    ctx.mutate((d) => ({ ...d, scad: { ...d.scad, ...patch } }), { differito, toast });

  const aggiungiCategoria = () => {
    const label = nuova.trim();
    if (!label) return;
    const usate = cfg.cats.map((c) => c.palette);
    // primo colore non ancora usato
    const palette: PaletteKey = PALETTE_KEYS.find((k) => !usate.includes(k)) || 'pietra';
    salva({ cats: [...cfg.cats, { id: `c${uid().slice(0, 8)}`, label, palette, sezioni: [], board: 'stato' }] }, false, `Lista "${label}" aggiunta`);
    setNuova('');
  };
  const contaAttivita = (cat: string) => data.attivita.filter((a) => a.cat === cat).length;
  const completate = data.attivita.filter((a) => a.status === 'done').length;

  const esporta = async () => {
    if (await api.exportAttivita(esportaJson(data.attivita, data.pratiche, cfg))) ctx.toast('Attività esportate');
  };
  const importa = async () => {
    const r = await api.importAttivita();
    if (r) {
      if ('error' in r) return ctx.toast(r.error);
      try {
        const { attivita, cfg: scad } = importaJson(r.json, data.pratiche, cfg, data.progetti.map((p) => p.id), data.loc.contratti.map((c) => c.id));
        ctx.mutate((d) => ({ ...d, attivita, scad }), { toast: `Importate ${attivita.length} attività` });
      } catch (err) {
        ctx.toast(err instanceof Error ? err.message : 'Il file selezionato non è valido.');
      }
    }
  };

  return (
    <>
      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Attività — Liste'}</h2>
          <span className="note">{'Liste delle attività (es. Agenzia, Condomini, Rogiti), con il colore e le sezioni facoltative usate nel board.'}</span>
        </div>
        <div className="card">
          <div className="thead plain" style={{ gridTemplateColumns: GRIGLIA_CATEGORIE, padding: '10px 20px' }}>
            <span>{'Colore'}</span>
            <span>{'Nome'}</span>
            <span>{'Attività'}</span>
          </div>
          {cfg.cats.map((cat) => {
            const elimina = conferma(`cat:${cat.id}`, () => {
              const cats = cfg.cats.filter((c) => c.id !== cat.id);
              // le attività della categoria passano alla predefinita (o alla prima rimasta)
              const sostituta = cats.some((c) => c.id === cfg.defaultCat) ? cfg.defaultCat : cats[0].id;
              ctx.mutate(
                (d) => ({
                  ...d,
                  attivita: d.attivita.map((a) => (a.cat === cat.id ? { ...a, cat: sostituta } : a)),
                  scad: {
                    ...d.scad,
                    cats,
                    defaultCat: d.scad.defaultCat === cat.id ? sostituta : d.scad.defaultCat,
                    pratCat: d.scad.pratCat === cat.id ? sostituta : d.scad.pratCat,
                  },
                }),
                { toast: `Lista "${cat.label}" eliminata` },
              );
            });
            const disabled = cfg.cats.length <= 1;
            return (
              <div key={cat.id}>
              <div className="trow" style={{ gridTemplateColumns: GRIGLIA_CATEGORIE, padding: '10px 20px' }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  {PALETTE_KEYS.map((k) => (
                    <button
                      key={k}
                      className={`swatch${cat.palette === k ? ' on' : ''}`}
                      title={PALETTE[k].label}
                      aria-label={PALETTE[k].label}
                      style={{ background: PALETTE[k].bg }}
                      onClick={() => salva({ cats: cfg.cats.map((c) => (c.id === cat.id ? { ...c, palette: k } : c)) })}
                    >
                      <i style={{ background: PALETTE[k].dot }} />
                    </button>
                  ))}
                </div>
                <input
                  className="input h36"
                  value={cat.label}
                  placeholder="Nome della lista"
                  onChange={(e) => salva({ cats: cfg.cats.map((c) => (c.id === cat.id ? { ...c, label: e.target.value } : c)) }, true)}
                />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
                  <button className="btn btn-secondary xs" style={{ borderColor: 'rgba(26,23,20,0.14)', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => { setAperta(aperta === cat.id ? null : cat.id); setNuovaSez(''); }}>
                    {aperta === cat.id ? <ChevronDown size={13} strokeWidth={1.75} /> : <ChevronRight size={13} strokeWidth={1.75} />}
                    {cat.sezioni.length ? `${cat.sezioni.length} sezioni` : 'Sezioni'}
                  </button>
                  <span className="pill" style={{ background: 'var(--paper-100)', color: 'var(--ink-600)' }}>
                    {contaAttivita(cat.id)}
                    {' attività'}
                  </span>
                  <button
                    className="btn btn-secondary xs"
                    disabled={disabled}
                    style={{
                      opacity: disabled ? 0.35 : 1,
                      color: 'var(--danger)',
                      background: elimina.attiva ? 'var(--danger-bg)' : undefined,
                      borderColor: 'rgba(26,23,20,0.14)',
                    }}
                    onClick={() => !disabled && elimina.click()}
                  >
                    {elimina.attiva ? 'Conferma' : 'Elimina'}
                  </button>
                </div>
              </div>
              {aperta === cat.id && (
                <div style={{ padding: '4px 20px 14px 236px', display: 'flex', flexDirection: 'column', gap: 6, borderBottom: '1px solid rgba(26,23,20,0.08)' }}>
                  {cat.sezioni.map((z, i) => (
                    <div key={z.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        className="input h36"
                        style={{ flex: 1 }}
                        value={z.nome}
                        placeholder="Nome della sezione"
                        onChange={(e) => salva({ cats: cfg.cats.map((c) => (c.id === cat.id ? { ...c, sezioni: c.sezioni.map((x) => (x.id === z.id ? { ...x, nome: e.target.value } : x)) } : c)) }, true)}
                      />
                      <button className="icon-btn" title="Sposta su" aria-label="Sposta su" disabled={!i} onClick={() => salva({ cats: cfg.cats.map((c) => {
                        if (c.id !== cat.id) return c;
                        const s = [...c.sezioni];
                        [s[i - 1], s[i]] = [s[i], s[i - 1]];
                        return { ...c, sezioni: s };
                      }) })}>↑</button>
                      <button
                        className="icon-btn"
                        title="Elimina sezione (le attività restano nella lista)"
                        aria-label="Elimina sezione"
                        onClick={() => ctx.mutate((d) => ({
                          ...d,
                          attivita: d.attivita.map((a) => (a.sezioneId === z.id ? { ...a, sezioneId: '' } : a)),
                          scad: { ...d.scad, cats: d.scad.cats.map((c) => (c.id === cat.id ? { ...c, sezioni: c.sezioni.filter((x) => x.id !== z.id) } : c)) },
                        }))}
                      ><X size={14} strokeWidth={1.5} /></button>
                    </div>
                  ))}
                  <input
                    className="input h36 dashed"
                    value={nuovaSez}
                    onChange={(e) => setNuovaSez(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || !nuovaSez.trim()) return;
                      salva({ cats: cfg.cats.map((c) => (c.id === cat.id ? { ...c, sezioni: [...c.sezioni, { id: uid(), nome: nuovaSez.trim() }] } : c)) });
                      setNuovaSez('');
                    }}
                    placeholder="Nuova sezione (es. Da organizzare, In corso, In attesa) e Invio"
                  />
                </div>
              )}
              </div>
            );
          })}
          <div className="set-foot">
            <input className="input h36" value={nuova} onChange={(e) => setNuova(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && aggiungiCategoria()} placeholder="Nuova lista" />
            <button className="btn btn-primary md" onClick={aggiungiCategoria}>
              <Plus size={16} strokeWidth={1.5} />
              {'Aggiungi lista'}
            </button>
          </div>
        </div>
        <span className="small muted">{'Eliminando una lista, le sue attività passano alla lista predefinita.'}</span>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Attività — Nuove attività'}</h2>
          <span className="note">{"Valori proposti quando si crea un'attività."}</span>
        </div>
        <div className="card">
          <RigaPref titolo="Lista predefinita">
            <select className="select sm" value={cfg.defaultCat} onChange={(e) => salva({ defaultCat: e.target.value })}>
              {cfg.cats.map((c) => <option key={c.id} value={c.id}>{c.label || 'Senza nome'}</option>)}
            </select>
          </RigaPref>
          <RigaPref titolo="Lista per le attività collegate" descr="Usata per le attività aggiunte dalla scheda di una pratica, compravendita, contratto o progetto.">
            <select className="select sm" value={cfg.pratCat} onChange={(e) => salva({ pratCat: e.target.value })}>
              {cfg.cats.map((c) => <option key={c.id} value={c.id}>{c.label || 'Senza nome'}</option>)}
            </select>
          </RigaPref>
          <RigaPref titolo="Priorità predefinita">
            <div className="seg-soft">
              {PRIO_KEYS.map((p) => (
                <button key={p} className={cfg.defaultPrio === p ? 'on' : ''} onClick={() => salva({ defaultPrio: p })}>
                  <i className="prio-dot" style={{ background: PRIO[p].color, marginRight: 6 }} />
                  {PRIO[p].label}
                </button>
              ))}
            </div>
          </RigaPref>
          <RigaPref titolo="Promemoria predefinito">
            <select className="select sm" value={cfg.defaultReminder} onChange={(e) => salva({ defaultReminder: e.target.value })}>
              {REM_KEYS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </RigaPref>
          <RigaPref titolo="Scadenza proposta per le attività collegate" descr="Giorni da oggi, se nella frase non c'è una data.">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                className="input h36"
                style={{ width: 72, textAlign: 'right' }}
                inputMode="numeric"
                value={String(cfg.pratDays)}
                onChange={(e) => salva({ pratDays: Math.max(0, Math.min(365, parseInt(e.target.value.replace(/\D/g, '')) || 0)) }, true)}
              />
              <span className="note">{'giorni'}</span>
            </div>
          </RigaPref>
          <RigaPref titolo="Attività completate nella Lista" descr="Mostra in fondo alla Lista anche le attività completate.">
            <Switch label="Attività completate nella Lista" on={cfg.showDone} onChange={(showDone) => salva({ showDone })} />
          </RigaPref>
        </div>
      </section>

      <ImpostazioniAutomazioni ctx={ctx} />

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Attività — Notifiche'}</h2>
          <span className="note">{"Avvisi di Windows per le attività che scadono oggi e per i promemoria. Il controllo avviene all'avvio e ogni 15 minuti; ogni avviso viene inviato una sola volta al giorno."}</span>
        </div>
        <div className="card">
          <RigaPref titolo="Notifiche di Windows">
            <Switch label="Notifiche di Windows" on={cfg.notifiche} onChange={(v) => salva({ notifiche: v }, false, v ? 'Notifiche attivate' : 'Notifiche disattivate')} />
          </RigaPref>
          <RigaPref
            titolo="Avvia con Windows e resta attivo"
            descr="Il programma parte all'accesso a Windows ridotto nell'area di notifica (vicino all'orologio), così gli avvisi arrivano anche a finestra chiusa. Per chiuderlo del tutto: clic destro sull'icona → Esci."
          >
            <Switch
              label="Avvia con Windows"
              on={cfg.avvioAutomatico}
              onChange={(avvioAutomatico) => salva({ avvioAutomatico }, false, avvioAutomatico ? 'Avvio automatico attivato' : 'Avvio automatico disattivato')}
            />
          </RigaPref>
        </div>
      </section>

      <section className="section">
        <div className="stack" style={{ gap: 4 }}>
          <h2 className="h2">{'Attività — Dati'}</h2>
          <span className="note">{'Le attività sono salvate nello stesso archivio delle pratiche e incluse nei backup. Esportazione e importazione usano il formato JSON del prototipo Scadenziario.'}</span>
        </div>
        <div className="card">
          {isDesktop && (
            <RigaPref titolo="Esporta / importa attività" descr="L'importazione sostituisce tutte le attività attuali.">
              <div style={{ display: 'flex', gap: 10 }}>
                <button className="btn btn-secondary sm" onClick={esporta}>{'Esporta…'}</button>
                {(() => {
                  const imp = conferma('import', importa);
                  return (
                    <button className="btn btn-secondary sm" style={{ background: imp.attiva ? 'var(--danger-bg)' : undefined }} onClick={imp.click}>
                      {imp.attiva ? 'Conferma importazione' : 'Importa…'}
                    </button>
                  );
                })()}
              </div>
            </RigaPref>
          )}
          {isDesktop && (
            <RigaPref
              titolo="Importa dalla To-do Conti"
              descr={cfg.todo === 'fatto'
                ? 'Già importata. Importando di nuovo, le attività vengono aggiunte una seconda volta.'
                : 'Legge Documenti\\TO-DO CONTI\\dati.json (o il file che sceglierai) e aggiunge attività, liste, etichette, modelli e regole.'}
            >
              {(() => {
                const imp = conferma('todo', () => importaTodoManuale(ctx));
                return cfg.todo === 'fatto'
                  ? <button className="btn btn-secondary sm" style={{ background: imp.attiva ? 'var(--danger-bg)' : undefined }} onClick={imp.click}>{imp.attiva ? 'Conferma importazione' : 'Importa di nuovo…'}</button>
                  : <button className="btn btn-secondary sm" onClick={() => importaTodoManuale(ctx)}>{'Importa…'}</button>;
              })()}
            </RigaPref>
          )}
          <RigaPref
            titolo="Elimina attività completate"
            descr={
              completate
                ? `${completate === 1 ? '1 attività completata verrà eliminata' : `${completate} attività completate verranno eliminate`} definitivamente.`
                : 'Non risultano attività completate.'
            }
          >
            {(() => {
              const pulisci = conferma('clear', () =>
                ctx.mutate((d) => ({ ...d, attivita: d.attivita.filter((a) => a.status !== 'done') }), { toast: 'Attività completate eliminate' }),
              );
              return (
                <button
                  className="btn btn-secondary sm"
                  disabled={!completate}
                  style={{ opacity: completate ? 1 : 0.4, color: 'var(--danger)', background: pulisci.attiva ? 'var(--danger-bg)' : undefined }}
                  onClick={pulisci.click}
                >
                  {pulisci.attiva ? 'Conferma eliminazione' : 'Elimina completate'}
                </button>
              );
            })()}
          </RigaPref>
        </div>
      </section>
    </>
  );
}
