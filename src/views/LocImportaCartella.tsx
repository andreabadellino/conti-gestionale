// Importazione in massa dei contratti di locazione da una cartella (e sottocartelle): lettura dei
// documenti, elenco con controlli e avvisi, correzioni e importazione dei contratti scelti.
import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, FileText, FolderOpen, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import type { Ctx } from '../App';
import { api } from '../api';
import { estrai } from '../importa';
import { leggiDocumento, type DocumentoLetto } from '../pdftesto';
import { applica, leggiContatti, pianifica, raggruppa, rigaDa, ruoloFile, type EsitoRiga, type GruppoCartella, type RigaImport, type StatoRiga } from '../importaMassa';
import { fmtD, fmtE } from '../logic';
import { elencoNomi, indirizzoImmobile } from '../locazioni';

type Fase = 'scelta' | 'lettura' | 'verifica';

const STATO: Record<StatoRiga, { l: string; c: string; bg: string }> = {
  pronto: { l: 'Pronto', c: 'var(--success)', bg: 'var(--success-bg)' },
  verifica: { l: 'Da controllare', c: 'var(--warning)', bg: 'var(--warning-bg)' },
  presente: { l: 'Già presente', c: 'var(--ink-500)', bg: 'var(--paper-100)' },
  errore: { l: 'Da completare', c: 'var(--danger)', bg: 'var(--danger-bg)' },
};

/** Campi modificabili di una riga. */
const CAMPI: { k: string; l: string; tipo?: 'data' | 'sino' }[] = [
  { k: 'inq.nome', l: 'Conduttore' },
  { k: 'inq.cf', l: 'C.F. conduttore' },
  { k: 'loc.nome', l: 'Locatore' },
  { k: 'loc.cf', l: 'C.F. locatore' },
  { k: 'imm.foglio', l: 'Foglio' },
  { k: 'imm.particella', l: 'Particella' },
  { k: 'imm.sub', l: 'Subalterno' },
  { k: 'imm.indirizzo', l: 'Via' },
  { k: 'imm.civico', l: 'Civico' },
  { k: 'imm.comune', l: 'Comune' },
  { k: 'con.inizio', l: 'Decorrenza', tipo: 'data' },
  { k: 'con.scadenza', l: 'Scadenza', tipo: 'data' },
  { k: 'con.canoneMensile', l: 'Canone mensile (€)' },
  { k: 'con.deposito', l: 'Deposito (€)' },
  { k: 'con.iban', l: 'IBAN per il canone' },
  { k: 'con.cedolare', l: 'Cedolare secca', tipo: 'sino' },
  { k: 'con.codiceReg', l: 'Codice registrazione' },
  { k: 'con.identificativo', l: 'Codice identificativo' },
  { k: 'con.registratoIl', l: 'Registrato il', tipo: 'data' },
  { k: 'con.risoluzioneIl', l: 'Risolto il', tipo: 'data' },
];

/** Legge i documenti di una cartella: ricevute, poi il contratto (Word prima; se non corrisponde alla ricevuta, il PDF). */
async function leggiGruppo(g: GruppoCartella, avanzamento: (msg: string) => void): Promise<RigaImport> {
  const leggi = async (f: { nome: string; percorso: string }) => leggiDocumento(f.nome, await api.leggiFileCartella(f.percorso), avanzamento);
  const ricevute: DocumentoLetto[] = [];
  for (const f of g.ricevute) ricevute.push(await leggi(f));
  let e = estrai(ricevute);
  let usati = g.ricevute.map((f) => f.nome);
  for (const f of g.contratti) {
    const doc = await leggi(f);
    const prova = estrai([...ricevute, doc]);
    const valida = !prova.contrattoDiverso && !!prova.campi['inq.nome'];
    if (valida || !e.campi['inq.nome']) {
      e = prova;
      usati = [...g.ricevute.map((x) => x.nome), f.nome];
    }
    if (valida) break;
  }
  const contatti = [];
  for (const f of g.contatti) {
    try {
      contatti.push(...leggiContatti(await api.testoWord(await api.leggiFileCartella(f.percorso))));
    } catch {
      // foglio dei contatti illeggibile: si ignora
    }
  }
  return rigaDa(g, e, usati, contatti);
}

/** Valore che verrà usato quando il campo non è stato letto (scheda trovata, immobile della cartella…). */
function segnaposto(e: EsitoRiga, k: string): string {
  const m = e.immobile;
  const val: Record<string, string | undefined> = {
    'inq.nome': e.inquilini[0]?.nome, 'loc.nome': e.proprietari[0]?.nome,
    'imm.foglio': m?.foglio, 'imm.particella': m?.particella, 'imm.sub': m?.sub, 'imm.indirizzo': m?.indirizzo, 'imm.civico': m?.civico, 'imm.comune': m?.comune,
  };
  return val[k] || '';
}

