// Stampa unione dei contratti e calcolatrice imposte (dal prototipo "Scadenziario Contratti").
import { PARAMETRI_DEFAULT, euro as arrotondaEuro } from './calcoli';
import type { ParametriFiscali } from './calcoli/parametri';
import { fmtD, numIt, uid } from './logic';
import { contesto, fmtIban, fmtQuota, intestatarioIban, moltiplicatore, proprietariDi, testoPagamento, testoPertinenze, testoUtenze } from './locazioni';
import type { Contratto, Locazioni, ModelloContratto, Soggetto } from './types';
// ---------- Modelli di contratto ----------
// id fissi per i modelli predefiniti (confrontabili tra un avvio e l'altro)
let nSez = 0;
const s = (label: string, testo: string, attiva = true) => ({ id: `s${++nSez}`, label, attiva, testo });
// testo delle parti fino alla 2.5 (un solo locatore e conduttore): nei modelli salvati viene sostituito da PARTI
const PARTI_V1 = 'Il/La sig./società {{proprietario.nome}} (C.F./P. IVA {{proprietario.cf}}), residente/con sede in {{proprietario.residenza}}, di seguito "Locatore", e {{inquilino.nome}} (C.F./P. IVA {{inquilino.cf}}), residente/con sede in {{inquilino.residenza}}, di seguito "Conduttore".';
const PARTI = '{{locatori}}, di seguito "Locatore", e {{conduttori}}, di seguito "Conduttore".';
// fino alla 2.17 i modelli predefiniti non citavano le pertinenze: nei testi salvati e non modificati si aggiungono
const SENZA_PERTINENZE: [string, string][] = [
  ['classe energetica {{immobile.classe}}.', 'classe energetica {{immobile.classe}}{{immobile.pertinenze}}.'],
  ['superficie {{immobile.mq}} m².', 'superficie {{immobile.mq}} m²{{immobile.pertinenze}}.'],
];
export const conPertinenze = (t: string) => (t.includes('{{immobile.pertinenze}}') ? t : SENZA_PERTINENZE.reduce((x, [da, a]) => x.replace(da, a), t));
// fino alla 2.20 i modelli predefiniti non indicavano il conto per il canone: nei testi salvati e non modificati si aggiunge
const SENZA_PAGAMENTO: [string, string][] = [
  ['rate mensili anticipate di € {{contratto.canoneMensile}} ciascuna.', 'rate mensili anticipate di € {{contratto.canoneMensile}} ciascuna{{contratto.pagamento}}.'],
  ['rate mensili di € {{contratto.canoneMensile}}, aggiornato annualmente', 'rate mensili di € {{contratto.canoneMensile}}{{contratto.pagamento}}, aggiornato annualmente'],
];
export const conPagamento = (t: string) => (t.includes('{{contratto.pagamento}}') ? t : SENZA_PAGAMENTO.reduce((x, [da, a]) => x.replace(da, a), t));
/** Campi che, se vuoti, scompaiono dal testo invece di restare da completare. */
const FACOLTATIVI = new Set(['immobile.pertinenze', 'contratto.pagamento']);
export const modelliDefault = (): ModelloContratto[] => {
  nSez = 0;
  return [
    {
      id: 'abitativo', nome: 'Locazione ad uso abitativo (4+4)', titolo: 'Contratto di locazione ad uso abitativo',
      intro: 'Con la presente scrittura privata si conviene e si stipula quanto segue tra le parti di seguito indicate.',
      sezioni: [
        s('Parti contraenti', PARTI),
        s('Oggetto della locazione', 'Il Locatore concede in locazione al Conduttore l\'immobile sito in {{immobile.indirizzo}} {{immobile.civico}} — {{immobile.comune}}, {{immobile.piano}}, subalterno {{immobile.sub}}, censito al catasto al foglio {{immobile.foglio}} particella {{immobile.particella}}, categoria {{immobile.categoria}}, di superficie pari a {{immobile.mq}} m², classe energetica {{immobile.classe}}{{immobile.pertinenze}}.'),
        s('Durata', 'La locazione, di tipologia {{contratto.tipo}}, ha decorrenza dal {{contratto.dataInizio}} e scadenza il {{contratto.dataScadenza}}, rinnovabile nei termini di legge.'),
        s('Canone', 'Il canone annuo è stabilito in € {{contratto.canoneAnnuo}}, corrisposto in dodici rate mensili anticipate di € {{contratto.canoneMensile}} ciascuna{{contratto.pagamento}}.'),
        s('Regime fiscale', 'Opzione per la cedolare secca: {{contratto.cedolare}}. Il contratto è registrato con codice {{contratto.codiceReg}}.'),
        s('Deposito cauzionale', 'A garanzia delle obbligazioni assunte, il Conduttore versa un deposito cauzionale di € {{contratto.deposito}}, non imputabile in conto pigioni.'),
        s('Spese accessorie e condominiali', 'Le spese condominiali ordinarie e per i servizi comuni sono a carico del Conduttore secondo le tabelle millesimali vigenti.', false),
        s('Detenzione di animali', 'È consentita la detenzione di animali domestici, nel rispetto del decoro e della quiete condominiale.', false),
      ],
    },
    {
      id: 'commerciale', nome: 'Locazione ad uso commerciale (6+6)', titolo: 'Contratto di locazione ad uso diverso dall\'abitativo',
      intro: 'Con la presente scrittura privata si conviene e si stipula quanto segue tra le parti di seguito indicate.',
      sezioni: [
        s('Parti contraenti', PARTI),
        s('Oggetto della locazione', 'Il Locatore concede in locazione ad uso diverso dall\'abitativo l\'immobile sito in {{immobile.indirizzo}} {{immobile.civico}} — {{immobile.comune}}, {{immobile.piano}}, subalterno {{immobile.sub}}, foglio {{immobile.foglio}} particella {{immobile.particella}}, categoria {{immobile.categoria}}, superficie {{immobile.mq}} m²{{immobile.pertinenze}}.'),
        s('Destinazione d\'uso', 'L\'immobile è destinato esclusivamente all\'attività del Conduttore; è vietato mutarne la destinazione senza il consenso scritto del Locatore.'),
        s('Durata', 'La locazione ha decorrenza dal {{contratto.dataInizio}} e scadenza il {{contratto.dataScadenza}}, ai sensi della L. 392/1978.'),
        s('Canone', 'Il canone annuo è di € {{contratto.canoneAnnuo}}, in dodici rate mensili di € {{contratto.canoneMensile}}{{contratto.pagamento}}, aggiornato annualmente secondo l\'indice ISTAT.'),
        s('Deposito cauzionale', 'Il Conduttore versa un deposito cauzionale di € {{contratto.deposito}}.'),
      ],
    },
  ];
};
/** Modelli dei contratti di locazione: come normalizzaModelli, con il campo delle pertinenze nei testi predefiniti. */
export const normalizzaModelliLoc = (x: unknown): ModelloContratto[] =>
  normalizzaModelli(x).map(m => ({ ...m, sezioni: m.sezioni.map(z => ({ ...z, testo: conPagamento(conPertinenze(z.testo)) })) }));
