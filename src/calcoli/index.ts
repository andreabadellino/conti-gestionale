/**
 * Motore di calcolo per locazioni e compravendite: ISTAT, imposta di registro, ravvedimento,
 * imposte d'acquisto, interessi legali, mutuo. Funzioni pure; i valori normativi arrivano da
 * `ParametriFiscali` (Impostazioni → Parametri fiscali). Date ISO 'AAAA-MM-GG'.
 */
import { PARAMETRI_DEFAULT, ordinaFasce } from './parametri';
import type { FasciaRavvedimento, ParametriFiscali, RegimeSanzioni } from './parametri';
export * from './parametri';
// ---------- Tipi ----------
export type TipoLocazione = 'abitativo' | 'non_abitativo' | 'strumentale_iva' | 'fondo_rustico';
export type Venditore = 'privato' | 'impresa_esente' | 'impresa_iva';
/** Adempimento successivo alla registrazione, per il ravvedimento sul versamento. */
export type Adempimento = 'annualita' | 'proroga' | 'risoluzione' | 'cessione';
/** Riga del modello F24 (Elide o atti privati). */
export interface RigaF24 { codice: string; descrizione: string; importo: number }
/** Indice ISTAT FOI di un mese, con la sua base (es. 2015 = 100). */
export interface IndiceFoi { valore: number; base: number }
/** Dati per l'imposta di registro di una locazione. */
export interface DatiRegistro {
  canoneAnnuo: number;
  durataMesi: number;
  tipo?: TipoLocazione;
  /** Canone concordato (base imponibile ridotta, solo abitativo). */
  concordato?: boolean;
  cedolare?: boolean;
  /** Pagamento in unica soluzione per l'intera durata. */
  unica?: boolean;
  /** Data per il tasso legale dello sconto in unica soluzione (predefinita: oggi). */
  dataRegistrazione?: string;
  facciate?: number;
  copie?: number;
}
/** Unità compravenduta: la prima è l'immobile principale, le altre pertinenze. */
export interface UnitaImmobiliare {
  categoria: string;
  rendita?: number | null;
  /** Prezzo attribuito all'unità (se assente il prezzo si ripartisce in parti uguali). */
  prezzo?: number | null;
}
/** Dati per le imposte d'acquisto. */
export interface DatiAcquisto {
  venditore: Venditore;
  prezzo: number;
  unita: UnitaImmobiliare[];
  primaCasa?: boolean;
  prezzoValore?: boolean;
  /** Acquirente persona fisica (necessario per il prezzo-valore). */
  personaFisica?: boolean;
  aliquotaIva?: number;
  /** Credito d'imposta prima casa da scalare dal registro. */
  credito?: number | null;
}
/** Dati per le imposte del preliminare di compravendita. */
export interface DatiPreliminare {
  caparra?: number | null;
  acconti?: number | null;
  /** Vendita soggetta a IVA. */
  iva?: boolean;
  /** Atto pubblico o scrittura privata autenticata (bollo forfettario). */
  attoPubblico?: boolean;
  facciate?: number;
  copie?: number;
}
// ---------- Arrotondamenti ----------
/** Centesimi (half-up, robusto alla virgola mobile). */
export const cent = (x: number) => dec(x, 2);
export function dec(x: number, n: number) {
  const f = 10 ** n;
  return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f;
}
/** Unità di euro (art. 41 DPR 131/1986), con un solo arrotondamento: 650,496 → 650. */
export const euro = (x: number) => Math.round(dec(x, 6));
// ---------- Date (UTC) ----------
const GIORNO = 86_400_000;
export function parse(iso: string) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso))
    throw new Error(`Data non valida: "${iso}"`);
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1)
    throw new Error(`Data inesistente: ${iso}`);
  return dt;
}
const fmt = (d: Date) => d.toISOString().slice(0, 10);
export const aggiungiGiorni = (iso: string, n: number) => fmt(new Date(parse(iso).getTime() + n * GIORNO));
/** Aggiunge mesi mantenendo il giorno (fine mese se non esiste). */
export function aggiungiMesi(iso: string, n: number) {
  const d = parse(iso);
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + n;
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fmt(new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), ultimo))));
}
export const aggiungiAnni = (iso: string, n: number) => aggiungiMesi(iso, n * 12);
export const giorniTra = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / GIORNO);
const minData = (a: string, b: string) => (a <= b ? a : b);
/** Mesi interi tra due date (es. 2026-01-01 → 2030-01-01 = 48). */
export function mesiTra(a: string, b: string) {
  const da = parse(a), db = parse(b);
  let m = (db.getUTCFullYear() - da.getUTCFullYear()) * 12 + db.getUTCMonth() - da.getUTCMonth();
  if (db.getUTCDate() < da.getUTCDate())
    m--;
  return m;
}
/** Domenica di Pasqua (Gauss/Meeus). */
function pasqua(anno: number) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31);
  const giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return fmt(new Date(Date.UTC(anno, mese - 1, giorno)));
}
/** Festività nazionali (con Pasquetta e il 4 ottobre, festivo dal 2026 per la L. 151/2025). */
export function isFestivo(iso: string) {
  const md = iso.slice(5);
  if (['01-01', '01-06', '04-25', '05-01', '06-02', '08-15', '11-01', '12-08', '12-25', '12-26'].includes(md))
    return true;
  if (md === '10-04' && +iso.slice(0, 4) >= 2026)
    return true;
  return iso === aggiungiGiorni(pasqua(+iso.slice(0, 4)), 1);
}
export const isLavorativo = (iso: string) => { const g = parse(iso).getUTCDay(); return g !== 0 && g !== 6 && !isFestivo(iso); };
/** Termine tributario che cade di sabato o festivo: primo giorno lavorativo successivo (art. 7 D.L. 70/2011). */
export function slittaAlLavorativo(iso: string) {
  let d = iso;
  while (!isLavorativo(d))
    d = aggiungiGiorni(d, 1);
  return d;
}
// ---------- Interessi legali ----------
/** Tassi in ordine di data (i parametri modificati a mano possono non esserlo). */
const tassi = (P: ParametriFiscali) => [...P.tassiLegali].sort((a, b) => a.dal.localeCompare(b.dal));
export function tassoLegale(data: string, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  let t: number | null = null;
  for (const r of tassi(P))
    if (r.dal <= data)
      t = r.tasso;
  if (t === null)
    throw new Error(`Nessun tasso legale per il ${data}`);
  return t;
}
/** Periodi a tasso costante in (dal, al], spezzati anche a fine anno. */
export function periodiTasso(dal: string, al: string, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  if (al < dal)
    throw new Error('La data finale precede quella iniziale');
  const out: { dal: string; al: string; giorni: number; tasso: number }[] = [];
  let cur = dal;
  while (cur < al) {
    const primo = aggiungiGiorni(cur, 1);
    const tasso = tassoLegale(primo, P);
    const prossimo = tassi(P).find(r => r.dal > primo);
    let fine = al;
    if (prossimo && aggiungiGiorni(prossimo.dal, -1) < fine)
      fine = aggiungiGiorni(prossimo.dal, -1);
    const fineAnno = `${primo.slice(0, 4)}-12-31`;
    if (fineAnno < fine)
      fine = fineAnno;
    out.push({ dal: primo, al: fine, giorni: giorniTra(cur, fine), tasso });
    cur = fine;
  }
  return out;
}
/**
 * Interessi legali su un capitale, giorno per giorno con i tassi vigenti (base 365).
 * Maturano dal giorno successivo a `dal` fino ad `al` incluso. Capitalizzazione annuale opzionale al 31/12.
 */
