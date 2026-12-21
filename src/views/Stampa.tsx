// Layout di stampa: report dei progetti, schede delle locazioni, prospetto imposte e documenti.
import type { ReactNode } from 'react';
import type { AppData, Contratto, Progetto, Soggetto } from '../types';
import type { DocContratto } from '../docx';
import type { StatoCalcolo } from './LocCalcolatrice';
import { fmtD, fmtE, fmtE2 } from '../logic';
import { cfgProgetti, daPagareSal, eur, eurC, imu, metriche, pct, portafoglio, statoMeta, testiRegime } from '../progetti';
import {
  STATO_AD, catastoPertinenza, contesto, elencoNomi, etichettaImmobile, etichettaPertinenza, fmtQuota, haInquilino, haProprietario, imuImmobile, indirizzoImmobile, inquiliniDi,
  etichettaCessato, labelAdempimento, proprietariDi, statoContratto,
} from '../locazioni';
import { DESCR_CATEGORIE, calcolaImposte, ripartisciImposte } from '../documenti';
import { analisiProgetto, type Regime } from './ProgettoScheda';
import { DocumentoStampa } from './LocDocumento';

export type TipoStampa =
  | 'portafoglio' | 'fiscale' | 'scheda' | 'cantiere'
  | 'loc-contratto' | 'loc-immobile' | 'loc-proprietario' | 'loc-inquilino' | 'loc-calcolo'
  | 'documento' | 'elenco';

/** Elenco o prospetto già preparato da stampare (elenchi filtrati, rendiconti). */
export interface ElencoStampa {
  titolo: string;
  /** Righe di intestazione sotto il titolo (es. proprietario e periodo). */
  intestazione?: string[];
  cols: string[];
  /** Indici delle colonne numeriche, allineate a destra. */
  numeriche?: number[];
  righe: string[][];
  totali?: string[];
  nota?: string;
}

type TipoStampaLoc = 'loc-contratto' | 'loc-immobile' | 'loc-proprietario' | 'loc-inquilino';
type ModoStampa = 'situazione' | 'storico';

/** Blocco di informazioni etichetta / valore. */
const Blocco = ({ titolo, righe }: { titolo: string; righe: [string, ReactNode][] }) => (
  <div className="ps-blocco">
    <h3>{titolo}</h3>
    <div className="ps-info">
      {righe.map(([label, valore]) => <div key={label}><span>{label}</span><b>{valore || '—'}</b></div>)}
    </div>
  </div>
);

