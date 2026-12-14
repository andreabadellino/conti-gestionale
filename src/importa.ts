// Importazione dei contratti di locazione dai PDF: riconoscimento del tipo di documento
// (contratto, ricevuta di registrazione, ricevuta di proroga dell'Agenzia delle Entrate)
// ed estrazione dei dati con espressioni regolari.
import type { Pertinenza, TipoSoggetto } from './types';
import { uid } from './logic';
import type { DocumentoLetto } from './pdftesto';

/** Affidabilità di un dato estratto. */
export type Affid = 'alta' | 'media' | 'bassa';
/** Documento da cui proviene il dato. */
export type Fonte = 'ricevuta' | 'proroga' | 'risoluzione' | 'contratto';
export type TipoDocumento = Fonte | 'altro';
export type Ruolo = 'loc' | 'inq';

/** Dato estratto; `alt` è il valore diverso trovato in un altro documento. */
export interface Campo {
  v: string;
  fonte: Fonte;
  affid: Affid;
  alt?: string;
}
/** Campi estratti, per chiave (es. `loc.nome`, `imm.foglio`, `con.canoneMensile`). */
export type Campi = Record<string, Campo>;

/** Altro locatore (comproprietario) o conduttore oltre al primo. */
export interface AltraParte {
  ruolo: Ruolo;
  nome: string;
  tipo: TipoSoggetto;
  cf: string;
  nascita: string;
  residenza: string;
  fonte: Fonte;
  affid: Affid;
}

export interface DocumentoRiconosciuto {
  nome: string;
  tipi: TipoDocumento[];
  ocr: boolean;
  confidenza: number | null;
  pagine: number;
}

/** Pertinenza (box, posto auto, cantina…) elencata nel contratto con i suoi dati catastali. */
export interface PertinenzaLetta {
  descrizione: string;
  categoria: string;
  rc: number | null;
  foglio: string;
  particella: string;
  sub: string;
}

export interface Estrazione {
  campi: Campi;
  altri: AltraParte[];
  /** Subalterni elencati dopo l'immobile principale. */
  pertinenze: PertinenzaLetta[];
  documenti: DocumentoRiconosciuto[];
  avvisi: string[];
  /**
   * Il contratto letto non riguarda le parti della ricevuta di registrazione (es. un file Word di un
   * altro contratto usato come modello): i dati del contratto sono stati scartati.
   */
  contrattoDiverso?: boolean;
}

/** Persona o società riconosciuta nel testo del contratto. */
interface Persona {
  nome: string;
  tipo: TipoSoggetto;
  nascita?: string;
  cf?: string;
  cfValido?: boolean;
  residenza?: string;
  pos: number;
  fine: number;
  ruolo?: Ruolo;
}

/** Soggetti della ricevuta di registrazione: A = locatori (danti causa), B = conduttori (aventi causa). */
interface SoggettiRicevuta { A: string[]; B: string[] }
interface Ricevuta { campi: Campi; soggetti: SoggettiRicevuta; tipologia: string }
interface DatiContratto { campi: Campi; persone: Persona[]; altri: Persona[]; pertinenze: PertinenzaLetta[] }

// ---------- Normalizzazione ----------

