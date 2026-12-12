// Impostazioni → Attività: etichette, modelli di pratica e regole automatiche.
import { Sposta, sposta } from './Sposta';
import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { Ctx } from '../ctx';
import { uid } from '../logic';
import { PALETTE, PALETTE_KEYS, PRIO, PRIO_KEYS } from '../scad';
import { AZIONI, EVENTI, fraseRegola } from '../attivita';
import type { Etichetta, ModelloAttivita, RegolaAttivita, ScadenziarioCfg } from '../types';

const testa = (titolo: string, nota: string) => (
  <div className="stack" style={{ gap: 4 }}>
    <h2 className="h2">{titolo}</h2>
    <span className="note">{nota}</span>
  </div>
);

export function ImpostazioniAutomazioni({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const cfg = data.scad;
  const [nuovaEt, setNuovaEt] = useState('');
  const salva = (patch: Partial<ScadenziarioCfg>, differito = false, toast?: string) =>
    ctx.mutate(d => ({ ...d, scad: { ...d.scad, ...patch } }), { differito, toast });
  const setEt = (id: string, p: Partial<Etichetta>, differito = false) => salva({ etichette: cfg.etichette.map(e => (e.id === id ? { ...e, ...p } : e)) }, differito);
  const setMod = (id: string, p: Partial<ModelloAttivita>, differito = false) => salva({ modelli: cfg.modelli.map(m => (m.id === id ? { ...m, ...p } : m)) }, differito);
  const setReg = (id: string, p: Partial<RegolaAttivita>, differito = false) => salva({ regole: cfg.regole.map(r => (r.id === id ? { ...r, ...p } : r)) }, differito);

  const aggiungiEt = () => {
    const nome = nuovaEt.trim().replace(/^@/, '').replace(/\s+/g, '-');
    if (!nome || cfg.etichette.some(e => e.nome.toLowerCase() === nome.toLowerCase()))
      return;
    salva({ etichette: [...cfg.etichette, { id: uid(), nome, palette: PALETTE_KEYS[cfg.etichette.length % PALETTE_KEYS.length] }] });
    setNuovaEt('');
  };

  /** Valore della regola, secondo l'azione. */
  const valore = (r: RegolaAttivita) => {
    const on = (v: string) => setReg(r.id, { value: v });
    if (r.action === 'priority')
      return (
        <select className="select sm" value={r.value} onChange={e => on(e.target.value)}>
          {PRIO_KEYS.map(p => <option key={p} value={p}>{PRIO[p].label}</option>)}
        </select>
      );
    if (r.action === 'label')
      return (
        <select className="select sm" value={r.value} onChange={e => on(e.target.value)}>
          <option value="">Scegli…</option>
          {cfg.etichette.map(e => <option key={e.id} value={e.id}>@{e.nome}</option>)}
        </select>
      );
    if (r.action === 'move')
      return (
        <select className="select sm" value={r.value} onChange={e => on(e.target.value)}>
          <option value="">Scegli…</option>
          {cfg.cats.flatMap(c => [
            <option key={c.id} value={`${c.id}|`}>{c.label}</option>,
            ...c.sezioni.map(z => <option key={z.id} value={`${c.id}|${z.id}`}>{c.label} / {z.nome}</option>),
          ])}
        </select>
      );
    if (r.action === 'date')
      return <input className="input h36" style={{ width: 70, textAlign: 'right' }} inputMode="numeric" value={r.value} onChange={e => setReg(r.id, { value: e.target.value.replace(/\D/g, '') }, true)} />;
    if (r.action === 'template')
      return (
        <select className="select sm" value={r.value} onChange={e => on(e.target.value)}>
          <option value="">Scegli…</option>
          {cfg.modelli.map(m => <option key={m.id} value={m.id}>{m.nome || 'Senza nome'}</option>)}
        </select>
      );
    return <input className="input h36" style={{ minWidth: 300 }} value={r.value} placeholder="es. Chiamare il proprietario dopodomani @telefonate" onChange={e => setReg(r.id, { value: e.target.value }, true)} />;
  };

  return (
    <>
      <section className="section">
        {testa('Attività — Etichette', "Si aggiungono a un'attività con @nome nell'inserimento rapido o dal pannello di dettaglio.")}
        <div className="card">
          {cfg.etichette.map((e, ie) => {
            const n = data.attivita.filter(a => a.labels.includes(e.id)).length;
            return (
              <div key={e.id} className="trow" style={{ gridTemplateColumns: '196px minmax(0,1fr) 250px', padding: '10px 20px' }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  {PALETTE_KEYS.map(k => (
                    <button key={k} className={`swatch${e.palette === k ? ' on' : ''}`} title={PALETTE[k].label} aria-label={PALETTE[k].label} style={{ background: PALETTE[k].bg }} onClick={() => setEt(e.id, { palette: k })}>
                      <i style={{ background: PALETTE[k].dot }} />
                    </button>
                  ))}
                </div>
                <input className="input h36" value={e.nome} onChange={ev => setEt(e.id, { nome: ev.target.value.replace(/\s+/g, '-') }, true)} />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10 }}>
                  <span className="pill" style={{ background: 'var(--paper-100)', color: 'var(--ink-600)' }}>{n} attività</span>
                  <button
                    className="btn btn-secondary xs"
                    style={{ color: 'var(--danger)', borderColor: 'rgba(26,23,20,0.14)' }}
                    onClick={() => ctx.mutate(d => ({
                      ...d,
                      attivita: d.attivita.map(a => (a.labels.includes(e.id) ? { ...a, labels: a.labels.filter(x => x !== e.id) } : a)),
                      scad: { ...d.scad, etichette: d.scad.etichette.filter(x => x.id !== e.id) },
                    }), { toast: `Etichetta @${e.nome} eliminata` })}
                  >Elimina</button>
                  <Sposta i={ie} n={cfg.etichette.length} nome={e.nome} onSposta={delta => salva({ etichette: sposta(cfg.etichette, ie, delta) }, false)} />
                </div>
              </div>
            );
          })}
          <div className="set-foot">
            <input className="input h36" value={nuovaEt} onChange={e => setNuovaEt(e.target.value)} onKeyDown={e => e.key === 'Enter' && aggiungiEt()} placeholder="Nuova etichetta" />
            <button className="btn btn-primary md" onClick={aggiungiEt}><Plus size={16} strokeWidth={1.5} />Aggiungi etichetta</button>
          </div>
        </div>
      </section>

      <section className="section">
        {testa('Attività — Modelli di pratica', "Ogni passo diventa un'attività con la sua scadenza (giorni dall'inizio). Si applicano dalla scheda di una pratica, compravendita, contratto o progetto, oppure con una regola.")}
        {cfg.modelli.map((m, im) => (
          <div key={m.id} className="card" style={{ padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input className="input h36" style={{ flex: 1, minWidth: 220, fontWeight: 500 }} value={m.nome} placeholder="Nome del modello" onChange={e => setMod(m.id, { nome: e.target.value }, true)} />
              <select className="select sm" aria-label="Lista" value={`${m.cat}|${m.sezioneId}`} onChange={e => { const [c, z] = e.target.value.split('|'); setMod(m.id, { cat: c, sezioneId: z }); }}>
                {cfg.cats.flatMap(c => [
                  <option key={c.id} value={`${c.id}|`}>{c.label}</option>,
                  ...c.sezioni.map(z => <option key={z.id} value={`${c.id}|${z.id}`}>{c.label} / {z.nome}</option>),
                ])}
              </select>
              <select className="select sm" aria-label="Priorità" value={m.prio} onChange={e => setMod(m.id, { prio: e.target.value as ModelloAttivita['prio'] })}>
                {PRIO_KEYS.map(p => <option key={p} value={p}>Priorità {PRIO[p].label.toLowerCase()}</option>)}
              </select>
              <span className="small muted">{m.usi ? `usato ${m.usi} ${m.usi === 1 ? 'volta' : 'volte'}` : ''}</span>
              <button
                className="btn btn-secondary xs"
                style={{ color: 'var(--danger)', borderColor: 'rgba(26,23,20,0.14)' }}
                onClick={() => salva({ modelli: cfg.modelli.filter(x => x.id !== m.id), regole: cfg.regole.map(r => (r.action === 'template' && r.value === m.id ? { ...r, on: false, value: '' } : r)) }, false, `Modello "${m.nome}" eliminato`)}
              >Elimina</button>
              <Sposta i={im} n={cfg.modelli.length} nome={m.nome} onSposta={delta => salva({ modelli: sposta(cfg.modelli, im, delta) }, false)} />
            </div>
            {m.passi.map((p, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="mono small muted" style={{ width: 18, textAlign: 'right' }}>{i + 1}</span>
                <input className="input h36" style={{ flex: 1 }} value={p.titolo} placeholder="Passo" onChange={e => setMod(m.id, { passi: m.passi.map((x, j) => (j === i ? { ...x, titolo: e.target.value } : x)) }, true)} />
                <span className="note">dopo</span>
                <input
                  className="input h36"
                  style={{ width: 60, textAlign: 'right' }}
                  inputMode="numeric"
                  value={String(p.offset)}
                  onChange={e => setMod(m.id, { passi: m.passi.map((x, j) => (j === i ? { ...x, offset: Math.min(999, parseInt(e.target.value.replace(/\D/g, '')) || 0) } : x)) }, true)}
                />
                <span className="note">giorni</span>
                <Sposta i={i} n={m.passi.length} nome={p.titolo} onSposta={delta => setMod(m.id, { passi: sposta(m.passi, i, delta) })}>
                  <button className="icon-btn" aria-label="Elimina passo" onClick={() => setMod(m.id, { passi: m.passi.filter((_, j) => j !== i) })}><X size={14} strokeWidth={1.5} /></button>
                </Sposta>
              </div>
            ))}
            <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setMod(m.id, { passi: [...m.passi, { titolo: '', offset: m.passi.at(-1)?.offset ?? 0 }] })}>+ Aggiungi passo</button>
          </div>
        ))}
        <button
          className="btn btn-secondary md"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => salva({ modelli: [...cfg.modelli, { id: uid(), nome: 'Nuovo modello', cat: cfg.pratCat, sezioneId: '', prio: cfg.defaultPrio, usi: 0, passi: [{ titolo: '', offset: 0 }] }] })}
        ><Plus size={16} strokeWidth={1.5} />Nuovo modello</button>
      </section>

      <section className="section">
        {testa('Attività — Regole automatiche', 'Condizione: parole del titolo, @etichetta, #lista, p1…p4, oggi, in ritardo, senza data; "&" = e, "|" = oppure, "!" = non. Vuota = tutte le attività.')}
        {cfg.regole.map((r, ir) => (
          <div key={r.id} className="card" style={{ padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: 10, opacity: r.on ? 1 : 0.7 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button className={`switch${r.on ? ' on' : ''}`} role="switch" aria-checked={r.on} aria-label="Regola attiva" onClick={() => setReg(r.id, { on: !r.on })}><span /></button>
              <input className="input h36" style={{ flex: 1, fontWeight: 500 }} value={r.nome} placeholder={fraseRegola(r, cfg)} onChange={e => setReg(r.id, { nome: e.target.value }, true)} />
              <span className="small muted">{r.runs ? `applicata ${r.runs} ${r.runs === 1 ? 'volta' : 'volte'}` : ''}</span>
              <button className="btn btn-secondary xs" style={{ color: 'var(--danger)', borderColor: 'rgba(26,23,20,0.14)' }} onClick={() => salva({ regole: cfg.regole.filter(x => x.id !== r.id) }, false, 'Regola eliminata')}>Elimina</button>
              <Sposta i={ir} n={cfg.regole.length} nome={r.nome} onSposta={delta => salva({ regole: sposta(cfg.regole, ir, delta) }, false)} />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select className="select sm" value={r.trigger} onChange={e => setReg(r.id, { trigger: e.target.value as RegolaAttivita['trigger'] })}>
                {EVENTI.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {r.trigger === 'overdue' && (
                <>
                  <input className="input h36" style={{ width: 56, textAlign: 'right' }} inputMode="numeric" value={String(r.days)} onChange={e => setReg(r.id, { days: Math.max(1, parseInt(e.target.value.replace(/\D/g, '')) || 1) }, true)} />
                  <span className="note">giorni</span>
                </>
              )}
              <span className="note">un'attività che corrisponde a</span>
              <input className="input h36" style={{ width: 220 }} value={r.cond} placeholder="tutte" onChange={e => setReg(r.id, { cond: e.target.value }, true)} />
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="note">allora</span>
              <select
                className="select sm"
                value={r.action}
                onChange={e => {
                  const action = e.target.value as RegolaAttivita['action'];
                  setReg(r.id, { action, value: action === 'priority' ? 'alta' : action === 'date' ? '1' : '' });
                }}
              >
                {AZIONI.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {valore(r)}
              {r.action === 'date' && <span className="note">giorni</span>}
            </div>
          </div>
        ))}
        <button
          className="btn btn-secondary md"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => salva({ regole: [...cfg.regole, { id: uid(), nome: '', on: true, trigger: 'add', days: 3, cond: '', action: 'priority', value: 'alta', runs: 0 }] })}
        ><Plus size={16} strokeWidth={1.5} />Nuova regola</button>
      </section>
    </>
  );
}
