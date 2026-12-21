// Calcolatrice: imposte su locazioni e compravendite, ravvedimento, mutuo e interessi legali.
import type { ReactNode } from 'react';
import { Copy, RotateCcw, TriangleAlert } from 'lucide-react';
import type { Ctx } from '../App';
import { fmtD, fmtE2 } from '../logic';
import { CATEGORIE_CATASTALI, TIPI_CON_IMPOSTA, contesto, durataMesi, impostaAdempimento, indirizzoImmobile, labelAdempimento, registroContratto } from '../locazioni';
import { indirizzoCv, prezzoCv } from '../compravendite';
import {
  avvisoTassoLegale, capitaleDaRata, imposteCompravendita, imposteCompromesso, interessiLegali, pianoMutuo, ravvedimentoCompromesso,
  ravvedimentoRegistrazione, ravvedimentoVersamento, registroLocazione, registroProroga, registroRisoluzione, scadenzaRegistrazioneAtto,
  scadenzeRegistro, sostitutivaMutuo, TIPI_LOCAZIONE, VENDITORI, type MetodoAmmortamento, type TipoLocazione, type Venditore,
} from '../calcoli';
import type { Adempimento, Contratto } from '../types';
import { calcoloVuoto, LocCalcolatrice, type StatoCalcolo } from './LocCalcolatrice';
import { Cerca } from './Cerca';
import { Num } from './ProgettoEditor';

// ---------- Stato ----------

export type TabCalc = 'annue' | 'registro' | 'ravvedimento' | 'compromesso' | 'acquisto' | 'mutuo' | 'interessi';

/** Registro locazioni. */
export interface StatoReg {
  contrattoId: string;
  canoneAnnuo: number;
  durataMesi: number;
  tipo: TipoLocazione;
  concordato: boolean;
  unica: boolean;
  cedolare: boolean;
  stipula: string;
  decorrenza: string;
  facciate: number;
  copie: number;
  mesiProroga: number;
}
/** Ravvedimento per tardiva registrazione o versamento tardivo. */
export interface StatoRav {
  caso: 'registrazione' | 'versamento';
  adempimento: 'annualita' | 'proroga' | 'risoluzione' | 'cessione';
  contrattoId: string;
  adempimentoId: string;
  imposta: number;
  cedolare: boolean;
  stipula: string;
  decorrenza: string;
  scadenza: string;
  versamento: string;
}
/** Compromesso (preliminare). */
export interface StatoPrel {
  cvId: string;
  firma: string;
  versamento: string;
  caparra: number | null;
  acconti: number | null;
  iva: boolean;
  attoPubblico: boolean;
  facciate: number;
  copie: number;
}
/** Imposte d'acquisto. */
export interface StatoAcq {
  cvId: string;
  venditore: Venditore;
  prezzo: number;
  unita: { categoria: string; rendita: number | null }[];
  primaCasa: boolean;
  prezzoValore: boolean;
  personaFisica: boolean;
  credito: number;
  mutuo: number | null;
  provvigione: number | null;
  notaio: number | null;
  aliquotaIva: number | null;
  /** Imposta pagata sul compromesso, scomputabile dal registro. */
  scomputo?: number | null;
}
/** Mutuo. */
export interface StatoMutuo {
  capitale: number;
  tan: number;
  anni: number;
  rateAnno: number;
  metodo: 'francese' | 'italiano';
  spese: number;
  /** Rata sostenibile per il calcolo dell'importo finanziabile. */
  rata: number | null;
}
/** Interessi legali. */
export interface StatoInt {
  capitale: number;
  dal: string;
  al: string;
  capitalizzazione: boolean;
}
export interface StatoCalc {
  tab: TabCalc;
  annue: StatoCalcolo;
  reg: StatoReg;
  rav: StatoRav;
  prel: StatoPrel;
  acq: StatoAcq;
  mu: StatoMutuo;
  int: StatoInt;
}

export const statoCalcVuoto = (today: string): StatoCalc => ({
  tab: 'annue',
  annue: calcoloVuoto(),
  reg: { contrattoId: '', canoneAnnuo: 0, durataMesi: 48, tipo: 'abitativo', concordato: false, unica: false, cedolare: false, stipula: today, decorrenza: today, facciate: 4, copie: 2, mesiProroga: 12 },
  rav: { caso: 'registrazione', adempimento: 'annualita', contrattoId: '', adempimentoId: '', imposta: 0, cedolare: false, stipula: today, decorrenza: today, scadenza: today, versamento: today },
  prel: { cvId: '', firma: today, versamento: today, caparra: null, acconti: null, iva: false, attoPubblico: false, facciate: 4, copie: 1 },
  acq: { cvId: '', venditore: 'privato', prezzo: 0, unita: [{ categoria: 'A/2', rendita: null }], primaCasa: true, prezzoValore: true, personaFisica: true, credito: 0, mutuo: null, provvigione: null, notaio: null, aliquotaIva: null },
  mu: { capitale: 150000, tan: 3, anni: 25, rateAnno: 12, metodo: 'francese', spese: 0, rata: null },
  int: { capitale: 0, dal: today, al: today, capitalizzazione: false },
});

const TABS: [TabCalc, string][] = [
  ['annue', 'Imposte annue'],
  ['registro', 'Registro locazioni'],
  ['ravvedimento', 'Ravvedimento'],
  ['compromesso', 'Compromesso'],
  ['acquisto', "Imposte d'acquisto"],
  ['mutuo', 'Mutuo'],
  ['interessi', 'Interessi legali'],
];

/** Apre Impostazioni sulla scheda dei parametri fiscali. */
export function apriParametri(ctx: Ctx) {
  try {
    localStorage.setItem('tab-impostazioni', JSON.stringify({ tab: 'fisco' }));
  } catch { /* localStorage non disponibile */ }
  ctx.vaiA('impostazioni');
}

type ChiaveSotto = 'reg' | 'rav' | 'prel' | 'acq' | 'mu' | 'int';
/** Sotto-stato di ciascuna scheda (per Azzera). */
const STATO_TAB: Record<Exclude<TabCalc, 'annue'>, ChiaveSotto> = {
  registro: 'reg',
  ravvedimento: 'rav',
  compromesso: 'prel',
  acquisto: 'acq',
  mutuo: 'mu',
  interessi: 'int',
};

const euro = fmtE2;
const pct = (n: number) => `${String(n).replace('.', ',')}%`;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// ---------- Precompilazione ----------

