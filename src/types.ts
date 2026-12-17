// Modello dei dati di CONTI Gestionale (ricostruito dalla versione 2.11.0).
import type { TipoLocazione, Venditore } from './calcoli';
import type { ImpostazioniRli } from './rli/rli';
import type { ParametriFiscali } from './calcoli/parametri';

// ---------- Pagamenti ----------

export type TipoPratica = 'Compravendita' | 'Locazione' | 'Perizia' | 'Consulenza';

/** Voce di pagamento (rata) di una parte. */
export interface Voce {
  id: string;
  voce: string;
  descr: string;
  importo: number;
  scadenza: string; // ISO
  fattura: { n: string; data: string } | null;
  incasso: string | null; // data di pagamento
  /** Agente a cui è attribuita la voce (null = agente della pratica). */
  agente: string | null;
  /** Quota di rimborso spese (non è utile dell'agenzia). */
  rimborso: number;
  modalita: string | null;
}
export interface Parte {
  ruolo: string;
  nome: string;
  /** Provvigione pattuita. */
  prov: number;
  /** Percentuale di provvigione (solo indicativa). */
  perc: number | null;
  rate: Voce[];
}
export interface Pratica {
  id: string;
  rif: string;
  tipo: TipoPratica;
  immobile: string;
  agente: string;
  aperta: string; // ISO
  parti: Parte[];
}

export interface Config {
  agenti: string[];
  voci: Record<TipoPratica, string[]>;
  modalita: string[];
}

/** Cosa calcolare in una sezione del report. */
export type Metrica = 'separati' | 'utile' | 'rimborsi' | 'totale';
export type SezioneReport = 'grafico' | 'modalita' | 'agente' | 'tipo' | 'voce';
export type ReportPref = Record<SezioneReport, { visibile: boolean; mostra: Metrica }>;

export interface Preferenze {
  giorniAvviso: number;
  nascondiConcluse: boolean;
  mostraAgente: boolean;
  usaFatture: boolean;
  report: ReportPref;
}

export type StatoVoce = 'dafatturare' | 'ritardo' | 'fatturata' | 'incassata';
export type StatoParte = StatoVoce | 'vuota';

// ---------- Scadenziario ----------

export type PaletteKey = 'bosco' | 'terracotta' | 'ardesia' | 'ocra' | 'vigna' | 'pietra';
export type Prio = 'alta' | 'media' | 'bassa' | 'nessuna';
export type StatoAttivita = 'todo' | 'doing' | 'done';

export interface Sezione { id: string; nome: string }
/** Lista dello scadenziario (prima "categoria"), con sezioni facoltative. */
export interface Categoria {
  id: string;
  label: string;
  palette: PaletteKey;
  sezioni: Sezione[];
  /** Colonne del board: per stato o per sezione. */
  board: 'stato' | 'sezione';
}
export interface SottoAttivita { id: string; text: string; done: boolean }
export type TipoRicorrenza = 'day' | 'weekdays' | 'week' | 'month' | 'year' | 'dow';
export interface Ricorrenza { type: TipoRicorrenza; dow?: number }
export interface Etichetta { id: string; nome: string; palette: PaletteKey }
export interface Commento { id: string; testo: string; at: string }
export interface Attivita {
  id: string;
  title: string;
  /** ISO; '' = senza data. */
  date: string;
  /** 'HH:MM' oppure ''. */
  time: string;
  recur: Ricorrenza | null;
  labels: string[];
  commenti: Commento[];
  /** Sezione della lista ('' = nessuna). */
  sezioneId: string;
  /** Regole "in ritardo" già applicate: id regola → data a cui si riferivano. */
  auto: Record<string, string>;
  cat: string;
  prio: Prio;
  status: StatoAttivita;
  reminder: string;
  notes: string;
  subs: SottoAttivita[];
  /** Collegamenti ('' = nessuno). */
  praticaId: string;
  progettoId: string;
  contrattoId: string;
  compravenditaId: string;
  completedAt: string | null;
}
export interface PassoModello { titolo: string; offset: number }
/** Modello di pratica: crea un'attività per ogni passo, con la sua scadenza. */
export interface ModelloAttivita {
  id: string;
  nome: string;
  cat: string;
  sezioneId: string;
  prio: Prio;
  passi: PassoModello[];
  usi: number;
}
export type EventoRegola = 'add' | 'complete' | 'overdue';
export type AzioneRegola = 'priority' | 'label' | 'move' | 'date' | 'create' | 'template';
export interface RegolaAttivita {
  id: string;
  nome: string;
  on: boolean;
  trigger: EventoRegola;
  /** Per "in ritardo": giorni di ritardo. */
  days: number;
  /** Condizione, es. "@telefonate", "rogito & !post-rogito" ('' = tutte). */
  cond: string;
  action: AzioneRegola;
  value: string;
  runs: number;
}
export interface ScadenziarioCfg {
  cats: Categoria[];
  etichette: Etichetta[];
  modelli: ModelloAttivita[];
  regole: RegolaAttivita[];
  /** Importazione dalla To-do Conti: da proporre, fatta o rifiutata. */
  todo: 'proponi' | 'fatto' | 'no';
  defaultCat: string;
  /** Categoria delle attività create da una pratica. */
  pratCat: string;
  defaultPrio: Prio;
  defaultReminder: string;
  pratDays: number;
  showDone: boolean;
  notifiche: boolean;
  avvioAutomatico: boolean;
}

