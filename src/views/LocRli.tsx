// Locazioni · file telematico del modello RLI dalla scheda contratto (registrazione e adempimenti successivi).
import { useMemo, useState } from 'react';
import { FileCode2, Paperclip, X } from 'lucide-react';
import type { Ctx } from '../App';
import type { Contratto, Soggetto } from '../types';
import { fmtD, fmtE2 } from '../logic';
import { registroContratto } from '../locazioni';
import { api } from '../api';
import { TIPI_RLI, TIPOLOGIE_RLI, generaRli, pulisciNomeFile, tipologiaProposta } from '../rli/rli';
import type { OpzioniRli, TipoRli, TipologiaRli } from '../rli/rli';
import { Finestra } from './LocGestione';
import { Num } from './ProgettoEditor';

const piuGiorni = (iso: string, n: number) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) + n * 86400000).toISOString().slice(0, 10);

/** Adempimento più probabile: registrazione se manca, poi l'ultimo evento recente (proroga, variazione, risoluzione), altrimenti l'annualità. */
function tipoProbabile(c: Contratto, oggi: string): TipoRli {
  if (!c.codiceReg.trim() && !(c.identificativo || '').trim()) return 'registrazione';
  const recente = (d?: string) => !!d && d >= piuGiorni(oggi, -90);
  if (c.stato === 'cessato' && c.risolto && recente(c.cessatoIl)) return 'risoluzione';
  const v = [...(c.variazioni || [])].sort((a, b) => b.data.localeCompare(a.data))[0];
  if (v && recente(v.data)) return v.tipo;
  const r = [...(c.rinnovi || [])].sort((a, b) => b.dal.localeCompare(a.dal))[0];
  if (r && recente(r.data || r.dal)) return 'proroga';
  return 'annualita';
}
/** Ultima annualità iniziata (al più tra 30 giorni). */
function annualitaProbabile(c: Contratto, oggi: string) {
  if (!c.inizio) return +oggi.slice(0, 4);
  const lim = piuGiorni(oggi, 30);
  let y = +lim.slice(0, 4);
  if (`${y}${c.inizio.slice(4)}` > lim) y--;
  return Math.max(+c.inizio.slice(0, 4) + 1, y);
}

