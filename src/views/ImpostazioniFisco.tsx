// Impostazioni → Parametri fiscali: tasso legale, registro, compravendita, preliminare, sanzioni, ravvedimento, ISTAT e codici tributo.
import type { ReactNode } from 'react';
import { Plus, Trash, TriangleAlert } from 'lucide-react';
import type { Ctx } from '../App';
import { fmtD } from '../logic';
import { avvisoTassoLegale, ordinaFasce, parametriDefault, type ParametriFiscali } from '../calcoli/parametri';
import { Num } from './ProgettoEditor';
import { Riga } from './ImpostazioniProgetti';

/** Sezioni dei parametri con soli valori numerici (righe "campo"). */
type SezioneNumerica = 'registro' | 'compravendita' | 'preliminare' | 'sanzioni';
type Fisco = ParametriFiscali;
type TassoLegale = Fisco['tassiLegali'][number];
type RegimeSanzioni = Fisco['sanzioni']['regimi'][number];
type FasciaRavvedimento = Fisco['sanzioni']['ravvedimento'][number];
type RaccordoFoi = Fisco['raccordiFoi'][number];

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

const CODICI_TRIBUTO: [keyof Fisco['codici'], string][] = [
  ['primaRegistrazione', 'Prima registrazione'],
  ['annualita', 'Annualità successive'],
  ['cessione', 'Cessione'],
  ['risoluzione', 'Risoluzione'],
  ['proroga', 'Proroga'],
  ['bollo', 'Bollo'],
  ['sanzionePrima', 'Sanzione prima registrazione'],
  ['interessiPrima', 'Interessi prima registrazione'],
  ['sanzioneSuccessivi', 'Sanzione adempimenti successivi'],
  ['interessiSuccessivi', 'Interessi adempimenti successivi'],
  ['attiRegistro', 'Atti privati: imposta di registro'],
  ['attiBollo', 'Atti privati: bollo'],
  ['attiSanzione', 'Atti privati: sanzione registro'],
  ['attiSanzioneBollo', 'Atti privati: sanzione bollo'],
  ['attiInteressi', 'Atti privati: interessi'],
];