export function LocImportaCartella({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const [fase, setFase] = useState<Fase>('scelta');
  const [radice, setRadice] = useState('');
  const [gruppi, setGruppi] = useState<GruppoCartella[]>([]);
  const [righe, setRighe] = useState<RigaImport[]>([]);
  const [progresso, setProgresso] = useState({ n: 0, msg: '' });
  const [aperta, setAperta] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<StatoRiga | ''>('');
  const [allega, setAllega] = useState(true);
  const [errore, setErrore] = useState('');
  const [salvataggio, setSalvataggio] = useState(false);
  const stop = useRef(false);

  const piano = useMemo(() => pianifica(data, righe, today), [data, righe, today]);
  const esito = (id: string) => piano.righe.find((e) => e.id === id)!;

  const scegli = async () => {
    setErrore('');
    const c = await api.scegliCartella();
    if (!c) return;
    const gr = raggruppa(c.files);
    if (!gr.length) {
      setErrore(`Nella cartella «${c.nome}» non ci sono contratti o ricevute di registrazione (PDF o Word).`);
      return;
    }
    setRadice(c.nome);
    setGruppi(gr);
    setRighe([]);
    setFase('lettura');
    stop.current = false;
    const lette: RigaImport[] = [];
    for (let i = 0; i < gr.length; i++) {
      if (stop.current) break;
      const g = gr[i];
      setProgresso({ n: i, msg: g.cartella || c.nome });
      try {
        lette.push(await leggiGruppo(g, (msg) => setProgresso({ n: i, msg: `${g.cartella || c.nome} — ${msg}` })));
      } catch (error) {
        lette.push({ ...rigaDa(g, { campi: {}, altri: [], pertinenze: [], documenti: [], avvisi: [] }, [], []), errore: `Impossibile leggere i file: ${error instanceof Error ? error.message : String(error)}` });
      }
      setRighe([...lette]);
    }
    setFase('verifica');
  };

  const modifica = (id: string, patch: Partial<RigaImport>) => setRighe((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const modificaVal = (r: RigaImport, k: string, valore: string) => modifica(r.id, { val: { ...r.val, [k]: valore }, affid: { ...r.affid, [k]: 'alta' } });

  const importabili = piano.righe.filter((e) => e.contratto && righe.find((r) => r.id === e.id)?.includi);
  const conta = (s: StatoRiga) => piano.righe.filter((e) => e.stato === s).length;

  const importa = async () => {
    setSalvataggio(true);
    setErrore('');
    try {
      const allegati: Record<string, { nome: string; file: string }[]> = {};
      if (allega) {
        for (const e of importabili) {
          const r = righe.find((x) => x.id === e.id)!;
          allegati[e.contratto!.id] = await api.salvaAllegati(e.contratto!.id, r.files.map((f) => ({ nome: f.nome, percorso: f.percorso })));
        }
      }
      const n = importabili.length;
      ctx.mutate((d) => applica(d, pianifica(d, righe, today), righe, allegati), { toast: n === 1 ? '1 contratto importato' : `${n} contratti importati` });
      ctx.vaiA('loc-contratti');
    } catch (error) {
      setErrore(`Importazione non riuscita: ${error instanceof Error ? error.message : String(error)}`);
      setSalvataggio(false);
    }
  };

  const intestazione = (
    <div className="page-title">
      <button className="link muted" style={{ color: 'var(--ink-500)', marginBottom: 8 }} onClick={() => ctx.vaiA('loc-contratti')}><ArrowLeft size={15} strokeWidth={1.5} />Contratti</button>
      <span className="eyebrow">Locazioni · importazione in massa</span>
      <h1 className="h1">Importa contratti da una cartella</h1>
    </div>
  );

  if (fase === 'scelta') {
    return (
      <div className="view g24">
        {intestazione}
        <p className="note" style={{ margin: 0, maxWidth: 860, fontSize: 14 }}>
          {'Scegliere una cartella che contiene i contratti, anche divisi in sottocartelle (per esempio una per immobile e, dentro, una per inquilino). '}
          {'Ogni cartella con un '}<strong>contratto</strong>{' (Word o PDF, anche scansionato) e le '}<strong>ricevute dell'Agenzia delle Entrate</strong>
          {' (registrazione, proroga, risoluzione) diventa un contratto. Proprietari, inquilini e immobili già in archivio vengono riconosciuti dal codice fiscale e dai dati catastali; '}
          {'prima di importare si vede l\'elenco completo con gli avvisi e si possono correggere i dati.'}
        </p>
        <div className="card imp-drop">
          <FolderOpen size={28} strokeWidth={1.25} />
          <span style={{ fontSize: 15 }}>Cartella dei contratti</span>
          <button className="btn btn-primary sm" onClick={scegli}>Scegli la cartella…</button>
        </div>
        {errore && <span className="err">{errore}</span>}
      </div>
    );
  }

  if (fase === 'lettura') {
    return (
      <div className="view g24">
        {intestazione}
        <div className="card" style={{ padding: 24, display: 'grid', gap: 12 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
            <LoaderCircle size={18} className="gira" />{'Lettura dei contratti di «'}{radice}{'»: '}{progresso.n + 1}{' di '}{gruppi.length}
          </span>
          <div style={{ height: 6, background: 'var(--paper-100)', borderRadius: 3 }}><div style={{ width: `${(progresso.n / gruppi.length) * 100}%`, height: 6, background: 'var(--ink-900)', borderRadius: 3 }} /></div>
          <span className="note">{progresso.msg}</span>
          <span className="note">I file Word e i PDF digitali si leggono subito; le scansioni richiedono qualche secondo per pagina.</span>
          <div><button className="btn btn-secondary sm" onClick={() => { stop.current = true; }}>Interrompi e mostra quelli letti</button></div>
        </div>
      </div>
    );
  }

  const visibili = righe.filter((r) => !filtro || esito(r.id).stato === filtro);
  const griglia = { display: 'grid', gridTemplateColumns: '28px 120px minmax(180px,1.3fr) minmax(200px,1.5fr) 150px 90px 170px 24px', gap: 12, alignItems: 'center' } as const;

  const fineContratto = (e: EsitoRiga) => {
    const c = e.contratto;
    if (!c) return '—';
    if (c.stato === 'cessato') return `${c.risolto ? 'Risolto' : 'Cessato'} il ${fmtD(c.cessatoIl)}${e.finePresunta ? ' (presunto)' : ''}`;
    return 'Attivo';
  };

  return (
    <div className="view g24">
      {intestazione}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: 15 }}>{'Cartella «'}{radice}{'»: '}<strong>{righe.length}</strong>{righe.length === 1 ? ' contratto letto' : ' contratti letti'}</span>
        <span style={{ flex: 1 }} />
        <div className="seg">
          <button className={filtro === '' ? 'on' : ''} onClick={() => setFiltro('')}>{`Tutti ${righe.length}`}</button>
          {(['pronto', 'verifica', 'errore', 'presente'] as StatoRiga[]).filter((s) => conta(s)).map((s) => (
            <button key={s} className={filtro === s ? 'on' : ''} onClick={() => setFiltro(s)}>{`${STATO[s].l} ${conta(s)}`}</button>
          ))}
        </div>
      </div>
      <div className="note" style={{ margin: 0 }}>
        {'Verranno creati: '}{importabili.length}{' contratti, '}{piano.immobiliNuovi.length}{' immobili, '}{piano.proprietariNuovi.length}{' proprietari e '}{piano.inquiliniNuovi.length}{' inquilini nuovi. '}
        {'Le schede già in archivio con lo stesso codice fiscale o gli stessi dati catastali vengono riusate.'}
      </div>
      <div className="card scroll-x">
        <div style={{ minWidth: 1100 }}>
          <div className="thead" style={griglia}>
            <span />
            <span>Esito</span>
            <span>Immobile</span>
            <span>Inquilini</span>
            <span>Periodo</span>
            <span className="r">Canone</span>
            <span>Stato del contratto</span>
            <span />
          </div>
          {visibili.map((r) => {
            const e = esito(r.id);
            const st = STATO[e.stato];
            const c = e.contratto;
            const aperto = aperta === r.id;
            const bloccata = !c;
            return (
              <div key={r.id}>
                <div className="trow click" style={griglia} onClick={() => setAperta(aperto ? null : r.id)}>
                  <input type="checkbox" aria-label="Importa questo contratto" checked={r.includi && !bloccata} disabled={bloccata} onClick={(ev) => ev.stopPropagation()} onChange={(ev) => modifica(r.id, { includi: ev.target.checked })} />
                  <span><span className="pill" style={{ color: st.c, background: st.bg }}>{st.l}</span>{e.avvisi.length > 0 && <span className="small muted">{' '}{e.avvisi.length}</span>}</span>
                  <div className="stack">
                    <span className="ellipsis">{e.immobile?.nome || indirizzoImmobile(e.immobile)}</span>
                    <span className="small muted ellipsis">{e.immobile ? `${indirizzoImmobile(e.immobile)}${e.immobile.sub ? ` · Sub ${e.immobile.sub}` : ''}` : r.cartella}{e.immobileNuovo ? ' · nuovo' : ''}</span>
                  </div>
                  <div className="stack">
                    <span className="ellipsis" title={elencoNomi(e.inquilini)}>{elencoNomi(e.inquilini) || '—'}</span>
                    <span className="small muted ellipsis" title={r.cartella}>{r.cartella}</span>
                  </div>
                  <span style={{ fontSize: 13 }}>{c ? `${fmtD(c.inizio)} – ${fmtD(c.scadenza)}` : r.val['con.inizio'] ? `dal ${fmtD(r.val['con.inizio'])}` : '—'}</span>
                  <span className="r">{c ? fmtE(c.canone) : '—'}</span>
                  <span style={{ fontSize: 13 }}>{fineContratto(e)}</span>
                  {aperto ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </div>
                {aperto && (
                  <div style={{ padding: '4px 20px 20px 60px', display: 'grid', gap: 14 }}>
                    {e.avvisi.map((a, i) => <div key={i} className="doc-avviso"><TriangleAlert size={16} strokeWidth={1.5} /><span>{a}</span></div>)}
                    {e.presente && <span className="note">{'In archivio: '}<button className="link" onClick={() => ctx.loc.apri('contratto', e.presente!.id)}>{e.presente.rif}</button></span>}
                    <div className="imp-campi">
                      {CAMPI.map(({ k, l, tipo }) => (
                        <div key={k} className="imp-campo">
                          <span className="imp-label">{l}</span>
                          {tipo === 'sino' ? (
                            <div className="seg-soft">
                              {['Sì', 'No'].map((o) => <button key={o} className={(r.val[k] || 'No') === o ? 'on' : ''} onClick={() => modificaVal(r, k, o)}>{o}</button>)}
                            </div>
                          ) : (
                            <input className={`input h36${r.affid[k] === 'bassa' ? ' imp-manca' : ''}`} type={tipo === 'data' ? 'date' : 'text'} value={r.val[k] || ''} placeholder={segnaposto(e, k)} onChange={(ev) => modificaVal(r, k, ev.target.value)} />
                          )}
                          <span className="imp-info" />
                        </div>
                      ))}
                      {r.altri.map((a, i) => (
                        <div key={`altro${i}`} className="imp-campo">
                          <span className="imp-label">{a.ruolo === 'loc' ? 'Altro locatore' : 'Altro conduttore'}</span>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <input className="input h36" style={{ flex: 2 }} placeholder="Nominativo" value={a.nome} onChange={(ev) => modifica(r.id, { altri: r.altri.map((x, j) => (j === i ? { ...x, nome: ev.target.value } : x)) })} />
                            <input className="input h36" style={{ flex: 1.4 }} placeholder="Codice fiscale" value={a.cf} onChange={(ev) => modifica(r.id, { altri: r.altri.map((x, j) => (j === i ? { ...x, cf: ev.target.value.toUpperCase() } : x)) })} />
                            <button className="icon-btn" aria-label="Togli" title="Togli" onClick={() => modifica(r.id, { altri: r.altri.filter((_x, j) => j !== i) })}><X size={15} /></button>
                          </div>
                          <span className="imp-info" />
                        </div>
                      ))}
                    </div>
                    {e.immobile && e.immobile.pertinenze.length > 0 && (
                      <span className="note">{'Pertinenze: '}{e.immobile.pertinenze.map((p) => `${p.descrizione} (sub ${p.sub}${p.categoria ? `, ${p.categoria}` : ''})`).join(', ')}</span>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {r.files.map((f) => (
                        <button key={f.percorso} className="btn btn-secondary sm" title={f.percorso} onClick={() => api.apriFile(f.percorso)} style={{ fontWeight: r.usati.includes(f.nome) ? 600 : 400 }}>
                          <FileText size={14} strokeWidth={1.5} />{f.nome}{ruoloFile(f.nome) !== 'altro' && r.usati.includes(f.nome) ? ' ✓' : ''}
                        </button>
                      ))}
                    </div>
                    <span className="note">In grassetto (✓) i documenti da cui sono stati letti i dati. Le modifiche qui sopra si applicano subito ai controlli.</span>
                  </div>
                )}
              </div>
            );
          })}
          {!visibili.length && <div className="empty">Nessun contratto con questo esito.</div>}
        </div>
      </div>
      <div className="imp-azioni">
        <label className="check"><input type="checkbox" checked={allega} onChange={(ev) => setAllega(ev.target.checked)} />Allega a ogni contratto i file della sua cartella (copiati nella cartella dati)</label>
        {errore && <span className="err">{errore}</span>}
        <span style={{ flex: 1 }} />
        <button className="btn btn-secondary" onClick={() => { setFase('scelta'); setRighe([]); }}>Cambia cartella</button>
        <button className="btn btn-primary" style={{ padding: '0 18px' }} disabled={!importabili.length || salvataggio} onClick={importa}>
          {salvataggio && <LoaderCircle size={16} className="gira" />}{importabili.length === 1 ? 'Importa 1 contratto' : `Importa ${importabili.length} contratti`}
        </button>
      </div>
    </div>
  );
}