// ---------- Progetti immobiliari ----------

export type StatoProgetto = 'acquisto' | 'ristrutturazione' | 'vendita' | 'venduto';
export type StatoFase = 'Previsto' | 'In corso' | 'Completata';
export interface VoceCosto { nome: string; importo: number }
export interface CategoriaLavori { nome: string; budget: number; consFinale: number; avanz: number }
export interface FaseLavori { nome: string; ps: number; pe: number; as: number | null; ae: number | null; stato: StatoFase }
export interface Milestone { nome: string; mese: number; stato: StatoFase }
export interface Sal {
  fornitore: string;
  categoria: string;
  importo: number;
  pct: number;
  pagato: number;
  ritenuta: number;
  fiscale: 'incrementativa' | 'detraibile' | string;
}
export interface Progetto {
  id: string;
  comune: string;
  indirizzo: string;
  ref: string;
  tipo: string;
  epc: string;
  status: StatoProgetto;
  acquisto: { prezzo: number; dataRogito: string; voci: VoceCosto[] };
  lavoriBudget: number;
  avanz: number; // 0..1
  durataMesi: number;
  workMonths: number;
  mant: { rendita: number; aliquotaImu: number; categoriaCatastale: string; voci: VoceCosto[] };
  financing: null | { attivo: boolean; tipo: string; importo: number; tasso: number; mesi: number };
  superbonus: null | { tipo: 'cessione' | 'detrazione'; importo: number };
  abitazionePrincipale: boolean;
  vendita: { prezzoTarget: number; prezzoRealizzato: number | null; giorni: number | null; uscita: VoceCosto[] };
  categorie: CategoriaLavori[];
  fasi: FaseLavori[];
  milestones: Milestone[];
  sal: Sal[];
}
export interface ProgettiCfg {
  aliquotaSostitutiva: number; // 0..1
  aliquotaIrpef: number; // 0..1, marginale stimata
  anniEsenzione: number; // oltre questi anni di detenzione la plusvalenza è esente
  costiTecniciPct: number; // 0..1 del budget lavori
  scenarioPess: number; // 0..1, ribasso sul prezzo target
  scenarioOtt: number;
  intestazione: string;
  sottotitoloStampa: string;
  sottotitoloPortafoglio: string;
  categorieSal: string[];
  categorieSpesa: string[];
  nuovo: { aliquotaImu: number; categoriaCatastale: string; durataMesi: number; workMonths: number; epc: string };
  vociAcquisto: VoceCosto[];
  vociMant: VoceCosto[];
  vociUscita: VoceCosto[];
}

// ---------- Locazioni ----------

export type TipoSoggetto = 'Persona fisica' | 'Società';
/**
 * Dati anagrafici aggiuntivi gestiti dalla rubrica: cognome e nome separati (persone fisiche) e
 * recapiti oltre al primo (`tel`/`email` restano il recapito principale).
 */