export function interessiLegali(p: { capitale: number; dal: string; al: string; capitalizzazione?: boolean }, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  if (!(p.capitale >= 0))
    throw new Error('Capitale non valido');
  parse(p.dal);
  parse(p.al);
  let base = p.capitale, totale = 0, anno = 0;
  const periodi = periodiTasso(p.dal, p.al, P).map(x => {
    const i = (base * x.tasso * x.giorni) / 36500;
    totale += i;
    anno += i;
    const riga = { ...x, capitale: cent(base), interessi: cent(i) };
    if (x.al.endsWith('-12-31')) {
      if (p.capitalizzazione)
        base += anno;
      anno = 0;
    }
    return riga;
  });
  const interessi = cent(totale);
  return { capitale: p.capitale, interessi, totale: cent(p.capitale + interessi), giorni: giorniTra(p.dal, p.al), periodi };
}
/** Coefficiente per riportare un indice dalla base `nuova` alla base `vecchia` (concatena i raccordi). */
export function coefficienteRaccordo(vecchia: number, nuova: number, P: ParametriFiscali = PARAMETRI_DEFAULT): number {
  if (vecchia === nuova)
    return 1;
  if (vecchia > nuova)
    return 1 / coefficienteRaccordo(nuova, vecchia, P);
  let coeff = 1, cur = vecchia;
  while (cur !== nuova) {
    const passo = P.raccordiFoi.filter(r => r.vecchia === cur && r.nuova <= nuova).sort((a, b) => b.nuova - a.nuova)[0];
    if (!passo)
      throw new Error(`Manca il coefficiente di raccordo FOI dalla base ${cur} verso la base ${nuova}`);
    coeff *= passo.coeff;
    cur = passo.nuova;
  }
  return coeff;
}
/** Variazione % FOI tra due indici, anche in basi diverse, arrotondata a un decimale come da prassi ISTAT. */
export function variazioneFoi(iniziale: IndiceFoi, finale: IndiceFoi, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  if (!(iniziale.valore > 0) || !(finale.valore > 0))
    throw new Error('Indici non validi');
  const f = finale.valore * coefficienteRaccordo(iniziale.base, finale.base, P);
  return dec((f / iniziale.valore - 1) * 100, 1);
}
/** Aggiornamento ISTAT: canone × (1 + variazione × quota). Con la cedolare è sospeso; variazione negativa secondo i parametri. */
export function aggiornamentoIstat(p: { canone: number; variazione: number; quota?: number; cedolare?: boolean }, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const quota = p.quota ?? 75;
  const avvisi: string[] = [];
  if (p.cedolare)
    avvisi.push("Cedolare secca: l'aggiornamento ISTAT non si applica per tutta la durata dell'opzione (art. 3, c. 11, D.Lgs. 23/2011).");
  let v = p.variazione;
  if (v < 0 && !P.istatNegativo) {
    avvisi.push('Variazione FOI negativa: canone invariato.');
    v = 0;
  }
  const applicata = p.cedolare ? 0 : dec((v * quota) / 100, 4);
  const aumento = cent((p.canone * applicata) / 100);
  return { variazione: p.variazione, quota, applicata, aumento, nuovoCanone: cent(p.canone + aumento), avvisi };
}
// ---------- Imposta di registro sulle locazioni ----------
/** Giorni per registrare e per versare le annualità successive (art. 17 DPR 131/1986). */
export const GIORNI_REGISTRO = 30;
export const TIPI_LOCAZIONE: { key: TipoLocazione; label: string }[] = [
  { key: 'abitativo', label: 'Abitativo' },
  { key: 'non_abitativo', label: 'Non abitativo (locatore privato)' },
  { key: 'strumentale_iva', label: 'Strumentale da soggetto IVA' },
  { key: 'fondo_rustico', label: 'Fondo rustico' },
];
export function aliquotaRegistro(tipo: TipoLocazione, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const r = P.registro;
  return { abitativo: r.abitativo, non_abitativo: r.nonAbitativo, strumentale_iva: r.strumentaleIva, fondo_rustico: r.fondoRustico }[tipo];
}
const baseAnnua = (canone: number, tipo: TipoLocazione, concordato: boolean, P: ParametriFiscali) => concordato && tipo === 'abitativo' ? (canone * P.registro.baseConcordato) / 100 : canone;
/** Bollo sul contratto: importo per foglio ogni N facciate, per copia. */
export const bolloContratto = (facciate: number, copie = 1, P: ParametriFiscali = PARAMETRI_DEFAULT) => facciate > 0 ? Math.ceil(facciate / P.registro.facciateFoglio) * P.registro.bolloFoglio * Math.max(0, Math.round(copie)) : 0;
export interface AnnualitaRegistro { numero: number; mesi: number; imponibile: number; imposta: number }
export interface UnicaSoluzione { lorda: number; tasso: number; scontoPct: number; sconto: number; imposta: number }
export interface RisultatoRegistro {
  cedolare: boolean;
  unica: boolean;
  aliquota: number;
  baseAnnua: number;
  annualita: AnnualitaRegistro[];
  unicaSoluzione: UnicaSoluzione | null;
  bollo: number;
  impostaRegistrazione: number;
  totaleRegistrazione: number;
  totaleAnnuale: number;
  note: string[];
}
/**
 * Imposta di registro alla registrazione, con il piano delle annualità.
 * Arrotondata all'euro; minimo solo per la prima annualità e per l'unica soluzione; concordato con base ridotta.
 * Unica soluzione: imposta sull'intera durata meno (tasso legale / 2) × numero di annualità.
 */