export function ImpostazioniFisco({ ctx }: { ctx: Ctx }) {
  const fisco = ctx.data.fisco;
  const predefiniti: Fisco = parametriDefault();
  const salva = (fn: (f: Fisco) => Fisco, differito = true, toast?: string) => ctx.mutate((d) => ({ ...d, fisco: fn(d.fisco) }), { differito, toast });
  const imposta = <S extends keyof Fisco>(sez: S, chiave: keyof Fisco[S], valore: unknown) =>
    salva((f) => ({ ...f, [sez]: { ...(f[sez] as object), [chiave]: valore } }));
  const avviso = avvisoTassoLegale(fisco, ctx.today);

  /** Riga con un valore numerico, la sua unità e il predefinito se diverso. */
  const campo = <S extends SezioneNumerica>(sez: S, chiave: keyof Fisco[S] & string, titolo: string, unita: string, nota?: string) => {
    const valore = (fisco[sez] as Record<string, unknown>)[chiave] as number;
    const def = (predefiniti[sez] as Record<string, unknown>)[chiave] as number;
    return (
      <Riga
        key={chiave}
        titolo={titolo}
        descr={[nota, valore === def ? '' : `predefinito ${String(def).replace('.', ',')}${unita === '%' ? '%' : unita ? ` ${unita}` : ''}`].filter(Boolean).join(' · ') || undefined}
      >
        <Num value={valore} w={90} onChange={(n) => imposta(sez, chiave, n ?? 0)} />
        <span className="note" style={{ width: 28 }}>{unita}</span>
      </Riga>
    );
  };
  const intestazione = (titolo: string, descr?: ReactNode) => (
    <div className="stack" style={{ gap: 4 }}>
      <h2 className="h2">{titolo}</h2>
      {descr && <span className="note">{descr}</span>}
    </div>
  );
  const aggiornaTasso = (indice: number, patch: Partial<TassoLegale>, differito = true) =>
    salva((f) => ({ ...f, tassiLegali: f.tassiLegali.map((t, i) => (i === indice ? { ...t, ...patch } : t)) }), differito);
  const aggiornaRegime = (indice: number, patch: Partial<RegimeSanzioni>) =>
    salva((f) => ({ ...f, sanzioni: { ...f.sanzioni, regimi: f.sanzioni.regimi.map((r, i) => (i === indice ? { ...r, ...patch } : r)) } }));
  const salvaRavvedimento = (ravvedimento: FasciaRavvedimento[], differito = true) =>
    salva((f) => ({ ...f, sanzioni: { ...f.sanzioni, ravvedimento } }), differito);
  const aggiornaRaccordo = (indice: number, patch: Partial<RaccordoFoi>) =>
    salva((f) => ({ ...f, raccordiFoi: f.raccordiFoi.map((r, i) => (i === indice ? { ...r, ...patch } : r)) }));
  // tassi dal più recente, con l'indice nell'elenco originale
  const tassi = [...fisco.tassiLegali].map((t, i) => ({ t, i })).reverse();

  return (
    <>
      <section className="section">
        <div className="fisco-intro">
          <span>
            {'Valori verificati il '}
            <strong>{fmtD(fisco.verificatiIl)}</strong>
            {'. Si usano subito in calcolatrice, adempimenti, compravendite e assistente. Aggiornali quando cambia la normativa (ogni dicembre il tasso legale).'}
          </span>
          <button
            className="btn btn-secondary sm"
            onClick={() =>
              ctx.openModal({
                kind: 'conferma',
                f: {
                  titolo: 'Ripristinare i parametri predefiniti?',
                  ok: 'Ripristina',
                  testo: `Tutti i valori tornano a quelli verificati il ${fmtD(predefiniti.verificatiIl)}: le modifiche fatte qui andranno perse.`,
                },
                azione: () => ctx.mutate((d) => ({ ...d, fisco: parametriDefault() }), { toast: 'Parametri fiscali ripristinati' }),
              })
            }
          >
            {'Ripristina predefiniti'}
          </button>
        </div>
        {avviso && (
          <div className="calc-avviso">
            <TriangleAlert size={16} strokeWidth={1.5} />
            <span>{avviso}</span>
          </div>
        )}
      </section>

      <section className="section">
        {intestazione('Tasso di interesse legale', "Art. 1284 c.c., fissato ogni anno con decreto del MEF. Ogni tasso vale dalla data indicata fino alla successiva. Serve per interessi, ravvedimento e sconto dell'unica soluzione.")}
        <div className="card">
          {tassi.slice(0, 6).map(({ t, i }) => (
            <div key={i} className="pref-row" style={{ padding: '8px 20px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="note">{'dal'}</span>
                <input
                  className="input h36"
                  type="date"
                  aria-label="Tasso in vigore dal"
                  value={t.dal}
                  onChange={(e) => DATA_ISO.test(e.target.value) && aggiornaTasso(i, { dal: e.target.value }, false)}
                  style={{ width: 160 }}
                />
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Num value={t.tasso} w={90} onChange={(n) => aggiornaTasso(i, { tasso: n ?? 0 })} />
                <span className="note" style={{ width: 28 }}>{'%'}</span>
                <button
                  className="icon-btn"
                  aria-label={`Elimina tasso dal ${fmtD(t.dal)}`}
                  disabled={fisco.tassiLegali.length < 2}
                  onClick={() => salva((f) => ({ ...f, tassiLegali: f.tassiLegali.filter((_, j) => j !== i) }), false)}
                >
                  <Trash size={15} strokeWidth={1.5} />
                </button>
              </span>
            </div>
          ))}
          {tassi.length > 6 && (
            <div className="pref-row" style={{ padding: '8px 20px' }}>
              <span className="note">
                {'Altri '}
                {tassi.length - 6}
                {' tassi storici, dal '}
                {fmtD(fisco.tassiLegali[0].dal)}
                {'.'}
              </span>
            </div>
          )}
          <div className="set-foot">
            <button
              className="btn btn-secondary md"
              onClick={() => {
                const ultimo = fisco.tassiLegali[fisco.tassiLegali.length - 1];
                const anno = Math.max(+ultimo.dal.slice(0, 4) + 1, +ctx.today.slice(0, 4));
                salva(
                  (f) => ({ ...f, tassiLegali: [...f.tassiLegali, { dal: `${anno}-01-01`, tasso: ultimo.tasso }].sort((a, b) => a.dal.localeCompare(b.dal)) }),
                  false,
                  `Aggiunto il tasso dal 01/01/${anno}: correggi la percentuale`,
                );
              }}
            >
              <Plus size={16} strokeWidth={1.5} />
              {'Aggiungi anno'}
            </button>
          </div>
        </div>
      </section>

      <section className="section">
        {intestazione('Imposta di registro sulle locazioni', "Art. 5 Tariffa parte I e art. 17 DPR 131/1986. L'imposta si arrotonda all'euro; il minimo vale per la prima annualità, per l'unica soluzione e per la proroga.")}
        <div className="card">
          {campo('registro', 'abitativo', 'Aliquota immobili abitativi', '%')}
          {campo('registro', 'nonAbitativo', 'Aliquota non abitativi (locatore privato)', '%')}
          {campo('registro', 'strumentaleIva', 'Aliquota strumentali da soggetto IVA', '%')}
          {campo('registro', 'fondoRustico', 'Aliquota fondi rustici', '%')}
          {campo('registro', 'baseConcordato', 'Canone concordato: base imponibile', '%', 'Art. 8 L. 431/1998, solo abitativo')}
          {campo('registro', 'minimo', 'Imposta minima', '€')}
          {campo('registro', 'impostaFissa', 'Imposta fissa (risoluzione, cessione senza corrispettivo)', '€')}
          {campo('registro', 'bolloFoglio', 'Bollo per foglio', '€')}
          {campo('registro', 'facciateFoglio', 'Facciate per foglio', '')}
        </div>
      </section>

      <section className="section">
        {intestazione('Imposte sulla compravendita', 'DPR 131/1986 e D.Lgs. 347/1990. Prezzo-valore: rendita rivalutata × moltiplicatore (acquirente persona fisica, abitazioni e pertinenze, vendita senza IVA).')}
        <div className="card">
          {campo('compravendita', 'registroPrimaCasa', 'Registro prima casa', '%')}
          {campo('compravendita', 'registroAltro', 'Registro altri immobili', '%')}
          {campo('compravendita', 'minimoRegistro', 'Registro proporzionale minimo', '€')}
          {campo('compravendita', 'ipoCatFisse', 'Ipotecaria e catastale fisse, ciascuna (senza IVA)', '€')}
          {campo('compravendita', 'impostaFissaIva', 'Registro, ipotecaria e catastale fisse, ciascuna (con IVA)', '€')}
          {campo('compravendita', 'ipotecariaStrumentali', 'Ipotecaria strumentali', '%')}
          {campo('compravendita', 'catastaleStrumentali', 'Catastale strumentali', '%')}
          {campo('compravendita', 'rivalutazioneRendita', 'Rivalutazione della rendita', '%')}
          {campo('compravendita', 'moltPrimaCasa', 'Moltiplicatore prima casa (A e C, escluse A/1 A/8 A/9 A/10 C/1)', '×')}
          {campo('compravendita', 'moltAC', 'Moltiplicatore gruppi A e C (escluse A/10 e C/1)', '×')}
          {campo('compravendita', 'moltB', 'Moltiplicatore gruppo B', '×')}
          {campo('compravendita', 'moltA10D', 'Moltiplicatore A/10 e gruppo D', '×')}
          {campo('compravendita', 'moltC1E', 'Moltiplicatore C/1 e gruppo E', '×')}
          {campo('compravendita', 'ivaPrimaCasa', 'IVA prima casa', '%')}
          {campo('compravendita', 'ivaAbitazioni', 'IVA abitazioni', '%')}
          {campo('compravendita', 'ivaLusso', 'IVA lusso e strumentali', '%')}
          {campo('compravendita', 'sostitutivaPrimaCasa', 'Imposta sostitutiva mutuo prima casa', '%')}
          {campo('compravendita', 'sostitutivaAltro', 'Imposta sostitutiva mutuo altri casi', '%')}
        </div>
      </section>

      <section className="section">
        {intestazione('Preliminare di compravendita (compromesso)', 'Tariffa parte I DPR 131/1986, come modificata dal D.Lgs. 139/2024: registro fisso più la proporzionale su caparra confermatoria e acconti non soggetti a IVA, scomputata al rogito. Registrazione entro 30 giorni dalla firma; la tardiva registrazione segue le sanzioni qui sotto.')}
        <div className="card">
          {campo('preliminare', 'impostaFissa', 'Imposta di registro fissa', '€')}
          {campo('preliminare', 'caparraPct', 'Caparra confirmatoria', '%')}
          {campo('preliminare', 'accontiPct', 'Acconti sul prezzo non soggetti a IVA', '%', 'Era il 3% fino al 31/12/2024')}
          {campo('preliminare', 'bolloAttoPubblico', 'Bollo per atto pubblico o scrittura autenticata', '€', 'Per la scrittura privata: bollo per foglio delle locazioni')}
        </div>
      </section>

      <section className="section">
        {intestazione('Sanzioni', 'Tardiva registrazione: art. 69 DPR 131/1986 (D.Lgs. 87/2024, minimi dal D.Lgs. 81/2025). Omesso o tardivo versamento: art. 13 D.Lgs. 471/1997. Ogni regime vale per le violazioni commesse dalla data indicata.')}
        <div className="card">
          <div className="thead fisco-reg" style={{ padding: '10px 20px' }}>
            <span>{'Violazioni dal'}</span>
            <span>{'Entro 30 gg'}</span>
            <span>{'Minimo'}</span>
            <span>{'Oltre 30 gg'}</span>
            <span>{'Minimo'}</span>
            <span />
          </div>
          {fisco.sanzioni.regimi.map((r, i) => (
            <div key={i} className="trow fisco-reg" style={{ padding: '6px 20px' }}>
              <input className="input h36" type="date" aria-label="Regime dal" value={r.dal} onChange={(e) => DATA_ISO.test(e.target.value) && aggiornaRegime(i, { dal: e.target.value })} />
              <span className="fisco-num">
                <Num value={r.entro30Pct} onChange={(n) => aggiornaRegime(i, { entro30Pct: n ?? 0 })} />
                {'%'}
              </span>
              <span className="fisco-num">
                <Num value={r.entro30Min} onChange={(n) => aggiornaRegime(i, { entro30Min: n ?? 0 })} />
                {'€'}
              </span>
              <span className="fisco-num">
                <Num value={r.oltrePct} onChange={(n) => aggiornaRegime(i, { oltrePct: n ?? 0 })} />
                {'%'}
              </span>
              <span className="fisco-num">
                <Num value={r.oltreMin} onChange={(n) => aggiornaRegime(i, { oltreMin: n ?? 0 })} />
                {'€'}
              </span>
              <button
                className="icon-btn"
                aria-label="Elimina regime"
                disabled={fisco.sanzioni.regimi.length < 2}
                onClick={() => salva((f) => ({ ...f, sanzioni: { ...f.sanzioni, regimi: f.sanzioni.regimi.filter((_, j) => j !== i) } }), false)}
              >
                <Trash size={15} strokeWidth={1.5} />
              </button>
            </div>
          ))}
          <div className="set-foot">
            <button
              className="btn btn-secondary md"
              onClick={() =>
                salva(
                  (f) => ({
                    ...f,
                    sanzioni: { ...f.sanzioni, regimi: [...f.sanzioni.regimi, { ...f.sanzioni.regimi[f.sanzioni.regimi.length - 1], dal: ctx.today }] },
                  }),
                  false,
                )
              }
            >
              <Plus size={16} strokeWidth={1.5} />
              {'Nuovo regime'}
            </button>
          </div>
        </div>
        <div className="card">
          {campo('sanzioni', 'cedolareEntro30', 'Cedolare secca: tardiva registrazione entro 30 giorni', '€', 'Sanzione fissa')}
          {campo('sanzioni', 'cedolareOltre', 'Cedolare secca: oltre 30 giorni', '€', 'Sanzione fissa')}
          {campo('sanzioni', 'omessoPct', 'Omesso versamento (annualità, proroga, risoluzione)', '%')}
          {campo('sanzioni', 'omessoEntro90Pct', 'Omesso versamento entro 90 giorni', '%')}
          {campo('sanzioni', 'giorniRiduzioneGiornaliera', 'Riduzione giornaliera fino a', 'gg', 'Entro questi giorni la sanzione è ulteriormente ridotta a 1/n per ogni giorno di ritardo')}
        </div>
      </section>

      <section className="section">
        {intestazione('Ravvedimento operoso', 'Art. 13 D.Lgs. 472/1997. La sanzione si riduce a una frazione secondo i giorni di ritardo.')}
        <div className="card">
          {fisco.sanzioni.ravvedimento.map((fascia, i, fasce) => (
            <div key={i} className="pref-row" style={{ padding: '8px 20px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {fascia.fino == null ? (
                  <span>
                    {'Oltre '}
                    {fasce[i - 1]?.fino ?? 0}
                    {' giorni'}
                  </span>
                ) : (
                  <>
                    <span>{'Entro'}</span>
                    <Num value={fascia.fino} w={80} onChange={(n) => salvaRavvedimento(fasce.map((x, j) => (j === i ? { ...x, fino: Math.max(1, Math.round(n ?? 1)) } : x)))} />
                    <span>{'giorni'}</span>
                  </>
                )}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="note">{'riduzione 1 /'}</span>
                <Num value={fascia.divisore} w={70} onChange={(n) => salvaRavvedimento(fasce.map((x, j) => (j === i ? { ...x, divisore: Math.max(1, n ?? 1) } : x)))} />
                <button
                  className="icon-btn"
                  aria-label="Elimina fascia"
                  disabled={fascia.fino == null}
                  style={{ opacity: fascia.fino == null ? 0.3 : 1 }}
                  onClick={() => salvaRavvedimento(fasce.filter((_, j) => j !== i), false)}
                >
                  <Trash size={15} strokeWidth={1.5} />
                </button>
              </span>
            </div>
          ))}
          <div className="set-foot">
            <button
              className="btn btn-secondary md"
              onClick={() => {
                const finite = fisco.sanzioni.ravvedimento.filter((f) => f.fino != null);
                salvaRavvedimento(ordinaFasce([...fisco.sanzioni.ravvedimento, { fino: (finite[finite.length - 1]?.fino ?? 0) + 30, divisore: 8 }]), false);
              }}
            >
              <Plus size={16} strokeWidth={1.5} />
              {'Aggiungi fascia'}
            </button>
          </div>
        </div>
        <div className="card">
          <Riga
            titolo="Tardiva registrazione entro 30 giorni"
            descr={`Riduzione 1/${fisco.sanzioni.divisoreRegistrazione30}. Punto da confermare con il commercialista: alcune fonti applicano 1/9 anche nei primi 30 giorni.`}
          >
            <span className="note">{'1 /'}</span>
            <Num value={fisco.sanzioni.divisoreRegistrazione30} w={70} onChange={(n) => imposta('sanzioni', 'divisoreRegistrazione30', Math.max(1, n ?? 10))} />
          </Riga>
          <Riga titolo="Violazioni gestite dal" descr="Prima di questa data valeva il regime sanzionatorio precedente, non calcolato.">
            <input
              className="input h36"
              type="date"
              value={fisco.sanzioni.violazioniDal}
              onChange={(e) => DATA_ISO.test(e.target.value) && imposta('sanzioni', 'violazioniDal', e.target.value)}
              style={{ width: 160 }}
            />
          </Riga>
        </div>
      </section>

      <section className="section">
        {intestazione('ISTAT', "Coefficienti di raccordo tra basi dell'indice FOI: l'indice in base nuova × coefficiente = indice in base vecchia. Servono per calcolare la variazione da due indici in basi diverse.")}
        <div className="card">
          {fisco.raccordiFoi.map((r, i) => (
            <div key={i} className="pref-row" style={{ padding: '8px 20px' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="note">{'base'}</span>
                <Num value={r.vecchia} w={80} onChange={(n) => aggiornaRaccordo(i, { vecchia: Math.round(n ?? 0) })} />
                <span className="note">{'→ base'}</span>
                <Num value={r.nuova} w={80} onChange={(n) => aggiornaRaccordo(i, { nuova: Math.round(n ?? 0) })} />
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="note">{'coefficiente'}</span>
                <Num value={r.coeff} w={90} onChange={(n) => aggiornaRaccordo(i, { coeff: n ?? 1 })} />
                <button className="icon-btn" aria-label="Elimina raccordo" onClick={() => salva((f) => ({ ...f, raccordiFoi: f.raccordiFoi.filter((_, j) => j !== i) }), false)}>
                  <Trash size={15} strokeWidth={1.5} />
                </button>
              </span>
            </div>
          ))}
          <div className="set-foot">
            <button
              className="btn btn-secondary md"
              onClick={() => {
                const ultimo = fisco.raccordiFoi[fisco.raccordiFoi.length - 1];
                salva((f) => ({ ...f, raccordiFoi: [...f.raccordiFoi, { vecchia: ultimo?.nuova ?? 2025, nuova: (ultimo?.nuova ?? 2025) + 10, coeff: 1 }] }), false);
              }}
            >
              <Plus size={16} strokeWidth={1.5} />
              {'Aggiungi raccordo'}
            </button>
          </div>
          <Riga titolo="Variazione negativa riduce il canone" descr="Se disattivato, con un indice FOI in calo il canone resta invariato.">
            <button
              className={`switch${fisco.istatNegativo ? ' on' : ''}`}
              role="switch"
              aria-checked={fisco.istatNegativo}
              aria-label="Variazione negativa riduce il canone"
              onClick={() => salva((f) => ({ ...f, istatNegativo: !f.istatNegativo }), false)}
            >
              <span />
            </button>
          </Riga>
        </div>
      </section>

      <section className="section">
        {intestazione('Codici tributo', 'F24 Elide per le locazioni; F24 per gli atti privati, come il compromesso (Ris. 9/E/2020).')}
        <div className="card fisco-codici">
          {CODICI_TRIBUTO.map(([chiave, label]) => (
            <label key={chiave} className="fisco-codice">
              <span>{label}</span>
              <input className="input h36 mono" value={fisco.codici[chiave]} maxLength={6} onChange={(e) => imposta('codici', chiave, e.target.value.replace(/\D/g, ''))} />
            </label>
          ))}
        </div>
      </section>
    </>
  );
}