export interface ContattiExtra {
  cognome?: string;
  nomeProprio?: string;
  altriTel?: string[];
  altreEmail?: string[];
}
export interface Soggetto extends ContattiExtra {
  id: string;
  nome: string;
  tipo: TipoSoggetto;
  doc: string; // C.F. / P. IVA
  tel: string;
  email: string;
  residenza: string;
  note: string;
}
/** Persona della rubrica con ruolo «Altro» (tecnico, notaio, fornitore…): non è legata a immobili o contratti. */
export interface Contatto extends Soggetto {
  /** Sottocategorie scelte tra quelle delle impostazioni della rubrica. */
  categorie: string[];
}
export interface RubricaCfg {
  /** Sottocategorie dei contatti «Altro», usate nei filtri e nelle ricerche. */
  categorie: string[];
}
export type TipoUtenza = 'luce' | 'gas' | 'acqua' | 'altro';
/** Utenza dell'immobile: POD della luce, PDR del gas, matricola del contatore dell'acqua… */
export interface Utenza {
  id: string;
  tipo: TipoUtenza;
  /** Solo per «altro» (es. Teleriscaldamento, Internet). */
  descrizione: string;
  /** POD, PDR, matricola del contatore o codice cliente. */
  codice: string;
  fornitore: string;
  /** Intestatario, ultima lettura… */
  note: string;
}
/**
 * Pertinenza o altro subalterno locato insieme all'immobile principale (box, cantina, posto auto…).
 * Foglio e particella vuoti = gli stessi dell'immobile.
 */