export function registroLocazione(p: DatiRegistro, P: ParametriFiscali = PARAMETRI_DEFAULT): RisultatoRegistro {
  const tipo = p.tipo || 'abitativo';
  const note: string[] = [];
  if (!(p.canoneAnnuo > 0))
    throw new Error('Canone annuo non valido');
  if (!(p.durataMesi > 0))
    throw new Error('Durata non valida');
  const aliquota = aliquotaRegistro(tipo, P);
  if (p.cedolare) {
    note.push('Cedolare secca: imposta di registro e bollo non dovuti; il contratto va comunque registrato entro i termini.');
    return { cedolare: true, unica: false, aliquota: 0, baseAnnua: 0, annualita: [], unicaSoluzione: null, bollo: 0, impostaRegistrazione: 0, totaleRegistrazione: 0, totaleAnnuale: 0, note };
  }
  if (p.concordato && tipo !== 'abitativo')
    note.push('La riduzione per il canone concordato vale solo per gli immobili abitativi: ignorata.');
  const base = baseAnnua(p.canoneAnnuo, tipo, !!p.concordato, P);
  const n = Math.ceil(p.durataMesi / 12);
  const annualita = Array.from({ length: n }, (_, i) => {
    const mesi = Math.min(12, p.durataMesi - i * 12);
    const imponibile = (base * mesi) / 12;
    let imposta = euro((imponibile * aliquota) / 100);
    if (i === 0)
      imposta = Math.max(imposta, P.registro.minimo);
    return { numero: i + 1, mesi, imponibile: cent(imponibile), imposta };
  });
  let unicaSoluzione: UnicaSoluzione | null = null;
  if (p.durataMesi > 12) {
    const tasso = tassoLegale(p.dataRegistrazione || new Date().toISOString().slice(0, 10), P);
    const scontoPct = (tasso / 2) * n;
    const lordo = (base * (p.durataMesi / 12) * aliquota) / 100;
    const netto = Math.max(euro(lordo * (1 - scontoPct / 100)), P.registro.minimo);
    unicaSoluzione = { lorda: euro(lordo), tasso, scontoPct: dec(scontoPct, 4), sconto: euro(lordo) - netto, imposta: netto };
  }
  else if (p.unica)
    note.push('Contratto non pluriennale: l\'unica soluzione coincide con la prima annualità.');
  const bollo = bolloContratto(p.facciate || 0, p.copie ?? 1, P);
  const unica = !!p.unica && !!unicaSoluzione;
  const totaleAnnuale = annualita.reduce((s, a) => s + a.imposta, 0);
  if (unica && unicaSoluzione)
    note.push(`Unica soluzione: risparmio di € ${totaleAnnuale - unicaSoluzione.imposta} rispetto al pagamento annuale (a canone invariato).`);
  const impostaRegistrazione = unica && unicaSoluzione ? unicaSoluzione.imposta : annualita[0].imposta;
  return { cedolare: false, unica, aliquota, baseAnnua: cent(base), annualita, unicaSoluzione, bollo, impostaRegistrazione, totaleRegistrazione: impostaRegistrazione + bollo, totaleAnnuale, note };
}
export interface ScadenzaRegistro { tipo: 'registrazione' | 'annualita'; annualita: number; inizioAnnualita: string; nominale: string; scadenza: string; codice: string }
/**
 * Scadenze di versamento: registrazione entro N giorni dalla stipula (o dalla decorrenza se anteriore),
 * annualità successive entro N giorni dall'inizio di ciascuna. Sabati e festivi slittano.
 */
