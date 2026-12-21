// Locazioni · schede di dettaglio: contratto, immobile, proprietario/inquilino.
import { useState } from 'react';
import { rubrica, ruoliPersona } from '../rubrica';
import type { ReactNode } from 'react';
import { ArrowLeft, Calculator, CalendarPlus, FilePenLine, FilePlusCorner, FileText, Handshake, Paperclip, Pencil, Plus, Printer, Receipt, Trash } from 'lucide-react';
import type { Ctx, View } from '../App';
import type { Contratto, Soggetto } from '../types';
import { days, fmtD, fmtE, fmtE2, numInput } from '../logic';
import type { AdRef } from '../locazioni';
import {
  TIPI_CON_IMPOSTA, contesto, elencoNomi, etichettaImmobile, etichettaPertinenza, fmtQuota, haInquilino, haProprietario, imuImmobile, impostaAdempimento, indirizzoImmobile,
  etichettaCessato, fineContratto, inquiliniDi, istatPct, labelAdempimento, proprietariDi, statoContratto, urgenza, fmtIban, intestatarioIban, nomeUtenza, tipoUtenza,
} from '../locazioni';
import { api } from '../api';
import { AttivitaCollegate } from './AttivitaPratica';
import { RigaAdempimento } from './LocAdempimenti';
import { Cessazione, CessioneSubentro, DepositoContratto, IncassiContratto, Rinnovo, SpeseContratto, TestoDisdetta } from './LocGestione';
import type { KindLoc } from './LocForm';
import { NomeImmobile } from './LocElenchi';
import { FileRli } from './LocRli';
import { amministratoreDi } from '../contatti';
import type { Contatto } from '../types';
import { immobileCvDa, inLocazione, perVendita, trattativeImmobile, venditoriDa } from '../cvImmobili';
import { STATO_CV, labelFase, nomiParti, nuovaParte, prezzoCv } from '../compravendite';

/** Amministratore di condominio con i recapiti e il collegamento alla rubrica. */
function Amministratore({ ctx, c }: { ctx: Ctx; c: Contatto }) {
  const apri = () => {
    const p = rubrica(ctx.data).find(x => x.fonti.some(f => f.k === 'contatto' && f.id === c.id));
    if (p) ctx.apriPersona(p.chiave);
  };
  return (
    <span className="stack" style={{ gap: 0 }}>
      <LinkScheda onClick={apri}>{c.nome || 'Senza nome'}</LinkScheda>
      {(c.tel || c.email) && <span className="small muted">{[c.tel, c.email].filter(Boolean).join(' · ')}</span>}
    </span>
  );
}

// ---------- Parti comuni delle schede ----------

/** Pulsanti Report / Modifica / Elimina in alto a destra (con eventuali azioni in più prima). */
function AzioniScheda({ ctx, kind, id, extra }: { ctx: Ctx; kind: KindLoc; id: string; extra?: ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {extra}
      <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.loc.stampa(kind, id)}><Printer size={15} strokeWidth={1.5} />Report</button>
      <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.loc.modifica(kind, id)}><Pencil size={15} strokeWidth={1.5} />Modifica</button>
      <button className="btn btn-secondary sm pg-btn danger" onClick={() => ctx.loc.elimina(kind, id)}><Trash size={15} strokeWidth={1.5} />Elimina</button>
    </div>
  );
}

/** Collegamento di ritorno all'elenco. */
function TornaA({ ctx, label, vista }: { ctx: Ctx; label: string; vista: View }) {
  return (
    <button className="link muted" style={{ color: 'var(--ink-500)', alignSelf: 'flex-start' }} onClick={() => ctx.vaiA(vista)}>
      <ArrowLeft size={15} strokeWidth={1.5} />{label}
    </button>
  );
}

/** Elenco di soggetti cliccabili, con un'annotazione facoltativa (es. la quota). */
function ElencoSoggetti({ ctx, kind, xs }: { ctx: Ctx; kind: KindLoc; xs: { s: Soggetto; extra?: string }[] }) {
  if (xs.length) {
    return (
      <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '2px 14px' }}>
        {xs.map(({ s, extra }) => (
          <span key={s.id}>
            <LinkScheda onClick={() => ctx.loc.apri(kind, s.id)}>{s.nome}</LinkScheda>
            {extra && <span className="small muted"> ({extra})</span>}
          </span>
        ))}
      </span>
    );
  }
  return <>—</>;
}