export interface Pertinenza {
  id: string;
  descrizione: string; // es. "Box auto", "Cantina"
  categoria: string;
  rc: number | null;
  foglio: string;
  particella: string;
  sub: string;
}
/** Proprietario di un immobile con la sua quota di possesso (in %, la somma fa 100). */
export interface QuotaProprieta { id: string; quota: number }
export interface Immobile {
  id: string;
  /** Nome libero per riconoscerlo a colpo d'occhio negli elenchi (es. «Scala A a destra»); non compare nei documenti. */
  nome: string;
  proprietari: QuotaProprieta[];
  indirizzo: string; // via
  civico: string;
  comune: string;
  tipologia: string;
  piano: string;
  mq: number | null;
  vani: string;
  classe: string; // classe energetica
  categoria: string; // categoria catastale, es. "A/2"
  rc: number | null; // rendita catastale
  foglio: string;
  particella: string;
  sub: string;
  /** Altri subalterni dello stesso immobile (box, cantine…), compresi in contratti e IMU. */
  pertinenze: Pertinenza[];
  /** Amministratore di condominio: id di un contatto «Altro» della rubrica ('' = nessuno). */
  amministratoreId: string;
  /** Utenze dell'immobile (luce, gas, acqua…) con i codici per volture e letture. */
  utenze: Utenza[];
  /**
   * Sezioni in cui compare: Locazioni, Compravendite o entrambe (archivio unico in Immobili).
   * Assente = immobile delle versioni precedenti alla 2.25, da ricavare da contratti e trattative.
   */
  destinazione?: Destinazione;
  note: string;
}
export interface Destinazione { locazione: boolean; vendita: boolean }
export type StatoAdempimento = 'da_fare' | 'in_corso' | 'completato';
export interface Adempimento {
  id: string;
  tipo: string; // chiave del tipo (impostazioni) oppure 'custom'
  etichetta: string; // descrizione libera se tipo = 'custom'
  scadenza: string; // ISO
  stato: StatoAdempimento;
  completatoIl: string | null;
  note: string;
  /** Imposta da versare fissata alla creazione (cessione, risoluzione, proroga); assente = calcolata dal contratto. */
  importo?: number | null;
}
/** Chi cambia in una cessione o in un subentro. */
export type ParteVariazione = 'conduttore' | 'locatore';
/** Causa del subentro, con la tipologia del modello RLI (1 decesso, 2 trasferimento, 3-5 società, 6 altri casi). */
export type CausaSubentro = 'decesso' | 'vendita' | 'separazione' | 'trasformazione' | 'fusione' | 'scissione' | 'altro';
/** Cessione del contratto o subentro di una parte, comunicati con il modello RLI. */
export interface VariazioneParti {
  id: string;
  /** Data dell'evento (cessione, decesso, rogito…): da qui decorrono i 30 giorni. */
  data: string;
  tipo: 'cessione' | 'subentro';
  parte: ParteVariazione;
  causa: CausaSubentro | null;
  /** Id di chi esce e di chi entra (inquilini o proprietari, secondo la parte). */
  uscenti: string[];
  entranti: string[];
  /** Corrispettivo della cessione (null o 0 = senza corrispettivo). */
  corrispettivo: number | null;
}
export interface Contratto {
  id: string;
  rif: string;
  immobileId: string;
  /** Conduttori (id degli inquilini), il primo è l'intestatario principale. */
  inquilini: string[];
  tipo: string; // tipologia di contratto
  canone: number; // mensile
  deposito: number | null;
  /** Conto su cui pagare il canone (senza spazi, maiuscolo) e chi ne è intestatario. */
  iban?: string;
  ibanIntestatario?: string;
  cedolare: boolean;
  inizio: string; // ISO
  scadenza: string; // ISO
  codiceReg: string;
  stato: 'attivo' | 'cessato';
  /** Pratica di locazione collegata ('' = nessuna). */
  praticaId: string;
  note: string;
  /** Codice identificativo dell'Agenzia delle Entrate (es. TSE26T002552000BB). */
  identificativo?: string;
  /** Adeguamento ISTAT del canone: % della variazione FOI applicata (0 = non previsto). Assente = 75. */
  istatPct?: number;
  /** Ultimo anniversario per cui l'adeguamento ISTAT è stato applicato o saltato. */
  ultimoIstat?: string;
  /** Imposta di registro: tipo di locazione, canone concordato, unica soluzione. Assente = dedotto dal contratto. */
  registro?: { tipo: TipoLocazione; concordato: boolean; unica: boolean };
  /** Documenti allegati (PDF del contratto, ricevute…) salvati nella cartella dati. */
  allegati?: { nome: string; file: string }[];
  /** Acconto mensile per le spese accessorie (condominio, utenze…), conguagliato ogni 12 mesi. */
  accontoSpese?: number;
  /** Data del primo conguaglio delle spese (assente = 12 mesi dopo l'inizio); poi ogni 12 mesi. */
  conguaglioDal?: string;
  /** Gestione degli incassi del canone (assente = non seguita). */
  gestione?: GestioneContratto;
  /** Pagamenti dei canoni (e degli acconti spese) registrati. */
  incassi?: IncassoCanone[];
  /** Solleciti di pagamento inviati all'inquilino. */
  solleciti?: { data: string; mesi: string[]; note: string }[];
  /** Conguagli annuali delle spese accessorie. */
  conguagli?: ConguaglioSpese[];
  /** Deposito cauzionale: interessi corrisposti e restituzione. */
  depositoInfo?: DepositoInfo;
  /** Canoni nel tempo (ISTAT, rinegoziazioni): ogni voce vale dal mese indicato. */
  canoni?: { dal: string; canone: number }[];
  /** Rinnovi e proroghe registrati (la scadenza del contratto viene spostata). */
  rinnovi?: { data: string; dal: string; al: string; tipo: 'rinnovo' | 'proroga' }[];
  /** Cessioni del contratto e subentri di locatori o conduttori. */
  variazioni?: VariazioneParti[];
  /** Data di fine effettiva per un contratto cessato (risoluzione anticipata o scadenza). */
  cessatoIl?: string;
  /** Il contratto è stato risolto prima della scadenza (comunicata con il modello RLI). */
  risolto?: boolean;
  /** Ultime scelte per il file RLI (tipologia, stipula, fogli e copie). */
  rli?: { tipologia?: string; dataStipula?: string; fogli?: number; copie?: number };
  adempimenti: Adempimento[];
  storico: { data: string; testo: string }[];
}
export interface GestioneContratto {
  attiva: boolean;
  /** Chi incassa il canone: l'agenzia (che poi versa al proprietario) o direttamente il proprietario. */
  incassa: 'agenzia' | 'proprietario';
  /** Compenso dell'agenzia: percentuale del canone incassato o importo fisso mensile. */
  compensoTipo: 'percentuale' | 'fisso';
  compenso: number;
  /** Giorno del mese entro cui va pagato il canone. */
  giorno: number;
  /** @deprecated fino alla 2.12.1: ora è `Contratto.accontoSpese` (spostato dalla normalizzazione). */
  accontoSpese?: number;
  /** Primo mese seguito (AAAA-MM). */
  dal: string;
}
export interface IncassoCanone {
  id: string;
  /** Mese di competenza (AAAA-MM). */
  mese: string;
  data: string;
  importo: number;
  modalita: string;
  note: string;
  /** Data del versamento al proprietario (solo se incassa l'agenzia). */
  versatoIl: string | null;
}
export interface ConguaglioSpese {
  /** Anno della data del conguaglio (identifica l'annualità). */
  anno: number;
  /** Data in cui si fa il conguaglio (assente solo negli archivi della 2.12.2, per anno solare). */
  data?: string;
  /** Spese effettive a carico dell'inquilino (consuntivo): somma delle voci, se presenti. */
  consuntivo: number;
  /** Voci delle spese effettive (condominio, luce, gas, rifiuti…). */
  voci?: { voce: string; importo: number }[];
  /** Acconti versati corretti a mano (assente = calcolati: mesi di contratto × acconto). */
  acconti?: number | null;
  regolatoIl: string | null;
  note: string;
}
export interface DepositoInfo {
  /** Interessi legali corrisposti all'inquilino, per anno. */
  interessi: { anno: number; importo: number; data: string }[];
  restituzione: null | { data: string; trattenute: VoceCosto[]; importo: number };
}
/** Preavviso di disdetta e durata del rinnovo per tipo di contratto. */
export interface RegolaContratto {
  tipo: string;
  /** Mesi di preavviso prima della scadenza. */
  mesi: number;
  /** Anni del rinnovo (0 = nessun rinnovo automatico). */
  rinnovoAnni: number;
  /** Indicazioni per la prima scadenza e per le successive. */
  primaScadenza: string;
  scadenzeSuccessive: string;
}
export interface Locazioni {
  proprietari: Soggetto[];
  inquilini: Soggetto[];
  immobili: Immobile[];
  contratti: Contratto[];
}
export interface ModelloContratto {
  id: string;
  nome: string;
  titolo: string; // intestazione del documento
  intro: string; // premessa
  sezioni: { id: string; label: string; attiva: boolean; testo: string }[];
}
export interface LocazioniCfg {
  tipologieImmobile: string[];
  tipiContratto: string[];
  adempimenti: { key: string; label: string }[];
  classiEnergetiche: string[];
  /** Aliquote IMU (‰) per comune e anno; `concordato` = aliquota per le abitazioni locate a canone concordato (null = la stessa). */
  aliquoteImu: { comune: string; anno: number; aliquota: number; concordato: number | null }[];
  /** Giorni entro cui registrare un nuovo contratto. */
  giorniRegistrazione: number;
  /** Alla chiusura di un'annualità (imposta di registro, ISTAT) crea quella dell'anno successivo. */
  ricorrenti: boolean;
  notifiche: boolean;
  /** Modelli di contratto per la stampa unione. */
  modelli: ModelloContratto[];
  /** Variazioni annue dell'indice ISTAT FOI per mese (es. 2026-09 → 1,6%), inserite dall'utente. */
  indiciIstat: { mese: string; variazione: number }[];
  /** Preavvisi di disdetta e rinnovi per tipo di contratto. */
  regole: RegolaContratto[];
  /** Invio telematico del modello RLI (intermediario, ufficio, conto di addebito). */
  rli: ImpostazioniRli;
  /** Valori proposti per la gestione degli incassi di un nuovo contratto. */
  gestioneDefault: { compensoTipo: 'percentuale' | 'fisso'; compenso: number; giorno: number };
  /** Riepilogo delle urgenze (canoni non pagati, disdette, imposte) al primo avvio del giorno. */
  avvisoAvvio: boolean;
  /** Voci proposte per le spese effettive del conguaglio. */
  vociSpese: string[];
}