export function scadenzeRegistro(p: { stipula?: string; decorrenza: string; durataMesi: number; unica?: boolean; giorni?: number }, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const g = p.giorni ?? GIORNI_REGISTRO;
  const inizio = minData(p.stipula || p.decorrenza, p.decorrenza);
  const nominale = aggiungiGiorni(inizio, g);
  const out: ScadenzaRegistro[] = [{ tipo: 'registrazione', annualita: 1, inizioAnnualita: p.decorrenza, nominale, scadenza: slittaAlLavorativo(nominale), codice: P.codici.primaRegistrazione }];
  if (!p.unica) {
    for (let i = 1; i < Math.ceil(p.durataMesi / 12); i++) {
      const ia = aggiungiAnni(p.decorrenza, i);
      const nom = aggiungiGiorni(ia, g);
      out.push({ tipo: 'annualita', annualita: i + 1, inizioAnnualita: ia, nominale: nom, scadenza: slittaAlLavorativo(nom), codice: P.codici.annualita });
    }
  }
  return { fineContratto: aggiungiGiorni(aggiungiMesi(p.decorrenza, p.durataMesi), -1), scadenze: out };
}
/** Termine di versamento di un'annualità che inizia in `inizioAnnualita`. */
export const scadenzaAnnualita = (inizioAnnualita: string, giorni = GIORNI_REGISTRO) => slittaAlLavorativo(aggiungiGiorni(inizioAnnualita, giorni));
/** Proroga: imposta sulla prima annualità della proroga, con il minimo. */
export function registroProroga(p: { canoneAnnuo: number; mesi: number; tipo?: TipoLocazione; concordato?: boolean; cedolare?: boolean }, P: ParametriFiscali = PARAMETRI_DEFAULT): { imposta: number; codice: string; note: string[] } {
  if (p.cedolare)
    return { imposta: 0, codice: '', note: ['Cedolare secca: proroga senza imposta, da comunicare con il modello RLI entro 30 giorni.'] };
  const tipo = p.tipo || 'abitativo';
  const base = baseAnnua(p.canoneAnnuo, tipo, !!p.concordato, P);
  const imposta = Math.max(euro((((base * Math.min(12, p.mesi)) / 12) * aliquotaRegistro(tipo, P)) / 100), P.registro.minimo);
  return { imposta, codice: P.codici.proroga, note: p.mesi > 12 ? ['Proroga pluriennale: indicata l\'imposta della prima annualità.'] : [] };
}
/** Aliquota sul corrispettivo della cessione del contratto (art. 5, Tariffa parte I, DPR 131/1986). */
export const CESSIONE_PCT = 2;
/**
 * Cessione del contratto: imposta fissa senza corrispettivo, altrimenti il 2% del corrispettivo con il minimo.
 * È dovuta anche con la cedolare secca, che non sostituisce l'imposta sulla cessione.
 */
export function registroCessione(p: { corrispettivo?: number | null } = {}, P: ParametriFiscali = PARAMETRI_DEFAULT): { imposta: number; codice: string; note: string[] } {
  const corr = Math.max(0, p.corrispettivo || 0);
  const imposta = corr > 0 ? Math.max(euro((corr * CESSIONE_PCT) / 100), P.registro.impostaFissa) : P.registro.impostaFissa;
  return { imposta, codice: P.codici.cessione, note: ['Dovuta anche con la cedolare secca; la cessione va comunicata con il modello RLI entro 30 giorni.'] };
}
/** Risoluzione anticipata: imposta fissa. */
export function registroRisoluzione(p: { cedolare?: boolean } = {}, P: ParametriFiscali = PARAMETRI_DEFAULT): { imposta: number; codice: string; note: string[] } {
  if (p.cedolare)
    return { imposta: 0, codice: '', note: ['Cedolare secca: nessuna imposta, comunicare la risoluzione con il modello RLI entro 30 giorni.'] };
  return { imposta: P.registro.impostaFissa, codice: P.codici.risoluzione, note: ["Se l'imposta era stata pagata in unica soluzione spetta il rimborso delle annualità intere non godute."] };
}
function fascia(giorni: number, P: ParametriFiscali) {
  const f = ordinaFasce(P.sanzioni.ravvedimento);
  const i = Math.max(0, f.findIndex(x => x.fino == null || giorni <= x.fino));
  return { ...f[i], prec: i > 0 ? f[i - 1].fino : null };
}
const etichettaFascia = (f: FasciaRavvedimento, prec: number | null) => `1/${f.divisore} (${f.fino == null ? `oltre ${prec ?? 0} giorni` : f.fino === 365 ? 'entro un anno' : `entro ${f.fino} giorni`})`;
function regime(dataViolazione: string, P: ParametriFiscali): RegimeSanzioni {
  if (dataViolazione < P.sanzioni.violazioniDal)
    throw new Error(`Violazioni anteriori al ${P.sanzioni.violazioniDal.split('-').reverse().join('/')} non gestite (regime sanzionatorio precedente).`);
  const regimi = [...P.sanzioni.regimi].sort((a, b) => a.dal.localeCompare(b.dal));
  let r = regimi[0];
  for (const x of regimi)
    if (x.dal <= dataViolazione)
      r = x;
  return r;
}
/**
 * Ravvedimento per tardiva registrazione (art. 69 DPR 131/1986): sanzione sull'imposta della prima annualità
 * (o dell'intera durata in unica soluzione, Ris. 56/E/2025), ridotta secondo la fascia, più interessi legali.
 */