/** Uniforma apostrofi, virgolette, trattini e spazi (anche gli errori tipici dell'OCR). */
function pulisci(testo: string): string {
  return testo.replace(/[’‘`´]/g, `'`).replace(/[“”«»]/g, '"').replace(/[–—]/g, '-').replace(/([\d/.-])[@©®]+(?=\d)/g, '$1').replace(/\bF\s?uro\b/g, 'Euro').replace(/\bEur0\b/g, 'Euro').replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n');
}

/** Data gg/mm/aaaa (anche con punti o trattini). */
const RE_DATA = String.raw`(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(\d{4})`;

/** Data ISO da giorno, mese e anno; null se non plausibile. */
function isoDa(g: string, m: string, a: string): string | null {
  const gg = +g;
  const mm = +m;
  const aa = +a;
  if (gg >= 1 && gg <= 31 && mm >= 1 && mm <= 12 && aa > 1900 && aa < 2200) return `${aa}-${String(mm).padStart(2, '0')}-${String(gg).padStart(2, '0')}`;
  return null;
}

/** Prima data contenuta nel testo, in ISO. */
const dataDa = (s: string | undefined): string | null => {
  const m = s?.match(new RegExp(RE_DATA));
  if (m) return isoDa(m[1], m[2], m[3]);
  return null;
};

/** Importo scritto in qualsiasi forma ("1.200,00", "1200", "1,200.00"). */
function importoDa(s: string): number | null {
  let t = s.replace(/\s/g, '').replace(/[^\d.,]/g, '');
  if (!t) return null;
  t = /,\d{1,2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t.replace(/,/g, '');
  const n = parseFloat(t);
  if (Number.isFinite(n)) return n;
  return null;
}

/** Numero da un campo del modulo ("1.200,50" o "1200.5"); null se vuoto o non valido. */
export const numDa = (s: string): number | null => {
  const n = parseFloat(s.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  if (Number.isFinite(n)) return n;
  return null;
};

/** Importo preceduto da €/euro/eur/e. */
const RE_EURO = String.raw`(?:€|euro|eur\.?|e)\s*(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:,\d{2})?)(?![\d.,]\d)`;

const NUMERI: Record<string, number> = { uno: 1, un: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, diciotto: 18 };

/** Numero scritto in cifre o in lettere ("quattro"). */
const numeroDa = (s: string): number | null => {
  if (/^\d+$/.test(s)) return +s;
  return NUMERI[s.toLowerCase()] ?? null;
};

/** Iniziali maiuscole ("MARIO ROSSI" → "Mario Rossi"), con le sigle societarie e le particelle corrette. */
function capitalizza(s: string): string {
  return s.toLowerCase()
    .replace(/(^|[\s'(-])([a-zà-ÿ])/g, (_m, pre: string, c: string) => pre + c.toUpperCase())
    .replace(/\b(S\.?r\.?l\.?s?|S\.?p\.?a\.?|S\.?a\.?s\.?|S\.?n\.?c\.?|S\.?s\.?)\b/gi, (m) => m.replace(/[a-z]/g, (c) => c.toUpperCase()).replace(/R\.l/i, 'r.l').replace(/\bSrl\b/i, 'S.r.l.'))
    .replace(/\b(Di|De|Del|Della|Dei|Da|E)\b/g, (m) => {
      if (m === 'E') return 'e';
      return m;
    });
}

/** Via capitalizzata, senza "n." finale e con il civico barrato in maiuscolo ("12/a" → "12/A"). */
const capitalizzaVia = (s: string): string => capitalizza(s).replace(/^Str\.?\s+/, 'Strada ').replace(/^C\.?so\s+/, 'Corso ').replace(/\bN\.?$/i, '').replace(/(\d)\s?\/\s?([a-z])\b/g, (_m, n: string, l: string) => `${n}/${l.toUpperCase()}`).trim();

// ---------- Codice fiscale ----------

/** Valori dei caratteri in posizione dispari per il carattere di controllo. */
const DISPARI = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];

/** Codice fiscale formalmente valido (struttura e carattere di controllo, anche con omocodia). */
function cfValido(cf: string): boolean {
  if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(cf)) return false;
  let somma = 0;
  for (let i = 0; i < 15; i++) {
    const c = cf[i];
    const v = /\d/.test(c) ? +c : c.charCodeAt(0) - 65;
    somma += i % 2 == 0 ? DISPARI[v] : v;
  }
  return String.fromCharCode(65 + somma % 26) === cf[15];
}

/** Lettere lette dall'OCR al posto di cifre. */
const A_CIFRA: Record<string, string> = { O: '0', D: '0', Q: '0', I: '1', L: '1', Z: '2', E: '3', A: '4', S: '5', G: '6', T: '7', B: '8' };
/** Cifre lette dall'OCR al posto di lettere. */
const A_LETTERA: Record<string, string> = { 0: 'O', 1: 'I', 2: 'Z', 3: 'E', 4: 'A', 5: 'S', 6: 'G', 7: 'T', 8: 'B', 9: 'P' };
/** Posizioni del codice fiscale occupate da lettere. */
const POS_LETTERE = [0, 1, 2, 3, 4, 5, 8, 11, 15];

/** Corregge gli scambi lettera/cifra tipici dell'OCR secondo la struttura del codice fiscale. */
function correggiCf(cf: string): string {
  return [...cf].map((c, i) => {
    if (POS_LETTERE.includes(i)) return A_LETTERA[c] ?? c;
    return A_CIFRA[c] ?? c;
  }).join('');
}

/**
 * Ricostruisce un codice fiscale letto male: toglie fino a due caratteri di troppo e corregge
 * gli scambi lettera/cifra. `valido` = carattere di controllo verificato.
 */
function ricostruisciCf(s: string): { cf: string; valido: boolean } | null {
  const t = s.toUpperCase().replace(/\$/g, 'S').replace(/[^A-Z0-9]/g, '');
  if (t.length < 15 || t.length > 18) return null;
  const candidati = new Set<string>();
  if (t.length === 16) candidati.add(t);
  if (t.length === 17) {
    for (let i = 0; i < 17; i++) candidati.add(t.slice(0, i) + t.slice(i + 1));
  }
  if (t.length === 18) {
    for (let i = 0; i < 18; i++) {
      for (let j = i + 1; j < 18; j++) candidati.add(t.slice(0, i) + t.slice(i + 1, j) + t.slice(j + 1));
    }
  }
  for (const c of candidati) {
    if (cfValido(c)) return { cf: c, valido: true };
  }
  for (const c of candidati) {
    const corretto = correggiCf(c);
    if (cfValido(corretto)) return { cf: corretto, valido: true };
  }
  if (t.length === 16) return { cf: correggiCf(t), valido: false };
  return null;
}

/** Numero di caratteri diversi tra due codici della stessa lunghezza (99 se di lunghezza diversa). */
const differenze = (a: string, b: string): number => {
  if (a.length === b.length) return [...a].filter((c, i) => c !== b[i]).length;
  return 99;
};

// ---------- Riconoscimento dei documenti ----------

/** Tipo di una pagina. */
function tipoPagina(testo: string): TipoDocumento {
  const t = pulisci(testo);
  if (/RICEVUTA DI AVVENUTA REGISTRAZIONE|avvenuta registrazione contratti di locazione/i.test(t)) return 'ricevuta';
  if (/comunicazione di\s+risoluzione|risoluzione\s*\(codice/i.test(t)) return 'risoluzione';
  if (/ADEMPIMENTI SUCCESSIVI|comunicazione di\s+proroga/i.test(t)) return 'proroga';
  if (/locazione|locatore|conduttore/i.test(t)) return 'contratto';
  return 'altro';
}

/** Dati della ricevuta di avvenuta registrazione dell'Agenzia delle Entrate. */
function leggiRicevuta(testo: string, ocr: boolean): Ricevuta {
  const n = pulisci(testo);
  const campi: Campi = {};
  const affidBase: Affid = ocr ? 'media' : 'alta';
  const metti = (k: string, v: string | null | undefined, affid: Affid = affidBase) => {
    if (v) campi[k] = { v, fonte: 'ricevuta', affid };
  };
  metti('con.identificativo', n.match(/codice identificativo(?: del contratto)?(?: registrato)?\s*:?\s*([A-Z0-9]{15,19})/i)?.[1].toUpperCase());
  const reg = n.match(new RegExp(String.raw`registrato il\s+${RE_DATA}\s+al\s+n\.?\s*(\d+)\s*-?\s*serie\s+([0-9A-Z]{1,3})`, 'i'));
  if (reg) {
    metti('con.registratoIl', isoDa(reg[1], reg[2], reg[3]));
    metti('con.codiceReg', `${reg[5].toUpperCase()}/${reg[4]}/${reg[3]}`);
  }
  const durata = n.match(new RegExp(String.raw`Durata dal\s+${RE_DATA}\s+al\s+${RE_DATA}`, 'i'));
  if (durata) {
    metti('con.inizio', isoDa(durata[1], durata[2], durata[3]));
    metti('con.scadenza', isoDa(durata[4], durata[5], durata[6]));
  }
  metti('con.stipula', dataDa(n.match(new RegExp(String.raw`Data di stipula\s+${RE_DATA}`, 'i'))?.[0]));
  const canone = n.match(/Importo del canone\s+([\d.]+,\d{2})/i);
  if (canone) metti('con.canoneAnnuo', String(importoDa(canone[1])));
  const tipologia = n.match(/Tipologia:\s*([^\n]+)/i)?.[1].trim() || '';
  if (/cedolare secca/i.test(n) && /esercitata l'opzione/i.test(n)) metti('con.cedolare', 'Sì');
  const soggetti: SoggettiRicevuta = { A: [], B: [] };
  for (const m of n.matchAll(/\b\d{3}\s+([A-Z0-9]{16}|\d{11})\s+([AB])\b/g)) {
    const cf = m[1].length === 16 ? ricostruisciCf(m[1])?.cf ?? m[1] : m[1];
    soggetti[m[2] as 'A' | 'B'].push(cf);
  }
  if (soggetti.A[0]) metti('loc.cf', soggetti.A[0], cfValido(soggetti.A[0]) || /^\d{11}$/.test(soggetti.A[0]) ? 'alta' : 'media');
  if (soggetti.B[0]) metti('inq.cf', soggetti.B[0], cfValido(soggetti.B[0]) || /^\d{11}$/.test(soggetti.B[0]) ? 'alta' : 'media');
  const cat = n.match(/Categoria cat\.?\s*([A-F])\s*\/?\s*(\d{1,2})/i);
  if (cat) metti('imm.categoria', `${cat[1].toUpperCase()}/${+cat[2]}`);
  const rendita = n.match(/Rendita cat\.?\s*([\d.,]+)/i);
  if (rendita) metti('imm.rc', /,\d{2}$/.test(rendita[1]) ? String(importoDa(rendita[1])) : null);
  const ubic = n.match(/Ubicato nel comune di\s+([A-ZÀ-Ý' ]+?)\s+Prov\.?\s*([A-Z]{2})\s*\n\s*([^\n]+)/i);
  if (ubic) {
    metti('imm.comune', capitalizza(ubic[1].trim()));
    const via = ubic[3].trim().match(/^(.*?)[\s,]+(?:n\.?\s*)?(\d+[A-Z]?(?:\/\w+)?)$/i);
    metti('imm.indirizzo', capitalizzaVia(via ? via[1] : ubic[3].trim()));
    if (via) metti('imm.civico', via[2].toUpperCase());
  }
  return { campi, soggetti, tipologia };
}

/** Dati della ricevuta di comunicazione di proroga (adempimenti successivi). */
function leggiProroga(testo: string, ocr: boolean): Campi {
  const n = pulisci(testo);
  const campi: Campi = {};
  const affid: Affid = ocr ? 'media' : 'alta';
  const id = n.match(/Codice identificativo del contratto(?: registrato)?\s*:?\s*([A-Z0-9]{15,19})/i);
  if (id) campi['con.identificativo'] = { v: id[1].toUpperCase(), fonte: 'proroga', affid };
  const al = n.match(new RegExp(String.raw`proroga[^\n]*?fino alla data\s+${RE_DATA}`, 'i')) || n.match(new RegExp(String.raw`fino alla data\s+${RE_DATA}`, 'i'));
  if (al) campi['con.prorogaAl'] = { v: isoDa(al[1], al[2], al[3]) as string, fonte: 'proroga', affid };
  const il = n.match(new RegExp(String.raw`In data\s+${RE_DATA}`, 'i'));
  if (il) campi['con.prorogaIl'] = { v: isoDa(il[1], il[2], il[3]) as string, fonte: 'proroga', affid };
  return campi;
}

/** Dati della ricevuta di comunicazione di risoluzione (adempimenti successivi, codice 4). */
function leggiRisoluzione(testo: string, ocr: boolean): Campi {
  const n = pulisci(testo);
  const campi: Campi = {};
  const affid: Affid = ocr ? 'media' : 'alta';
  const id = n.match(/Codice identificativo del contratto(?: registrato)?\s*:?\s*([A-Z0-9]{15,19})/i);
  if (id) campi['con.identificativo'] = { v: id[1].toUpperCase(), fonte: 'risoluzione', affid };
  const il = n.match(new RegExp(String.raw`risoluzione[^\n]*?(?:\n[^\n]*?)?in data\s+${RE_DATA}`, 'i'));
  const data = il ? isoDa(il[1], il[2], il[3]) : null;
  if (data) campi['con.risoluzioneIl'] = { v: data, fonte: 'risoluzione', affid };
  const com = n.match(new RegExp(String.raw`In data\s+${RE_DATA}\s+il sistema`, 'i'));
  const comIl = com ? isoDa(com[1], com[2], com[3]) : null;
  if (comIl) campi['con.risoluzioneComunicataIl'] = { v: comIl, fonte: 'risoluzione', affid };
  return campi;
}

// ---------- Contratto ----------

/** Parole che precedono il nome (articoli, titoli, ruoli). */
const RE_TITOLI = /^(il|la|lo|i|le|gli|al|alla|sig|sigg|sig\.ra|sig\.a|sig\.?r[ie]|sigg\.?r[ie]|sig\.?ti|sigg\.?ti|signor|signora|sottoscritto|sottoscritta|locatore|conduttore|locatrice|conduttrice|dott|dott\.ssa|geom|rag|avv|ing|tra|e|ed|da|una|parte|sig\.)$/i;
/** Parola con l'iniziale maiuscola (parte di un nome). */
const RE_PAROLA = String.raw`[A-ZÀ-Ý][A-Za-zÀ-ÿ'.]+`;

/** Residenza "Comune (PR) via …" riscritta come "Via …, Comune (PR)". */
function residenzaDa(s: string): string {
  const t = s.replace(/\s+n\.?\s*(?=\d)/i, ' ').replace(/\s+/g, ' ').trim().replace(/[,.]$/, '');
  const m = t.match(/^([A-ZÀ-Ý][\wÀ-ÿ' ]*?)\s*(?:\(\s*([A-Z]{2})\s*\))?\s*,?\s+((?:via|viale|corso|piazza|strada|frazione|località|vicolo|largo|borgo|regione|c\.so|p\.zza|fraz\.|loc\.)(?=[\s.]).*)$/i);
  if (m) return `${capitalizzaVia(m[3])}, ${capitalizza(m[1].trim())}${m[2] ? ` (${m[2]})` : ''}`;
  return t;
}

/** Persone fisiche ("… nato a … il …") e società del contratto, con il ruolo quando riconoscibile. */
function trovaPersone(testo: string): Persona[] {
  const out: Persona[] = [];
  const reNato = new RegExp(String.raw`((?:${RE_PAROLA},?\s+){1,6})nat[oa]\s+a\s+([A-ZÀ-Ý][\wÀ-ÿ' ]{1,40}?)\s*(?:\(\s*([A-Z]{2})\s*\))?\s*,?\s*il\s+${RE_DATA}`, 'g');
  for (const m of testo.matchAll(reNato)) {
    const parole = m[1].replace(/,/g, ' ').trim().split(/\s+/);
    const minuscole = (p: string) => p !== p.toUpperCase();
    // toglie le parole prima del nome: titoli, oppure parole maiuscole seguite da parole in minuscolo
    const taglio = parole.map((p, i) => RE_TITOLI.test(p.replace(/[.,:]$/, '')) || !minuscole(p) && p.length > 2 && parole.slice(i + 1).some(minuscole)).lastIndexOf(true);
    parole.splice(0, taglio + 1);
    if (parole.length < 2) continue;
    const pos = m.index;
    const dopo = testo.slice(pos + m[0].length, pos + m[0].length + 260).replace(/\n/g, ' ');
    const mCf = dopo.match(/C\s?\.?\s?F\s?\.?\s*:?\s*((?:[A-Z0-9$]{2,16}\s?){1,6})/);
    const cf = mCf ? ricostruisciCf(mCf[1]) : null;
    const res = dopo.match(/resident[ei]\s+(?:in|a)\s+(.{3,110}?)(?=\s*,?\s*(?:in seguito|di seguito|dichiara|che accetta|il quale|la quale|concede|e\s+resident|C\.?\s*F\.?|nat[oa]\s+a\s)|\s+e\s+(?:(?:il|la|lo|al|alla|i|le|ai|alle)\s+)?(?:sig|soc|dott|geom|avv|ing)|\s*\(assistit|;|$)/i);
    const nascita = isoDa(m[4], m[5], m[6]);
    out.push({
      nome: capitalizza(parole.join(' ')),
      tipo: 'Persona fisica',
      nascita: `${capitalizza(m[2].trim())}${m[3] ? ` (${m[3]})` : ''}${nascita ? `, ${nascita.split('-').reverse().join('/')}` : ''}`,
      cf: cf?.cf,
      cfValido: cf?.valido,
      residenza: res ? residenzaDa(res[1]) : undefined,
      pos,
      fine: pos + m[0].length,
    });
  }
  for (const m of testo.matchAll(/(?:societ[àa]|soc\.)\s+(.{2,60}?\b(?:s\.?\s?r\.?\s?l\.?s?|s\.?p\.?a\.?|s\.?a\.?s\.?|s\.?n\.?c\.?|s\.?s\.?))(?:[\s,]).{0,160}?(?:P\.?\s*IVA|partita iva|C\.?\s*F\.?)\s*:?\s*(\d{11})/gis)) {
    const sede = testo.slice(m.index, m.index + m[0].length).match(/con sede (?:legale )?in\s+(.{3,80}?)(?=,?\s*(?:P\.?\s*IVA|partita|C\.?\s*F\.?|iscritta|in persona))/i);
    const nome = m[1].trim().replace(/\s+/g, ' ');
    out.push({
      nome: nome === nome.toUpperCase() || nome === nome.toLowerCase() ? capitalizza(nome) : nome,
      tipo: 'Società',
      cf: m[2],
      cfValido: true,
      residenza: sede?.[1].trim(),
      pos: m.index,
      fine: m.index + m[0].length,
    });
  }
  out.sort((a, b) => a.pos - b.pos);
  out.forEach((p, i) => {
    const succ = out[i + 1]?.pos ?? p.fine + 600;
    const dopo = testo.slice(p.fine, Math.min(succ, p.fine + 600));
    const prima = testo.slice(Math.max(0, p.pos - 60), p.pos + 40);
    const den = dopo.match(/denominat[oaie]\s+(?:"|parte\s+)?(locat|condutt)/i) || dopo.match(/^[^.]{0,200}?\b(?:di seguito|in seguito)[^.]{0,30}?(locat|condutt)/i);
    if (den) p.ruolo = /locat/i.test(den[1]) ? 'loc' : 'inq';
    else if (/\b(?:il|la|i|le)\s+locat/i.test(prima)) p.ruolo = 'loc';
    else if (/\b(?:il|la|i|le)\s+condutt|conced\w*\s+in\s+locazione\s+(?:al|alla|ai|alle)/i.test(prima)) p.ruolo = 'inq';
  });
  // "I locatori Tizio e Caio ... concedono in locazione a Sempronio": chi è nominato prima della
  // concessione è locatore, chi dopo è conduttore
  const concede = testo.search(/conced\w*\s+in\s+locazione|\bconcedono\b|\bconcede\b|d[àa]nno\s+in\s+locazione|\bd[àa]\s+in\s+locazione|\blocano\b|\bloca\s+a[li]?\b/i);
  if (concede > 0 && out.some((p) => p.pos < concede) && out.some((p) => p.pos > concede && p.pos - concede < 1500)) {
    out.forEach((p) => {
      if (!p.ruolo) {
        if (p.pos < concede) p.ruolo = 'loc';
        else if (p.pos - concede < 1500) p.ruolo = 'inq';
      }
    });
  }
  // "Tizio e Caio, di seguito locatori": il ruolo vale anche per chi è elencato prima
  for (let i = out.length - 2; i >= 0; i--) {
    const p = out[i];
    const succ = out[i + 1];
    const tra = testo.slice(p.fine, succ.pos);
    if (!p.ruolo && succ.ruolo && tra.length < 260 && !/denominat|di seguito|in seguito|concede|locazione/i.test(tra) && /(?:^|[\s,;])e\s|,\s*$|;\s*$/i.test(tra.slice(-40))) p.ruolo = succ.ruolo;
  }
  return out;
}

/** Descrizione di una pertinenza dalla categoria catastale. */
export function descrizioneCategoria(cat: string): string {
  if (cat === 'C/6') return 'Autorimessa';
  if (cat === 'C/7') return 'Posto auto';
  if (cat === 'C/2') return 'Cantina';
  return 'Pertinenza';
}

/** Dati del contratto (testo digitale o letto con OCR, con la confidenza media). */
function leggiContratto(testo: string, ocr: boolean, confidenza?: number | null): DatiContratto {
  const r = pulisci(testo);
  const campi: Campi = {};
  const affidBase: Affid = ocr ? (confidenza ?? 0) >= 85 ? 'media' : 'bassa' : 'alta';
  const metti = (k: string, v: string | null | undefined, affid: Affid = affidBase) => {
    if (v && !campi[k]) campi[k] = { v, fonte: 'contratto', affid };
  };
  const persone = trovaPersone(r);
  let loc = persone.find((p) => p.ruolo === 'loc');
  let inq = persone.find((p) => p.ruolo === 'inq' && p !== loc);
  // senza ruolo: i primi due, saltando i doppioni dello stesso codice fiscale
  const restanti = persone.filter((p) => p !== loc && p !== inq && !persone.some((q) => q !== p && q.cf && q.cf === p.cf && q.pos < p.pos));
  loc ||= restanti.shift();
  inq ||= restanti.find((p) => p !== loc && p.cf !== loc?.cf);
  const mettiParte = (p: Persona | undefined, k: Ruolo) => {
    if (p) {
      metti(`${k}.nome`, p.nome);
      metti(`${k}.tipo`, p.tipo);
      if (p.cf) metti(`${k}.cf`, p.cf, p.cfValido ? affidBase : 'bassa');
      metti(`${k}.nascita`, p.nascita);
      metti(`${k}.residenza`, p.residenza);
    }
  };
  mettiParte(loc, 'loc');
  mettiParte(inq, 'inq');
  const principali = [loc, inq].filter((p): p is Persona => !!p);
  const stessa = (a: Persona, b: Persona) => {
    if (a.cf && b.cf) return differenze(a.cf, b.cf) <= 3;
    return a.nome.toLowerCase() === b.nome.toLowerCase();
  };
  const altri: Persona[] = [];
  persone.filter((p) => p.ruolo && !principali.includes(p)).forEach((p) => {
    if (![...principali, ...altri].some((q) => stessa(p, q))) altri.push(p);
  });
  // immobile
  const ubic = r.replace(/\n/g, ' ').match(/(?:sit[ao]|post[ao]|ubicat[ao]|ubicazione)\s+(?:nel comune di|in comune di|a|in)\s+([A-ZÀ-Ý][\wÀ-ÿ' ]{1,30}?)\s*(?:\(\s*[A-Z]{2}\s*\))?\s*,?\s*(?:(?:fr\.|fraz\.|frazione|loc\.|località)\s+[A-ZÀ-Ý][\wÀ-ÿ']+\s*,?\s*)?((?:via|viale|corso|c\.so|piazza|p\.zza|strada|str\.|frazione|fraz\.|località|loc\.|vicolo|largo|borgo|regione|reg\.)\s+[^,\n(]{2,60}?)\s*,?\s*(?:n\.?|n°|civico)?\s*(\d{1,4}\s?[A-Z]?(?:\/\s?\w+)?)\b/i);
  if (ubic) {
    metti('imm.comune', capitalizza(ubic[1].trim()));
    metti('imm.indirizzo', capitalizzaVia(ubic[2]));
    metti('imm.civico', ubic[3].replace(/\s/g, '').toUpperCase());
  }
  const catasto = r.match(/(?:F(?:G|oglio)\.?\s*(?:n\.?\s*)?\d+)[\s\S]{0,160}/i)?.[0] || '';
  metti('imm.foglio', catasto.match(/F(?:G|oglio)\.?\s*(?:n\.?\s*)?(\d+)/i)?.[1]);
  metti('imm.particella', catasto.match(/(?:part(?:icella)?|mapp(?:ale)?|map)\.?\s*(?:n\.?\s*)?(\d+)/i)?.[1]);
  metti('imm.sub', catasto.match(/sub(?:alterno)?\.?\s*(?:n\.?\s*)?(\d+)/i)?.[1]);
  const cat = (catasto || r).match(/cat(?:egoria)?\.?\s*([A-F])\s*\/\s*(\d{1,2})/i);
  if (cat) metti('imm.categoria', `${cat[1].toUpperCase()}/${+cat[2]}`);
  const rendita = (catasto || r).match(/(?:R\.?\s*C\.?|rendita(?: catastale)?)\s*(?:di\s*)?(?:€|euro|E)?\s*([\d.]+,\d{2})/i);
  if (rendita) metti('imm.rc', String(importoDa(rendita[1])));
  // subalterni elencati riga per riga: il primo abitativo è l'immobile, gli altri le pertinenze
  const pertinenze: PertinenzaLetta[] = [];
  const subalterni: (PertinenzaLetta & { riga: string })[] = [];
  for (const riga of r.split('\n')) {
    const m = riga.match(/^(.*?)F(?:g|oglio)\.?\s*(?:n\.?\s*)?(\d+)\s*[,;]?\s*(?:part(?:icella)?|mapp(?:ale)?|map)\.?\s*(?:n\.?\s*)?(\d+)\s*[,;]?\s*sub(?:alterno)?\.?\s*(?:n\.?\s*)?(\d+)(.*)$/i);
    if (!m) continue;
    const resto = m[5];
    const c = resto.match(/cat(?:egoria)?\.?\s*([A-F])\s*\/\s*(\d{1,2})/i);
    const rc = resto.match(/(?:R\.?\s*C\.?|rendita(?: catastale)?)\s*(?:di\s*)?(?:€|euro|E)?\s*([\d.]+,\d{2})/i);
    const desc = m[1].replace(/[^A-Za-zÀ-ÿ ]/g, ' ').replace(/\b(dati catastali|censit[oa]|al|nel|catasto|fabbricati|identificat[oa])\b/gi, ' ').replace(/\s+/g, ' ').trim();
    if (subalterni.some((x) => x.sub === m[4] && x.particella === m[3])) continue;
    subalterni.push({ riga, descrizione: desc.length > 2 && desc.length < 40 ? desc.charAt(0).toUpperCase() + desc.slice(1).toLowerCase() : '', categoria: c ? `${c[1].toUpperCase()}/${+c[2]}` : '', rc: rc ? importoDa(rc[1]) : null, foglio: m[2], particella: m[3], sub: m[4] });
  }
  if (subalterni.length > 1) {
    const princ = subalterni.find((x) => /^A\//.test(x.categoria)) || subalterni[0];
    subalterni.filter((x) => x !== princ).forEach(({ riga: _r, ...x }) => pertinenze.push({ ...x, descrizione: x.descrizione || descrizioneCategoria(x.categoria) }));
    if (princ !== subalterni[0]) {
      campi['imm.foglio'] = { v: princ.foglio, fonte: 'contratto', affid: affidBase };
      campi['imm.particella'] = { v: princ.particella, fonte: 'contratto', affid: affidBase };
      campi['imm.sub'] = { v: princ.sub, fonte: 'contratto', affid: affidBase };
    }
  }
  const piano = r.match(/(?<!(?:cantina|box|autorimessa|garage|soffitta|ripostiglio|posto auto)[^.,\n]{0,12})\bal piano\s+(terra|rialzato|seminterrato|interrato|ammezzato|primo|secondo|terzo|quarto|quinto|sesto|settimo|ottavo|nono|decimo|ultimo|\d{1,2}°?)/i);
  if (piano) metti('imm.piano', `Piano ${piano[1].toLowerCase()}`);
  const vani = r.match(/\bvani\s+(?:n\.?\s*)?(\d+(?:[.,]5)?)\b/i) || r.match(/\b(\d+(?:[.,]5)?)\s+vani\b/i);
  if (vani) metti('imm.vani', `${vani[1].replace('.', ',')} vani`);
  // durata e tipologia
  const periodo = r.match(new RegExp(String.raw`dal\s+${RE_DATA}\s+(?:al|e scadenza il|fino al)\s+${RE_DATA}`, 'i'));
  if (periodo) {
    metti('con.inizio', isoDa(periodo[1], periodo[2], periodo[3]));
    metti('con.scadenza', isoDa(periodo[4], periodo[5], periodo[6]));
  }
  const decorrenza = r.match(new RegExp(String.raw`(?:inizio|decorrenza|decorrere)\s+(?:dal|il|da)\s+${RE_DATA}`, 'i'));
  if (decorrenza) metti('con.inizio', isoDa(decorrenza[1], decorrenza[2], decorrenza[3]));
  const mAnni = r.match(/durata di\s+(?:anni\s+(\w+)|(\w+)\s+anni)/i);
  const anni = mAnni ? numeroDa(mAnni[1] || mAnni[2]) : null;
  const mRinnovo = r.match(/prorogat[oa]\s+di diritto\s+(?:per\s+)?(?:di\s+)?(?:anni\s+(\w+)|(\w+)\s+anni)/i);
  const rinnovo = mRinnovo ? numeroDa(mRinnovo[1] || mRinnovo[2]) : null;
  const mMesi = r.match(/durata di\s+(?:mesi\s+(\w+)|(\w+)\s+mesi)/i);
  const concordato = /agevolat|canone concordato|contratto concordato|art(?:icolo|\.)?\s*2,?\s*comma\s*3/i.test(r);
  const transitorio = /transitori/i.test(r);
  const commerciale = /uso diverso dall'abitativo|uso commerciale|attivit[àa] commerciale|uso ufficio|uso negozio/i.test(r);
  let tipo = '';
  if (transitorio) tipo = `Transitorio${mMesi ? ` ${numeroDa(mMesi[1] || mMesi[2]) ?? ''} mesi` : ''}`.trim();
  else if (commerciale) tipo = `Commerciale ${anni ?? 6}+${rinnovo ?? 6}`;
  else if (anni) tipo = `Residenziale ${anni}+${rinnovo ?? (concordato ? 2 : anni)}`;
  else if (concordato) tipo = 'Residenziale 3+2';
  metti('con.tipo', tipo + (concordato && !transitorio && !commerciale ? ' (concordato)' : ''));
  // importi
  const annuo = r.match(new RegExp(String.raw`canone annu[oa][\s\S]{0,260}?${RE_EURO}`, 'i')) || r.match(new RegExp(String.raw`canone[\s\S]{0,200}?${RE_EURO}\s*(?:\([^)]*\)\s*)?annu`, 'i'));
  if (annuo) metti('con.canoneAnnuo', String(importoDa(annuo[1])));
  const rata = r.match(new RegExp(String.raw`rat[ae]\s+(?:mensil[ie]\s+)?(?:\w+\s+){0,3}?(?:anticipat[ea]\s+)?(?:di\s+)?${RE_EURO}`, 'i'));
  if (rata) metti('con.canoneMensile', String(importoDa(rata[1])));
  const iban = r.match(/\bIBAN\b\s*:?\s*(IT\s?\d{2}\s?[A-Z](?:\s?[0-9A-Z]){22})(?![0-9A-Z])/i);
  if (iban) metti('con.iban', iban[1].replace(/\s/g, '').toUpperCase());
  const deposito = r.match(new RegExp(String.raw`deposito cauzionale[\s\S]{0,320}?${RE_EURO}`, 'i'));
  if (deposito) metti('con.deposito', String(importoDa(deposito[1])));
  if (/cedolare secca/i.test(r) && /(opzione|opta|optare|esercitare|regime)[\s\S]{0,200}cedolare secca|cedolare secca[\s\S]{0,120}(opzione|opta)/i.test(r)) metti('con.cedolare', 'Sì');
  const firma = r.match(new RegExp(String.raw`(?:sottoscritto|letto[^\n]{0,40}?)[^\n]{0,30}?\b(?:in\s+)?([A-ZÀ-Ý][a-zà-ÿ]+)?\s*,?\s*l[iìí]\s*'?,?\s*${RE_DATA}`, 'i'));
  if (firma) metti('con.stipula', isoDa(firma[2], firma[3], firma[4]));
  return { campi, persone, altri, pertinenze };
}

const PESO: Record<Affid, number> = { alta: 3, media: 2, bassa: 1 };

/**
 * Estrae i dati da tutti i documenti letti: le pagine di ricevute e proroghe sono lette a parte,
 * le altre formano il testo del contratto. A parità di campo vince il dato più affidabile
 * (l'altro resta come `alt`).
 */
export function estrai(docs: DocumentoLetto[]): Estrazione {
  const avvisi: string[] = [];
  const ricevute: Ricevuta[] = [];
  const proroghe: Campi[] = [];
  const risoluzioni: Campi[] = [];
  let testoContratto = '';
  let contrattoOcr = false;
  const confidenze: number[] = [];
  const documenti = docs.map((doc): DocumentoRiconosciuto => {
    const tipi = new Set<TipoDocumento>();
    let parte = '';
    const chiudiContratto = () => {
      if (parte.trim()) {
        testoContratto += `\n${parte}`;
        tipi.add('contratto');
      }
      parte = '';
    };
    doc.pagine.forEach((pg) => {
      const tipo = tipoPagina(pg.testo);
      if (tipo === 'ricevuta') {
        chiudiContratto();
        ricevute.push(leggiRicevuta(pg.testo, pg.ocr));
        tipi.add('ricevuta');
      } else if (tipo === 'risoluzione') {
        chiudiContratto();
        risoluzioni.push(leggiRisoluzione(pg.testo, pg.ocr));
        tipi.add('risoluzione');
      } else if (tipo === 'proroga') {
        chiudiContratto();
        proroghe.push(leggiProroga(pg.testo, pg.ocr));
        tipi.add('proroga');
      } else {
        parte += `\n${pg.testo}`;
        if (pg.ocr) {
          contrattoOcr = true;
          if (pg.confidenza != null) confidenze.push(pg.confidenza);
        }
      }
    });
    chiudiContratto();
    return { nome: doc.nome, tipi: tipi.size ? [...tipi] : ['altro'], ocr: doc.ocr, confidenza: doc.confidenza, pagine: doc.pagine.length };
  });
  const confidenza = confidenze.length ? confidenze.reduce((acc, item) => acc + item, 0) / confidenze.length : null;
  let contratto = testoContratto.trim() ? leggiContratto(testoContratto, contrattoOcr, confidenza) : null;
  let contrattoDiverso = false;
  const ric0 = ricevute[0];
  // il contratto non nomina nessuna delle parti della ricevuta: è un altro contratto (es. modello non aggiornato)
  if (contratto && ric0 && ric0.soggetti.B.length) {
    const cfTesto = contratto.persone.map((p) => p.cf).filter((cf): cf is string => !!cf);
    const conduttoriRic = ric0.soggetti.B.filter((cf) => cf.length === 16);
    if (cfTesto.length && conduttoriRic.length && !conduttoriRic.some((cf) => cfTesto.some((x) => differenze(x, cf) <= 3))) {
      contrattoDiverso = true;
      avvisi.push(`Il contratto letto non nomina il conduttore della ricevuta di registrazione (C.F. ${conduttoriRic.join(', ')}): sembra il contratto di altre persone. Si usano solo i dati della ricevuta.`);
      contratto = null;
    }
  }
  const campi: Campi = {};
  const altri: AltraParte[] = [];
  const unisci = (nuovi: Campi) => {
    Object.keys(nuovi).forEach((k) => {
      const n = nuovi[k];
      const prec = campi[k];
      if (!prec) campi[k] = n;
      else if (prec.v !== n.v) {
        if (PESO[n.affid] > PESO[prec.affid]) campi[k] = { ...n, alt: prec.v };
        else campi[k] = { ...prec, alt: prec.alt ?? n.v };
      }
    });
  };
  ricevute.forEach((r) => unisci(r.campi));
  proroghe.forEach((p) => unisci(p));
  risoluzioni.forEach((p) => unisci(p));
  const ric = ricevute[0];
  if (contratto) {
    // locatore e conduttore invertiti rispetto alla ricevuta: si scambiano
    if (ric && contratto.campi['loc.cf'] && contratto.campi['inq.cf']) {
      const cfLoc = contratto.campi['loc.cf'].v;
      const cfInq = contratto.campi['inq.cf'].v;
      const a = ric.soggetti.A[0];
      const b = ric.soggetti.B[0];
      if (a && b && differenze(cfLoc, b) + differenze(cfInq, a) < differenze(cfLoc, a) + differenze(cfInq, b)) {
        ['nome', 'tipo', 'cf', 'nascita', 'residenza'].forEach((k) => {
          const l = contratto.campi[`loc.${k}`];
          const i = contratto.campi[`inq.${k}`];
          if (i) contratto.campi[`loc.${k}`] = i;
          else delete contratto.campi[`loc.${k}`];
          if (l) contratto.campi[`inq.${k}`] = l;
          else delete contratto.campi[`inq.${k}`];
        });
      }
    }
    // il primo locatore e il primo conduttore sono quelli indicati per primi nella ricevuta
    if (ric) {
      (['loc', 'inq'] as const).forEach((k) => {
        const primo = ric.soggetti[k === 'loc' ? 'A' : 'B'][0];
        const cfPrinc = contratto?.campi[`${k}.cf`]?.v;
        if (!contratto || !primo || (cfPrinc && differenze(cfPrinc, primo) <= 3)) return;
        const i = contratto.altri.findIndex((p) => p.ruolo === k && p.cf && differenze(p.cf, primo) <= 3);
        if (i < 0) return;
        const nuovo = contratto.altri[i];
        const vecchio: Persona = {
          nome: contratto.campi[`${k}.nome`]?.v || '',
          tipo: contratto.campi[`${k}.tipo`]?.v === 'Società' ? 'Società' : 'Persona fisica',
          cf: cfPrinc,
          nascita: contratto.campi[`${k}.nascita`]?.v,
          residenza: contratto.campi[`${k}.residenza`]?.v,
          pos: nuovo.pos,
          fine: nuovo.fine,
          ruolo: k,
        };
        const affid = contratto.campi[`${k}.nome`]?.affid ?? 'media';
        ['nome', 'tipo', 'cf', 'nascita', 'residenza'].forEach((f) => {
          const v = (nuovo as unknown as Record<string, string | undefined>)[f];
          if (v) contratto!.campi[`${k}.${f}`] = { v, fonte: 'contratto', affid };
          else delete contratto!.campi[`${k}.${f}`];
        });
        contratto.altri.splice(i, 1, ...(vecchio.nome ? [vecchio] : []));
      });
    }
    // il codice fiscale della ricevuta prevale su quello (simile) letto nel contratto
    ['loc.cf', 'inq.cf'].forEach((k) => {
      if (campi[k] && contratto.campi[k] && differenze(campi[k].v, contratto.campi[k].v) <= 3) delete contratto.campi[k];
    });
    unisci(contratto.campi);
    contratto.altri.forEach((p) => altri.push({
      ruolo: p.ruolo as Ruolo,
      nome: p.nome,
      tipo: p.tipo,
      cf: p.cf || '',
      nascita: p.nascita || '',
      residenza: p.residenza || '',
      fonte: 'contratto',
      affid: contrattoOcr ? (confidenza ?? 0) >= 85 ? 'media' : 'bassa' : 'alta',
    }));
    if (!contratto.persone.length) avvisi.push('Nel contratto non sono stati riconosciuti locatore e conduttore: completarli a mano.');
  }
  // altri soggetti della ricevuta (comproprietari, più conduttori)
  if (ric) {
    (['A', 'B'] as const).forEach((lato) => {
      const ruolo: Ruolo = lato === 'A' ? 'loc' : 'inq';
      const cfPrincipale = campi[`${ruolo}.cf`]?.v;
      ric.soggetti[lato].forEach((cf) => {
        if (cfPrincipale && differenze(cfPrincipale, cf) <= 3) return;
        const altra = altri.find((p) => p.cf && differenze(p.cf, cf) <= 3) || altri.find((p) => p.ruolo === ruolo && !p.cf);
        const affid: Affid = cfValido(cf) || /^\d{11}$/.test(cf) ? 'alta' : 'media';
        if (altra) {
          altra.cf = cf;
          altra.ruolo = ruolo;
          if (altra.affid !== 'alta') altra.affid = affid;
        } else {
          altri.push({ ruolo, nome: '', tipo: /^\d{11}$/.test(cf) ? 'Società' : 'Persona fisica', cf, nascita: '', residenza: '', fonte: 'ricevuta', affid });
        }
      });
    });
  }
  const annuo = campi['con.canoneAnnuo'] ? +campi['con.canoneAnnuo'].v : null;
  const mensile = campi['con.canoneMensile'] ? +campi['con.canoneMensile'].v : null;
  if (!mensile && annuo) campi['con.canoneMensile'] = { v: String(Math.round(annuo / 12 * 100) / 100), fonte: campi['con.canoneAnnuo'].fonte, affid: 'media' };
  if (mensile && annuo && Math.abs(mensile * 12 - annuo) > 1) avvisi.push(`Il canone mensile (${mensile}) per 12 non corrisponde al canone annuo (${annuo}): verificare.`);
  if (!ricevute.length && !contratto && !contrattoDiverso) avvisi.push('Non è stato riconosciuto né un contratto né una ricevuta di registrazione.');
  if (contrattoOcr && confidenza != null && confidenza < 80) avvisi.push('La scansione del contratto è poco leggibile: controllare con attenzione i dati proposti.');
  return { campi, altri, pertinenze: contratto?.pertinenze ?? [], documenti, avvisi, contrattoDiverso: contrattoDiverso || undefined };
}

/** Numero e anno di registrazione dal codice identificativo (es. TSE26T002552000BB → 002552, 2026). */
export function datiIdentificativo(id: string): { numero: string; anno: string } | null {
  const m = id.match(/^T[A-Z0-9]{2}(\d{2})T(\d{6})/);
  if (m) return { numero: m[2], anno: `20${m[1]}` };
  return null;
}

/** Pertinenze dell'immobile dai subalterni letti (foglio e particella vuoti se uguali a quelli dell'immobile). */
export function pertinenzeDa(lette: PertinenzaLetta[], foglio: string, particella: string): Pertinenza[] {
  return lette.map((p) => ({
    id: uid(),
    descrizione: p.descrizione,
    categoria: p.categoria,
    rc: p.rc,
    foglio: p.foglio === foglio ? '' : p.foglio,
    particella: p.particella === particella ? '' : p.particella,
    sub: p.sub,
  }));
}

/** Lettere del cognome o del nome per il codice fiscale (consonanti, poi vocali, poi X). */
function codiceNome(parole: string[], nome: boolean): string {
  const t = parole.join('').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
  const cons = t.replace(/[AEIOU]/g, '');
  const voc = t.replace(/[^AEIOU]/g, '');
  if (nome && cons.length >= 4) return cons[0] + cons[2] + cons[3];
  return (cons + voc + 'XXX').slice(0, 3);
}

/**
 * Il nome è compatibile con le prime sei lettere del codice fiscale (cognome e nome, in qualsiasi
 * ordine e divisione). Vero se il codice non è di una persona fisica o il nome manca.
 */
export function cfCoerente(nome: string, cf: string): boolean {
  const c = cf.toUpperCase().replace(/\s/g, '');
  if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}/.test(c) || !nome.trim()) return true;
  const parole = nome.trim().split(/\s+/).filter((p) => !/^(sig\.?|sigg\.?|sig\.?r[ae]|dott\.?)$/i.test(p));
  for (const ordine of [parole, [...parole].reverse()]) {
    for (let i = 1; i < ordine.length; i++) {
      if (codiceNome(ordine.slice(0, i), false) === c.slice(0, 3) && codiceNome(ordine.slice(i), true) === c.slice(3, 6)) return true;
    }
  }
  return false;
}