/** Blocco con tabella. */
function Tabella({ titolo, cols, righe, vuoto = 'Nessun dato.' }: { titolo: string; cols: string[]; righe: ReactNode[][]; vuoto?: string }) {
  return (
    <div className="ps-blocco">
      <h3>{titolo}</h3>
      <table className="ps-t">
        <thead><tr>{cols.map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {righe.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}
          {!righe.length && <tr><td colSpan={cols.length}>{vuoto}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

/** Scheda di stampa delle locazioni: contratto, immobile, proprietario o inquilino. */
function SchedaLocazione({ tipo, d, id, modo, today }: { tipo: TipoStampaLoc; d: AppData; id: string; modo: ModoStampa; today: string }) {
  const loc = d.loc;
  const cfg = d.locCfg;
  const storico = modo === 'storico';
  const periodo = (inizio: string, scadenza: string) => `${fmtD(inizio)} – ${fmtD(scadenza)}`;
  const statoLabel = (c: Contratto) => (c.stato === 'attivo' ? 'Attivo' : etichettaCessato(c));
  const adempimentiDi = (contratti: Contratto[], tutti: boolean) => contratti
    .flatMap(c => {
      const ctxC = contesto(loc, c);
      return c.adempimenti.filter(a => tutti || a.stato !== 'completato').map(a => ({ a, c, ...ctxC }));
    })
    .sort((x, y) => x.a.scadenza.localeCompare(y.a.scadenza));
  const anagrafica = (s: Soggetto, labelResidenza: string): [string, ReactNode][] => [
    ['Nominativo', s.nome],
    ['Tipo', s.tipo],
    [s.tipo === 'Società' ? 'P. IVA' : 'Codice fiscale', s.doc],
    ['Telefono', s.tel],
    ['Email', s.email],
    [labelResidenza, s.residenza],
  ];

  let intestazione: [string, string, string] = ['', '', ''];
  let corpo: ReactNode = null;

  if (tipo === 'loc-contratto') {
    const c = loc.contratti.find(x => x.id === id);
    if (!c) return null;
    const { imm, props, propNomi, inqNomi, inqs } = contesto(loc, c);
    const quote = proprietariDi(loc, imm);
    intestazione = [props.length ? propNomi : c.rif, etichettaImmobile(imm), `${c.rif} · ${c.codiceReg || 'non registrato'} · ${statoContratto(c, today).label}`];
    const adempimenti = adempimentiDi([c], storico);
    corpo = (
      <>
        <Blocco titolo="Anagrafica ed estremi" righe={[
          [quote.length > 1 ? 'Proprietari' : 'Proprietario', quote.length > 1 ? quote.map(q => `${q.s.nome} (${fmtQuota(q.quota)})`).join(', ') : propNomi],
          [inqs.length > 1 ? 'Inquilini' : 'Inquilino', inqNomi],
          ['Immobile', etichettaImmobile(imm)],
          ['Tipologia contratto', c.tipo],
          ['Canone mensile', fmtE(c.canone)],
          ['Canone annuo', fmtE(c.canone * 12)],
          ['Cedolare secca', c.cedolare ? 'Sì' : 'No'],
          ['Deposito cauzionale', c.deposito == null ? '' : fmtE(c.deposito)],
          ['Data inizio', fmtD(c.inizio)],
          ['Data scadenza', fmtD(c.scadenza)],
          ['Rif. interno', c.rif],
          ['Cod. registrazione', c.codiceReg],
          ['Dati catastali', imm ? `Fg ${imm.foglio || '—'} · Part. ${imm.particella || '—'} · Sub ${imm.sub || '—'} · Cat. ${imm.categoria || '—'}` : ''],
          ...(imm?.pertinenze.length ? [['Pertinenze', imm.pertinenze.map(p => `${p.descrizione || 'Pertinenza'} (${[catastoPertinenza(imm, p), p.categoria && `Cat. ${p.categoria}`].filter(Boolean).join(' · ')})`).join('; ')] as [string, string]] : []),
        ]} />
        <Tabella
          titolo={storico ? 'Tutti gli adempimenti' : 'Adempimenti aperti'}
          cols={['Adempimento', 'Scadenza', 'Stato', 'Note']}
          righe={adempimenti.map(x => [
            <b>{labelAdempimento(cfg, x.a)}</b>,
            fmtD(x.a.scadenza),
            STATO_AD[x.a.stato].label + (x.a.completatoIl ? ` il ${fmtD(x.a.completatoIl)}` : ''),
            x.a.note || '—',
          ])}
          vuoto="Nessun adempimento aperto."
        />
      </>
    );
  } else if (tipo === 'loc-immobile') {
    const imm = loc.immobili.find(x => x.id === id);
    if (!imm) return null;
    const quote = proprietariDi(loc, imm);
    const contratti = loc.contratti.filter(c => c.immobileId === imm.id).sort((x, y) => y.inizio.localeCompare(x.inizio));
    const inEssere = contratti.find(c => c.stato === 'attivo');
    const stimaImu = imuImmobile(imm, cfg, inEssere);
    intestazione = [
      indirizzoImmobile(imm),
      `${imm.comune} · ${imm.tipologia}${imm.mq ? ` · mq ${imm.mq}` : ''}`,
      `Foglio ${imm.foglio || '—'} · Part. ${imm.particella || '—'} · Sub ${imm.sub || '—'}`,
    ];
    corpo = (
      <>
        <Blocco titolo="Dati immobile" righe={[
          ['Indirizzo', etichettaImmobile(imm)],
          ['Tipologia', imm.tipologia],
          ['Piano', imm.piano],
          ['Superficie', imm.mq == null ? '' : `mq ${imm.mq}`],
          ['Vani', imm.vani],
          ['Classe energetica', imm.classe],
          ['Categoria catastale', imm.categoria],
          ['Rendita catastale', imm.rc == null ? '' : fmtE2(imm.rc)],
          ...(imm.pertinenze.length ? [['Pertinenze', imm.pertinenze.map(p => etichettaPertinenza(imm, p)).join('; ')] as [string, string]] : []),
          ['IMU annua stimata', stimaImu ? `${fmtE(stimaImu.imu)}${stimaImu.concordato ? ' (canone concordato, −25%)' : ''}` : ''],
        ]} />
        {quote.length === 1 && <Blocco titolo="Proprietà" righe={anagrafica(quote[0].s, 'Residenza / sede').slice(0, 5)} />}
        {quote.length > 1 && (
          <Tabella
            titolo="Proprietà"
            cols={['Proprietario', 'C.F. / P. IVA', 'Quota', 'IMU quota']}
            righe={quote.map(q => [
              <b>{q.s.nome}</b>,
              q.s.doc || '—',
              fmtQuota(q.quota),
              stimaImu ? fmtE((stimaImu.imu * q.quota) / 100) : '—',
            ])}
          />
        )}
        {storico ? (
          <Tabella
            titolo="Contratti (storico)"
            cols={['Periodo', 'Inquilino', 'Tipologia contratto', 'Canone', 'Stato']}
            righe={contratti.map(c => [periodo(c.inizio, c.scadenza), <b>{elencoNomi(inquiliniDi(loc, c))}</b>, c.tipo, fmtE(c.canone), statoLabel(c)])}
          />
        ) : inEssere ? (
          <Blocco titolo="Contratto in essere" righe={[
            [inEssere.inquilini.length > 1 ? 'Inquilini' : 'Inquilino', elencoNomi(inquiliniDi(loc, inEssere), '')],
            ['Tipologia contratto', inEssere.tipo],
            ['Canone mensile', fmtE(inEssere.canone)],
            ['Periodo', periodo(inEssere.inizio, inEssere.scadenza)],
            ['Cod. registrazione', inEssere.codiceReg],
            ['Rif.', inEssere.rif],
          ]} />
        ) : (
          <div className="ps-blocco">
            <h3>Contratto in essere</h3>
            <p className="ps-nota">Immobile attualmente sfitto — nessun contratto attivo alla data odierna.</p>
          </div>
        )}
      </>
    );
  } else {
    const proprietario = tipo === 'loc-proprietario';
    const sogg = (proprietario ? loc.proprietari : loc.inquilini).find(s => s.id === id);
    if (!sogg) return null;
    const immobili = proprietario ? loc.immobili.filter(m => haProprietario(m, sogg.id)) : [];
    const contratti = (proprietario
      ? loc.contratti.filter(c => immobili.some(m => m.id === c.immobileId))
      : loc.contratti.filter(c => haInquilino(c, sogg.id))
    ).sort((x, y) => {
      if (x.stato === y.stato) return y.inizio.localeCompare(x.inizio);
      return x.stato === 'attivo' ? -1 : 1;
    });
    const attivi = contratti.filter(c => c.stato === 'attivo');
    intestazione = [
      sogg.nome,
      proprietario ? `${immobili.length} immobili · ${attivi.length} contratti attivi` : `${attivi.length} contratti attivi`,
      sogg.doc,
    ];
    corpo = (
      <>
        <Blocco titolo={proprietario ? 'Anagrafica proprietario' : 'Anagrafica inquilino'} righe={anagrafica(sogg, proprietario ? 'Residenza / sede' : 'Residenza')} />
        {proprietario && (
          <Tabella
            titolo={`Immobili (${immobili.length})`}
            cols={['Immobile', 'Tipologia', 'Locazione', 'Inquilino', 'Tipologia contratto', 'Scadenza']}
            righe={immobili.map(m => {
              const c = loc.contratti.find(x => x.immobileId === m.id && x.stato === 'attivo');
              const quota = m.proprietari.length > 1 ? m.proprietari.find(q => q.id === sogg.id) : undefined;
              return [
                <b>{etichettaImmobile(m)}{quota ? ` (quota ${fmtQuota(quota.quota)})` : ''}</b>,
                m.tipologia,
                c ? 'Locato' : 'Sfitto',
                c ? elencoNomi(inquiliniDi(loc, c)) : '—',
                c?.tipo || '—',
                c ? fmtD(c.scadenza) : '—',
              ];
            })}
          />
        )}
        <Tabella
          titolo={storico ? 'Contratti (tutti)' : 'Contratti attivi'}
          cols={['Immobile', proprietario ? 'Inquilino' : 'Proprietario', 'Tipologia contratto', 'Periodo', 'Canone', 'Stato']}
          righe={(storico ? contratti : attivi).map(c => {
            const x = contesto(loc, c);
            return [<b>{etichettaImmobile(x.imm)}</b>, proprietario ? x.inqNomi : x.propNomi, c.tipo, periodo(c.inizio, c.scadenza), fmtE(c.canone), statoLabel(c)];
          })}
        />
        <Tabella
          titolo="Adempimenti aperti"
          cols={['Adempimento', 'Immobile', 'Scadenza', 'Stato']}
          righe={adempimentiDi(attivi, false).map(x => [<b>{labelAdempimento(cfg, x.a)}</b>, etichettaImmobile(x.imm), fmtD(x.a.scadenza), STATO_AD[x.a.stato].label])}
          vuoto="Nessun adempimento aperto."
        />
      </>
    );
  }

  return (
    <>
      <div className="ps-prog"><h2>{intestazione[0]}</h2><span>{intestazione[1]}</span><br /><span className="mono">{intestazione[2]}</span></div>
      {corpo}
    </>
  );
}

/** Prospetto delle imposte (IMU e locazione) della calcolatrice. */
function ProspettoImposte({ c, d }: { c: StatoCalcolo; d: AppData }) {
  const r = calcolaImposte(c, d.fisco);
  const euro = fmtE2;
  const registro = d.fisco.registro;
  const imm = c.modo === 'archivio' ? d.loc.immobili.find(m => m.id === c.immobileId) : undefined;
  const quote = proprietariDi(d.loc, imm);
  const cedolare = c.regime === 'cedolare';
  return (
    <>
      {imm ? (
        <Blocco titolo="Riferimento immobile" righe={[
          ['Immobile', etichettaImmobile(imm)],
          ['Tipologia', imm.tipologia],
          ['Subalterno', imm.sub],
          ...(imm.pertinenze.length ? [['Pertinenze', imm.pertinenze.map(p => etichettaPertinenza(imm, p)).join('; ')] as [string, string]] : []),
          [quote.length > 1 ? 'Proprietari' : 'Proprietario', quote.length > 1 ? quote.map(q => `${q.s.nome} (${fmtQuota(q.quota)})`).join(', ') : elencoNomi(quote.map(q => q.s), '')],
          ['Categoria catastale', `${c.categoria} — ${(DESCR_CATEGORIE as Record<string, string>)[c.categoria] || ''}`],
          ['Rendita catastale', euro(c.rc)],
        ]} />
      ) : (
        <div className="ps-blocco">
          <h3>Riferimento</h3>
          <p className="ps-nota">{'Calcolo manuale'}{c.comune ? ` · Comune di ${c.comune}` : ''}{' · categoria '}{c.categoria}</p>
        </div>
      )}
      <Tabella titolo="IMU" cols={['Voce', 'Importo']} righe={[
        ...(c.pertinenze?.length ? [
          ...r.unita.map((u, i) => [`${i ? u.descrizione || 'Pertinenza' : 'Immobile'} · ${u.categoria}: rendita ${euro(u.rc)} × 1,05 × ${u.molt}`, euro(u.base)] as [string, string]),
          ['Base imponibile totale', euro(r.base)] as [string, string],
        ] : [
          ['Rendita catastale', euro(c.rc)],
          ['Rivalutazione 5%', euro(c.rc * 1.05)],
          [`Moltiplicatore ${c.categoria}`, `× ${r.molt}`],
          ['Base imponibile', euro(r.base)],
        ] as [string, string][]),
        [<b>{`IMU annua (aliquota ${String(c.aliquota).replace('.', ',')}‰${c.comune ? `, ${c.comune}` : ''}${c.concordato ? ', canone concordato −25%' : ''})`}</b>, <b>{euro(r.imu)}</b>],
      ]} />
      <Tabella
        titolo={cedolare ? 'Locazione — cedolare secca' : 'Locazione — regime ordinario'}
        cols={['Voce', 'Importo']}
        righe={cedolare ? [
          ['Canone annuo', euro(c.canoneAnnuo)],
          [<b>{`Cedolare secca ${c.cedolareAliq}%`}</b>, <b>{euro(r.cedolare)}</b>],
        ] : [
          ['Canone annuo', euro(c.canoneAnnuo)],
          [`Imposta di registro (${String(registro.abitativo).replace('.', ',')}%, 1ª annualità minimo € ${registro.minimo})`, euro(r.registro)],
          [`Imposta di bollo (€ ${registro.bolloFoglio} × ${c.copie} copie × ${Math.max(1, Math.ceil(c.pagine / registro.facciateFoglio))})`, euro(r.bollo)],
          [<b>Totale</b>, <b>{euro(r.locazione)}</b>],
        ]}
      />
      <div className="ps-kpis" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div><span>IMU annua</span><b>{euro(r.imu)}</b></div>
        <div><span>{cedolare ? 'Cedolare secca' : 'Registro + bollo'}</span><b>{euro(r.locazione)}</b></div>
        <div><span>Totale annuo</span><b>{euro(r.totale)}</b></div>
      </div>
      {quote.length > 1 && (
        <Tabella
          titolo="Ripartizione per proprietario"
          cols={['Proprietario', 'Quota', 'IMU', 'Canone imputato', ...(cedolare ? ['Cedolare'] : [])]}
          righe={ripartisciImposte(quote.map(q => ({ nome: q.s.nome, quota: q.quota })), c).map(x => [
            <b>{x.nome}</b>,
            fmtQuota(x.quota),
            euro(x.imu),
            euro(x.canone),
            ...(cedolare ? [euro(x.cedolare)] : []),
          ])}
        />
      )}
      <p className="ps-nota">{"Prospetto indicativo. La cedolare secca sostituisce imposta di registro e bollo; l'IMU è sempre dovuta a parte. Verificare aliquote e agevolazioni comunali."}</p>
    </>
  );
}

/** Area di stampa (#print-area): contenuto del report scelto. */
export function AreaStampa({ tipo, progetti, p, today, data, id, modo = 'situazione', calcolo, doc, elenco }: {
  tipo: TipoStampa;
  progetti: Progetto[];
  p?: Progetto;
  today: string;
  data: AppData;
  id?: string;
  modo?: ModoStampa;
  calcolo?: StatoCalcolo;
  doc?: DocContratto;
  elenco?: ElencoStampa;
}) {
  if (tipo === 'documento') {
    if (doc) return <div id="print-area" className="print-doc"><DocumentoStampa doc={doc} /></div>;
    return null;
  }
  const dataStampa = new Date(`${today}T00:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  const locazioni = tipo.startsWith('loc-') || tipo === 'elenco';
  const titolo = tipo === 'elenco' ? elenco?.titolo || '' : tipo === 'loc-calcolo'
    ? 'Prospetto imposte'
    : locazioni
      ? `${({ 'loc-contratto': 'Contratto', 'loc-immobile': 'Immobile', 'loc-proprietario': 'Proprietario', 'loc-inquilino': 'Inquilino' } as Record<string, string>)[tipo]} · ${modo === 'storico' ? 'storico completo' : 'situazione attuale'}`
      : ({ portafoglio: 'Report di portafoglio', fiscale: 'Riepilogo fiscale', scheda: 'Scheda progetto', cantiere: 'Stato cantiere' } as Record<string, string>)[tipo];
  const etichetta = testiRegime().etichetta;
  const cfg = cfgProgetti();
  const nomeProgetto = (x: Progetto) => `${x.comune || 'Senza nome'}${x.ref && x.ref !== 'Rif. ' ? ` · ${x.ref}` : ''}`;

  let contenuto: ReactNode = null;
  if (tipo === 'elenco') {
    const dx = (i: number) => (elenco?.numeriche?.includes(i) ? 'r' : undefined);
    contenuto = elenco ? (
      <>
        {elenco.intestazione?.length ? <div className="ps-prog">{elenco.intestazione.map((t, i) => (i === 0 ? <h2 key={i}>{t}</h2> : <span key={i} style={{ display: 'block' }}>{t}</span>))}</div> : null}
        <table className="ps-t">
          <thead><tr>{elenco.cols.map((c, i) => <th key={c} className={dx(i)}>{c}</th>)}</tr></thead>
          <tbody>
            {elenco.righe.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={dx(j)}>{v}</td>)}</tr>)}
            {!elenco.righe.length && <tr><td colSpan={elenco.cols.length}>Nessun dato.</td></tr>}
          </tbody>
          {elenco.totali && <tfoot><tr>{elenco.totali.map((v, j) => <td key={j} className={dx(j)}>{v}</td>)}</tr></tfoot>}
        </table>
        {elenco.nota && <p className="ps-nota">{elenco.nota}</p>}
      </>
    ) : null;
  } else if (tipo === 'loc-calcolo') {
    contenuto = calcolo ? <ProspettoImposte c={calcolo} d={data} /> : null;
  } else if (locazioni) {
    contenuto = id ? <SchedaLocazione tipo={tipo as TipoStampaLoc} d={data} id={id} modo={modo} today={today} /> : null;
  } else if (tipo === 'portafoglio' || tipo === 'fiscale') {
    const tot = portafoglio(progetti);
    contenuto = (
      <>
        <div className="ps-kpis">
          <div><span>Capitale investito</span><b>{eurC(tot.capitale)}</b></div>
          <div><span>Plusvalenza netta attesa</span><b>{eur(tot.plusNetta)}</b></div>
          <div><span>ROI medio annualizz.</span><b>{pct(tot.roiMedio)}</b></div>
          <div><span>Progetti attivi / conclusi</span><b>{tot.attivi}{' / '}{tot.venduti}</b></div>
        </div>
        <table className="ps-t">
          <thead>
            {tipo === 'portafoglio' ? (
              <tr><th>Progetto</th><th>Stato</th><th className="r">Costo totale</th><th className="r">Prezzo</th><th className="r">Plusv. netta</th><th className="r">ROI ann.</th><th className="r">Lavori</th></tr>
            ) : (
              <tr><th>Progetto</th><th>Detenzione</th><th>Regime</th><th className="r">Plusv. lorda</th><th className="r">Imposta</th><th className="r">Plusv. netta</th><th className="r">ROI netto</th></tr>
            )}
          </thead>
          <tbody>
            {progetti.map(x => {
              const m = metriche(x);
              if (tipo === 'portafoglio') {
                return (
                  <tr key={x.id}>
                    <td>{nomeProgetto(x)}<small>{x.tipo}</small></td>
                    <td>{statoMeta(x.status).label}</td>
                    <td className="r">{eurC(m.costoTotale)}</td>
                    <td className="r">{eurC(m.prezzo)}</td>
                    <td className="r">{eur(m.plusNetta)}</td>
                    <td className="r">{pct(m.roiAnn)}</td>
                    <td className="r">{pct(x.avanz, 0)}</td>
                  </tr>
                );
              }
              return (
                <tr key={x.id}>
                  <td>{nomeProgetto(x)}<small>{x.tipo}</small></td>
                  <td>{x.durataMesi}{' mesi'}</td>
                  <td>{etichetta[m.regime as Regime]}</td>
                  <td className="r">{eur(m.plusLorda)}</td>
                  <td className="r">{eurC(m.imposta)}</td>
                  <td className="r">{eur(m.plusNetta)}</td>
                  <td className="r">{pct(m.roi)}</td>
                </tr>
              );
            })}
            {!progetti.length && <tr><td colSpan={7}>Nessun progetto registrato.</td></tr>}
          </tbody>
          {tipo === 'fiscale' && progetti.length > 0 && (() => {
            const tutte = progetti.map(x => metriche(x));
            const somma = (f: (m: (typeof tutte)[number]) => number) => tutte.reduce((t, m) => t + f(m), 0);
            return (
              <tfoot>
                <tr>
                  <td colSpan={3}>Totale</td>
                  <td className="r">{eur(somma(m => m.plusLorda))}</td>
                  <td className="r">{eurC(somma(m => m.imposta))}</td>
                  <td className="r">{eur(somma(m => m.plusNetta))}</td>
                  <td />
                </tr>
              </tfoot>
            );
          })()}
        </table>
        {tipo === 'fiscale' && <p className="ps-nota">{testiRegime().nota}</p>}
      </>
    );
  } else if (p) {
    const { m, cats, fasi, milestones, testoRegime } = analisiProgetto(p);
    const testata = (
      <div className="ps-prog">
        <h2>{p.comune}</h2>
        <span>{[p.indirizzo, p.tipo, p.ref === 'Rif. ' ? '' : p.ref, `classe ${p.epc}`, statoMeta(p.status).label].filter(Boolean).join(' · ')}</span>
      </div>
    );
    contenuto = tipo === 'scheda' ? (
      <>
        {testata}
        <div className="ps-kpis">
          <div><span>Costo totale all-in</span><b>{eurC(m.costoTotale)}</b></div>
          <div><span>{p.vendita.prezzoRealizzato == null ? 'Prezzo target' : 'Prezzo realizzato'}</span><b>{eurC(m.prezzo)}</b></div>
          <div><span>Plusvalenza netta</span><b>{eur(m.plusNetta)}</b></div>
          <div><span>ROI annualizzato</span><b>{pct(m.roiAnn)}</b></div>
        </div>
        <div className="ps-2">
          <table className="ps-t">
            <thead><tr><th>Costi</th><th className="r">Importo</th></tr></thead>
            <tbody>
              <tr><td>Acquisto (prezzo e spese accessorie)</td><td className="r">{eurC(m.acquistoTot)}</td></tr>
              <tr><td>Lavori (consuntivo finale previsto)</td><td className="r">{eurC(m.lavoriFin)}</td></tr>
              <tr><td>IMU annua</td><td className="r">{eurC(imu(p.mant))}</td></tr>
              <tr><td>Mantenimento (IMU e altre voci)</td><td className="r">{eurC(m.mantTot)}</td></tr>
              {m.fin > 0 && <tr><td>Oneri finanziari</td><td className="r">{eurC(m.fin)}</td></tr>}
              {m.bonus > 0 && <tr><td>Bonus edilizio</td><td className="r">{'− '}{eurC(m.bonus)}</td></tr>}
              <tr><td>Costi di uscita</td><td className="r">{eurC(m.uscitaTot)}</td></tr>
            </tbody>
            <tfoot><tr><td>Costo totale</td><td className="r">{eurC(m.costoTotale)}</td></tr></tfoot>
          </table>
          <table className="ps-t">
            <thead><tr><th>Simulazione fiscale</th><th className="r" /></tr></thead>
            <tbody>
              <tr><td>Detenzione</td><td className="r">{p.durataMesi}{' mesi'}</td></tr>
              <tr><td>Regime</td><td className="r">{etichetta[m.regime as Regime]}</td></tr>
              <tr><td>Plusvalenza lorda</td><td className="r">{eur(m.plusLorda)}</td></tr>
              <tr><td>Imposta stimata</td><td className="r">{eurC(m.imposta)}</td></tr>
              <tr><td>Plusvalenza netta</td><td className="r">{eur(m.plusNetta)}</td></tr>
              <tr><td>ROI netto / annualizzato</td><td className="r">{pct(m.roi)}{' / '}{pct(m.roiAnn)}</td></tr>
              <tr><td>Break-even</td><td className="r">{eurC(m.breakEven)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="ps-nota">{testoRegime}</p>
      </>
    ) : (
      <>
        {testata}
        <div className="ps-kpis">
          <div><span>Avanzamento lavori</span><b>{pct(p.avanz, 0)}</b></div>
          <div><span>Budget lavori</span><b>{eurC(cats.reduce((t, c) => t + c.budget, 0))}</b></div>
          <div><span>Consuntivo ad oggi</span><b>{eurC(cats.reduce((t, c) => t + c.cons, 0))}</b></div>
          <div><span>Da pagare ai fornitori</span><b>{eurC(p.sal.reduce((t, s) => t + daPagareSal(s), 0))}</b></div>
        </div>
        <table className="ps-t">
          <thead><tr><th>Categoria</th><th className="r">Budget</th><th className="r">Consuntivo</th><th className="r">Finale previsto</th><th className="r">Scostam.</th><th className="r">Avanz.</th></tr></thead>
          <tbody>
            {cats.map(c => (
              <tr key={c.nome}>
                <td>{c.nome}</td>
                <td className="r">{eurC(c.budget)}</td>
                <td className="r">{eurC(c.cons)}</td>
                <td className="r">{eurC(c.consFinale)}</td>
                <td className="r">{eur(c.scost)}</td>
                <td className="r">{pct(Math.min(1, c.pct), 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="ps-t">
          <thead><tr><th>Fornitore</th><th>Categoria</th><th className="r">Importo</th><th className="r">Avanz.</th><th className="r">Pagato</th><th className="r">Da pagare</th><th className="r">Ritenuta</th></tr></thead>
          <tbody>
            {p.sal.map((s, i) => (
              <tr key={i}>
                <td>{s.fornitore}</td>
                <td>{s.categoria}</td>
                <td className="r">{eurC(s.importo)}</td>
                <td className="r">{Math.round(s.pct)}%</td>
                <td className="r">{eurC(s.pagato)}</td>
                <td className="r">{eurC(daPagareSal(s))}</td>
                <td className="r">{eurC(s.ritenuta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="ps-2">
          <table className="ps-t">
            <thead><tr><th>Fase</th><th>Pianificato</th><th>Effettivo</th><th>Stato</th></tr></thead>
            <tbody>{fasi.map((f, i) => <tr key={i}><td>{f.nome}</td><td>{f.pian}</td><td>{f.eff}</td><td>{f.stato}</td></tr>)}</tbody>
          </table>
          <table className="ps-t">
            <thead><tr><th>Milestone</th><th>Data</th><th>Stato</th></tr></thead>
            <tbody>{milestones.map((x, i) => <tr key={i}><td>{x.nome}</td><td>{x.data}</td><td>{x.stato}</td></tr>)}</tbody>
          </table>
        </div>
      </>
    );
  }

  return (
    <div id="print-area">
      <div className="ps-head">
        <div>
          <div className="ps-logo">{cfg.intestazione}</div>
          <div className="ps-sub">{locazioni ? 'Gestione locazioni' : cfg.sottotitoloStampa}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="ps-tit">{titolo}</div>
          <div className="ps-sub">{dataStampa}</div>
        </div>
      </div>
      {contenuto}
    </div>
  );
}