export function ravvedimentoRegistrazione(p: { stipula?: string; decorrenza: string; versamento: string; imposta: number; cedolare?: boolean; giorni?: number }, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const scad = slittaAlLavorativo(aggiungiGiorni(minData(p.stipula || p.decorrenza, p.decorrenza), p.giorni ?? GIORNI_REGISTRO));
  const giorni = giorniTra(scad, p.versamento);
  const imposta = p.cedolare ? 0 : Math.max(0, p.imposta);
  if (giorni <= 0)
    return { inRitardo: false, scadenza: scad, giorni: 0, imposta, sanzionePiena: 0, criterio: '', riduzione: '', sanzione: 0, interessi: 0, totale: imposta, righe: [] as RigaF24[], note: ['Registrazione nei termini.'] };
  const r = regime(aggiungiGiorni(scad, 1), P);
  const entro30 = giorni <= 30;
  let piena: number, criterio: string;
  if (p.cedolare) {
    piena = entro30 ? P.sanzioni.cedolareEntro30 : P.sanzioni.cedolareOltre;
    criterio = `Cedolare secca: sanzione fissa di € ${piena}`;
  }
  else {
    const pct = entro30 ? r.entro30Pct : r.oltrePct, min = entro30 ? r.entro30Min : r.oltreMin;
    piena = Math.max((imposta * pct) / 100, min);
    criterio = `${String(pct).replace('.', ',')}% dell'imposta${min ? `, minimo € ${min}` : ''}`;
  }
  const f = fascia(giorni, P);
  const divisore = entro30 ? P.sanzioni.divisoreRegistrazione30 : f.divisore;
  const riduzione = entro30 ? `1/${divisore} (entro 30 giorni)` : etichettaFascia(f, f.prec);
  const sanzione = cent(piena / divisore);
  const interessi = imposta > 0 ? interessiLegali({ capitale: imposta, dal: scad, al: p.versamento }, P).interessi : 0;
  const righe: RigaF24[] = [];
  if (imposta > 0)
    righe.push({ codice: P.codici.primaRegistrazione, descrizione: 'Imposta di registro - prima registrazione', importo: imposta });
  righe.push({ codice: P.codici.sanzionePrima, descrizione: 'Sanzione ridotta - tardiva prima registrazione', importo: sanzione });
  if (interessi > 0)
    righe.push({ codice: P.codici.interessiPrima, descrizione: 'Interessi - tardiva prima registrazione', importo: interessi });
  return {
    inRitardo: true, scadenza: scad, giorni, imposta, sanzionePiena: cent(piena), criterio, riduzione, sanzione, interessi,
    totale: cent(imposta + sanzione + interessi), righe,
    note: ['Il ravvedimento si perfeziona con il pagamento e la presentazione del modello RLI.'],
  };
}
/**
 * Ravvedimento per versamento tardivo di annualità, proroga, risoluzione o cessione (art. 13 D.Lgs. 471/1997):
 * sanzione piena, dimezzata entro 90 giorni e, nei primi giorni, ridotta a 1/n per giorno; poi la riduzione da ravvedimento.
 */
export function ravvedimentoVersamento(p: { imposta: number; scadenza: string; versamento: string; adempimento?: Adempimento }, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  if (!(p.imposta > 0))
    throw new Error('Imposta non valida');
  const giorni = giorniTra(p.scadenza, p.versamento);
  const S = P.sanzioni;
  if (giorni <= 0)
    return { inRitardo: false, giorni: 0, imposta: p.imposta, pctSanzione: 0, sanzionePiena: 0, riduzione: '', sanzione: 0, interessi: 0, totale: p.imposta, righe: [] as RigaF24[] };
  regime(aggiungiGiorni(p.scadenza, 1), P);
  const g = S.giorniRiduzioneGiornaliera;
  const pct = giorni <= g ? (S.omessoEntro90Pct * giorni) / g : giorni <= 90 ? S.omessoEntro90Pct : S.omessoPct;
  const f = fascia(giorni, P);
  const piena = (p.imposta * pct) / 100;
  const sanzione = cent(piena / f.divisore);
  const interessi = interessiLegali({ capitale: p.imposta, dal: p.scadenza, al: p.versamento }, P).interessi;
  const ad = p.adempimento || 'annualita';
  const codice = { annualita: P.codici.annualita, proroga: P.codici.proroga, risoluzione: P.codici.risoluzione, cessione: P.codici.cessione }[ad];
  const nome = { annualita: 'annualità successiva', proroga: 'proroga', risoluzione: 'risoluzione', cessione: 'cessione' }[ad];
  return {
    inRitardo: true, giorni, imposta: p.imposta, pctSanzione: dec(pct, 4), sanzionePiena: cent(piena),
    riduzione: etichettaFascia(f, f.prec), sanzione, interessi,
    totale: cent(p.imposta + sanzione + interessi),
    righe: [
      { codice, descrizione: `Imposta di registro - ${nome}`, importo: p.imposta },
      { codice: P.codici.sanzioneSuccessivi, descrizione: 'Sanzione ridotta - adempimenti successivi', importo: sanzione },
      ...(interessi > 0 ? [{ codice: P.codici.interessiSuccessivi, descrizione: 'Interessi - adempimenti successivi', importo: interessi }] : []),
    ],
  };
}
// ---------- Preliminare di compravendita (compromesso) ----------
/** Termine di registrazione di un atto privato: 30 giorni dalla firma, con slittamento di sabati e festivi. */
export const scadenzaRegistrazioneAtto = (firma: string, giorni = GIORNI_REGISTRO) => slittaAlLavorativo(aggiungiGiorni(firma, giorni));
/**
 * Imposte per la registrazione del preliminare: registro fisso, più la proporzionale sulla caparra confirmatoria
 * e sugli acconti non soggetti a IVA (0,5% dal 2025, D.Lgs. 139/2024), più il bollo.
 * La proporzionale si scomputa dal registro dovuto al rogito.
 */