export function normalizzaModelli(x: unknown): ModelloContratto[] {
  if (!Array.isArray(x))
    return modelliDefault();
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return x.filter(m => m && typeof m === 'object').map(m0 => {
    const m = m0 as Record<string, unknown>;
    return {
      id: str(m.id) || uid(), nome: str(m.nome) || 'Modello', titolo: str(m.titolo), intro: str(m.intro),
      sezioni: Array.isArray(m.sezioni) ? (m.sezioni as Record<string, unknown>[]).map(z => ({ id: str(z.id) || uid(), label: str(z.label), attiva: z.attiva !== false, testo: str(z.testo).replace(PARTI_V1, PARTI) })) : [],
    };
  });
}
/** Campi uniti disponibili nei modelli, con descrizione. */
export const CAMPI: { k: string; d: string }[] = [
  { k: 'locatori', d: 'Tutti i locatori con C.F., residenza e quota' }, { k: 'conduttori', d: 'Tutti i conduttori con C.F. e residenza' },
  { k: 'proprietario.nome', d: 'Nome del (primo) locatore' }, { k: 'proprietario.cf', d: 'C.F. / P. IVA del (primo) locatore' }, { k: 'proprietario.residenza', d: 'Residenza / sede del (primo) locatore' },
  { k: 'inquilino.nome', d: 'Nome del (primo) conduttore' }, { k: 'inquilino.cf', d: 'C.F. / P. IVA del (primo) conduttore' }, { k: 'inquilino.residenza', d: 'Residenza / sede del (primo) conduttore' },
  { k: 'immobile.indirizzo', d: 'Via' }, { k: 'immobile.civico', d: 'Civico' }, { k: 'immobile.comune', d: 'Comune' }, { k: 'immobile.piano', d: 'Piano' },
  { k: 'immobile.sub', d: 'Subalterno' }, { k: 'immobile.foglio', d: 'Foglio' }, { k: 'immobile.particella', d: 'Particella' }, { k: 'immobile.categoria', d: 'Categoria catastale' },
  { k: 'immobile.rendita', d: 'Rendita catastale' }, { k: 'immobile.pertinenze', d: 'Pertinenze (box, cantine…), vuoto se non ce ne sono' }, { k: 'immobile.mq', d: 'Superficie (mq)' }, { k: 'immobile.vani', d: 'Vani' }, { k: 'immobile.classe', d: 'Classe energetica' }, { k: 'immobile.utenze', d: 'Utenze con POD, PDR e matricole (luce, gas, acqua…)' },
  { k: 'contratto.tipo', d: 'Tipologia di contratto' }, { k: 'contratto.dataInizio', d: 'Data di inizio' }, { k: 'contratto.dataScadenza', d: 'Data di scadenza' },
  { k: 'contratto.canoneMensile', d: 'Canone mensile' }, { k: 'contratto.canoneAnnuo', d: 'Canone annuo' }, { k: 'contratto.deposito', d: 'Deposito cauzionale' },
  { k: 'contratto.pagamento', d: '«mediante bonifico sul conto IBAN … intestato a …», vuoto senza IBAN' }, { k: 'contratto.iban', d: 'IBAN per il canone' }, { k: 'contratto.ibanIntestatario', d: 'Intestatario del conto (altrimenti i locatori)' },
  { k: 'contratto.cedolare', d: 'Cedolare secca (Sì/No)' }, { k: 'contratto.codiceReg', d: 'Codice di registrazione' }, { k: 'contratto.rif', d: 'Riferimento interno' },
  { k: 'oggi', d: 'Data odierna' },
];
const cf = (doc: string) => doc.replace(/^\s*(C\.F\.|P\.?\s*IVA)\s*/i, '').trim();
const euro = (n: number) => numIt(n);
/** "Rossi Mario (C.F. …), residente in …" — i dati mancanti vengono omessi. */
function descriviParte(x: Soggetto, quota?: number) {
  const soc = x.tipo === 'Società';
  const doc = cf(x.doc);
  return [
    x.nome || 'Senza nome',
    doc ? ` (${soc ? 'P. IVA' : 'C.F.'} ${doc})` : '',
    x.residenza ? `, ${soc ? 'con sede in' : 'residente in'} ${x.residenza}` : '',
    quota != null ? `, titolare della quota del ${fmtQuota(quota)}` : '',
  ].join('');
}
const elencoParti = (xs: string[]) => (xs.length <= 1 ? xs[0] || '' : `${xs.slice(0, -1).join('; ')} e ${xs[xs.length - 1]}`);
/** Valori dei campi uniti per un contratto; i dati mancanti restano vuoti (''). */
export function valoriUnione(loc: Locazioni, c: Contratto, today: string): Record<string, string> {
  const { imm, prop, inq, inqs } = contesto(loc, c);
  const quote = proprietariDi(loc, imm);
  return {
    locatori: elencoParti(quote.map(q => descriviParte(q.s, quote.length > 1 ? q.quota : undefined))),
    conduttori: elencoParti(inqs.map(t => descriviParte(t))),
    'proprietario.nome': prop?.nome || '', 'proprietario.cf': cf(prop?.doc || ''), 'proprietario.residenza': prop?.residenza || '',
    'inquilino.nome': inq?.nome || '', 'inquilino.cf': cf(inq?.doc || ''), 'inquilino.residenza': inq?.residenza || '',
    'immobile.indirizzo': imm?.indirizzo || '', 'immobile.civico': imm?.civico || '', 'immobile.comune': imm?.comune || '', 'immobile.piano': (imm?.piano || '').toLowerCase(),
    'immobile.sub': imm?.sub || '', 'immobile.foglio': imm?.foglio || '', 'immobile.particella': imm?.particella || '', 'immobile.categoria': imm?.categoria || '',
    'immobile.rendita': imm?.rc != null ? euro(imm.rc) : '', 'immobile.pertinenze': testoPertinenze(imm), 'immobile.mq': imm?.mq != null ? String(imm.mq) : '', 'immobile.vani': imm?.vani || '', 'immobile.classe': imm?.classe || '', 'immobile.utenze': testoUtenze(imm),
    'contratto.tipo': c.tipo, 'contratto.dataInizio': c.inizio ? fmtD(c.inizio) : '', 'contratto.dataScadenza': c.scadenza ? fmtD(c.scadenza) : '',
    'contratto.canoneMensile': euro(c.canone), 'contratto.canoneAnnuo': euro(c.canone * 12), 'contratto.deposito': c.deposito != null ? euro(c.deposito) : '',
    'contratto.pagamento': testoPagamento(loc, c), 'contratto.iban': c.iban ? fmtIban(c.iban) : '', 'contratto.ibanIntestatario': c.iban ? intestatarioIban(loc, c) : '',
    'contratto.cedolare': c.cedolare ? 'Sì' : 'No', 'contratto.codiceReg': c.codiceReg, 'contratto.rif': c.rif, oggi: fmtD(today),
  };
}
/** Sostituisce i campi {{…}}; quelli senza valore restano visibili (da completare). */
export const unisci = (testo: string, v: Record<string, string>) => testo.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k: string) => (v[k] ? v[k] : FACOLTATIVI.has(k) ? '' : m));
/** Campi rimasti da completare in un testo già unito. */
export const mancanti = (testo: string) => [...new Set([...testo.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map(x => x[1]))];
// ---------- Calcolatrice imposte ----------
export const DESCR_CATEGORIE: Record<string, string> = {
  'A/1': 'Abitazione signorile', 'A/2': 'Abitazione civile', 'A/3': 'Abitazione economica', 'A/4': 'Abitazione popolare', 'A/5': 'Abitazione ultrapopolare',
  'A/6': 'Abitazione rurale', 'A/7': 'Villini', 'A/8': 'Ville', 'A/9': 'Castelli, palazzi storici', 'A/10': 'Uffici e studi privati', 'A/11': 'Abitazioni tipiche dei luoghi',
  'B/1': 'Collegi, scuole, uffici pubblici', 'C/1': 'Negozi e botteghe', 'C/2': 'Magazzini e depositi', 'C/3': 'Laboratori', 'C/4': 'Fabbricati per esercizi sportivi',
  'C/5': 'Stabilimenti balneari', 'C/6': 'Box e autorimesse', 'C/7': 'Tettoie', 'D': 'Opifici, alberghi, capannoni', 'D/5': 'Istituti di credito',
};
/** Dati della calcolatrice imposte di un immobile locato. */
export interface DatiCalcolo {
  rc: number;
  categoria: string;
  aliquota: number;
  canoneAnnuo: number;
  regime: 'cedolare' | 'ordinario';
  cedolareAliq: number;
  copie: number;
  pagine: number;
  /** Abitazione locata a canone concordato: IMU ridotta del 25%. */
  concordato?: boolean;
  /** Pertinenze (box, cantine…) dello stesso immobile: si sommano alla base imponibile IMU. */
  pertinenze?: PertinenzaCalcolo[];
}
export interface PertinenzaCalcolo { descrizione: string; categoria: string; rc: number }
/** Riduzione di legge dell'IMU per le abitazioni locate a canone concordato (art. 1, c. 760, L. 160/2019). */
export const RIDUZIONE_IMU_CONCORDATO = 0.25;
/** IMU (rendita × 1,05 × moltiplicatore × aliquota ‰) e imposte sulla locazione. */
export function calcolaImposte(d: DatiCalcolo, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const molt = moltiplicatore(d.categoria) ?? 160;
  const unita = [{ descrizione: 'Immobile', categoria: d.categoria, rc: d.rc }, ...(d.pertinenze || [])]
    .map(u => { const k = moltiplicatore(u.categoria) ?? 160; return { ...u, molt: k, base: u.rc * 1.05 * k }; });
  const base = unita.reduce((t, u) => t + u.base, 0);
  const imuPiena = (base * d.aliquota) / 1000;
  const riduzione = d.concordato ? imuPiena * RIDUZIONE_IMU_CONCORDATO : 0;
  const imu = imuPiena - riduzione;
  const cedolare = (d.canoneAnnuo * d.cedolareAliq) / 100;
  // prima annualità: arrotondata all'euro, con il minimo
  const registro = d.canoneAnnuo > 0 ? Math.max(arrotondaEuro((d.canoneAnnuo * P.registro.abitativo) / 100), P.registro.minimo) : 0;
  const bollo = P.registro.bolloFoglio * Math.max(0, Math.round(d.copie)) * Math.max(1, Math.ceil(Math.max(0, d.pagine) / P.registro.facciateFoglio));
  const locazione = d.regime === 'cedolare' ? cedolare : registro + bollo;
  return { molt, unita, base, imuPiena, riduzione, imu, cedolare, registro, bollo, locazione, totale: imu + locazione };
}
/** Ripartizione per comproprietario: IMU, canone imputato e cedolare in proporzione alla quota. */
export function ripartisciImposte(quote: { nome: string; quota: number }[], d: DatiCalcolo) {
  const r = calcolaImposte(d);
  return quote.map(q => ({
    nome: q.nome, quota: q.quota, imu: (r.imu * q.quota) / 100, canone: (d.canoneAnnuo * q.quota) / 100,
    cedolare: d.regime === 'cedolare' ? (r.cedolare * q.quota) / 100 : 0,
  }));
}