/** Registro locazioni precompilato da un contratto dell'archivio. */
export function regDaContratto(ctx: Ctx, s: StatoReg, contrattoId: string): StatoReg {
  const c = ctx.data.loc.contratti.find(x => x.id === contrattoId);
  if (!c) return { ...s, contrattoId: '' };
  const rg = registroContratto(c, ctx.data.loc.immobili.find(m => m.id === c.immobileId));
  return {
    ...s,
    contrattoId,
    canoneAnnuo: c.canone * 12,
    durataMesi: durataMesi(c),
    tipo: rg.tipo,
    concordato: rg.concordato,
    unica: rg.unica,
    cedolare: c.cedolare,
    stipula: c.inizio || s.stipula,
    decorrenza: c.inizio || s.decorrenza,
  };
}

/** Ravvedimento precompilato da un adempimento scaduto (registrazione, annualità, proroga, cessione, risoluzione). */
export function ravDaAdempimento(ctx: Ctx, s: StatoRav, contrattoId: string, adempimentoId: string): StatoRav {
  const c = ctx.data.loc.contratti.find(x => x.id === contrattoId);
  const a = c?.adempimenti.find(x => x.id === adempimentoId);
  if (!c || !a) return s;
  const imm = ctx.data.loc.immobili.find(m => m.id === c.immobileId);
  const reg = a.tipo === 'registrazione';
  const imposta = (reg ? impostaAdempimento({ ...c, cedolare: false }, a, imm, ctx.data.fisco) : impostaAdempimento(c, a, imm, ctx.data.fisco)) ?? 0;
  const tipi: Record<string, StatoRav['adempimento']> = { proroga: 'proroga', cessione: 'cessione', risoluzione: 'risoluzione' };
  return {
    ...s,
    contrattoId,
    adempimentoId,
    caso: reg ? 'registrazione' : 'versamento',
    adempimento: tipi[a.tipo] || 'annualita',
    imposta: reg && c.cedolare ? 0 : imposta,
    cedolare: c.cedolare,
    stipula: c.inizio || s.stipula,
    decorrenza: c.inizio || s.decorrenza,
    scadenza: a.scadenza,
    versamento: ctx.today,
  };
}

/** Imposte d'acquisto precompilate da una compravendita. */
export function acqDaCv(ctx: Ctx, s: StatoAcq, cvId: string): StatoAcq {
  const cv = ctx.data.cv.find(x => x.id === cvId);
  if (!cv) return { ...s, cvId: '' };
  const fiscale = cv.fiscale;
  return {
    ...s,
    cvId,
    prezzo: prezzoCv(cv) ?? 0,
    unita: [{ categoria: cv.immobile.categoria || 'A/2', rendita: cv.immobile.rc }, ...(fiscale?.pertinenze || [])],
    venditore: fiscale?.venditore || 'privato',
    primaCasa: fiscale?.primaCasa ?? true,
    prezzoValore: fiscale?.prezzoValore ?? true,
    mutuo: cv.mutuo.necessario ? cv.mutuo.importo : null,
    provvigione: cv.provvigioneAcquirente,
    notaio: fiscale?.notaio ?? null,
    scomputo: cv.compromesso.caparra || cv.compromesso.acconti
      ? imposteCompromesso({ caparra: cv.compromesso.caparra, acconti: cv.compromesso.acconti, iva: fiscale?.venditore === 'impresa_iva' }, ctx.data.fisco).scomputabile
      : null,
  };
}

/** Compromesso precompilato da una compravendita. */
export function prelDaCv(ctx: Ctx, s: StatoPrel, cvId: string): StatoPrel {
  const cv = ctx.data.cv.find(x => x.id === cvId);
  if (cv) {
    return {
      ...s,
      cvId,
      firma: cv.compromesso.data || cv.date.compromesso || s.firma,
      caparra: cv.compromesso.caparra,
      acconti: cv.compromesso.acconti,
      iva: cv.fiscale?.venditore === 'impresa_iva',
      versamento: cv.compromesso.registratoIl || ctx.today,
    };
  }
  return { ...s, cvId: '' };
}

// ---------- Vista ----------

export function Calcolatrice({ ctx, stato, setStato }: { ctx: Ctx; stato: StatoCalc; setStato: (s: StatoCalc) => void }) {
  const avviso = avvisoTassoLegale(ctx.data.fisco, ctx.today);
  const set = <K extends keyof StatoCalc>(k: K, v: StatoCalc[K]) => setStato({ ...stato, [k]: v });
  const vuoto = statoCalcVuoto(ctx.today);
  const azzera = () => {
    if (stato.tab === 'annue') return;
    const k = STATO_TAB[stato.tab];
    setStato({ ...stato, [k]: vuoto[k] });
  };
  return (
    <div className="view g24">
      <header className="page-head">
        <div className="page-title">
          <span className="eyebrow">Strumenti</span>
          <h1 className="h1">Calcolatrice</h1>
          <span style={{ fontSize: 15, color: 'var(--ink-500)' }}>Imposte su locazioni e compravendite, ravvedimento, mutuo e interessi legali. Valori da Impostazioni → Parametri fiscali.</span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {stato.tab !== 'annue' && <button className="btn btn-secondary sm pg-btn" onClick={azzera}><RotateCcw size={15} strokeWidth={1.5} />Azzera</button>}
        </div>
      </header>
      <div className="pg-tabs" style={{ marginTop: -8 }}>
        {TABS.map(([k, label]) => <button key={k} className={stato.tab === k ? 'on' : ''} onClick={() => set('tab', k)}>{label}</button>)}
      </div>
      {avviso && ['registro', 'ravvedimento', 'compromesso', 'interessi'].includes(stato.tab) && (
        <div className="calc-avviso"><TriangleAlert size={16} strokeWidth={1.5} /><span>{avviso}</span><button className="link" onClick={() => apriParametri(ctx)}>Apri i parametri</button></div>
      )}
      {stato.tab === 'annue' && <LocCalcolatrice ctx={ctx} stato={stato.annue} setStato={v => set('annue', v)} />}
      {stato.tab === 'registro' && <TabRegistro ctx={ctx} s={stato.reg} set={v => set('reg', v)} />}
      {stato.tab === 'ravvedimento' && <TabRavvedimento ctx={ctx} s={stato.rav} set={v => set('rav', v)} />}
      {stato.tab === 'compromesso' && <TabCompromesso ctx={ctx} s={stato.prel} set={v => set('prel', v)} />}
      {stato.tab === 'acquisto' && <TabAcquisto ctx={ctx} s={stato.acq} set={v => set('acq', v)} />}
      {stato.tab === 'mutuo' && <TabMutuo s={stato.mu} set={v => set('mu', v)} />}
      {stato.tab === 'interessi' && <TabInteressi ctx={ctx} s={stato.int} set={v => set('int', v)} />}
    </div>
  );
}