export function imposteCompromesso(p: DatiPreliminare, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const R = P.preliminare;
  const caparra = Math.max(0, p.caparra || 0), acconti = Math.max(0, p.acconti || 0);
  const suCaparra = euro((caparra * R.caparraPct) / 100);
  const suAcconti = p.iva ? 0 : euro((acconti * R.accontiPct) / 100);
  const registro = R.impostaFissa + suCaparra + suAcconti;
  const bollo = p.attoPubblico ? R.bolloAttoPubblico : bolloContratto(Math.max(1, p.facciate || 1), p.copie ?? 1, P);
  const note: string[] = [];
  if (p.iva && acconti > 0)
    note.push('Vendita soggetta a IVA: gli acconti sono fatturati con IVA e non pagano l\'imposta proporzionale.');
  if (suCaparra + suAcconti > 0)
    note.push(`Al rogito si scomputano € ${suCaparra + suAcconti} dall'imposta di registro (fino a concorrenza); l'imposta fissa non si recupera.`);
  return { fissa: R.impostaFissa, suCaparra, suAcconti, registro, bollo, totale: registro + bollo, scomputabile: suCaparra + suAcconti, note };
}
/**
 * Ravvedimento per la tardiva registrazione del preliminare: sanzione dell'art. 69 DPR 131/1986 sull'imposta di registro
 * (stessi regimi e minimi delle locazioni), ridotta secondo i giorni di ritardo; per il bollo versato in ritardo
 * la sanzione dell'omesso versamento; interessi legali su registro e bollo. Codici F24 degli atti privati.
 */