export function FileRli({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const { loc, locCfg, fisco } = ctx.data;
  const cfg = locCfg.rli;
  const imm = loc.immobili.find(m => m.id === c.immobileId);
  const [aperto, setAperto] = useState(false);
  const iniziali = (): OpzioniRli => {
    const tipo = tipoProbabile(c, ctx.today);
    const rinnovo = [...(c.rinnovi || [])].sort((a, b) => b.al.localeCompare(a.al))[0];
    const vari = [...(c.variazioni || [])].sort((a, b) => b.data.localeCompare(a.data));
    return {
      tipo,
      tipologia: (TIPOLOGIE_RLI.some(t => t.key === c.rli?.tipologia) ? c.rli!.tipologia : tipologiaProposta(c, registroContratto(c, imm))) as TipologiaRli,
      dataInvio: ctx.today,
      dataStipula: c.rli?.dataStipula || c.inizio,
      fogli: c.rli?.fogli,
      copie: c.rli?.copie ?? cfg.copie,
      interaDurata: !!c.registro?.unica,
      richiedente: imm?.proprietari[0]?.id || c.inquilini[0] || '',
      annualita: annualitaProbabile(c, ctx.today),
      data: tipo === 'risoluzione' ? c.cessatoIl || ctx.today : rinnovo?.al || '',
      variazioneId: vari.find(v => v.tipo === tipo)?.id || vari[0]?.id,
      corrispettivo: null,
      allegato: null,
      iban: cfg.iban,
      cfTitolareIban: cfg.cfTitolareIban,
    };
  };
  const [o, setO] = useState<OpzioniRli>(iniziali);
  const set = (p: Partial<OpzioniRli>) => setO(x => ({ ...x, ...p }));
  const [nome, setNome] = useState<string | null>(null); // null = nome proposto
  const esito = useMemo(() => (aperto ? generaRli({ loc, c, imm, cfg, o, oggi: ctx.today, P: fisco }) : null), [aperto, loc, c, imm, cfg, o, ctx.today, fisco]);

  // chi può presentare: le parti attuali e, per cessioni e subentri, anche chi esce ed entra
  const variazione = (c.variazioni || []).find(v => v.id === o.variazioneId);
  const persone: { s: Soggetto; ruolo: string }[] = [];
  const aggiungi = (s: Soggetto | undefined, ruolo: string) => { if (s && !persone.some(p => p.s.id === s.id)) persone.push({ s, ruolo }); };
  (imm?.proprietari || []).forEach(q => aggiungi(loc.proprietari.find(p => p.id === q.id), 'locatore'));
  c.inquilini.forEach(id => aggiungi(loc.inquilini.find(p => p.id === id), 'conduttore'));
  if (variazione && (o.tipo === 'cessione' || o.tipo === 'subentro')) {
    const el = variazione.parte === 'locatore' ? loc.proprietari : loc.inquilini;
    variazione.uscenti.forEach(id => aggiungi(el.find(p => p.id === id), `${variazione.parte} uscente`));
  }

  const apri = () => { setO(iniziali()); setNome(null); setAperto(true); };
  const allega = async () => {
    const f = (await api.scegliPdf())[0];
    if (f) set({ allegato: { nome: f.nome, dati: f.dati } });
  };
  const salva = async () => {
    if (!esito?.xml) return;
    const percorso = await api.salvaFile(pulisciNomeFile(nome ?? esito.nomeFile), 'Salva il file RLI', new TextEncoder().encode(esito.xml), { name: 'File RLI (XML)', extensions: ['xml'] });
    if (!percorso) return;
    const etichetta = TIPI_RLI.find(t => t.key === o.tipo)!.label.toLowerCase();
    ctx.mutate(d => ({
      ...d,
      loc: {
        ...d.loc,
        contratti: d.loc.contratti.map(x => x.id !== c.id ? x : {
          ...x,
          rli: o.tipo === 'registrazione' ? { tipologia: o.tipologia, dataStipula: o.dataStipula, fogli: o.fogli, copie: o.copie } : { ...x.rli, tipologia: o.tipologia },
          storico: [...x.storico, { data: ctx.today, testo: `Creato il file RLI (${etichetta}${esito.importi.totale ? `, da versare ${fmtE2(esito.importi.totale)}` : ''})` }],
        }),
      },
    }), { toast: 'File RLI salvato: ora controllalo e invialo con Desktop Telematico' });
    setAperto(false);
  };

  const prima = o.tipo === 'registrazione';
  const variazioni = (c.variazioni || []).filter(v => v.tipo === o.tipo);
  const i = esito?.importi;
  const righeImporti: [string, number][] = i ? ([
    ['Imposta di registro', i.registro], ['Imposta di bollo', i.bollo], ['Sanzione sul registro', i.sanzioneRegistro],
    ['Sanzione sul bollo', i.sanzioneBollo], ['Interessi sul registro', i.interessiRegistro], ['Interessi sul bollo', i.interessiBollo],
  ] as [string, number][]).filter(([, v]) => v > 0) : [];

  return (
    <>
      <button className="btn btn-secondary sm pg-btn" onClick={apri}><FileCode2 size={15} strokeWidth={1.5} />File RLI</button>
      {aperto && (
        <Finestra largo titolo="File RLI per l'Agenzia delle Entrate" onChiudi={() => setAperto(false)}
          nota="Crea il file telematico del modello RLI (formato XML dell'Agenzia). Poi in Desktop Telematico: Controlla con il modulo RLI, Autentica e Invia."
          piede={<>
            <button className="btn btn-secondary" onClick={() => setAperto(false)}>Annulla</button>
            <button className="btn btn-primary" disabled={!esito?.xml} onClick={salva}>Salva il file</button>
          </>}>
          <div className="lf-g2">
            <label className="field">Adempimento
              <select className="select" value={o.tipo} onChange={e => {
                const tipo = e.target.value as TipoRli;
                set({ tipo, variazioneId: (c.variazioni || []).filter(v => v.tipo === tipo).sort((a, b) => b.data.localeCompare(a.data))[0]?.id, data: tipo === 'risoluzione' ? c.cessatoIl || ctx.today : tipo === 'proroga' ? [...(c.rinnovi || [])].sort((a, b) => b.al.localeCompare(a.al))[0]?.al || '' : o.data });
              }}>
                {TIPI_RLI.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
            <label className="field">Tipologia di contratto
              <select className="select" value={o.tipologia} onChange={e => set({ tipologia: e.target.value as TipologiaRli })}>
                {TIPOLOGIE_RLI.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
          </div>

          {prima && <>
            <div className="lf-g2">
              <label className="field">Data di stipula<input className="input" type="date" value={o.dataStipula || ''} onChange={e => set({ dataStipula: e.target.value })} /></label>
              <div className="lf-g2">
                <label className="field">Fogli<Num value={o.fogli ?? null} onChange={n => set({ fogli: n == null ? undefined : Math.max(0, Math.round(n)) })} /></label>
                <label className="field">Copie firmate<Num value={o.copie ?? null} onChange={n => set({ copie: n == null ? undefined : Math.max(0, Math.round(n)) })} /></label>
              </div>
            </div>
            <span className="note">Un foglio sono 4 facciate (2 pagine fronte e retro). Il bollo è di 16 € per foglio e per copia, se non c'è la cedolare secca.</span>
          </>}
          {(prima || o.tipo === 'proroga') && !c.cedolare && (
            <label className="check" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input type="checkbox" checked={!!o.interaDurata} onChange={e => set({ interaDurata: e.target.checked })} />
              Imposta di registro per l'intera durata (con lo sconto)
            </label>
          )}
          {o.tipo === 'annualita' && (
            <label className="field">Annualità (anno di inizio del periodo)<Num value={o.annualita ?? null} onChange={n => set({ annualita: n == null ? undefined : Math.round(n) })} /></label>
          )}
          {o.tipo === 'proroga' && (
            <label className="field">Nuova scadenza<input className="input" type="date" value={o.data || ''} onChange={e => set({ data: e.target.value })} /></label>
          )}
          {o.tipo === 'risoluzione' && (
            <div className="lf-g2">
              <label className="field">Data della risoluzione<input className="input" type="date" value={o.data || ''} onChange={e => set({ data: e.target.value })} /></label>
              <label className="field">Corrispettivo (€)<Num value={o.corrispettivo ?? null} opzionale placeholder="nessuno" onChange={n => set({ corrispettivo: n })} /></label>
            </div>
          )}
          {(o.tipo === 'cessione' || o.tipo === 'subentro') && (
            variazioni.length
              ? <label className="field">{o.tipo === 'cessione' ? 'Cessione' : 'Subentro'}
                <select className="select" value={o.variazioneId || ''} onChange={e => set({ variazioneId: e.target.value })}>
                  {variazioni.map(v => <option key={v.id} value={v.id}>{fmtD(v.data)} · {v.parte}</option>)}
                </select>
              </label>
              : <span className="note">Registrare prima la {o.tipo} con il pulsante «Cessione o subentro».</span>
          )}

          <div className="lf-g2">
            <label className="field">Chi presenta la richiesta
              <select className="select" value={o.richiedente} onChange={e => set({ richiedente: e.target.value })}>
                {persone.map(p => <option key={p.s.id} value={p.s.id}>{p.s.nome || 'Senza nome'} ({p.ruolo})</option>)}
                {prima && cfg.rea && <option value="agenzia">L'agenzia, come mediatore</option>}
              </select>
            </label>
            <label className="field">Data di invio<input className="input" type="date" value={o.dataInvio} min={ctx.today} onChange={e => set({ dataInvio: e.target.value })} /></label>
          </div>

          {(i?.totale ?? 0) > 0 && (
            <div className="lf-g2">
              <label className="field">IBAN di addebito<input className="input mono" value={o.iban} onChange={e => set({ iban: e.target.value.toUpperCase() })} /></label>
              <label className="field">CF del titolare del conto<input className="input mono" value={o.cfTitolareIban} onChange={e => set({ cfTitolareIban: e.target.value.toUpperCase().trim() })} /></label>
            </div>
          )}

          <label className="field">Nome del file
            <input className="input" value={nome ?? (esito?.nomeFile || '').replace(/\.xml$/, '')} onChange={e => setNome(e.target.value)} />
            <span className="note">Scrivilo come preferisci: «.xml» si aggiunge da solo. Puoi cambiarlo anche nella finestra di salvataggio.</span>
          </label>

          {prima && (
            <div className="field">Contratto allegato (PDF/A o TIFF)
              {o.allegato
                ? <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Paperclip size={14} strokeWidth={1.5} />{o.allegato.nome}
                  <button className="icon-btn" aria-label="Togli l'allegato" onClick={() => set({ allegato: null })}><X size={14} strokeWidth={1.5} /></button></span>
                : <button className="btn btn-secondary sm" style={{ alignSelf: 'flex-start' }} onClick={allega}><Paperclip size={14} strokeWidth={1.5} />Scegli il file</button>}
              <span className="note">Facoltativo per gli abitativi con al massimo 3 locatori e 3 conduttori persone fisiche; negli altri casi è obbligatorio.</span>
            </div>
          )}

          {esito && (
            <div className="stack" style={{ gap: 6 }}>
              {esito.errori.length > 0 && (
                <div className="stack" style={{ gap: 4 }}>
                  <strong style={{ color: 'var(--danger)' }}>Da sistemare prima di creare il file</strong>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>{esito.errori.map((e, k) => <li key={k} className="small">{e}</li>)}</ul>
                </div>
              )}
              {esito.avvisi.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--warning)' }}>{esito.avvisi.map((e, k) => <li key={k} className="small">{e}</li>)}</ul>
              )}
              {esito.xml && (
                <div className="stack" style={{ gap: 2 }}>
                  {righeImporti.map(([l, v]) => <span key={l} className="small">{l}: {fmtE2(v)}</span>)}
                  <strong>{i!.totale > 0 ? `Totale addebitato sul conto: ${fmtE2(i!.totale)}` : 'Nessun importo da versare'}</strong>
                </div>
              )}
            </div>
          )}
        </Finestra>
      )}
    </>
  );
}