// ---------- Componenti comuni ----------

const riga = (label: ReactNode, valore: ReactNode, forte = false, key?: string) => (
  <div key={key ?? String(label)} className="calc-riga"><span>{label}</span><span className={forte ? 'forte' : ''}>{valore}</span></div>
);
const seg = (on: boolean, label: string, onClick: () => void) => <button key={label} className={on ? 'on' : ''} onClick={onClick}>{label}</button>;

const CampoData = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) => (
  <label className="field">{label}<input className="input h36" type="date" value={value} onChange={e => onChange(e.target.value)} /></label>
);
const Spunta = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => (
  <label className="calc-check"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />{label}</label>
);

function Errore({ e }: { e: Error }) {
  return <section className="card calc-box"><span className="note" style={{ color: 'var(--danger)' }}>{e.message}</span></section>;
}

function Note({ note }: { note: string[] }) {
  if (note.length) return <div className="calc-note">{note.map((n, i) => <span key={i} className="note">{n}</span>)}</div>;
  return null;
}

interface RigaF24 { codice: string; descrizione: string; importo: number }

/** Righe da riportare nel modello F24 Elide, copiabili negli appunti. */
function RigheF24({ righe, totale }: { righe: RigaF24[]; totale: number }) {
  const testo = righe.map(r => `${r.codice}\t${r.descrizione}\t${r.importo.toFixed(2).replace('.', ',')}`).join('\n');
  return (
    <section className="card calc-box">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 className="calc-h">Righe F24 Elide</h3>
        <button className="btn btn-secondary xs" onClick={() => navigator.clipboard?.writeText(testo)}><Copy size={13} strokeWidth={1.5} />Copia</button>
      </div>
      {righe.map(r => riga(`${r.codice} · ${r.descrizione}`, euro(r.importo), false, r.codice))}
      {riga('Totale da versare', euro(totale), true)}
    </section>
  );
}

const colonna = { display: 'flex', flexDirection: 'column', gap: 16 } as const;

// ---------- Registro locazioni ----------