export function ravvedimentoCompromesso(p: { firma: string; versamento: string; registro: number; bollo: number; giorni?: number }, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const scad = scadenzaRegistrazioneAtto(p.firma, p.giorni);
  const giorni = giorniTra(scad, p.versamento);
  const base = { scadenza: scad, registro: p.registro, bollo: p.bollo };
  if (giorni <= 0)
    return { ...base, inRitardo: false, giorni: 0, sanzionePiena: 0, criterio: '', riduzione: '', sanzioneRegistro: 0, sanzioneBollo: 0, interessi: 0, totale: p.registro + p.bollo, righe: [] as RigaF24[], note: ['Registrazione nei termini.'] };
  const r = regime(aggiungiGiorni(scad, 1), P);
  const entro30 = giorni <= 30;
  const pct = entro30 ? r.entro30Pct : r.oltrePct, min = entro30 ? r.entro30Min : r.oltreMin;
  const piena = Math.max((p.registro * pct) / 100, min);
  const f = fascia(giorni, P);
  const divisore = entro30 ? P.sanzioni.divisoreRegistrazione30 : f.divisore;
  const riduzione = entro30 ? `1/${divisore} (entro 30 giorni)` : etichettaFascia(f, f.prec);
  const sanzioneRegistro = cent(piena / divisore);
  const S = P.sanzioni, g = S.giorniRiduzioneGiornaliera;
  const pctBollo = giorni <= g ? (S.omessoEntro90Pct * giorni) / g : giorni <= 90 ? S.omessoEntro90Pct : S.omessoPct;
  const sanzioneBollo = p.bollo > 0 ? cent((p.bollo * pctBollo) / 100 / f.divisore) : 0;
  const interessi = interessiLegali({ capitale: p.registro + p.bollo, dal: scad, al: p.versamento }, P).interessi;
  const C = P.codici;
  const righe: RigaF24[] = [
    { codice: C.attiRegistro, descrizione: 'Imposta di registro - atti privati', importo: p.registro },
    ...(p.bollo > 0 ? [{ codice: C.attiBollo, descrizione: 'Imposta di bollo - atti privati', importo: p.bollo }] : []),
    { codice: C.attiSanzione, descrizione: 'Sanzione imposta di registro - ravvedimento', importo: sanzioneRegistro },
    ...(sanzioneBollo > 0 ? [{ codice: C.attiSanzioneBollo, descrizione: 'Sanzione imposta di bollo - ravvedimento', importo: sanzioneBollo }] : []),
    ...(interessi > 0 ? [{ codice: C.attiInteressi, descrizione: 'Interessi - ravvedimento', importo: interessi }] : []),
  ];
  return {
    ...base, inRitardo: true, giorni, sanzionePiena: cent(piena),
    criterio: `${String(pct).replace('.', ',')}% dell'imposta di registro${min ? `, minimo € ${min}` : ''}`, riduzione,
    sanzioneRegistro, sanzioneBollo, interessi, totale: cent(p.registro + p.bollo + sanzioneRegistro + sanzioneBollo + interessi), righe,
    note: [
      'Il ravvedimento si perfeziona registrando l\'atto (modello RAP) e versando con F24 sanzioni e interessi.',
      ...(sanzioneBollo > 0 ? ['Sanzione sul bollo calcolata come tardivo versamento: da verificare con il commercialista.'] : []),
    ],
  };
}
// ---------- Compravendita ----------
const CAT_LUSSO = ['A/1', 'A/8', 'A/9'];
const normCat = (c: string) => c.toUpperCase().replace(/\s/g, '');
const abitativa = (c: string) => normCat(c).startsWith('A/') && normCat(c) !== 'A/10';
const pertinenza = (c: string) => ['C/2', 'C/6', 'C/7'].includes(normCat(c));
/** Moltiplicatore "prezzo-valore" per categoria catastale. */
export function moltiplicatoreCatastale(categoria: string, primaCasa: boolean, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const C = P.compravendita;
  const cat = normCat(categoria), g = cat[0];
  if (cat === 'A/10' || g === 'D')
    return C.moltA10D;
  if (cat === 'C/1' || g === 'E')
    return C.moltC1E;
  if (g === 'B')
    return C.moltB;
  if (g === 'A' || g === 'C')
    return primaCasa && !CAT_LUSSO.includes(cat) ? C.moltPrimaCasa : C.moltAC;
  throw new Error(`Categoria catastale non riconosciuta: ${categoria}`);
}
/** Valore catastale = rendita × (1 + rivalutazione) × moltiplicatore. */
export function valoreCatastale(rendita: number, categoria: string, primaCasa = false, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  const m = moltiplicatoreCatastale(categoria, primaCasa, P);
  return { moltiplicatore: m, valore: cent(rendita * (1 + P.compravendita.rivalutazioneRendita / 100) * m) };
}
export const VENDITORI: { key: Venditore; label: string }[] = [
  { key: 'privato', label: 'Privato o impresa in esenzione IVA (abitazioni)' },
  { key: 'impresa_esente', label: 'Impresa in esenzione IVA (strumentali)' },
  { key: 'impresa_iva', label: 'Impresa con IVA' },
];
export interface DettaglioUnita { categoria: string; agevolata: boolean; moltiplicatore: number | null; base: number; aliquota: number; imposta: number }
export interface RisultatoAcquisto {
  regime: string;
  base: number;
  aliquotaIva: number;
  iva: number;
  registroLordo: number;
  credito: number;
  registro: number;
  ipotecaria: number;
  catastale: number;
  imposte: number;
  totale: number;
  dettaglio: DettaglioUnita[];
  note: string[];
}
/** Imposte d'atto sull'acquisto (registro, ipotecaria, catastale, IVA). */
export function imposteCompravendita(p: DatiAcquisto, P: ParametriFiscali = PARAMETRI_DEFAULT): RisultatoAcquisto {
  const C = P.compravendita;
  if (!(p.prezzo > 0))
    throw new Error('Prezzo non valido');
  if (!p.unita.length || !p.unita[0].categoria)
    throw new Error('Indicare la categoria catastale dell\'immobile');
  const note: string[] = [];
  const princ = normCat(p.unita[0].categoria);
  const abit = abitativa(princ), lusso = CAT_LUSSO.includes(princ);
  const primaCasa = !!p.primaCasa && abit && !lusso;
  if (p.primaCasa && !primaCasa)
    note.push(`Agevolazione prima casa non applicabile alla categoria ${princ}.`);
  const strumentale = !abit && !pertinenza(princ);
  // una sola pertinenza agevolata per ciascuna categoria C/2, C/6, C/7
  const agevolate = new Set<number>();
  if (primaCasa) {
    const viste = new Set<string>();
    p.unita.slice(1).forEach((u, i) => { const c = normCat(u.categoria); if (pertinenza(c) && !viste.has(c)) { viste.add(c); agevolate.add(i + 1); } });
  }
  const vuoto = { registroLordo: 0, credito: 0, dettaglio: [] as DettaglioUnita[] };
  if (p.venditore === 'impresa_iva') {
    const aliquotaIva = p.aliquotaIva ?? (strumentale || lusso ? C.ivaLusso : primaCasa ? C.ivaPrimaCasa : C.ivaAbitazioni);
    const iva = cent((p.prezzo * aliquotaIva) / 100);
    const ipotecaria = strumentale ? euro((p.prezzo * C.ipotecariaStrumentali) / 100) : C.impostaFissaIva;
    const catastale = strumentale ? euro((p.prezzo * C.catastaleStrumentali) / 100) : C.impostaFissaIva;
    if (p.prezzoValore)
      note.push('Con la vendita soggetta a IVA il prezzo-valore non si applica: base = prezzo.');
    if (strumentale)
      note.push(`Immobile strumentale: ipotecaria ${String(C.ipotecariaStrumentali).replace('.', ',')}% e catastale ${String(C.catastaleStrumentali).replace('.', ',')}% sul prezzo.`);
    const registro = C.impostaFissaIva;
    return { regime: 'IVA', base: p.prezzo, aliquotaIva, iva, registro, ipotecaria, catastale, imposte: cent(registro + ipotecaria + catastale), totale: cent(iva + registro + ipotecaria + catastale), ...vuoto, note };
  }
  if (strumentale && p.venditore === 'impresa_esente') {
    const registro = C.impostaFissaIva, ipotecaria = euro((p.prezzo * C.ipotecariaStrumentali) / 100), catastale = euro((p.prezzo * C.catastaleStrumentali) / 100);
    note.push('Strumentale ceduto da impresa in esenzione IVA: registro fisso, ipotecaria e catastale proporzionali.');
    return { regime: 'Esente IVA (strumentale)', base: p.prezzo, aliquotaIva: 0, iva: 0, registro, ipotecaria, catastale, imposte: registro + ipotecaria + catastale, totale: registro + ipotecaria + catastale, ...vuoto, note };
  }
  let pv = p.prezzoValore ?? true;
  if (pv && (p.personaFisica === false || strumentale)) {
    pv = false;
    note.push('Prezzo-valore non applicabile (serve un acquirente persona fisica e un immobile abitativo o pertinenza): base = prezzo.');
  }
  if (pv && p.unita.some(u => !(typeof u.rendita === 'number' && u.rendita > 0))) {
    pv = false;
    note.push('Rendita catastale mancante: imposte calcolate sul prezzo. Inserisci la rendita per il prezzo-valore.');
  }
  const quote = p.unita.every(u => typeof u.prezzo === 'number' && u.prezzo > 0) ? p.unita.map(u => u.prezzo as number) : p.unita.map(() => p.prezzo / p.unita.length);
  const dettaglio = p.unita.map((u, i) => {
    const ag = primaCasa && (i === 0 || agevolate.has(i));
    const aliquota = ag ? C.registroPrimaCasa : C.registroAltro;
    let base: number, molt: number | null = null;
    if (pv) {
      const vc = valoreCatastale(u.rendita as number, u.categoria, ag, P);
      base = vc.valore;
      molt = vc.moltiplicatore;
    }
    else
      base = quote[i];
    return { categoria: normCat(u.categoria), agevolata: ag, moltiplicatore: molt, base: cent(base), aliquota, imposta: (base * aliquota) / 100 };
  });
  const base = cent(dettaglio.reduce((s, d) => s + d.base, 0));
  const registroLordo = Math.max(euro(dettaglio.reduce((s, d) => s + d.imposta, 0)), C.minimoRegistro);
  const credito = Math.min(Math.max(0, p.credito || 0), registroLordo);
  const registro = registroLordo - credito;
  if (credito > 0)
    note.push(`Scalato il credito d'imposta prima casa di € ${credito}.`);
  if (pv && base > p.prezzo)
    note.push('Attenzione: il valore catastale supera il prezzo dichiarato.');
  const ipotecaria = C.ipoCatFisse, catastale = C.ipoCatFisse;
  return {
    regime: pv ? 'Registro (prezzo-valore)' : 'Registro (sul prezzo)', base, aliquotaIva: 0, iva: 0,
    registroLordo, credito, registro, ipotecaria, catastale, imposte: registro + ipotecaria + catastale, totale: registro + ipotecaria + catastale,
    dettaglio: dettaglio.map(d => ({ ...d, imposta: cent(d.imposta) })), note,
  };
}
/** Imposta sostitutiva sul mutuo per l'acquisto (prima casa o altro). */
export const sostitutivaMutuo = (importo: number, primaCasa: boolean, P: ParametriFiscali = PARAMETRI_DEFAULT) => cent((importo * (primaCasa ? P.compravendita.sostitutivaPrimaCasa : P.compravendita.sostitutivaAltro)) / 100);
// ---------- Mutuo ----------
export function rataFrancese(capitale: number, tan: number, rate: number, rateAnno = 12) {
  const i = tan / 100 / rateAnno;
  return i === 0 ? capitale / rate : (capitale * i) / (1 - (1 + i) ** -rate);
}
export type MetodoAmmortamento = 'francese' | 'italiano';
/** Piano di ammortamento alla francese (rata costante) o all'italiana (quota capitale costante), con TAEG indicativo. */
export function pianoMutuo(p: { capitale: number; tan: number; anni: number; rateAnno?: number; metodo?: MetodoAmmortamento; spese?: number | null; primaRata?: string }) {
  const rateAnno = p.rateAnno || 12, metodo = p.metodo || 'francese';
  if (!(p.capitale > 0))
    throw new Error('Importo non valido');
  if (!(p.anni > 0))
    throw new Error('Durata non valida');
  if (p.tan < 0)
    throw new Error('Tasso non valido');
  const n = Math.round(p.anni * rateAnno);
  const i = p.tan / 100 / rateAnno;
  const rc = rataFrancese(p.capitale, p.tan, n, rateAnno);
  let residuo = p.capitale, totI = 0;
  const flussi: number[] = [];
  const piano = Array.from({ length: n }, (_, k) => {
    const int = residuo * i;
    let qc = metodo === 'francese' ? rc - int : p.capitale / n;
    if (k === n - 1)
      qc = residuo;
    residuo -= qc;
    totI += int;
    flussi.push(qc + int);
    return { numero: k + 1, data: p.primaRata ? aggiungiMesi(p.primaRata, (k * 12) / rateAnno) : '', rata: cent(qc + int), capitale: cent(qc), interessi: cent(int), residuo: cent(Math.max(residuo, 0)) };
  });
  return {
    metodo, rate: n, rata: metodo === 'francese' ? cent(rc) : null, primaRata: piano[0].rata, ultimaRata: piano[n - 1].rata,
    interessi: cent(totI), totale: cent(p.capitale + totI),
    taeg: p.spese && p.spese > 0 ? taeg(p.capitale - p.spese, flussi, rateAnno) : null, piano,
  };
}
function taeg(netto: number, flussi: number[], rateAnno: number) {
  let lo = 0, hi = 1;
  const vp = (r: number) => flussi.reduce((s, f, k) => s + f / (1 + r) ** (k + 1), 0);
  for (let it = 0; it < 200; it++) {
    const mid = (lo + hi) / 2;
    if (vp(mid) > netto)
      lo = mid;
    else
      hi = mid;
  }
  return dec(((1 + lo) ** rateAnno - 1) * 100, 3);
}
/** Importo massimo finanziabile con una rata sostenibile. */
export function capitaleDaRata(rata: number, tan: number, anni: number, rateAnno = 12) {
  const n = Math.round(anni * rateAnno), i = tan / 100 / rateAnno;
  return cent(i === 0 ? rata * n : (rata * (1 - (1 + i) ** -n)) / i);
}
