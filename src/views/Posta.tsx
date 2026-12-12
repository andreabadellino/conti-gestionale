// Posta in sola lettura: le mail di una persona nella sua scheda della Rubrica e le impostazioni delle caselle.
import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Download, ExternalLink, FileText, Paperclip, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { Ctx } from '../App';
import { api, isDesktop } from '../api';
import type { StatoPosta } from '../api';
import { indirizziValidi } from '../posta';
import type { Casella, EsitoRicerca, MessaggioAperto, MessaggioPosta } from '../posta';

const fmtData = (iso: string) => {
  if (!iso)
    return '';
  const d = new Date(iso);
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
};
const fmtDim = (n: number) => (n >= 1048576 ? `${(n / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const chi = (m: MessaggioPosta) => (m.inviata
  ? 'A: ' + (m.a.map(x => x.nome || x.indirizzo).join(', ') || '—')
  : 'Da: ' + (m.da ? m.da.nome || m.da.indirizzo : '—'));

/** Apre Impostazioni sulla scheda Posta. */
function apriImpostazioniPosta(ctx: Ctx) {
  try {
    localStorage.setItem('tab-impostazioni', JSON.stringify({ tab: 'posta' }));
  } catch { /* localStorage non disponibile */ }
  ctx.vaiA('impostazioni');
}

/** Sezione «Posta» della scheda di una persona: mail da e verso i suoi indirizzi. */
export function PostaPersona({ ctx, emails }: { ctx: Ctx; emails: string[] }) {
  const posta = api.posta;
  const [stato, setStato] = useState<StatoPosta | null>(null);
  const [esito, setEsito] = useState<EsitoRicerca | null>(null);
  const [carica, setCarica] = useState(false);
  const [aperto, setAperto] = useState<MessaggioPosta | null>(null);
  const indirizzi = indirizziValidi(emails);
  const chiave = indirizzi.join(',');
  const attive = stato?.caselle.filter(c => c.attiva && c.password && c.indirizzo) || [];
  const cerca = async () => {
    if (!posta)
      return;
    setCarica(true);
    try {
      setEsito(await posta.cerca(indirizzi));
    }
    finally {
      setCarica(false);
    }
  };
  useEffect(() => {
    posta?.stato().then(setStato);
  }, [posta]);
  useEffect(() => {
    setEsito(null);
    if (attive.length && indirizzi.length)
      cerca();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiave, attive.length]);
  if (!isDesktop || !posta || !stato)
    return null;
  return (
    <section className="section">
      <div className="section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h2 className="h2">Posta</h2>
        {attive.length > 0 && indirizzi.length > 0 && (
          <button className="btn btn-secondary sm" disabled={carica} onClick={cerca}><RefreshCw size={15} strokeWidth={1.5} />{carica ? 'Ricerca…' : 'Aggiorna'}</button>
        )}
      </div>
      <div className="card">
        {!attive.length ? (
          <div className="empty">Per vedere qui le mail di questa persona collegare Gmail o la PEC in <button className="link" onClick={() => apriImpostazioniPosta(ctx)}>Impostazioni › Posta</button>.</div>
        ) : !indirizzi.length ? (
          <div className="empty">Nessun indirizzo email in scheda: aggiungerne uno con «Modifica» per vedere la posta.</div>
        ) : !esito ? (
          <div className="empty">Ricerca delle mail in corso…</div>
        ) : <>
          {esito.errori.map(e => <div key={e.casella} className="pref-row"><span className="err">{e.casella}: {e.messaggio}</span></div>)}
          {esito.messaggi.map(m => (
            <div key={m.id} className="trow click" style={{ gridTemplateColumns: '20px minmax(0,1fr) auto' }} onClick={() => setAperto(m)}>
              {m.inviata ? <ArrowUpRight size={16} strokeWidth={1.5} aria-label="Inviata" /> : <ArrowDownLeft size={16} strokeWidth={1.5} aria-label="Ricevuta" />}
              <div className="stack">
                <span className="ellipsis" style={{ fontWeight: 500 }}>{m.oggetto}</span>
                <span className="small muted ellipsis">{chi(m)}</span>
              </div>
              <div className="stack" style={{ alignItems: 'flex-end' }}>
                <span className="small mono">{fmtData(m.data)}</span>
                <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  {m.allegati && <Paperclip size={13} strokeWidth={1.5} aria-label="Con allegati" />}
                  <span className="pill" style={{ background: 'var(--paper-2, #eee)' }}>{m.pec ? 'PEC' : m.nomeCasella}</span>
                </span>
              </div>
            </div>
          ))}
          {!esito.messaggi.length && !esito.errori.length && <div className="empty">Nessuna mail con {indirizzi.join(', ')}.</div>}
          {esito.messaggi.length > 0 && <div className="pref-row"><span className="note">Le mail più recenti, in sola lettura. Il programma non invia, non cancella e non segna come lette le mail.</span></div>}
        </>}
      </div>
      {aperto && <MailAperta ctx={ctx} m={aperto} chiudi={() => setAperto(null)} />}
    </section>
  );
}

function MailAperta({ ctx, m, chiudi }: { ctx: Ctx; m: MessaggioPosta; chiudi: () => void }) {
  const posta = api.posta!;
  const [msg, setMsg] = useState<MessaggioAperto | null>(null);
  const [errore, setErrore] = useState('');
  useEffect(() => {
    posta.apri(m.casella, m.cartella, m.uid).then(r => ('errore' in r ? setErrore(r.errore) : setMsg(r)));
  }, [posta, m]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && chiudi();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [chiudi]);
  const allegato = async (idx: number, azione: 'apri' | 'salva') => {
    const r = await posta.allegato(m.casella, m.cartella, m.uid, idx, azione);
    if (r.errore)
      ctx.toast(r.errore);
    else if (r.percorso)
      ctx.toast('Allegato salvato');
  };
  const persone = (xs: { nome: string; indirizzo: string }[]) => xs.map(x => (x.nome ? `${x.nome} <${x.indirizzo}>` : x.indirizzo)).join(', ');
  const v = msg || m;
  return (
    <div className="overlay" onMouseDown={chiudi}>
      <div className="modal" role="dialog" aria-label="Mail" style={{ maxWidth: 760, display: 'flex', flexDirection: 'column' }} onMouseDown={e => e.stopPropagation()}>
        <div className="modal-head">
          <div className="stack" style={{ gap: 4, minWidth: 0 }}>
            <span className="eyebrow">{v.pec || msg?.pec ? 'PEC' : m.nomeCasella} · {fmtData(v.data)}</span>
            <h3 style={{ fontSize: 22 }}>{v.oggetto}</h3>
          </div>
          <button className="icon-btn" onClick={chiudi} aria-label="Chiudi"><X size={18} strokeWidth={1.5} /></button>
        </div>
        <div className="modal-body" style={{ gap: 12 }}>
          <div className="small" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 10px' }}>
            <span className="muted">Da</span><span>{v.da ? persone([v.da]) : '—'}</span>
            <span className="muted">A</span><span>{persone(v.a) || '—'}</span>
            {msg && msg.cc.length > 0 && <><span className="muted">Cc</span><span>{persone(msg.cc)}</span></>}
          </div>
          {errore && <span className="err">{errore}</span>}
          {!msg && !errore && <span className="muted">Apertura della mail…</span>}
          {msg && msg.elencoAllegati.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {msg.elencoAllegati.map(a => (
                <span key={a.idx} className="card" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 10px' }}>
                  <FileText size={15} strokeWidth={1.5} />
                  <span className="small">{a.nome} <span className="muted">· {fmtDim(a.dimensione)}</span></span>
                  {a.apribile && <button className="link small" onClick={() => allegato(a.idx, 'apri')}>Apri</button>}
                  <button className="link small" onClick={() => allegato(a.idx, 'salva')} aria-label={`Salva ${a.nome}`}><Download size={14} strokeWidth={1.5} /></button>
                </span>
              ))}
            </div>
          )}
          {msg && <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 14, lineHeight: 1.55, maxHeight: '55vh', overflow: 'auto', borderTop: '1px solid #1a171414', paddingTop: 12 }}>{msg.testo}</div>}
        </div>
        <div className="modal-foot">
          {m.casella === 'gmail' && v.messageId && <button className="btn btn-secondary sm" onClick={() => posta.gmail(v.messageId)}><ExternalLink size={15} strokeWidth={1.5} />Apri in Gmail</button>}
          <button className="btn btn-primary sm" onClick={chiudi}>Chiudi</button>
        </div>
      </div>
    </div>
  );
}

/** Impostazioni › Posta: Gmail e PEC, password cifrate su questo computer. */
export function ImpostazioniPosta({ ctx }: { ctx: Ctx }) {
  const posta = api.posta;
  const [stato, setStato] = useState<StatoPosta | null>(null);
  useEffect(() => {
    posta?.stato().then(setStato);
  }, [posta]);
  if (!isDesktop || !posta)
    return <div className="card empty">Disponibile nel programma installato.</div>;
  if (!stato)
    return null;
  return (
    <section className="section">
      <div className="stack" style={{ gap: 4 }}>
        <h2 className="h2">Posta</h2>
        <span className="note">
          Collegando le caselle, nella scheda di ogni persona della Rubrica compaiono le mail scambiate con i suoi indirizzi.
          Il programma legge soltanto: non invia, non cancella, non sposta e non segna come lette le mail, e non ne salva copia.
          Le password restano su questo computer, cifrate con la protezione di Windows, e non finiscono nei backup.
        </span>
      </div>
      {!stato.cifratura && <div className="card"><div className="pref-row"><span className="err">La cifratura del sistema non è disponibile: non è possibile salvare le password.</span></div></div>}
      {stato.caselle.map(c => <CasellaForm key={c.id} ctx={ctx} c={c} onStato={setStato} />)}
    </section>
  );
}

const AIUTO: Record<Casella['tipo'], string> = {
  gmail: 'Gmail richiede una «password per le app» di 16 lettere: account Google › Sicurezza › Verifica in due passaggi (deve essere attiva) › Password per le app. La password normale non funziona.',
  pec: 'PEC Aruba: indirizzo PEC completo e password della casella. Il programma mostra il messaggio originale contenuto nella busta di posta certificata; le ricevute di accettazione e consegna non compaiono.',
  imap: 'Casella IMAP con collegamento cifrato (SSL).',
};

function CasellaForm({ ctx, c, onStato }: { ctx: Ctx; c: StatoPosta['caselle'][number]; onStato: (s: StatoPosta) => void }) {
  const posta = api.posta!;
  const [indirizzo, setIndirizzo] = useState(c.indirizzo);
  const [password, setPassword] = useState('');
  const [avanzate, setAvanzate] = useState(false);
  const [host, setHost] = useState(c.host);
  const [porta, setPorta] = useState(String(c.porta));
  const [msg, setMsg] = useState<{ ok: boolean; testo: string } | null>(null);
  const [prova, setProva] = useState(false);
  const salva = async (extra: Partial<Casella> = {}, pw?: string | null) => {
    const r = await posta.salva(c.id, { indirizzo: indirizzo.trim(), host: host.trim(), porta: Number(porta) || c.porta, ...extra }, pw);
    if ('errore' in r) {
      setMsg({ ok: false, testo: r.errore });
      return false;
    }
    onStato(r);
    setPassword('');
    return true;
  };
  const collega = async () => {
    setMsg(null);
    if (!(await salva({}, password || undefined)))
      return;
    setProva(true);
    const err = await posta.prova(c.id);
    setProva(false);
    if (err)
      return setMsg({ ok: false, testo: err });
    const r = await posta.salva(c.id, { attiva: true });
    if (!('errore' in r))
      onStato(r);
    setMsg({ ok: true, testo: 'Collegamento riuscito.' });
    ctx.toast(`${c.nome} collegata`);
  };
  return (
    <div className="card">
      <div className="pref-row">
        <div className="stack" style={{ gap: 2 }}>
          <span style={{ fontSize: 14, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {c.nome}{c.attiva && <ShieldCheck size={15} strokeWidth={1.5} color="var(--ok, #2f7d4f)" aria-label="Attiva" />}
          </span>
          <span className="note">{c.attiva ? `Collegata: ${c.indirizzo}` : c.password ? 'Non attiva.' : 'Non collegata.'}</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {c.attiva && <button className="btn btn-secondary sm" onClick={() => salva({ attiva: false })}>Disattiva</button>}
          {c.password && <button className="btn btn-secondary sm" style={{ color: 'var(--danger)' }} onClick={async () => { if (await salva({ attiva: false }, null)) ctx.toast('Password rimossa'); }}>Rimuovi password</button>}
        </div>
      </div>
      <div className="pref-row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <input className="input h36" style={{ flex: '1 1 220px' }} type="email" autoComplete="off" value={indirizzo} placeholder={c.tipo === 'pec' ? 'agenzia@pec.it' : 'agenzia@gmail.com'} onChange={e => setIndirizzo(e.target.value)} aria-label={`Indirizzo ${c.nome}`} />
        <input className="input h36" style={{ flex: '1 1 220px' }} type="password" autoComplete="off" value={password} placeholder={c.password ? 'Password salvata (scrivere per sostituirla)' : c.tipo === 'gmail' ? 'Password per le app' : 'Password'} onChange={e => setPassword(e.target.value)} aria-label={`Password ${c.nome}`} />
        <button className="btn btn-primary sm" disabled={prova || !indirizzo.trim() || (!password && !c.password)} onClick={collega}>{prova ? 'Collegamento…' : c.attiva ? 'Salva e riprova' : 'Collega'}</button>
      </div>
      {msg && <div className="pref-row"><span className={msg.ok ? 'note' : 'err'}>{msg.testo}</span></div>}
      <div className="pref-row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <span className="note" style={{ flex: 1 }}>{AIUTO[c.tipo]}</span>
        <button className="link small" onClick={() => setAvanzate(!avanzate)}>{avanzate ? 'Nascondi server' : 'Server'}</button>
      </div>
      {avanzate && (
        <div className="pref-row" style={{ gap: 10 }}>
          <label className="field" style={{ flex: 1 }}>Server IMAP<input className="input h36" value={host} onChange={e => setHost(e.target.value)} /></label>
          <label className="field" style={{ width: 110 }}>Porta<input className="input h36" inputMode="numeric" value={porta} onChange={e => setPorta(e.target.value.replace(/\D/g, ''))} /></label>
        </div>
      )}
    </div>
  );
}