/** Griglia etichetta/valore dei dati della scheda (i valori vuoti diventano "—"). */
export function DatiScheda({ righe }: { righe: [string, ReactNode][] }) {
  return (
    <div className="lc-dati">
      {righe.map(([label, valore]) => (
        <div key={label}>
          <span className="pg-label-s">{label}</span>
          <span>{valore === '' || valore == null ? '—' : valore}</span>
        </div>
      ))}
    </div>
  );
}

const LinkScheda = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button className="link" style={{ fontSize: 'inherit', textAlign: 'left' }} onClick={onClick}>{children}</button>
);

/** Documenti allegati al contratto (salvati nella cartella dati). */
function Allegati({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const allegati = c.allegati || [];
  const salva = (nuovi: NonNullable<Contratto['allegati']>, toast: string) => ctx.mutate(d => ({
    ...d,
    loc: { ...d.loc, contratti: d.loc.contratti.map(x => (x.id === c.id ? { ...x, allegati: nuovi } : x)) },
  }), { toast });
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="h2">Documenti</h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary sm" onClick={async () => {
            const scelti = await api.scegliPdf();
            if (!scelti.length) return;
            const salvati = await api.salvaAllegati(c.id, scelti.map(f => ({ nome: f.nome, percorso: f.percorso })));
            salva([...allegati, ...salvati], salvati.length === 1 ? 'Documento allegato' : `${salvati.length} documenti allegati`);
          }}>
            <Paperclip size={15} strokeWidth={1.5} />Allega file
          </button>
        </div>
      </div>
      <div className="card">
        {allegati.map(f => (
          <div key={f.file} className="pref-row" style={{ padding: '10px 20px' }}>
            <button className="link" style={{ fontSize: 14 }} onClick={() => api.apriAllegato(f.file)}><FileText size={15} strokeWidth={1.5} />{f.nome}</button>
            <button className="icon-btn" aria-label={`Togli ${f.nome}`} title="Togli il documento" onClick={() => ctx.openModal({
              kind: 'conferma',
              f: { titolo: 'Togliere il documento?', ok: 'Togli', testo: `Il file "${f.nome}" verrà eliminato dalla cartella dati.` },
              azione: () => {
                api.eliminaAllegato(f.file);
                salva(allegati.filter(x => x.file !== f.file), 'Documento tolto');
              },
            })}>
              <Trash size={15} strokeWidth={1.5} />
            </button>
          </div>
        ))}
        {!allegati.length && <div className="empty">Nessun documento allegato. Si possono allegare il contratto firmato, le ricevute dell'Agenzia e altri file.</div>}
      </div>
    </section>
  );
}

const testataScheda = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' } as const;

/** Contratti attivi prima, poi i più recenti. */
const perStatoEInizio = (x: Contratto, y: Contratto) => {
  if (x.stato === y.stato) return y.inizio.localeCompare(x.inizio);
  if (x.stato === 'attivo') return -1;
  return 1;
};

// ---------- Contratto ----------