function TabRegistro({ ctx, s, set }: { ctx: Ctx; s: StatoReg; set: (s: StatoReg) => void }) {
  const fisco = ctx.data.fisco;
  const loc = ctx.data.loc;
  const upd = (p: Partial<StatoReg>) => set({ ...s, ...p });
  let reg: ReturnType<typeof registroLocazione> | null = null;
  let scad: ReturnType<typeof scadenzeRegistro> | null = null;
  let errore: Error | null = null;
  try {
    if (s.canoneAnnuo > 0) {
      reg = registroLocazione({ ...s, dataRegistrazione: ISO.test(s.stipula) ? s.stipula : ctx.today }, fisco);
      if (ISO.test(s.decorrenza)) {
        scad = scadenzeRegistro({ stipula: ISO.test(s.stipula) ? s.stipula : undefined, decorrenza: s.decorrenza, durataMesi: s.durataMesi, unica: s.unica, giorni: ctx.data.locCfg.giorniRegistrazione }, fisco);
      }
    }
  } catch (e) {
    errore = e as Error;
  }
  const proroga = s.canoneAnnuo > 0 ? registroProroga({ canoneAnnuo: s.canoneAnnuo, mesi: s.mesiProroga, tipo: s.tipo, concordato: s.concordato, cedolare: s.cedolare }, fisco) : null;
  const risoluzione = registroRisoluzione({ cedolare: s.cedolare }, fisco);
  return (
    <div className="calc-grid">
      <div style={colonna}>
        <section className="card calc-box">
          <div className="field">
            Contratto dell'archivio
            <Cerca
              ariaLabel="Contratto"
              value={s.contrattoId}
              vuoto="Nessuno (dati a mano)"
              placeholder="Cerca contratto"
              onChange={id => set(regDaContratto(ctx, s, id))}
              options={loc.contratti.map(c => {
                const cx = contesto(loc, c);
                return { value: c.id, label: `${c.rif} · ${indirizzoImmobile(cx.imm)}`, sub: `${cx.inqNomi} · € ${c.canone}/mese · ${c.tipo}` };
              })}
            />
          </div>
          <div className="lf-g2">
            <label className="field">Canone annuo (€)<Num value={s.canoneAnnuo} onChange={v => upd({ canoneAnnuo: v ?? 0 })} /></label>
            <label className="field">Durata (mesi)<Num value={s.durataMesi} onChange={v => upd({ durataMesi: Math.max(1, Math.round(v ?? 1)) })} /></label>
            <label className="field">
              Tipo di locazione
              <select className="select" value={s.tipo} onChange={e => upd({ tipo: e.target.value as TipoLocazione })}>
                {TIPI_LOCAZIONE.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </label>
            <div className="field">
              Pagamento
              <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
                {seg(!s.unica, 'Annuale', () => upd({ unica: false }))}
                {seg(s.unica, 'Unica soluzione', () => upd({ unica: true }))}
              </div>
            </div>
            <CampoData label="Stipula" value={s.stipula} onChange={v => upd({ stipula: v })} />
            <CampoData label="Decorrenza" value={s.decorrenza} onChange={v => upd({ decorrenza: v })} />
            <label className="field">Facciate del contratto<Num value={s.facciate} onChange={v => upd({ facciate: Math.max(0, Math.round(v ?? 0)) })} /></label>
            <label className="field">Copie<Num value={s.copie} onChange={v => upd({ copie: Math.max(0, Math.round(v ?? 0)) })} /></label>
          </div>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <Spunta on={s.concordato} set={concordato => upd({ concordato })} label={`Canone concordato (base ${fisco.registro.baseConcordato}%)`} />
            <Spunta on={s.cedolare} set={v => upd({ cedolare: v })} label="Cedolare secca" />
          </div>
        </section>
        {scad && (
          <section className="card calc-box">
            <h3 className="calc-h">Scadenze di versamento</h3>
            {scad.scadenze.map(x => riga(
              `${x.tipo === 'registrazione' ? 'Registrazione' : `${x.annualita}ª annualità (dal ${fmtD(x.inizioAnnualita)})`} · cod. ${x.codice}`,
              `${fmtD(x.scadenza)}${x.scadenza === x.nominale ? '' : ' *'}${reg && !reg.cedolare ? ` · ${euro(x.tipo === 'registrazione' ? reg.totaleRegistrazione : reg.annualita[x.annualita - 1]?.imposta ?? 0)}` : ''}`,
              false,
              x.tipo + x.annualita,
            ))}
            {riga('Fine contratto', fmtD(scad.fineContratto))}
            <span className="note">Entro {ctx.data.locCfg.giorniRegistrazione} giorni dalla stipula (o dalla decorrenza, se anteriore) e dall'inizio di ogni annualità. * slittata al primo giorno lavorativo.</span>
          </section>
        )}
      </div>
      <div style={colonna}>
        {errore ? <Errore e={errore} /> : reg ? (
          <>
            <section className="calc-totale">
              <span className="pg-label" style={{ color: 'var(--bosco-200)' }}>Da versare alla registrazione</span>
              <span className="calc-tot-v">{euro(reg.totaleRegistrazione)}</span>
              <div className="calc-tot-r"><span>Imposta di registro{reg.unica ? ' (unica soluzione)' : ' (1ª annualità)'}</span><span>{euro(reg.impostaRegistrazione)}</span></div>
              <div className="calc-tot-r"><span>Bollo</span><span>{euro(reg.bollo)}</span></div>
            </section>
            {!reg.cedolare && (
              <section className="card calc-box">
                <h3 className="calc-h">Annualità</h3>
                {riga('Aliquota · base annua', `${pct(reg.aliquota)} · ${euro(reg.baseAnnua)}`)}
                {reg.annualita.map(a => riga(`${a.numero}ª annualità${a.mesi < 12 ? ` (${a.mesi} mesi)` : ''}${a.numero === 1 ? ` · min. € ${fisco.registro.minimo}` : ''}`, euro(a.imposta), false, String(a.numero)))}
                {riga('Totale pagando ogni anno', euro(reg.totaleAnnuale), true)}
                {reg.unicaSoluzione && (
                  <>
                    {riga('Unica soluzione: lorda', euro(reg.unicaSoluzione.lorda))}
                    {riga(`Sconto ${pct(reg.unicaSoluzione.scontoPct)} (metà del tasso legale ${pct(reg.unicaSoluzione.tasso)} × ${reg.annualita.length})`, `− ${euro(reg.unicaSoluzione.sconto)}`)}
                    {riga('Unica soluzione', euro(reg.unicaSoluzione.imposta), true)}
                  </>
                )}
              </section>
            )}
            <section className="card calc-box">
              <h3 className="calc-h">Proroga e risoluzione</h3>
              <label className="field" style={{ maxWidth: 200 }}>Mesi di proroga<Num value={s.mesiProroga} onChange={v => upd({ mesiProroga: Math.max(1, Math.round(v ?? 12)) })} /></label>
              {proroga && riga(`Proroga${proroga.codice ? ` · cod. ${proroga.codice}` : ''}`, euro(proroga.imposta))}
              {riga(`Risoluzione anticipata${risoluzione.codice ? ` · cod. ${risoluzione.codice}` : ''}`, euro(risoluzione.imposta))}
              <Note note={[...(proroga?.note || []), ...risoluzione.note]} />
            </section>
            <Note note={reg.note} />
          </>
        ) : (
          <section className="card calc-box"><span className="note">Inserisci il canone annuo o scegli un contratto.</span></section>
        )}
      </div>
    </div>
  );
}

// ---------- Ravvedimento ----------

function TabRavvedimento({ ctx, s, set }: { ctx: Ctx; s: StatoRav; set: (s: StatoRav) => void }) {
  const fisco = ctx.data.fisco;
  const loc = ctx.data.loc;
  const upd = (p: Partial<StatoRav>) => set({ ...s, ...p });
  // registrazioni e versamenti (annualità, proroghe, cessioni, risoluzioni) non completati e già scaduti
  const scaduti: { c: Contratto; a: Adempimento }[] = loc.contratti.flatMap(c => c.adempimenti
    .filter(a => a.stato !== 'completato' && TIPI_CON_IMPOSTA.includes(a.tipo) && a.scadenza < ctx.today)
    .map(a => ({ c, a })));
  let r: ReturnType<typeof ravvedimentoRegistrazione> | ReturnType<typeof ravvedimentoVersamento> | null = null;
  let errore: Error | null = null;
  try {
    if (ISO.test(s.versamento)) {
      if (s.caso === 'registrazione' && ISO.test(s.decorrenza)) {
        r = ravvedimentoRegistrazione({ stipula: ISO.test(s.stipula) ? s.stipula : undefined, decorrenza: s.decorrenza, versamento: s.versamento, imposta: s.imposta, cedolare: s.cedolare, giorni: ctx.data.locCfg.giorniRegistrazione }, fisco);
      }
      if (s.caso === 'versamento' && ISO.test(s.scadenza) && s.imposta > 0) {
        r = ravvedimentoVersamento({ imposta: s.imposta, scadenza: s.scadenza, versamento: s.versamento, adempimento: s.adempimento }, fisco);
      }
    }
  } catch (e) {
    errore = e as Error;
  }
  return (
    <div className="calc-grid">
      <div style={colonna}>
        <section className="card calc-box">
          <div className="field">
            Adempimento scaduto
            <Cerca
              ariaLabel="Adempimento scaduto"
              value={s.adempimentoId}
              vuoto="Nessuno (dati a mano)"
              placeholder={scaduti.length ? `${scaduti.length} adempimenti scaduti` : 'Nessun adempimento scaduto'}
              onChange={id => {
                const x = scaduti.find(y => y.a.id === id);
                set(x ? ravDaAdempimento(ctx, s, x.c.id, x.a.id) : { ...s, adempimentoId: '', contrattoId: '' });
              }}
              options={scaduti.map(({ c, a }) => ({
                value: a.id,
                label: `${labelAdempimento(ctx.data.locCfg, a)} · ${c.rif}`,
                sub: `scaduto il ${fmtD(a.scadenza)} · ${indirizzoImmobile(contesto(loc, c).imm)}`,
              }))}
            />
          </div>
          <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
            {seg(s.caso === 'registrazione', 'Tardiva registrazione', () => upd({ caso: 'registrazione' }))}
            {seg(s.caso === 'versamento', 'Versamento tardivo', () => upd({ caso: 'versamento' }))}
          </div>
          <div className="lf-g2">
            {s.caso === 'registrazione' ? (
              <>
                <CampoData label="Stipula" value={s.stipula} onChange={v => upd({ stipula: v })} />
                <CampoData label="Decorrenza" value={s.decorrenza} onChange={v => upd({ decorrenza: v })} />
              </>
            ) : (
              <>
                <label className="field">
                  Adempimento
                  <select className="select" value={s.adempimento} onChange={e => upd({ adempimento: e.target.value as StatoRav['adempimento'] })}>
                    <option value="annualita">Annualità successiva</option>
                    <option value="proroga">Proroga</option>
                    <option value="risoluzione">Risoluzione</option>
                    <option value="cessione">Cessione</option>
                  </select>
                </label>
                <CampoData label="Scadenza del versamento" value={s.scadenza} onChange={v => upd({ scadenza: v })} />
              </>
            )}
            <label className="field">Imposta dovuta (€)<Num value={s.imposta} onChange={v => upd({ imposta: v ?? 0 })} /></label>
            <CampoData label="Data del versamento" value={s.versamento} onChange={v => upd({ versamento: v })} />
          </div>
          {s.caso === 'registrazione' && <Spunta on={s.cedolare} set={v => upd({ cedolare: v })} label="Contratto in cedolare secca (sanzione fissa)" />}
          <span className="note">{s.caso === 'registrazione' ? "Sanzione sull'imposta della prima annualità (o dell'intera durata se in unica soluzione, Ris. 56/E/2025)." : "Sanzione sull'importo non versato, ridotta entro 90 giorni e nei primi giorni di ritardo."}</span>
        </section>
      </div>
      <div style={colonna}>
        {errore ? <Errore e={errore} /> : r && !r.inRitardo ? (
          <section className="card calc-box"><span className="note">Nessun ritardo: versamento nei termini{'scadenza' in r && r.scadenza ? ` (entro il ${fmtD(r.scadenza)})` : ''}.</span></section>
        ) : r ? (
          <>
            <section className="calc-totale">
              <span className="pg-label" style={{ color: 'var(--bosco-200)' }}>Totale con ravvedimento</span>
              <span className="calc-tot-v">{euro(r.totale)}</span>
              <div className="calc-tot-r"><span>{r.giorni} giorni di ritardo{'scadenza' in r ? ` (termine ${fmtD(r.scadenza)})` : ''}</span><span /></div>
            </section>
            <section className="card calc-box">
              <h3 className="calc-h">Dettaglio</h3>
              {riga('Imposta', euro(r.imposta))}
              {'criterio' in r ? riga(`Sanzione piena: ${r.criterio}`, euro(r.sanzionePiena)) : riga(`Sanzione piena ${pct(r.pctSanzione)}`, euro(r.sanzionePiena))}
              {riga(`Ravvedimento ${r.riduzione}`, euro(r.sanzione))}
              {riga('Interessi legali', euro(r.interessi))}
              {riga('Totale', euro(r.totale), true)}
            </section>
            <RigheF24 righe={r.righe} totale={r.totale} />
            {'note' in r && <Note note={r.note} />}
            {s.caso === 'registrazione' && <span className="note">Entro 30 giorni di ritardo la riduzione è 1/{fisco.sanzioni.divisoreRegistrazione30}: alcune fonti applicano 1/9. Verifica con il commercialista; il valore si cambia in Impostazioni → Parametri fiscali.</span>}
          </>
        ) : (
          <section className="card calc-box"><span className="note">Completa le date e l'imposta dovuta.</span></section>
        )}
      </div>
    </div>
  );
}

// ---------- Compromesso ----------

function TabCompromesso({ ctx, s, set }: { ctx: Ctx; s: StatoPrel; set: (s: StatoPrel) => void }) {
  const fisco = ctx.data.fisco;
  const upd = (p: Partial<StatoPrel>) => set({ ...s, ...p });
  const imp = imposteCompromesso(s, fisco);
  let rav: ReturnType<typeof ravvedimentoCompromesso> | null = null;
  let errore: Error | null = null;
  try {
    if (ISO.test(s.firma) && ISO.test(s.versamento)) {
      rav = ravvedimentoCompromesso({ firma: s.firma, versamento: s.versamento, registro: imp.registro, bollo: imp.bollo }, fisco);
    }
  } catch (e) {
    errore = e as Error;
  }
  const termine = ISO.test(s.firma) ? scadenzaRegistrazioneAtto(s.firma) : '';
  return (
    <div className="calc-grid">
      <div style={colonna}>
        <section className="card calc-box">
          <div className="field">
            Compravendita
            <Cerca
              ariaLabel="Compravendita"
              value={s.cvId}
              vuoto="Nessuna (dati a mano)"
              placeholder="Cerca trattativa"
              onChange={id => set(prelDaCv(ctx, s, id))}
              options={ctx.data.cv.map(cv => ({
                value: cv.id,
                label: `${cv.rif} · ${indirizzoCv(cv)}`,
                sub: [
                  cv.compromesso.data ? `firmato il ${fmtD(cv.compromesso.data)}` : 'compromesso non firmato',
                  cv.compromesso.caparra ? `caparra ${euro(cv.compromesso.caparra)}` : '',
                  cv.compromesso.registratoIl ? `registrato il ${fmtD(cv.compromesso.registratoIl)}` : '',
                ].filter(Boolean).join(' · '),
              }))}
            />
          </div>
          <div className="lf-g2">
            <CampoData label="Firma del compromesso" value={s.firma} onChange={firma => upd({ firma })} />
            <CampoData label="Registrazione e versamento" value={s.versamento} onChange={v => upd({ versamento: v })} />
            <label className="field">Caparra confirmatoria (€)<Num value={s.caparra} opzionale onChange={v => upd({ caparra: v })} /></label>
            <label className="field">Acconti sul prezzo (€)<Num value={s.acconti} opzionale onChange={v => upd({ acconti: v })} /></label>
            {!s.attoPubblico && (
              <>
                <label className="field">Facciate<Num value={s.facciate} onChange={v => upd({ facciate: Math.max(1, Math.round(v ?? 1)) })} /></label>
                <label className="field">Copie<Num value={s.copie} onChange={v => upd({ copie: Math.max(1, Math.round(v ?? 1)) })} /></label>
              </>
            )}
          </div>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <Spunta on={s.iva} set={iva => upd({ iva })} label="Vendita soggetta a IVA (da impresa)" />
            <Spunta on={s.attoPubblico} set={attoPubblico => upd({ attoPubblico })} label="Atto pubblico o scrittura autenticata" />
          </div>
          <span className="note">Registrazione entro 30 giorni dalla firma{termine ? `: entro il ${fmtD(termine)}` : ''} (modello RAP). Caparra e acconti non soggetti a IVA pagano lo {pct(fisco.preliminare.caparraPct)}, poi scomputato dal registro al rogito.</span>
        </section>
      </div>
      <div style={colonna}>
        <section className="calc-totale">
          <span className="pg-label" style={{ color: 'var(--bosco-200)' }}>{rav?.inRitardo ? 'Totale con ravvedimento' : 'Da versare alla registrazione'}</span>
          <span className="calc-tot-v">{euro(rav?.inRitardo ? rav.totale : imp.totale)}</span>
          {rav?.inRitardo && <div className="calc-tot-r"><span>{rav.giorni} giorni di ritardo (termine {fmtD(rav.scadenza)})</span><span /></div>}
        </section>
        <section className="card calc-box">
          <h3 className="calc-h">Imposte</h3>
          {riga('Imposta di registro fissa', euro(imp.fissa))}
          {imp.suCaparra > 0 && riga(`Caparra ${euro(s.caparra || 0)} × ${pct(fisco.preliminare.caparraPct)}`, euro(imp.suCaparra))}
          {imp.suAcconti > 0 && riga(`Acconti ${euro(s.acconti || 0)} × ${pct(fisco.preliminare.accontiPct)}`, euro(imp.suAcconti))}
          {riga('Imposta di registro', euro(imp.registro))}
          {riga(s.attoPubblico ? 'Bollo forfettario' : `Bollo (€ ${fisco.registro.bolloFoglio} × ${Math.ceil(s.facciate / fisco.registro.facciateFoglio)} × ${s.copie} copie)`, euro(imp.bollo))}
          {riga('Totale', euro(imp.totale), true)}
          {imp.scomputabile > 0 && <span className="note">Scomputabili al rogito: {euro(imp.scomputabile)}</span>}
        </section>
        {errore ? <Errore e={errore} /> : rav?.inRitardo ? (
          <>
            <section className="card calc-box">
              <h3 className="calc-h">Tardiva registrazione</h3>
              {riga(`Sanzione piena: ${rav.criterio}`, euro(rav.sanzionePiena))}
              {riga(`Ravvedimento ${rav.riduzione}`, euro(rav.sanzioneRegistro))}
              {rav.sanzioneBollo > 0 && riga('Sanzione sul bollo (tardivo versamento)', euro(rav.sanzioneBollo))}
              {riga('Interessi legali su registro e bollo', euro(rav.interessi))}
              {riga('Totale', euro(rav.totale), true)}
            </section>
            <RigheF24 righe={rav.righe} totale={rav.totale} />
            <Note note={rav.note} />
            <span className="note">Entro 30 giorni di ritardo la riduzione è 1/{fisco.sanzioni.divisoreRegistrazione30}: alcune fonti applicano 1/9. Il valore si cambia in Impostazioni → Parametri fiscali.</span>
          </>
        ) : null}
        <Note note={imp.note} />
      </div>
    </div>
  );
}

// ---------- Imposte d'acquisto ----------

function TabAcquisto({ ctx, s, set }: { ctx: Ctx; s: StatoAcq; set: (s: StatoAcq) => void }) {
  const fisco = ctx.data.fisco;
  const upd = (p: Partial<StatoAcq>) => set({ ...s, ...p });
  const updUnita = (i: number, p: Partial<StatoAcq['unita'][number]>) => upd({ unita: s.unita.map((u, k) => (k === i ? { ...u, ...p } : u)) });
  let imp: ReturnType<typeof imposteCompravendita> | null = null;
  let errore: Error | null = null;
  try {
    if (s.prezzo > 0) imp = imposteCompravendita({ ...s, aliquotaIva: s.aliquotaIva ?? undefined }, fisco);
  } catch (e) {
    errore = e as Error;
  }
  const sostitutiva = s.mutuo ? sostitutivaMutuo(s.mutuo, s.primaCasa, fisco) : 0;
  // l'imposta pagata sul compromesso si scomputa dal registro (non con la vendita soggetta a IVA)
  const scomputo = imp && imp.iva === 0 ? Math.min(s.scomputo ?? 0, imp.registro) : 0;
  const totale = (imp?.totale ?? 0) - scomputo + sostitutiva + (s.provvigione ?? 0) + (s.notaio ?? 0);
  return (
    <div className="calc-grid">
      <div style={colonna}>
        <section className="card calc-box">
          <div className="field">
            Compravendita
            <Cerca
              ariaLabel="Compravendita"
              value={s.cvId}
              vuoto="Nessuna (dati a mano)"
              placeholder="Cerca trattativa"
              onChange={id => set(acqDaCv(ctx, s, id))}
              options={ctx.data.cv.map(cv => {
                const prezzo = prezzoCv(cv);
                return { value: cv.id, label: `${cv.rif} · ${indirizzoCv(cv)}`, sub: `${cv.immobile.categoria || 'categoria ?'} · ${prezzo == null ? 'prezzo ?' : euro(prezzo)}` };
              })}
            />
          </div>
          <div className="lf-g2">
            <label className="field">Prezzo in atto (€)<Num value={s.prezzo} onChange={v => upd({ prezzo: v ?? 0 })} /></label>
            <label className="field">
              Venditore
              <select className="select" value={s.venditore} onChange={e => upd({ venditore: e.target.value as Venditore })}>
                {VENDITORI.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
              </select>
            </label>
          </div>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <Spunta on={s.primaCasa} set={primaCasa => upd({ primaCasa })} label="Prima casa" />
            <Spunta on={s.prezzoValore} set={prezzoValore => upd({ prezzoValore })} label="Prezzo-valore (base catastale)" />
            <Spunta on={s.personaFisica} set={personaFisica => upd({ personaFisica })} label="Acquirente persona fisica" />
          </div>
        </section>
        <section className="card calc-box">
          <h3 className="calc-h">Unità immobiliari</h3>
          {s.unita.map((u, i) => (
            <div key={i} className="calc-unita">
              <select className="select h36" aria-label={`Categoria unità ${i + 1}`} value={u.categoria} onChange={e => updUnita(i, { categoria: e.target.value })}>
                {CATEGORIE_CATASTALI.map(cat => <option key={cat} value={cat}>{cat}</option>)}
              </select>
              <label className="calc-inline"><span className="small muted">Rendita</span><Num value={u.rendita ?? null} opzionale w={110} onChange={v => updUnita(i, { rendita: v })} /></label>
              {i > 0
                ? <button className="link muted" onClick={() => upd({ unita: s.unita.filter((_, k) => k !== i) })}>Togli</button>
                : <span className="small muted">principale</span>}
            </div>
          ))}
          <button className="btn btn-secondary xs" style={{ alignSelf: 'flex-start' }} onClick={() => upd({ unita: [...s.unita, { categoria: 'C/6', rendita: null }] })}>Aggiungi pertinenza</button>
          <span className="note">Con la prima casa è agevolata una sola pertinenza per categoria (C/2, C/6, C/7).</span>
        </section>
        <section className="card calc-box">
          <h3 className="calc-h">Altri costi</h3>
          <div className="lf-g2">
            <label className="field">Credito d'imposta prima casa (€)<Num value={s.credito} onChange={v => upd({ credito: v ?? 0 })} /></label>
            <label className="field">Imposta pagata sul compromesso (€)<Num value={s.scomputo ?? null} opzionale placeholder="0,5% caparra e acconti" onChange={scomputo => upd({ scomputo })} /></label>
            {s.venditore === 'impresa_iva' && <label className="field">Aliquota IVA (%)<Num value={s.aliquotaIva} opzionale placeholder="automatica" onChange={aliquotaIva => upd({ aliquotaIva })} /></label>}
            <label className="field">Mutuo (€)<Num value={s.mutuo} opzionale onChange={mutuo => upd({ mutuo })} /></label>
            <label className="field">Provvigione agenzia (€)<Num value={s.provvigione} opzionale onChange={provvigione => upd({ provvigione })} /></label>
            <label className="field">Notaio, stima (€)<Num value={s.notaio} opzionale onChange={v => upd({ notaio: v })} /></label>
          </div>
        </section>
      </div>
      <div style={colonna}>
        {errore ? <Errore e={errore} /> : imp ? (
          <>
            <section className="calc-totale">
              <span className="pg-label" style={{ color: 'var(--bosco-200)' }}>Costi per l'acquirente</span>
              <span className="calc-tot-v">{euro(totale)}</span>
              <div className="calc-tot-r"><span>Imposte{imp.iva ? ' e IVA' : ''}</span><span>{euro(imp.totale)}</span></div>
              {scomputo > 0 && <div className="calc-tot-r"><span>Scomputo compromesso</span><span>− {euro(scomputo)}</span></div>}
              {sostitutiva > 0 && <div className="calc-tot-r"><span>Imposta sostitutiva mutuo</span><span>{euro(sostitutiva)}</span></div>}
              {(s.provvigione ?? 0) > 0 && <div className="calc-tot-r"><span>Provvigione</span><span>{euro(s.provvigione ?? 0)}</span></div>}
              {(s.notaio ?? 0) > 0 && <div className="calc-tot-r"><span>Notaio</span><span>{euro(s.notaio ?? 0)}</span></div>}
            </section>
            <section className="card calc-box">
              <h3 className="calc-h">{imp.regime}</h3>
              {imp.dettaglio.map((d, i) => riga(
                `${d.categoria}${d.agevolata ? ' (prima casa)' : ''}${d.moltiplicatore ? ` · rendita × ${(1 + fisco.compravendita.rivalutazioneRendita / 100).toFixed(2).replace('.', ',')} × ${String(d.moltiplicatore).replace('.', ',')}` : ''} = ${euro(d.base)} × ${pct(d.aliquota)}`,
                euro(d.imposta),
                false,
                String(i),
              ))}
              {imp.iva > 0 && riga(`IVA ${pct(imp.aliquotaIva)} su ${euro(imp.base)}`, euro(imp.iva))}
              {imp.credito > 0 && riga("Credito d'imposta", `− ${euro(imp.credito)}`)}
              {riga('Imposta di registro', euro(imp.registro))}
              {scomputo > 0 && riga('Scomputo imposta pagata sul compromesso', `− ${euro(scomputo)}`)}
              {riga('Imposta ipotecaria', euro(imp.ipotecaria))}
              {riga('Imposta catastale', euro(imp.catastale))}
              {sostitutiva > 0 && riga(`Imposta sostitutiva mutuo ${pct(s.primaCasa ? fisco.compravendita.sostitutivaPrimaCasa : fisco.compravendita.sostitutivaAltro)}`, euro(sostitutiva))}
              {riga('Totale imposte', euro(imp.totale - scomputo + sostitutiva), true)}
            </section>
            <Note note={imp.note} />
          </>
        ) : (
          <section className="card calc-box"><span className="note">Inserisci il prezzo o scegli una compravendita.</span></section>
        )}
      </div>
    </div>
  );
}

// ---------- Mutuo ----------

function TabMutuo({ s, set }: { s: StatoMutuo; set: (s: StatoMutuo) => void }) {
  const upd = (p: Partial<StatoMutuo>) => set({ ...s, ...p });
  let piano: ReturnType<typeof pianoMutuo> | null = null;
  let errore: Error | null = null;
  try {
    // nel bundle il metodo a quota capitale costante è 'italiano' (pianoMutuo distingue solo 'francese')
    if (s.capitale > 0 && s.anni > 0) piano = pianoMutuo({ capitale: s.capitale, tan: s.tan, anni: s.anni, rateAnno: s.rateAnno, metodo: s.metodo as MetodoAmmortamento, spese: s.spese });
  } catch (e) {
    errore = e as Error;
  }
  // piano raggruppato per anno
  const perAnno = piano
    ? Array.from({ length: Math.ceil(piano.rate / s.rateAnno) }, (_, n) => {
      const rate = piano.piano.slice(n * s.rateAnno, (n + 1) * s.rateAnno);
      return {
        anno: n + 1,
        capitale: rate.reduce((t, x) => t + x.capitale, 0),
        interessi: rate.reduce((t, x) => t + x.interessi, 0),
        residuo: rate[rate.length - 1].residuo,
      };
    })
    : [];
  return (
    <div className="calc-grid">
      <div style={colonna}>
        <section className="card calc-box">
          <div className="lf-g2">
            <label className="field">Importo (€)<Num value={s.capitale} onChange={v => upd({ capitale: v ?? 0 })} /></label>
            <label className="field">TAN (%)<Num value={s.tan} onChange={v => upd({ tan: Math.max(0, v ?? 0) })} /></label>
            <label className="field">Durata (anni)<Num value={s.anni} onChange={v => upd({ anni: Math.max(0, v ?? 0) })} /></label>
            <label className="field">
              Rate
              <select className="select" value={s.rateAnno} onChange={e => upd({ rateAnno: +e.target.value })}>
                <option value={12}>Mensili</option>
                <option value={4}>Trimestrali</option>
                <option value={2}>Semestrali</option>
              </select>
            </label>
            <div className="field">
              Ammortamento
              <div className="seg-soft" style={{ alignSelf: 'flex-start' }}>
                {seg(s.metodo === 'francese', 'Rata costante', () => upd({ metodo: 'francese' }))}
                {seg(s.metodo === 'italiano', 'Quota capitale costante', () => upd({ metodo: 'italiano' }))}
              </div>
            </div>
            <label className="field">Spese iniziali (€)<Num value={s.spese} onChange={v => upd({ spese: Math.max(0, v ?? 0) })} /></label>
          </div>
          <span className="note">Le spese iniziali (istruttoria, perizia, imposta sostitutiva…) servono per il TAEG indicativo.</span>
        </section>
        <section className="card calc-box">
          <h3 className="calc-h">Quanto posso chiedere?</h3>
          <label className="field" style={{ maxWidth: 220 }}>Rata sostenibile (€)<Num value={s.rata} opzionale onChange={rata => upd({ rata })} /></label>
          {s.rata != null && s.rata > 0 && s.anni > 0 && riga(`Importo finanziabile a ${pct(s.tan)} in ${String(s.anni).replace('.', ',')} anni`, euro(capitaleDaRata(s.rata, s.tan, s.anni, s.rateAnno)), true)}
        </section>
      </div>
      <div style={colonna}>
        {errore ? <Errore e={errore} /> : piano ? (
          <>
            <section className="calc-totale">
              <span className="pg-label" style={{ color: 'var(--bosco-200)' }}>{piano.rata == null ? 'Prima rata' : 'Rata'}</span>
              <span className="calc-tot-v">{euro(piano.rata ?? piano.primaRata)}</span>
              <div className="calc-tot-r"><span>{piano.rate} rate{piano.rata == null ? ` · ultima ${euro(piano.ultimaRata)}` : ''}</span><span /></div>
              <div className="calc-tot-r"><span>Totale interessi</span><span>{euro(piano.interessi)}</span></div>
              <div className="calc-tot-r"><span>Totale rimborsato</span><span>{euro(piano.totale)}</span></div>
              {piano.taeg != null && <div className="calc-tot-r"><span>TAEG indicativo</span><span>{pct(piano.taeg)}</span></div>}
            </section>
            <section className="card calc-box">
              <h3 className="calc-h">Piano per anno</h3>
              <div className="calc-tab">
                <div className="calc-tab-h"><span>Anno</span><span>Capitale</span><span>Interessi</span><span>Debito residuo</span></div>
                {perAnno.map(a => <div key={a.anno}><span>{a.anno}</span><span>{euro(a.capitale)}</span><span>{euro(a.interessi)}</span><span>{euro(a.residuo)}</span></div>)}
              </div>
            </section>
          </>
        ) : (
          <section className="card calc-box"><span className="note">Inserisci importo e durata.</span></section>
        )}
      </div>
    </div>
  );
}

// ---------- Interessi legali ----------

function TabInteressi({ ctx, s, set }: { ctx: Ctx; s: StatoInt; set: (s: StatoInt) => void }) {
  const fisco = ctx.data.fisco;
  const upd = (p: Partial<StatoInt>) => set({ ...s, ...p });
  let r: ReturnType<typeof interessiLegali> | null = null;
  let errore: Error | null = null;
  try {
    if (s.capitale > 0 && ISO.test(s.dal) && ISO.test(s.al) && s.al > s.dal) r = interessiLegali(s, fisco);
  } catch (e) {
    errore = e as Error;
  }
  // contratti con deposito cauzionale (interessi dovuti al conduttore)
  const conDeposito = ctx.data.loc.contratti.filter(c => c.deposito && c.inizio);
  return (
    <div className="calc-grid">
      <div style={colonna}>
        <section className="card calc-box">
          {conDeposito.length > 0 && (
            <div className="field">
              Deposito cauzionale di un contratto
              <Cerca
                ariaLabel="Deposito cauzionale"
                value=""
                vuoto="—"
                placeholder="Interessi sul deposito (art. 11 L. 392/1978)"
                onChange={id => {
                  const c = conDeposito.find(x => x.id === id);
                  if (c) upd({ capitale: c.deposito ?? 0, dal: c.inizio, al: c.stato === 'cessato' && c.scadenza && c.scadenza < ctx.today ? c.scadenza : ctx.today });
                }}
                options={conDeposito.map(c => ({
                  value: c.id,
                  label: `${c.rif} · deposito ${euro(c.deposito ?? 0)}`,
                  sub: `${contesto(ctx.data.loc, c).inqNomi} · dal ${fmtD(c.inizio)}`,
                }))}
              />
            </div>
          )}
          <div className="lf-g2">
            <label className="field">Capitale (€)<Num value={s.capitale} onChange={v => upd({ capitale: v ?? 0 })} /></label>
            <span />
            <CampoData label="Dal" value={s.dal} onChange={dal => upd({ dal })} />
            <CampoData label="Al" value={s.al} onChange={al => upd({ al })} />
          </div>
          <Spunta on={s.capitalizzazione} set={capitalizzazione => upd({ capitalizzazione })} label="Capitalizzazione annuale (al 31/12)" />
          <span className="note">Giorno per giorno con i tassi legali in vigore, base 365. Gli interessi maturano dal giorno successivo alla data iniziale.</span>
        </section>
      </div>
      <div style={colonna}>
        {errore ? <Errore e={errore} /> : r ? (
          <>
            <section className="calc-totale">
              <span className="pg-label" style={{ color: 'var(--bosco-200)' }}>Interessi legali</span>
              <span className="calc-tot-v">{euro(r.interessi)}</span>
              <div className="calc-tot-r"><span>{r.giorni} giorni · capitale + interessi</span><span>{euro(r.totale)}</span></div>
            </section>
            <section className="card calc-box">
              <h3 className="calc-h">Periodi</h3>
              {r.periodi.map(p => riga(`${fmtD(p.dal)} – ${fmtD(p.al)} · ${p.giorni} gg al ${pct(p.tasso)}`, euro(p.interessi), false, p.dal))}
            </section>
          </>
        ) : (
          <section className="card calc-box"><span className="note">Inserisci capitale e periodo.</span></section>
        )}
      </div>
    </div>
  );
}
