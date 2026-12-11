// Assistente AI: conversazione con Claude sui dati dell'archivio, proposte da confermare e impostazioni della chiave.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, Copy, FileDown, LoaderCircle, RotateCcw, Send, Sparkles, Square, X } from 'lucide-react';
import type { Ctx } from '../App';
import { api, isDesktop } from '../api';
import type { Api } from '../api';
import { applicaProposta, descriviProposta } from '../assistente';
import { docxTesto } from '../docx';
import type { AppData } from '../types';

type ApiAi = NonNullable<Api['ai']>;
type StatoAi = Awaited<ReturnType<ApiAi['stato']>>;
type PropostaAi = Parameters<typeof descriviProposta>[0];

/** Proposta ricevuta dall'assistente, con la decisione dell'utente. */
interface PropostaChat {
  p: PropostaAi;
  esito?: 'confermata' | 'scartata';
  errore?: string;
  /** Esito già comunicato all'assistente nel messaggio successivo. */
  riferito?: boolean;
}
interface MessaggioChat {
  ruolo: 'utente' | 'assistente';
  testo: string;
  /** Dati letti dall'assistente per rispondere. */
  letture: string[];
  proposte: PropostaChat[];
  errore?: string;
}

/** Nome leggibile dei dati letti dagli strumenti dell'assistente. */
const LETTURE: Record<string, string> = {
  leggi_locazioni: 'locazioni',
  leggi_pagamenti: 'pagamenti',
  leggi_scadenziario: 'scadenziario',
  leggi_progetti: 'progetti',
  leggi_compravendite: 'compravendite',
};

const ESEMPI = [
  'Quali contratti scadono nei prossimi tre mesi?',
  'Chi deve ancora pagare e quanto? Raggruppa per pratica.',
  'Prepara una lettera di sollecito per il canone non pagato più vecchio.',
  'Ricordami di chiamare il notaio venerdì prossimo, priorità alta.',
];

export interface ChatAssistente {
  msg: MessaggioChat[];
  inCorso: boolean;
  invia: (testo: string) => void;
  nuova: () => void;
  interrompi: () => void;
  segna: (id: string, patch: Partial<Omit<PropostaChat, 'p'>>) => void;
}

/** Conversazione con l'assistente (vive in App, così resta aperta cambiando pagina). */
export function useAssistente(data: AppData | null, today: string): ChatAssistente {
  const [msg, setMsg] = useState<MessaggioChat[]>([]);
  const [inCorso, setInCorso] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;
  /** Aggiorna l'ultimo messaggio, se è dell'assistente. */
  const aggiornaUltimo = (fn: (m: MessaggioChat) => MessaggioChat) => setMsg(prev => {
    if (prev.length && prev[prev.length - 1].ruolo === 'assistente')
      return [...prev.slice(0, -1), fn(prev[prev.length - 1])];
    return prev;
  });
  useEffect(() => api.ai?.onEvento(ev => {
    if (ev.tipo === 'testo')
      aggiornaUltimo(m => ({ ...m, testo: m.testo + ev.testo }));
    else if (ev.tipo === 'strumento')
      aggiornaUltimo(m => ({ ...m, letture: [...new Set([...m.letture, LETTURE[ev.nome] || ev.nome])] }));
    else if (ev.tipo === 'proposta')
      aggiornaUltimo(m => ({ ...m, proposte: [...m.proposte, { p: ev.proposta }] }));
    else if (ev.tipo === 'errore') {
      aggiornaUltimo(m => ({ ...m, errore: ev.messaggio }));
      setInCorso(false);
    }
    else if (ev.tipo === 'fine')
      setInCorso(false);
  }), []);
  return {
    msg,
    inCorso,
    invia: useCallback((testo: string) => {
      const domanda = testo.trim();
      const d = dataRef.current;
      if (!domanda || inCorso || !api.ai || !d)
        return;
      // esiti delle proposte non ancora comunicati all'assistente
      const esiti = msg.flatMap(m => m.proposte).filter(x => x.esito && !x.riferito).map(x => `- ${descriviProposta(x.p, d).titolo} (${x.p.id}): ${x.esito}`);
      const richiesta = esiti.length ? `[Esito delle proposte precedenti, deciso dall'utente:\n${esiti.join('\n')}]\n\n${domanda}` : domanda;
      setMsg(prev => [
        ...prev.map(m => ({ ...m, proposte: m.proposte.map(x => (x.esito ? { ...x, riferito: true } : x)) })),
        { ruolo: 'utente', testo: domanda, letture: [], proposte: [] },
        { ruolo: 'assistente', testo: '', letture: [], proposte: [] },
      ]);
      setInCorso(true);
      api.ai.invia(richiesta, d, today).catch((e: unknown) => {
        aggiornaUltimo(m => ({ ...m, errore: String(e) }));
        setInCorso(false);
      });
    }, [msg, inCorso, today]),
    nuova: () => {
      api.ai?.nuova();
      setMsg([]);
      setInCorso(false);
    },
    interrompi: () => api.ai?.interrompi(),
    segna: (id, patch) => setMsg(prev => prev.map(m => ({ ...m, proposte: m.proposte.map(x => (x.p.id === id ? { ...x, ...patch } : x)) }))),
  };
}

