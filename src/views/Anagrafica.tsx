// Campi anagrafici comuni ai moduli (proprietari, inquilini, parti delle compravendite) e alla rubrica:
// Cognome, Nome e Codice fiscale per le persone fisiche, Nominativo e P. IVA per le società,
// più telefoni e più email. Scegliendo una persona suggerita dalla rubrica se ne copiano i dati.
import type { ReactNode } from 'react';
import { Plus, Trash } from 'lucide-react';
import type { AppData, TipoSoggetto } from '../types';
import { cambiaTipo, cognomeNome, daRubrica } from '../rubrica';
import type { Anagrafica, Persona } from '../rubrica';
import { NomeSuggerito } from './NomeSuggerito';

/** Elenco modificabile di recapiti (telefoni o email): una casella per riga, con aggiungi e rimuovi. */
export function Recapiti({ label, valori, onChange, tipo, aggiungi }: { label: string; valori: string[]; onChange: (v: string[]) => void; tipo: 'tel' | 'email'; aggiungi: string }) {
  return (
    <div className="field">
      {label}
      <div className="stack" style={{ gap: 8 }}>
        {valori.map((v, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input className="input" style={{ flex: 1, minWidth: 0 }} type={tipo} inputMode={tipo === 'tel' ? 'tel' : 'email'} value={v} aria-label={`${label} ${i + 1}`}
              placeholder={i === 0 ? 'Principale' : ''} onChange={e => onChange(valori.map((x, j) => (j === i ? e.target.value : x)))} />
            {valori.length > 1 && (
              <button className="icon-btn" aria-label={`Rimuovi ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(valori.filter((_, j) => j !== i))}>
                <Trash size={15} strokeWidth={1.5} />
              </button>
            )}
          </div>
        ))}
        <button className="link" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 4 }} onClick={() => onChange([...valori, ''])}>
          <Plus size={14} strokeWidth={1.5} />{aggiungi}
        </button>
      </div>
    </div>
  );
}


/**
 * Tipo, nominativo (o cognome e nome), codice fiscale/P. IVA, telefoni, email e residenza di una scheda.
 * `onChange` riceve solo i campi modificati. Il nominativo delle persone fisiche si ricompone da cognome e nome.
 */
export function CampiAnagrafica({ data, v, onChange, escludi, autoFocus, azioni }: {
  data: AppData;
  v: Anagrafica;
  onChange: (patch: Partial<Anagrafica>) => void;
  /** Persone da non suggerire (la scheda stessa). */
  escludi?: (p: Persona) => boolean;
  autoFocus?: boolean;
  /** Controlli da mostrare accanto al tipo (es. quota e «Togli»). */
  azioni?: ReactNode;
}) {
  const societa = v.tipo === 'Società';
  const cn = cognomeNome(v);
  const scegli = (x: Persona) => onChange(daRubrica(x, v));
  const setCn = (patch: Partial<typeof cn>) => {
    const n = { ...cn, ...patch };
    onChange({ ...n, nome: `${n.cognome} ${n.nomeProprio}`.replace(/\s+/g, ' ').trim() });
  };
  const telefoni = [v.tel, ...(v.altriTel || [])];
  const emails = [v.email, ...(v.altreEmail || [])];
  const input = (k: 'doc' | 'residenza', ph = '') => (
    <input className="input" value={v[k]} placeholder={ph} onChange={e => onChange({ [k]: e.target.value })} />
  );
  return (
    <div className="grid2">
      <>
        <label className="field">Tipo
          <select className="select" value={v.tipo} onChange={e => onChange(cambiaTipo(v, e.target.value as TipoSoggetto))}>
            <option>Persona fisica</option><option>Società</option>
          </select>
        </label>
        {azioni ? <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-end', gap: 8 }}>{azioni}</div> : <span />}
      </>
      {societa ? <>
        <label className="field">Nominativo *
          <NomeSuggerito data={data} autoFocus={autoFocus} value={v.nome} onChange={nome => onChange({ nome })} placeholder="Ragione sociale" escludi={escludi} onScegli={scegli} />
        </label>
        <label className="field">P. IVA{input('doc')}</label>
      </> : <>
        <label className="field">Cognome *
          <NomeSuggerito data={data} autoFocus={autoFocus} value={cn.cognome} onChange={cognome => setCn({ cognome })} escludi={escludi} onScegli={scegli} />
        </label>
        <label className="field">Nome
          <input className="input" value={cn.nomeProprio} onChange={e => setCn({ nomeProprio: e.target.value })} />
        </label>
        <label className="field">Codice fiscale{input('doc')}</label>
        <span />
      </>}
      <Recapiti label="Telefono" tipo="tel" valori={telefoni} aggiungi="Aggiungi telefono"
        onChange={xs => onChange({ tel: xs[0] ?? '', altriTel: xs.slice(1) })} />
      <Recapiti label="Email" tipo="email" valori={emails} aggiungi="Aggiungi email"
        onChange={xs => onChange({ email: xs[0] ?? '', altreEmail: xs.slice(1) })} />
      <label className="field" style={{ gridColumn: '1 / -1' }}>{societa ? 'Sede' : 'Residenza'}{input('residenza', 'Via, civico, comune')}</label>
    </div>
  );
}