// ---------- Compravendite ----------

export type StatoCv = 'attiva' | 'conclusa' | 'persa' | 'ritirata';
export type StatoDoc = 'mancante' | 'richiesto' | 'ricevuto' | 'non_necessario';
export interface ParteCv extends ContattiExtra {
  id: string;
  ruolo: 'venditore' | 'acquirente';
  nome: string;
  tipo: TipoSoggetto;
  doc: string;
  tel: string;
  email: string;
  residenza: string;
  quota: number | null;
}
export interface DocumentoCv {
  id: string;
  gruppo: string;
  nome: string;
  stato: StatoDoc;
  /** Chi deve fornirlo: venditore, acquirente, agenzia, notaio, amministratore, banca, tecnico. */
  fornitore: string;
  /** Fase entro cui serve (chiave della fase; '' = nessun vincolo). */
  perFase: string;
  richiestoIl: string | null;
  ricevutoIl: string | null;
  note: string;
  allegato?: { nome: string; file: string };
}
export interface VisitaCv { id: string; data: string; cliente: string; tel: string; esito: 'interessato' | 'da_ricontattare' | 'non_interessato'; note: string }
export interface PropostaCv {
  id: string; data: string; acquirente: string; importo: number; deposito: number | null; validaFino: string; condizioni: string;
  esito: 'in_attesa' | 'accettata' | 'rifiutata' | 'controproposta' | 'scaduta'; controproposta: number | null; note: string;
}
export interface ImmobileCv {
  indirizzo: string; civico: string; comune: string; tipologia: string; piano: string; mq: number | null; vani: string; classe: string;
  categoria: string; rc: number | null; foglio: string; particella: string; sub: string;
}
export interface Compravendita {
  id: string;
  rif: string; // "CV 001"
  /** Pratica di Pagamenti collegata (provvigioni e rimborsi); '' = nessuna. */
  praticaId: string;
  agente: string;
  /**
   * Immobile dell'archivio (lo stesso delle locazioni) da cui vengono i dati di `immobile`, che ne è
   * una copia aggiornata a ogni modifica. '' = non collegato; assente = trattativa delle versioni
   * precedenti alla 2.24, da collegare all'apertura.
   */
  immobileId?: string;
  immobile: ImmobileCv;
  parti: ParteCv[];
  prezzoRichiesto: number | null;
  prezzoTrattato: number | null;
  /** Provvigioni pattuite (in euro). */
  provvigioneVenditore: number | null;
  provvigioneAcquirente: number | null;
  /** Fase attuale (chiave delle impostazioni) e date in cui ogni fase è stata raggiunta. */
  fase: string;
  date: Record<string, string>;
  stato: StatoCv;
  motivo: string; // trattativa persa o ritirata
  incarico: { scadenza: string; esclusiva: boolean };
  /** Preliminare: firma, caparra confirmatoria, acconti sul prezzo, termine del rogito e data di registrazione. */
  compromesso: { data: string; caparra: number | null; acconti: number | null; rogitoEntro: string; registratoIl: string };
  rogito: { data: string; ora: string; notaio: string };
  mutuo: { necessario: boolean; banca: string; importo: number | null; scadenzaDelibera: string };
  /** Dati per le imposte d'acquisto (assente = privato, prima casa, prezzo-valore). */
  fiscale?: { venditore: Venditore; primaCasa: boolean; prezzoValore: boolean; pertinenze: { categoria: string; rendita: number | null }[]; notaio: number | null };
  visite: VisitaCv[];
  proposte: PropostaCv[];
  documenti: DocumentoCv[];
  /** Voci di provvigione già proposte nella pratica (per non riproporle). */
  provvigioniCreate: boolean;
  note: string;
  storico: { data: string; testo: string }[];
}
export interface CompravenditeCfg {
  /** Fasi in ordine; `gruppo` è la colonna della vista Trattative (fasi consecutive con lo stesso gruppo stanno insieme). */
  fasi: { key: string; label: string; gruppo: string }[];
  /** Documenti inseriti in ogni nuova compravendita. */
  documenti: { gruppo: string; nome: string; fornitore: string; perFase: string }[];
  tipologie: string[];
  /** Giorni dopo cui un documento richiesto e non ricevuto va sollecitato. */
  giorniSollecito: number;
  /** Provvigione proposta, in % sul prezzo, per ciascuna parte. */
  provvigionePct: number;
  /** Fase in cui proporre le voci di provvigione nella pratica. */
  faseProvvigioni: string;
  notifiche: boolean;
  modelli: ModelloContratto[];
}

// ---------- Archivio ----------

export interface AppData {
  cv: Compravendita[];
  cvCfg: CompravenditeCfg;
  pratiche: Pratica[];
  progetti: Progetto[];
  config: Config;
  preferenze: Preferenze;
  attivita: Attivita[];
  scad: ScadenziarioCfg;
  progCfg: ProgettiCfg;
  loc: Locazioni;
  locCfg: LocazioniCfg;
  /** Parametri fiscali dei calcoli (aliquote, sanzioni, tassi). */
  fisco: ParametriFiscali;
  /** Contatti della rubrica con ruolo «Altro» (dalla 2.17). */
  contatti: Contatto[];
  rubricaCfg: RubricaCfg;
}

export interface LoadResult extends AppData {
  dbPath: string;
}

/** Backup automatico in una cartella scelta (impostazione del computer, fuori dall'archivio). */
export interface BackupAuto {
  attivo: boolean;
  cartella: string;
  frequenza: 'giornaliero' | 'settimanale';
  /** Copie da conservare nella cartella (le più vecchie vengono eliminate). */
  copie: number;
  /** Data e ora dell'ultimo backup riuscito (ISO). */
  ultimo: string | null;
}