/** Grassetti (**testo**) e codice (`testo`) in una riga. */
function inline(testo: string): ReactNode[] {
  return testo.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((s, i) => {
    if (s.startsWith('**') && s.endsWith('**') && s.length > 4)
      return <strong key={i}>{s.slice(2, -2)}</strong>;
    if (s.startsWith('`') && s.endsWith('`') && s.length > 2)
      return <code key={i}>{s.slice(1, -1)}</code>;
    return <Fragment key={i}>{s}</Fragment>;
  });
}

const RE_RIGA_TABELLA = /^\s*\|.*\|\s*$/;
const RE_SEPARATORE = /^\s*\|[\s:|-]+\|\s*$/;
const RE_ELENCO = /^\s*([-*•]|\d+[.)])\s+/;

/** Markdown essenziale delle risposte: tabelle, elenchi, titoli, righe orizzontali e paragrafi. */
function Markdown({ testo }: { testo: string }) {
  const righe = testo.split('\n');
  const out: ReactNode[] = [];
  for (let i = 0; i < righe.length; i++) {
    const r = righe[i];
    if (RE_RIGA_TABELLA.test(r) && RE_SEPARATORE.test(righe[i + 1] || '')) {
      const celle = (s: string) => s.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const intestazione = celle(r);
      const corpo: string[][] = [];
      for (i += 2; i < righe.length && RE_RIGA_TABELLA.test(righe[i]);)
        corpo.push(celle(righe[i++]));
      i--;
      out.push(<div key={i} className="md-tab"><table><thead><tr>{intestazione.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead><tbody>{corpo.map((riga, j) => <tr key={j}>{riga.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);
    }
    else if (RE_ELENCO.test(r)) {
      const ordinato = /^\s*\d/.test(r);
      const voci: string[] = [];
      while (i < righe.length && RE_ELENCO.test(righe[i]))
        voci.push(righe[i++].replace(RE_ELENCO, ''));
      i--;
      const Lista = ordinato ? 'ol' : 'ul';
      out.push(<Lista key={i}>{voci.map((v, j) => <li key={j}>{inline(v)}</li>)}</Lista>);
    }
    else if (/^#{1,4}\s/.test(r))
      out.push(<h4 key={i}>{inline(r.replace(/^#+\s*/, ''))}</h4>);
    else if (/^\s*(-{3,}|_{3,})\s*$/.test(r))
      out.push(<hr key={i} />);
    else if (r.trim())
      out.push(<p key={i}>{inline(r)}</p>);
  }
  return <div className="ai-md">{out}</div>;
}

export function AssistenteView({ ctx, chat }: { ctx: Ctx; chat: ChatAssistente }) {
  const [stato, setStato] = useState<StatoAi | null>(null);
  const [testo, setTesto] = useState('');
  const fineRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    api.ai?.stato().then(setStato);
  }, []);
  useEffect(() => {
    fineRef.current?.scrollIntoView({ block: 'end' });
  }, [chat.msg]);
  const invia = (t = testo) => {
    chat.invia(t);
    setTesto('');
  };
  const conferma = (x: PropostaChat) => {
    try {
      // verifica sui dati attuali prima di salvare (lancia un errore se non applicabile)
      applicaProposta(ctx.data, x.p, ctx.today);
      ctx.mutate(d => applicaProposta(d, x.p, ctx.today), { toast: `${descriviProposta(x.p, ctx.data).titolo} — fatto` });
      chat.segna(x.p.id, { esito: 'confermata', errore: undefined });
    }
    catch (e) {
      chat.segna(x.p.id, { errore: e instanceof Error ? e.message : String(e) });
    }
  };
  const salvaWord = async (t: string) => {
    const buf = await docxTesto(t);
    if (await api.salvaFile(`Testo assistente ${ctx.today}.docx`, 'Salva documento Word', new Uint8Array(buf), { name: 'Documento Word', extensions: ['docx'] }))
      ctx.toast('Documento salvato');
  };
  const head = (
    <header className="page-head">
      <div className="page-title">
        <span className="eyebrow">Strumenti · intelligenza artificiale</span>
        <h1 className="h1">Assistente</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>Domande sui dati, promemoria e voci da confermare, lettere e comunicazioni.</span>
      </div>
      {chat.msg.length > 0 && <button className="btn btn-secondary sm pg-btn" onClick={chat.nuova}><RotateCcw size={15} strokeWidth={1.5} />Nuova conversazione</button>}
    </header>
  );
  if (!isDesktop || !api.ai)
    return <div className="view g24">{head}<div className="card empty">L'assistente è disponibile nel programma installato.</div></div>;
  if (stato && !stato.chiave) {
    return (
      <div className="view g24">
        {head}
        <div className="card ai-config">
          <Sparkles size={26} strokeWidth={1.25} />
          <div className="stack" style={{ gap: 6 }}>
            <strong>Per usare l'assistente serve una chiave API di Anthropic</strong>
            <span className="note">Si crea su console.anthropic.com (account a consumo, con credito prepagato) e si incolla qui sotto. Viene salvata cifrata su questo computer.</span>
          </div>
        </div>
        <ImpostazioniAssistente ctx={ctx} onCambio={setStato} />
      </div>
    );
  }
  return (
    <div className="view g24 ai-view">
      {head}
      <div className="ai-chat">
        {!chat.msg.length && (
          <div className="ai-esempi">
            <span className="pg-label">Prova a chiedere</span>
            {ESEMPI.map(e => <button key={e} className="ai-esempio" onClick={() => invia(e)}>{e}</button>)}
          </div>
        )}
        {chat.msg.map((m, i) => {
          if (m.ruolo === 'utente')
            return <div key={i} className="ai-msg utente">{m.testo}</div>;
          const ultimoInCorso = chat.inCorso && i === chat.msg.length - 1;
          return (
            <div key={i} className="ai-msg assistente">
              {m.letture.length > 0 && <span className="ai-letture">Letti i dati: {m.letture.join(', ')}</span>}
              {m.testo ? <Markdown testo={m.testo} /> : !m.errore && !m.proposte.length && ultimoInCorso && <span className="ai-attesa"><LoaderCircle size={15} className="gira" />Sto elaborando…</span>}
              {m.proposte.map(x => {
                const d = descriviProposta(x.p, ctx.data);
                return (
                  <div key={x.p.id} className={`ai-proposta${x.esito ? ` ${x.esito}` : ''}`}>
                    <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                      <span className="pg-label">{d.titolo}</span>
                      {d.righe.map((r, j) => <span key={j} className={j ? 'small muted' : ''}>{r}</span>)}
                      {x.errore && <span className="err">{x.errore}</span>}
                    </div>
                    {x.esito
                      ? <span className="ai-esito">{x.esito === 'confermata' ? <><Check size={14} />Confermata</> : 'Scartata'}</span>
                      : (
                        <div className="ai-azioni-p">
                          <button className="btn btn-primary sm" onClick={() => conferma(x)}><Check size={14} strokeWidth={1.75} />Conferma</button>
                          <button className="btn btn-secondary sm" onClick={() => chat.segna(x.p.id, { esito: 'scartata' })}><X size={14} strokeWidth={1.75} />Scarta</button>
                        </div>
                      )}
                  </div>
                );
              })}
              {m.errore && <span className="err">{m.errore}</span>}
              {m.testo && !ultimoInCorso && (
                <div className="ai-azioni">
                  <button className="link xs" onClick={() => {
                    navigator.clipboard.writeText(m.testo);
                    ctx.toast('Testo copiato');
                  }}><Copy size={13} />Copia</button>
                  <button className="link xs" onClick={() => salvaWord(m.testo)}><FileDown size={13} />Word</button>
                </div>
              )}
            </div>
          );
        })}
        <div ref={fineRef} />
      </div>
      <div className="ai-input">
        <textarea className="input" rows={2} value={testo} placeholder="Scrivi una domanda o una richiesta… (Invio per inviare, Maiusc+Invio per andare a capo)" onChange={e => setTesto(e.target.value)} onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            invia();
          }
        }} />
        {chat.inCorso
          ? <button className="btn btn-secondary" onClick={chat.interrompi}><Square size={14} strokeWidth={1.75} />Interrompi</button>
          : <button className="btn btn-primary" disabled={!testo.trim()} onClick={() => invia()}><Send size={15} strokeWidth={1.5} />Invia</button>}
      </div>
      <span className="note" style={{ marginTop: -12 }}>Le domande e i dati letti dall'assistente vengono inviati ad Anthropic per l'elaborazione. Nessuna modifica viene salvata senza la tua conferma. Controlla sempre importi e date prima di usarli.</span>
    </div>
  );
}

/** Chiave API e modello dell'assistente (Impostazioni › Assistente AI e prima configurazione). */
export function ImpostazioniAssistente({ ctx, onCambio }: { ctx: Ctx; onCambio?: (s: StatoAi) => void }) {
  const [stato, setStato] = useState<StatoAi | null>(null);
  const [chiave, setChiave] = useState('');
  const [errore, setErrore] = useState('');
  useEffect(() => {
    api.ai?.stato().then(setStato);
  }, []);
  const ai = api.ai;
  if (!isDesktop || !ai)
    return <div className="card empty">Disponibile nel programma installato.</div>;
  if (!stato)
    return null;
  /** Salva la chiave (null = rimuove). */
  const salva = async (k: string | null) => {
    const r = await ai.chiave(k);
    if ('errore' in r)
      return setErrore(r.errore);
    setStato(r);
    setChiave('');
    setErrore('');
    onCambio?.(r);
    ctx.toast(k ? 'Chiave salvata' : 'Chiave rimossa');
  };
  return (
    <section className="section">
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="h2">Assistente AI</h2>
        <span className="note">L'assistente usa i modelli Claude di Anthropic tramite internet. Le domande e i dati che legge per rispondere vengono inviati ad Anthropic; non salva nulla nell'archivio senza la tua conferma. Il costo è a consumo sul tuo account Anthropic.</span>
      </div>
      <div className="card">
        <div className="pref-row">
          <div className="stack" style={{ gap: 2 }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>Chiave API</span>
            <span className="note">{stato.chiave ? 'Impostata e salvata cifrata su questo computer.' : 'Non impostata. Si crea su console.anthropic.com › API Keys.'}</span>
          </div>
          {stato.chiave && <button className="btn btn-secondary sm" style={{ color: 'var(--danger)' }} onClick={() => salva(null)}>Rimuovi</button>}
        </div>
        <div className="pref-row" style={{ gap: 10 }}>
          <input className="input h36" style={{ flex: 1 }} type="password" autoComplete="off" value={chiave} placeholder={stato.chiave ? 'Incolla una nuova chiave per sostituirla' : 'sk-ant-…'} onChange={e => setChiave(e.target.value)} />
          <button className="btn btn-primary sm" disabled={!chiave.trim()} onClick={() => salva(chiave)}>Salva chiave</button>
        </div>
        {errore && <div className="pref-row"><span className="err">{errore}</span></div>}
        <div className="pref-row">
          <div className="stack" style={{ gap: 2 }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>Modello</span>
            <span className="note">Opus è il più accurato; Sonnet costa circa la metà.</span>
          </div>
          <select className="select sm" value={stato.modello} onChange={async e => setStato(await ai.modello(e.target.value))}>
            {stato.modelli.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
          </select>
        </div>
      </div>
    </section>
  );
}