export function SchedaContratto({ ctx, c }: { ctx: Ctx; c: Contratto }) {
  const { data, today } = ctx;
  const loc = data.loc;
  const locCfg = data.locCfg;
  const cx = contesto(loc, c);
  const { imm, propNomi, inqNomi } = cx;
  const proprietari = proprietariDi(loc, imm);
  const st = statoContratto(c, today);
  const pratica = data.pratiche.find(p => p.id === c.praticaId);
  /** Adempimento per cui è aperta la scelta della parte a cui addebitare l'imposta. */
  const [addebito, setAddebito] = useState<string | null>(null);
  const refs: AdRef[] = c.adempimenti.map(a => ({ a, c, ...cx }));
  const aperti = refs.filter(r => r.a.stato !== 'completato').sort((x, y) => x.a.scadenza.localeCompare(y.a.scadenza));
  const completati = refs.filter(r => r.a.stato === 'completato').sort((x, y) => (y.a.completatoIl || y.a.scadenza).localeCompare(x.a.completatoIl || x.a.scadenza));
  const residui = c.scadenza ? days(today, c.scadenza) : null;
  const nAttivita = data.attivita.filter(t => t.contrattoId === c.id && t.status !== 'done').length;

  /** Apre la nuova voce della pratica collegata, da rimborsare, con l'imposta dell'adempimento. */
  const addebita = (r: AdRef, pi: number) => {
    if (!pratica) return;
    const voci = data.config.voci[pratica.tipo];
    const voce = r.a.tipo === 'registrazione' && voci.includes('Registrazione contratto')
      ? 'Registrazione contratto'
      : voci.includes('Imposta di registro') ? 'Imposta di registro' : voci[0];
    const imposta = impostaAdempimento(c, r.a, cx.imm, data.fisco);
    setAddebito(null);
    ctx.openModal({
      kind: 'rata',
      pid: pratica.id,
      pi,
      f: {
        voce,
        descr: `${labelAdempimento(locCfg, r.a)} ${r.a.scadenza.slice(0, 4)} — ${c.rif}`,
        importo: imposta == null ? '' : numInput(imposta),
        scadenza: r.a.scadenza < today ? today : r.a.scadenza,
        agente: pratica.agente,
        rimbAuto: '1',
      },
    });
  };

  const istat = istatPct(c);
  const amm = amministratoreDi(data, imm);
  const righe: [string, ReactNode][] = [
    [proprietari.length > 1 ? 'Proprietari' : 'Proprietario', <ElencoSoggetti ctx={ctx} kind="proprietario" xs={proprietari.map(p => ({ s: p.s, extra: proprietari.length > 1 ? fmtQuota(p.quota) : '' }))} />],
    [cx.inqs.length > 1 ? 'Inquilini' : 'Inquilino', <ElencoSoggetti ctx={ctx} kind="inquilino" xs={cx.inqs.map((s: Soggetto) => ({ s }))} />],
    ['Immobile', imm ? <LinkScheda onClick={() => ctx.loc.apri('immobile', imm.id)}>{[indirizzoImmobile(imm), imm.nome, imm.piano, imm.sub && `Sub ${imm.sub}`].filter(Boolean).join(' · ')}</LinkScheda> : '—'],
    ...(amm ? [['Amministratore di condominio', <Amministratore ctx={ctx} c={amm} />] as [string, ReactNode]] : []),
    ['Tipologia contratto', c.tipo],
    ['Canone mensile', fmtE(c.canone)],
    ['Canone annuo', fmtE(c.canone * 12)],
    ['Deposito cauzionale', c.deposito == null ? '' : fmtE(c.deposito)],
    ...(c.iban ? [['IBAN per il canone', <span className="stack" style={{ gap: 0 }}>
      <span className="mono" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{fmtIban(c.iban)}</span>
      <span className="small muted">intestato a {intestatarioIban(loc, c) || '—'}</span>
    </span>] as [string, ReactNode]] : []),
    ['Adeguamento ISTAT', c.cedolare
      ? 'Non si applica (cedolare secca)'
      : istat ? `${istat}% della variazione FOI${c.ultimoIstat ? ` · ultimo ${fmtD(c.ultimoIstat)}` : ''}` : 'Non previsto'],
    ['Cedolare secca', c.cedolare ? 'Sì' : 'No'],
    ['Data inizio', fmtD(c.inizio)],
    ['Data scadenza', <>
      {fmtD(c.scadenza)}
      {residui != null && c.stato === 'attivo' && (
        <span className="small" style={{ color: residui < 0 ? 'var(--danger)' : residui <= 90 ? 'var(--warning)' : 'var(--ink-500)' }}>
          {' · '}{residui < 0 ? `scaduto da ${-residui} gg` : `tra ${residui} gg`}
        </span>
      )}
    </>],
    ...(c.stato === 'cessato' ? [['Fine del contratto', <>{fmtD(fineContratto(c))}<span className="small" style={{ color: 'var(--ink-500)' }}>{c.risolto ? ' · risoluzione anticipata' : ' · cessato'}</span></>] as [string, ReactNode]] : []),
    ['Disdetta', <TestoDisdetta ctx={ctx} c={c} />],
    ['Cod. registrazione', <span className="mono" style={{ fontSize: 13 }}>{c.codiceReg || '—'}</span>],
    ...(c.identificativo ? [['Codice identificativo', <span className="mono" style={{ fontSize: 13 }}>{c.identificativo}</span>] as [string, ReactNode]] : []),
    ['Pratica collegata', pratica ? <LinkScheda onClick={() => ctx.openPratica(pratica.id)}>Rif. {pratica.rif} — {pratica.immobile}</LinkScheda> : 'Nessuna'],
    ...(c.note ? [['Note', c.note] as [string, ReactNode]] : []),
  ];

  return (
    <div className="view g24">
      <div style={testataScheda}>
        <TornaA ctx={ctx} label="Contratti" vista="loc-contratti" />
        <AzioniScheda ctx={ctx} kind="contratto" id={c.id} extra={<>
          <button className="btn btn-primary sm" onClick={() => ctx.loc.documento(c.id)}><FilePenLine size={15} strokeWidth={1.5} />Genera documento</button>
          <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.loc.calcola(c.immobileId, c.id)}><Calculator size={15} strokeWidth={1.5} />Calcola imposte</button>
          <Rinnovo ctx={ctx} c={c} />
          <CessioneSubentro ctx={ctx} c={c} />
          <Cessazione ctx={ctx} c={c} />
          <FileRli ctx={ctx} c={c} />
        </>} />
      </div>

      <div className="stack" style={{ gap: 0 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="eyebrow">{c.rif} · {c.tipo}</span>
          <span className="pill lg" style={{ color: st.color, background: st.bg }}>{st.label}</span>
          {imm?.nome && <NomeImmobile nome={imm.nome} />}
        </div>
        <h1 className="h1" style={{ margin: '8px 0 2px' }}>{etichettaImmobile(imm)}</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>
          {proprietari.length > 1 ? 'Locatori' : 'Locatore'} {propNomi} · {cx.inqs.length > 1 ? 'Conduttori' : 'Conduttore'} {inqNomi}
        </span>
      </div>

      <section className="card" style={{ padding: '20px 24px' }}>
        <DatiScheda righe={righe} />
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="h2">Adempimenti</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            {aperti.length > 0 && <button className="btn btn-secondary sm" onClick={() => ctx.loc.ics(aperti)}><CalendarPlus size={15} strokeWidth={1.5} />Esporta in calendario</button>}
            <button className="btn btn-primary sm" onClick={() => ctx.loc.nuovo('adempimento', { contrattoId: c.id })}><Plus size={15} strokeWidth={1.5} />Aggiungi adempimento</button>
          </div>
        </div>
        <div className="card">
          {[...aperti, ...completati].map(r => {
            const addebitabile = pratica && TIPI_CON_IMPOSTA.includes(r.a.tipo) && (impostaAdempimento(c, r.a, cx.imm, data.fisco) ?? 0) > 0;
            return (
              <div key={r.a.id}>
                <RigaAdempimento ctx={ctx} r={r} contesto={false} extra={addebitabile ? (
                  <button className="btn btn-secondary xs" title="Crea nella pratica collegata la voce da rimborsare"
                    onClick={e => { e.stopPropagation(); setAddebito(addebito === r.a.id ? null : r.a.id); }}>
                    <Receipt size={13} strokeWidth={1.5} />Addebita
                  </button>
                ) : null} />
                {addebito === r.a.id && pratica && (
                  <div className="lc-addebito">
                    <span className="note">Addebita in Rif. {pratica.rif} a:</span>
                    {pratica.parti.map((pt, pi) => <button key={pi} className="btn btn-secondary xs" onClick={() => addebita(r, pi)}>{pt.ruolo} {pt.nome}</button>)}
                    <button className="link muted" onClick={() => setAddebito(null)}>Annulla</button>
                  </div>
                )}
              </div>
            );
          })}
          {!refs.length && <div className="empty">Nessun adempimento registrato.</div>}
        </div>
        {c.praticaId === '' && c.adempimenti.some(a => a.tipo === 'imposta') && (
          <span className="note">Collegando una pratica (Modifica) si può addebitare l'imposta di registro come voce da rimborsare.</span>
        )}
      </section>

      <IncassiContratto ctx={ctx} c={c} />
      <SpeseContratto ctx={ctx} c={c} />
      <DepositoContratto ctx={ctx} c={c} />

      <Allegati ctx={ctx} c={c} />

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 24, alignItems: 'start' }}>
        <AttivitaCollegate ctx={ctx} filtro={t => t.contrattoId === c.id} extra={{ contrattoId: c.id }} titolo={`Attività${nAttivita ? ` (${nAttivita})` : ''}`} cosa="al contratto" nome={c.rif} />
        <section className="card" style={{ padding: '18px 22px' }}>
          <span className="parte-ruolo">Storico</span>
          <div className="lc-storico">
            {[...c.storico].reverse().map((s, i) => <div key={i}><span className="mono">{fmtD(s.data)}</span><span>{s.testo}</span></div>)}
            {!c.storico.length && <span className="note">Nessuna azione registrata.</span>}
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------- Immobile ----------

export function SchedaImmobile({ ctx, id }: { ctx: Ctx; id: string }) {
  const { data, today } = ctx;
  const loc = data.loc;
  const m = loc.immobili.find(x => x.id === id);
  if (!m) return null;
  const proprietari = proprietariDi(loc, m);
  const contratti = loc.contratti.filter(c => c.immobileId === m.id).sort(perStatoEInizio);
  const attivo = contratti.find(c => c.stato === 'attivo');
  const imu = imuImmobile(m, data.locCfg, attivo);
  const amm = amministratoreDi(data, m);
  const vendite = trattativeImmobile(data, m.id);
  const inVendita = vendite.find(c => c.stato === 'attiva');

  return (
    <div className="view g24">
      <div style={testataScheda}>
        <TornaA ctx={ctx} label={ctx.listaImmobili === 'cv-immobili' ? 'Immobili in vendita' : 'Immobili'} vista={ctx.listaImmobili} />
        <AzioniScheda ctx={ctx} kind="immobile" id={m.id} extra={<>
          <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.loc.calcola(m.id)}><Calculator size={15} strokeWidth={1.5} />Calcola imposte</button>
          {!attivo && <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.loc.nuovo('contratto', { immobileId: m.id })}><FilePlusCorner size={15} strokeWidth={1.5} />Nuovo contratto</button>}
          {!inVendita && (
            <button className="btn btn-secondary sm pg-btn" onClick={() => {
              const venditori = venditoriDa(data, m);
              ctx.cv.nuova({ immobileId: m.id, immobile: immobileCvDa(m), parti: venditori.length ? venditori : [nuovaParte('venditore')] });
            }}><Handshake size={15} strokeWidth={1.5} />Metti in vendita</button>
          )}
        </>} />
      </div>

      <div className="stack" style={{ gap: 0 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="eyebrow">{m.tipologia || 'Immobile'}{m.mq ? ` · mq ${m.mq}` : ''}</span>
          {attivo
            ? <span className="pill lg" style={{ color: 'var(--success)', background: 'var(--success-bg)' }}>Locato</span>
            : inLocazione(m) && <span className="pill lg" style={{ color: 'var(--warning)', background: 'var(--warning-bg)' }}>Sfitto</span>}
          {inVendita
            ? <span className="pill lg" style={{ color: 'var(--info)', background: 'var(--info-bg)' }}>In vendita</span>
            : perVendita(m) && <span className="pill lg" style={{ color: 'var(--ink-500)', background: 'var(--paper-100)' }}>Per la vendita</span>}
          {m.nome && <NomeImmobile nome={m.nome} />}
        </div>
        <h1 className="h1" style={{ margin: '8px 0 2px' }}>{indirizzoImmobile(m)}</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>{[m.comune, m.piano].filter(Boolean).join(' · ')}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr)', gap: 24, alignItems: 'start' }}>
        <section className="card" style={{ padding: '20px 24px' }}>
          <span className="parte-ruolo">Dati dell'immobile</span>
          <DatiScheda righe={[
            ['Tipologia', m.tipologia],
            ['Civico', m.civico],
            ['Piano', m.piano],
            ['Superficie', m.mq == null ? '' : `mq ${m.mq}`],
            ['Vani', m.vani],
            ['Classe energetica', m.classe],
            ['Categoria catastale', m.categoria],
            ['Rendita catastale', m.rc == null ? '' : fmtE2(m.rc)],
            ['Foglio', m.foglio],
            ['Particella', m.particella],
            ['Subalterno', m.sub],
            ...(m.pertinenze.length ? [[m.pertinenze.length > 1 ? 'Pertinenze' : 'Pertinenza', <div className="stack" style={{ gap: 2 }}>{m.pertinenze.map(p => <span key={p.id}>{etichettaPertinenza(m, p)}</span>)}</div>] as [string, ReactNode]] : []),
            ['IMU annua stimata', imu
              ? <>{fmtE(imu.imu)} <span className="small muted">(×{imu.molt}, {String(imu.aliquota).replace('.', ',')}‰{imu.concordato ? ', canone concordato −25%' : ''}{imu.pertinenze ? `, con ${imu.pertinenze > 1 ? `${imu.pertinenze} pertinenze` : 'la pertinenza'}` : ''})</span></>
              : <span className="small muted">servono rendita, categoria e aliquota del comune</span>],
            ...(m.note ? [['Note', m.note] as [string, ReactNode]] : []),
          ]} />
        </section>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="card" style={{ padding: '18px 22px' }}>
            <span className="parte-ruolo">{proprietari.length > 1 ? 'Proprietari' : 'Proprietario'}</span>
            {proprietari.map(({ s, quota }) => (
              <div key={s.id} className="stack" style={{ marginTop: 8 }}>
                <span>
                  <LinkScheda onClick={() => ctx.loc.apri('proprietario', s.id)}>{s.nome}</LinkScheda>
                  {proprietari.length > 1 && <span className="small muted"> · quota {fmtQuota(quota)}{imu ? ` · IMU ${fmtE(imu.imu * quota / 100)}` : ''}</span>}
                </span>
                <span className="small muted">{[s.doc, s.tel, s.email].filter(Boolean).join(' · ')}</span>
              </div>
            ))}
            {!proprietari.length && (
              <div className="stack" style={{ marginTop: 8 }}>
                {vendite[0] && nomiParti(vendite[0], 'venditore', '')
                  ? <><span>{nomiParti(vendite[0], 'venditore')}</span><span className="small muted">venditori della trattativa {vendite[0].rif}</span></>
                  : <span>—</span>}
              </div>
            )}
          </section>
          <section className="card" style={{ padding: '18px 22px' }}>
            <span className="parte-ruolo">Utenze</span>
            {m.utenze.map(u => (
              <div key={u.id} className="stack" style={{ marginTop: 8, gap: 0 }}>
                <span><span style={{ fontWeight: 500 }}>{nomeUtenza(u)}</span>{u.fornitore && <span className="small muted"> · {u.fornitore}</span>}</span>
                {u.codice && <span className="small"><span className="muted">{tipoUtenza(u.tipo).codice}</span> <span className="mono">{u.codice}</span></span>}
                {u.note && <span className="small muted">{u.note}</span>}
              </div>
            ))}
            {!m.utenze.length && <div style={{ marginTop: 8 }}><button className="link" onClick={() => ctx.loc.modifica('immobile', m.id)}>Aggiungi POD, PDR e contatori</button></div>}
          </section>
          <section className="card" style={{ padding: '18px 22px' }}>
            <span className="parte-ruolo">Amministratore di condominio</span>
            <div style={{ marginTop: 8 }}>
              {amm ? <Amministratore ctx={ctx} c={amm} /> : <button className="link" onClick={() => ctx.loc.modifica('immobile', m.id)}>Indica l'amministratore</button>}
            </div>
          </section>
          {(inLocazione(m) || attivo) && <section className="card" style={{ padding: '18px 22px' }}>
            <span className="parte-ruolo">Contratto in essere</span>
            {attivo ? (
              <div className="stack" style={{ marginTop: 8, gap: 4 }}>
                <LinkScheda onClick={() => ctx.loc.apri('contratto', attivo.id)}>{attivo.rif} · {attivo.tipo}</LinkScheda>
                <span className="small">{attivo.inquilini.length > 1 ? 'Inquilini' : 'Inquilino'} {elencoNomi(inquiliniDi(loc, attivo))} · {fmtE(attivo.canone)} al mese</span>
                <span className="small muted">{fmtD(attivo.inizio)} – {fmtD(attivo.scadenza)} · {statoContratto(attivo, today).label}</span>
              </div>
            ) : (
              <span className="note" style={{ display: 'block', marginTop: 8 }}>Immobile attualmente sfitto — nessun contratto attivo.</span>
            )}
          </section>}
        </div>
      </div>

      {vendite.length > 0 && (
        <section className="section">
          <div className="section-head"><h2 className="h2">Compravendite</h2></div>
          <div className="card">
            {vendite.map(c => (
              <div key={c.id} className="trow click" style={{ gridTemplateColumns: '90px minmax(0,1fr) minmax(0,1fr) 120px 160px' }} onClick={() => ctx.cv.apri(c.id)}>
                <span className="mono" style={{ fontSize: 12 }}>{c.rif}</span>
                <span style={{ fontWeight: 500 }}>{'Venditore '}{nomiParti(c, 'venditore')}</span>
                <span className="small">{'Acquirente '}{nomiParti(c, 'acquirente')}</span>
                <span className="r">{prezzoCv(c) != null ? fmtE(prezzoCv(c) as number) : '—'}</span>
                <span className="small" style={{ color: STATO_CV[c.stato].color, fontWeight: 500 }}>{c.stato === 'attiva' ? labelFase(data.cvCfg, c.fase) : STATO_CV[c.stato].label}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {(inLocazione(m) || contratti.length > 0) && <section className="section">
        <div className="section-head"><h2 className="h2">Storico contratti</h2></div>
        <div className="card">
          {contratti.map(c => (
            <div key={c.id} className="trow click" style={{ gridTemplateColumns: '200px minmax(0,1fr) minmax(0,1fr) 110px 160px' }} onClick={() => ctx.loc.apri('contratto', c.id)}>
              <span className="mono" style={{ fontSize: 12 }}>{fmtD(c.inizio)} – {fmtD(fineContratto(c))}</span>
              <span style={{ fontWeight: 500 }}>{elencoNomi(inquiliniDi(loc, c))}</span>
              <span className="small">{c.tipo}</span>
              <span className="r">{fmtE(c.canone)}</span>
              <span className="small" style={{ color: c.stato === 'attivo' ? 'var(--success)' : 'var(--ink-500)', fontWeight: 500 }}>{c.stato === 'attivo' ? 'Attivo' : etichettaCessato(c)}</span>
            </div>
          ))}
          {!contratti.length && <div className="empty">Nessun contratto per questo immobile.</div>}
        </div>
      </section>}
    </div>
  );
}

// ---------- Proprietario / inquilino ----------

export function SchedaSoggetto({ ctx, kind, s }: { ctx: Ctx; kind: 'proprietario' | 'inquilino'; s: Soggetto }) {
  const { data, today } = ctx;
  const loc = data.loc;
  const proprietario = kind === 'proprietario';
  const immobili = proprietario ? loc.immobili.filter(m => haProprietario(m, s.id)) : [];
  const contratti = proprietario
    ? loc.contratti.filter(c => immobili.some(m => m.id === c.immobileId))
    : loc.contratti.filter(c => haInquilino(c, s.id));
  contratti.sort(perStatoEInizio);
  const attivi = contratti.filter(c => c.stato === 'attivo').length;
  const persona = rubrica(data).find(p => p.fonti.some(f => f.k === kind && f.id === s.id));
  const adempimentiAperti: AdRef[] = contratti.filter(c => c.stato === 'attivo').flatMap(c => {
    const cx = contesto(loc, c);
    return c.adempimenti.filter(a => a.stato !== 'completato').map(a => ({ a, c, ...cx }));
  }).sort((x, y) => x.a.scadenza.localeCompare(y.a.scadenza));

  return (
    <div className="view g24">
      <div style={testataScheda}>
        <TornaA ctx={ctx} label={proprietario ? 'Proprietari' : 'Inquilini'} vista="loc-anagrafiche" />
        <AzioniScheda ctx={ctx} kind={kind} id={s.id} extra={
          <button className="btn btn-secondary sm pg-btn" onClick={() => ctx.loc.nuovo(
            proprietario ? 'immobile' : 'contratto',
            proprietario ? { proprietari: [{ id: s.id, quota: 100 }] } : { inquilini: [s.id] },
          )}>
            <Plus size={15} strokeWidth={1.5} />{proprietario ? 'Nuovo immobile' : 'Nuovo contratto'}
          </button>
        } />
      </div>

      <div className="stack" style={{ gap: 0 }}>
        <span className="eyebrow">{proprietario ? 'Proprietario' : 'Inquilino'} · {s.tipo}</span>
        <h1 className="h1" style={{ margin: '8px 0 2px' }}>{s.nome || 'Senza nome'}</h1>
        <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>
          {proprietario
            ? `${immobili.length === 1 ? '1 immobile' : `${immobili.length} immobili`} · ${attivi} contratti attivi`
            : `${attivi} contratti attivi · ${contratti.length} in totale`}
        </span>
        {persona && persona.fonti.length > 1 && (
          <span className="small muted" style={{ marginTop: 6 }}>
            {'Compare anche come '}{ruoliPersona(persona).filter(r => r !== (proprietario ? 'Proprietario' : 'Inquilino')).join(', ').toLowerCase() || (proprietario ? 'proprietario' : 'inquilino') + ' in un\'altra scheda'}{' · '}
            <button className="link" onClick={() => ctx.apriPersona(persona.chiave)}>Apri nella rubrica</button>
          </span>
        )}
      </div>

      <section className="card" style={{ padding: '20px 24px' }}>
        <DatiScheda righe={[
          [s.tipo === 'Società' ? 'P. IVA' : 'Codice fiscale', <span className="mono" style={{ fontSize: 13 }}>{s.doc || '—'}</span>],
          ['Telefono', s.tel],
          ['Email', s.email],
          [s.tipo === 'Società' ? 'Sede' : 'Residenza', s.residenza],
          ...(s.note ? [['Note', s.note] as [string, ReactNode]] : []),
        ]} />
      </section>

      {proprietario && (
        <section className="section">
          <div className="section-head"><h2 className="h2">Immobili</h2></div>
          <div className="card">
            {immobili.map(m => {
              const att = loc.contratti.find(c => c.immobileId === m.id && c.stato === 'attivo');
              const q = m.proprietari.find(x => x.id === s.id);
              return (
                <div key={m.id} className="trow click" style={{ gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,0.8fr) 100px minmax(0,1fr) 110px' }} onClick={() => ctx.loc.apri('immobile', m.id)}>
                  <div className="stack">
                    <span style={{ fontWeight: 500 }}>{indirizzoImmobile(m)}{m.nome && <NomeImmobile nome={m.nome} />}</span>
                    <span className="small muted">{m.comune}{m.proprietari.length > 1 && q ? ` · quota ${fmtQuota(q.quota)}` : ''}</span>
                  </div>
                  <span className="small">{m.tipologia}</span>
                  <span className="small" style={{ color: att ? 'var(--success)' : 'var(--warning)', fontWeight: 500 }}>{att ? 'Locato' : 'Sfitto'}</span>
                  <span className="small ellipsis">{att ? elencoNomi(inquiliniDi(loc, att)) : '—'}</span>
                  <span className="small muted">{att ? `scad. ${fmtD(att.scadenza)}` : ''}</span>
                </div>
              );
            })}
            {!immobili.length && <div className="empty">Nessun immobile registrato.</div>}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head"><h2 className="h2">Contratti</h2></div>
        <div className="card">
          {contratti.map(c => {
            const cx = contesto(loc, c);
            const st = statoContratto(c, today);
            return (
              <div key={c.id} className="trow click" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) minmax(0,0.9fr) 200px 150px' }} onClick={() => ctx.loc.apri('contratto', c.id)}>
                <div className="stack">
                  <span style={{ fontWeight: 500 }}>{etichettaImmobile(cx.imm)}{cx.imm?.nome && <NomeImmobile nome={cx.imm.nome} />}</span>
                  <span className="small muted">{c.rif}</span>
                </div>
                <span className="small ellipsis">
                  {proprietario
                    ? `${cx.inqs.length > 1 ? 'Inquilini' : 'Inquilino'} ${cx.inqNomi}`
                    : `${cx.props.length > 1 ? 'Proprietari' : 'Proprietario'} ${cx.propNomi}`}
                </span>
                <span className="small">{c.tipo}</span>
                <span className="mono" style={{ fontSize: 12 }}>{fmtD(c.inizio)} – {fmtD(fineContratto(c))}</span>
                <span><span className="pill" style={{ color: st.color, background: st.bg }}>{st.label}</span></span>
              </div>
            );
          })}
          {!contratti.length && <div className="empty">Nessun contratto.</div>}
        </div>
      </section>

      {adempimentiAperti.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="h2">Adempimenti aperti</h2>
            <span className="note">{adempimentiAperti.filter(r => urgenza(r.a, today).key === 'scadute').length} scaduti</span>
          </div>
          <div className="card">
            {adempimentiAperti.map(r => <RigaAdempimento key={r.a.id} ctx={ctx} r={r} />)}
          </div>
        </section>
      )}
    </div>
  );
}
