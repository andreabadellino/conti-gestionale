// Modello RLI telematico (fornitura XML «RLI12»), secondo le specifiche tecniche dell'Agenzia delle Entrate
// (Allegato B, versione 12/11/2026, schema fornituraRLI12_v1.xsd).
// Il file prodotto va controllato con il modulo di controllo RLI di Desktop Telematico, poi autenticato e inviato.
//
// Gestiti: prima registrazione (L1, L2, S1, S2), annualità successive, proroga, cessione, risoluzione, subentro.
// Non gestiti (vanno compilati nel software dell'Agenzia): canoni diversi per annualità e sublocazioni
// (casi particolari), garanzie di terzi, cedolare secca solo per alcuni locatori, contratti soggetti a IVA,
// affitti di fondi rustici e terreni, conguagli e rinegoziazioni del canone.
import type { Contratto, Immobile, Locazioni, Pertinenza, Soggetto } from '../types';
import type { ParametriFiscali } from '../calcoli/parametri';
import { tassoLegale } from '../calcoli';
import { cfValido, cognomeNome, comunePerNome, datiDaCf, maiuscolo } from './cf';
import { UFFICI, UFFICI_CHIUSI } from './dati';

export const NS_LOC = 'urn:www.agenziaentrate.gov.it:specificheTecniche:sco:loc:v1';
export const NS_SC = 'urn:www.agenziaentrate.gov.it:specificheTecniche:sco:common:v2';
export const NS_REG = 'urn:www.agenziaentrate.gov.it:specificheTecniche:sco:reg:v1';

export type TipoRli = 'registrazione' | 'annualita' | 'proroga' | 'cessione' | 'risoluzione' | 'subentro';
export type TipologiaRli = 'L1' | 'L2' | 'S1' | 'S2';
export const TIPOLOGIE_RLI: { key: TipologiaRli; label: string }[] = [
  { key: 'L1', label: 'L1 · Abitativo' },
  { key: 'L2', label: 'L2 · Abitativo agevolato (concordato in comune ad alta tensione abitativa)' },
  { key: 'S1', label: 'S1 · Uso diverso dall\'abitativo' },
  { key: 'S2', label: 'S2 · Strumentale con locatore soggetto IVA' },
];
export const TIPI_RLI: { key: TipoRli; label: string; codice: string }[] = [
  { key: 'registrazione', label: 'Prima registrazione', codice: '' },
  { key: 'annualita', label: 'Annualità successiva', codice: '1' },
  { key: 'proroga', label: 'Proroga', codice: '2' },
  { key: 'cessione', label: 'Cessione', codice: '3' },
  { key: 'risoluzione', label: 'Risoluzione', codice: '4' },
  { key: 'subentro', label: 'Subentro', codice: '6' },
];
const CODICE_SUBENTRO: Record<string, string> = { decesso: '1', vendita: '2', trasformazione: '3', fusione: '4', scissione: '5', separazione: '6', altro: '6' };

/** Impostazioni dell'invio telematico (Impostazioni › Locazioni). */
export interface ImpostazioniRli {
  /** Codice fiscale di chi invia (intermediario abilitato a Entratel o il contribuente stesso). */
  cfFornitore: string;
  /** 10 = intermediario, 1 = invio in proprio. */
  tipoFornitore: '10' | '1';
  /** Ufficio territoriale per le prime registrazioni (es. TSE = Alba). */
  ufficio: string;
  /** Conto di addebito di imposte e sanzioni e codice fiscale del titolare. */
  iban: string;
  cfTitolareIban: string;
  /** Email e telefono di riserva per il richiedente, se nella sua scheda mancano. */
  email: string;
  telefono: string;
  /** Numero di iscrizione al REA dell'agenzia, per presentare come mediatore. */
  rea: string;
  /** Esemplari firmati proposti per le nuove registrazioni. */
  copie: number;
}
export const RLI_DEFAULT: ImpostazioniRli = { cfFornitore: '', tipoFornitore: '10', ufficio: '', iban: '', cfTitolareIban: '', email: '', telefono: '', rea: '', copie: 2 };
export function normalizzaRli(x: unknown): ImpostazioniRli {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim() : '');
  return {
    cfFornitore: s('cfFornitore').toUpperCase(), tipoFornitore: o.tipoFornitore === '1' ? '1' : '10', ufficio: s('ufficio').toUpperCase(),
    iban: s('iban').toUpperCase().replace(/\s/g, ''), cfTitolareIban: s('cfTitolareIban').toUpperCase(), email: s('email'), telefono: s('telefono'), rea: s('rea'),
    copie: Math.max(1, Math.min(99, Math.round(Number(o.copie) || RLI_DEFAULT.copie))),
  };
}
const dataIt = (d: string) => d.split('-').reverse().join('/');
const capitalizza = (t: string) => t.toLowerCase().replace(/(^|[\s'.-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
/** Uffici territoriali dell'Agenzia; `chiuso` è l'ultimo giorno di attività di quelli soppressi. */
export const ufficiTerritoriali = () => UFFICI.map(([codice, citta, prov]) => ({ codice, citta, prov, chiuso: UFFICI_CHIUSI[codice] as string | undefined }));
/** L'ufficio accetta registrazioni alla data indicata (aaaa-mm-gg)? */
export const ufficioAttivo = (codice: string, data: string) => UFFICI.some(u => u[0] === codice) && !(UFFICI_CHIUSI[codice] && UFFICI_CHIUSI[codice] < data);

/** Nome proposto per il file (modificabile nella finestra): adempimento, primo conduttore e indirizzo, senza caratteri vietati da Windows. */
export function nomeFileRli(tipo: TipoRli, c: Contratto, imm: Immobile | null | undefined, loc: Locazioni): string {
  const inq = loc.inquilini.find(t => t.id === c.inquilini[0])?.nome.trim();
  const via = imm ? `${imm.indirizzo} ${imm.civico}`.trim() : '';
  const parti = [`RLI ${TIPI_RLI.find(t => t.key === tipo)!.label.toLowerCase()}`, inq, via].filter(Boolean);
  return pulisciNomeFile(parti.join(' - '));
}
/** Toglie i caratteri non ammessi nei nomi di file e aggiunge .xml. */
export function pulisciNomeFile(nome: string): string {
  const base = nome.replace(/\.xml$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  return `${(base || 'RLI').slice(0, 120)}.xml`;
}

/** Scelte fatte nella finestra del file RLI. */
export interface OpzioniRli {
  tipo: TipoRli;
  tipologia: TipologiaRli;
  /** Data che si scriverà nel file come data di invio (oggi, al massimo 10 giorni dopo). */
  dataInvio: string;
  /** Prima registrazione. */
  dataStipula?: string;
  fogli?: number;
  copie?: number;
  /** Prima registrazione e proroga: imposta per l'intera durata. */
  interaDurata?: boolean;
  /** Id del soggetto richiedente (locatore o conduttore), oppure 'agenzia' (mediatore, solo prima registrazione). */
  richiedente: string;
  /** Annualità successiva: anno. */
  annualita?: number;
  /** Proroga: nuova scadenza; risoluzione: data della risoluzione. */
  data?: string;
  /** Cessione e subentro: variazione registrata nel contratto. */
  variazioneId?: string;
  corrispettivo?: number | null;
  /** Contratto in PDF/A o TIFF (prima registrazione). */
  allegato?: { nome: string; dati: Uint8Array } | null;
  iban: string;
  cfTitolareIban: string;
}

export interface ImportiRli {
  registro: number; bollo: number;
  sanzioneRegistro: number; sanzioneBollo: number;
  interessiRegistro: number; interessiBollo: number;
  totale: number;
  /** Giorni di ritardo oltre il termine (0 = nei termini). */
  ritardo: number;
}
export interface EsitoRli { xml: string | null; errori: string[]; avvisi: string[]; importi: ImportiRli; nomeFile: string }

// ---------- Utilità ----------

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Data ISO → ggmmaaaa. */
const dt = (iso: string) => `${iso.slice(8, 10)}${iso.slice(5, 7)}${iso.slice(0, 4)}`;
/** Importo con due decimali e virgola. */
const vp = (n: number) => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
const pc = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
const n3 = (n: number) => String(n).padStart(3, '0');
const GIORNO = 86400000;
const dataUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const giorni = (a: string, b: string) => Math.round((dataUtc(b) - dataUtc(a)) / GIORNO);
const piuGiorni = (iso: string, n: number) => new Date(dataUtc(iso) + n * GIORNO).toISOString().slice(0, 10);
/** Testo ammesso nei campi alfanumerici: maiuscolo, senza caratteri non previsti, primo carattere lettera o cifra. */
function an(s: string, max: number) {
  const t = maiuscolo(s).replace(/[^0-9A-Z&'\-.,\s/°^()ÀÈÉÌÒÙÜ"\\|+]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[^0-9A-Z\-"]+/, '');
  return t.slice(0, max).trim();
}
/** Elemento XML (vuoto = omesso). */
function el(nome: string, valore: string | number | null | undefined | false): string {
  if (valore === null || valore === undefined || valore === false || valore === '')
    return '';
  return `<${nome}>${esc(String(valore))}</${nome}>`;
}
const gruppo = (nome: string, ...figli: string[]) => { const f = figli.join(''); return f ? `<${nome}>${f}</${nome}>` : ''; };

/** Categoria catastale nel formato del modello: «A/2» → «A2». */
export const categoriaRli = (c: string) => c.toUpperCase().replace(/[^A-F0-9]/g, '').replace(/^([A-F])0+(\d)/, '$1$2');

const TOPONIMI = ['VIA', 'VIALE', 'CORSO', 'PIAZZA', 'PIAZZALE', 'PIAZZETTA', 'LARGO', 'VICOLO', 'STRADA', 'STRADALE', 'BORGO', 'BORGATA', 'FRAZIONE', 'LOCALITA', "LOCALITA'", 'REGIONE', 'CONTRADA', 'VIA PROVINCIALE', 'STRADA PROVINCIALE', 'STRADA STATALE', 'LUNGOTEVERE', 'LUNGOMARE', 'SALITA', 'RIONE', 'CASCINA', 'CASCINE', 'TRAVERSA', 'VIOTTOLO', 'GALLERIA', 'PASSAGGIO', 'BASTIONI', 'CIRCONVALLAZIONE', 'QUARTIERE', 'BOULEVARD'];
/** Toponimo («VIA») e nome della strada da un indirizzo come «Via Vittorio Emanuele II». */
export function dividiIndirizzo(indirizzo: string): { tipo: string; nome: string } {
  const t = maiuscolo(indirizzo).replace(/^(V\.LE|V\.)\s*/, m => (m.startsWith('V.LE') ? 'VIALE ' : 'VIA ')).replace(/^C\.SO\s*/, 'CORSO ').replace(/^P\.ZZA\s*/, 'PIAZZA ').replace(/^LOC\.\s*/, 'LOCALITA ').replace(/^FRAZ\.\s*/, 'FRAZIONE ');
  const tipo = [...TOPONIMI].sort((a, b) => b.length - a.length).find(x => t === x || t.startsWith(x + ' '));
  return tipo ? { tipo: tipo.replace("'", ''), nome: t.slice(tipo.length).trim() } : { tipo: 'VIA', nome: t };
}

/** Parti del contratto alla data dell'adempimento, con le quote dei locatori. */
interface Parte { s: Soggetto; quota: number }

/** Dati anagrafici di una persona per il modello, oppure gli errori che lo impediscono. */
function anagrafica(s: Soggetto, ruolo: string, errori: string[]): string {
  const nome = s.nome || 'senza nome';
  const cf = s.doc.toUpperCase().replace(/\s/g, '');
  if (!cf) { errori.push(`${ruolo} ${nome}: manca il codice fiscale.`); return ''; }
  if (!cfValido(cf)) { errori.push(`${ruolo} ${nome}: il codice fiscale ${cf} non è corretto.`); return ''; }
  if (cf.length === 11 || s.tipo === 'Società')
    return `<loc:SoggettiDiversiDaPF>${el('loc:Denominazione', an(s.nome, 150))}</loc:SoggettiDiversiDaPF>`;
  const cn = cognomeNome(s);
  const d = datiDaCf(cf);
  if (!cn) { errori.push(`${ruolo} ${nome}: indicare cognome e nome separati nella scheda (Rubrica), non si ricavano con certezza dal codice fiscale.`); return ''; }
  if (!d?.comune) { errori.push(`${ruolo} ${nome}: il comune di nascita del codice fiscale (${cf.slice(11, 15)}) non è nell'elenco.`); return ''; }
  const prov = d.comune.prov;
  return `<loc:PersoneFisiche>${el('sc:Cognome', an(cn.cognome, 80))}${el('sc:Nome', an(cn.nome, 80))}${el('sc:Sesso', d.sesso)}${el('sc:DataNascita', dt(d.nascita))}`
    + `${el('sc:ComuneNascita', an(d.comune.nome, 40))}${PROV_NASCITA.has(prov) ? el('sc:ProvinciaNascita', prov) : ''}</loc:PersoneFisiche>`;
}
const PROV_NASCITA = new Set('AG AL AN AO AP AQ AR AT AV BA BG BI BL BN BO BR BS BT BZ CA CB CE CH CI CL CN CO CR CS CT CZ EN FC FE FG FI FM FR GE GO GR IM IS KR LC LE LI LO LT LU MB MC ME MI MN MO MS MT NA NO NU OG OR OT PA PC PD PE PG PI PN PO PR PT PU PV PZ RA RC RE RG RI RM RN RO SA SI SO SP SR SS SU SV TA TE TN TO TP TR TS TV UD VA VB VC VE VI VR VS VT VV FU PL ZA EE'.split(' '));

function soggetto(tag: 'Locatore' | 'Conduttore', n: number, s: Soggetto, errori: string[], extra: { cedente?: '1' | '2' } = {}) {
  const ana = anagrafica(s, tag === 'Locatore' ? 'Locatore' : 'Conduttore', errori);
  return `<loc:${tag}>${el('loc:NumeroProgressivo', n3(n))}${el('loc:CodiceFiscale', s.doc.toUpperCase().replace(/\s/g, ''))}${ana}`
    + `${el('loc:Cedente', extra.cedente)}${tag === 'Conduttore' ? el('loc:TipologiaConduttore', '3') : ''}</loc:${tag}>`;
}

/** Quadro Soggetti: 4 locatori e 4 conduttori per modulo. */
function quadroSoggetti(locatori: { s: Soggetto; cedente?: '1' | '2' }[], conduttori: { s: Soggetto; cedente?: '1' | '2' }[], errori: string[]) {
  const moduli = Math.max(1, Math.ceil(locatori.length / 4), Math.ceil(conduttori.length / 4));
  let out = '';
  for (let m = 0; m < moduli; m++) {
    const l = locatori.slice(m * 4, m * 4 + 4).map((x, i) => soggetto('Locatore', m * 4 + i + 1, x.s, errori, { cedente: x.cedente })).join('');
    const c = conduttori.slice(m * 4, m * 4 + 4).map((x, i) => soggetto('Conduttore', m * 4 + i + 1, x.s, errori, { cedente: x.cedente })).join('');
    out += `<loc:${m ? 'Modulo' : 'PrimoModulo'}>${l}${c}</loc:${m ? 'Modulo' : 'PrimoModulo'}>`;
  }
  return { xml: `<loc:Soggetti>${out}</loc:Soggetti>`, moduli };
}

interface RigaImmobile { numero: number; tipologia: '1' | '2'; categoria: string; rc: number | null; foglio: string; particella: string; sub: string; descr: string }
function righeImmobili(imm: Immobile): RigaImmobile[] {
  const princ: RigaImmobile = { numero: 1, tipologia: '1', categoria: categoriaRli(imm.categoria), rc: imm.rc, foglio: imm.foglio, particella: imm.particella, sub: imm.sub, descr: 'Immobile' };
  return [princ, ...imm.pertinenze.map((p: Pertinenza, i) => ({
    numero: i + 2, tipologia: '2' as const, categoria: categoriaRli(p.categoria), rc: p.rc, foglio: p.foglio, particella: p.particella, sub: p.sub, descr: p.descrizione || `Pertinenza ${i + 1}`,
  }))];
}

/** Quadro Immobili: 4 righi per modulo. */
function quadroImmobili(imm: Immobile, righe: RigaImmobile[], tipologia: TipologiaRli, errori: string[]) {
  const com = comunePerNome(imm.comune);
  if (!imm.comune.trim()) errori.push('Immobile: manca il comune.');
  else if (!com.comune) errori.push(com.candidati.length > 1
    ? `Immobile: ci sono più comuni chiamati «${imm.comune}»; scrivere la provincia tra parentesi, ad esempio «${imm.comune} (${com.candidati[0].prov})».`
    : `Immobile: il comune «${imm.comune}» non è nell'elenco dei comuni italiani.`);
  const ind = dividiIndirizzo(imm.indirizzo);
  if (!ind.nome) errori.push('Immobile: manca l\'indirizzo.');
  for (const r of righe) {
    const chi = r.tipologia === '1' ? 'Immobile' : r.descr;
    if (!r.categoria || !/^(A([1-9]|10|11)|B[1-8]|C[1-7]|D([1-9]|10)|E[1-9]|F[1-7])$/.test(r.categoria)) errori.push(`${chi}: manca la categoria catastale o non è valida (${r.categoria || 'vuota'}).`);
    if (!r.foglio.trim() || !r.particella.trim()) errori.push(`${chi}: mancano foglio e particella catastali.`);
    if (!r.categoria.startsWith('F') && !(r.rc && r.rc > 0)) errori.push(`${chi}: manca la rendita catastale.`);
  }
  const p = righe[0];
  if ((tipologia === 'L1' || tipologia === 'L2') && !(/^A([1-9]|11)$/.test(p.categoria) || p.categoria === 'B1'))
    errori.push(`Con la tipologia ${tipologia} l'immobile principale deve essere di categoria A (non A/10) o B/1.`);
  const moduli = Math.ceil(righe.length / 4);
  let out = '';
  for (let m = 0; m < moduli; m++) {
    const rr = righe.slice(m * 4, m * 4 + 4).map(r => {
      const part = r.particella.trim().toUpperCase().split('/');
      return `<loc:Immobile>${el('loc:NumeroProgressivoImmobile', n3(r.numero))}${el('loc:TipologiaImmobile', r.tipologia)}`
        + `${el('loc:CodiceComuneCatastale', com.comune?.codice)}${el('loc:TipoCatasto', 'U')}${el('loc:PorzioneImmobile', 'I')}`
        + `<loc:DatiCatastali>${el('reg:Foglio', an(r.foglio, 4))}${el('reg:Particella', an(part[0], 5))}${el('reg:Particella_Denominatore', part[1] ? an(part[1], 5) : '')}${el('reg:Subalterno', an(r.sub, 4))}</loc:DatiCatastali>`
        + `${el('loc:Comune', an(com.comune?.nome || imm.comune, 40))}${el('loc:Provincia', com.comune?.prov)}${el('loc:CategoriaCatastale', r.categoria)}`
        + `${r.categoria.startsWith('F') ? '' : el('loc:RenditaCatastale', r.rc ? vp(r.rc) : '')}${el('loc:TipologiaIndirizzo', an(ind.tipo, 80))}${el('loc:Indirizzo', an(ind.nome, 35))}${el('loc:NumCivico', an(imm.civico, 10))}</loc:Immobile>`;
    }).join('');
    out += `<loc:${m ? 'Modulo' : 'PrimoModulo'}>${rr}</loc:${m ? 'Modulo' : 'PrimoModulo'}>`;
  }
  return { xml: `<loc:Immobili>${out}</loc:Immobili>`, moduli };
}

/** Quadro Relazioni (regime della cedolare per immobile e locatore): 10 righi per modulo. */
function quadroRelazioni(righe: RigaImmobile[], locatori: Parte[], cedolare: boolean) {
  const rilevanti = righe.filter(r => r.tipologia === '2' || (/^A([1-9]|11)$|^B1$|^C1$/.test(r.categoria) && (r.rc ?? 0) > 0));
  const rel = rilevanti.flatMap(r => locatori.map((l, i) => `<loc:LocazioneUsoAbitativo>${el('loc:ImmobileNumero', n3(r.numero))}${el('loc:LocatoreNumero', n3(i + 1))}`
    + `${el('loc:PercentualePossesso', pc(l.quota))}${el('loc:Cedolare', cedolare && r.categoria !== 'B1' ? 'S' : 'N')}</loc:LocazioneUsoAbitativo>`));
  const dich = cedolare ? locatori.map(l => `<loc:Dichiarazioni>${el('loc:CodiceFiscale', l.s.doc.toUpperCase())}${el('loc:Firma', '1')}</loc:Dichiarazioni>`) : [];
  const moduli = Math.max(1, Math.ceil(rel.length / 10), Math.ceil(dich.length / 4));
  let out = '';
  for (let m = 0; m < moduli; m++)
    out += `<loc:${m ? 'Modulo' : 'PrimoModulo'}>${rel.slice(m * 10, m * 10 + 10).join('')}${dich.slice(m * 4, m * 4 + 4).join('')}</loc:${m ? 'Modulo' : 'PrimoModulo'}>`;
  return { xml: `<loc:Relazioni>${out}</loc:Relazioni>`, moduli };
}

// ---------- Calcoli secondo le specifiche ----------

const ALIQUOTA: Record<TipologiaRli, number> = { L1: 0.02, L2: 0.014, S1: 0.02, S2: 0.01 };
const MINIMO = 67;
const mesiDurata = (dal: string, al: string) => Math.round((giorni(dal, al) + 1) / 30.4375);

/** Imposta di registro sul canone (prima registrazione e proroga), arrotondata all'euro, con il minimo di 67 euro. */
export function impostaCanone(p: { tipologia: TipologiaRli; canoneAnnuo: number; dal: string; al: string; interaDurata: boolean; dataRegistrazione: string; P?: ParametriFiscali }) {
  const mesi = mesiDurata(p.dal, p.al);
  const aliq = ALIQUOTA[p.tipologia];
  let imposta: number;
  if (!p.interaDurata || mesi <= 12)
    imposta = aliq * p.canoneAnnuo;
  else {
    const lordo = aliq * p.canoneAnnuo / 12 * mesi;
    const anni = Math.floor((giorni(p.dal, p.al) + 1) / 365);
    imposta = lordo - lordo * tassoLegale(p.dataRegistrazione, p.P) / 200 * anni;
  }
  return Math.max(MINIMO, Math.round(imposta));
}

/** Percentuale di sanzione ridotta per il ritardo (specifiche RLI12, regime dal 1/9/2024). */
function sanzionePct(ritardo: number, prima: boolean) {
  if (prima)
    return ritardo <= 30 ? 4.5 : ritardo <= 90 ? 12 : ritardo <= 365 ? 15 : 17.14;
  return ritardo <= 15 ? 0.083 * ritardo : ritardo <= 30 ? 1.25 : ritardo <= 90 ? 1.39 : ritardo <= 365 ? 3.12 : 3.57;
}
function minimoSanzionePrima(ritardo: number, scadenza: string) {
  if (scadenza < '2025-06-13') return 0;
  return ritardo <= 30 ? 15 : ritardo <= 90 ? 25 : ritardo <= 365 ? 31.25 : 35.71;
}
const sanzioneBolloPct = (r: number) => (r <= 30 ? 8 : r <= 90 ? 8.88 : r <= 365 ? 10 : 11.43);
/** Interessi al tasso legale giorno per giorno dal giorno dopo la scadenza alla data di invio. */
function interessi(importo: number, scadenza: string, invio: string, P?: ParametriFiscali) {
  let tot = 0;
  for (let d = piuGiorni(scadenza, 1); d <= invio; d = piuGiorni(d, 1))
    tot += importo * tassoLegale(d, P) / 100 / 365;
  return Math.round(tot * 100) / 100;
}

/** Tipologia proposta per il contratto: L2 per i concordati, S1 per gli usi diversi dall'abitativo. */
export function tipologiaProposta(c: Contratto, registro: NonNullable<Contratto['registro']>): TipologiaRli {
  if (registro.tipo === 'strumentale_iva') return 'S2';
  if (registro.tipo !== 'abitativo') return 'S1';
  return registro.concordato ? 'L2' : 'L1';
}

/** Codice identificativo telematico (17 caratteri) o estremi di registrazione del contratto. */
export function estremiRegistrazione(c: Contratto, ufficio: string): string | null {
  const id = (c.identificativo || '').toUpperCase().replace(/\s/g, '');
  if (id.length === 17)
    return `<loc:IDTelematico>${esc(id)}</loc:IDTelematico>`;
  const m = (c.codiceReg || '').toUpperCase().match(/^\s*([1-4][A-Z]?)\s*\/\s*0*(\d{1,6})\s*\/\s*(\d{4})\s*$/);
  if (m && ufficio)
    return `<loc:Registrazione>${el('loc:UfficioDiRegistrazione', ufficio)}${el('loc:Anno', m[3])}${el('loc:Serie', m[1])}${el('loc:NumeroRegistrazione', m[2])}</loc:Registrazione>`;
  return null;
}

// ---------- Generazione ----------

export function generaRli(p: {
  loc: Locazioni; c: Contratto; imm: Immobile | null | undefined; cfg: ImpostazioniRli; o: OpzioniRli; oggi: string; P?: ParametriFiscali;
}): EsitoRli {
  const { loc, c, imm, cfg, o, oggi, P } = p;
  const errori: string[] = [], avvisi: string[] = [];
  const importi: ImportiRli = { registro: 0, bollo: 0, sanzioneRegistro: 0, sanzioneBollo: 0, interessiRegistro: 0, interessiBollo: 0, totale: 0, ritardo: 0 };
  const prima = o.tipo === 'registrazione';
  const codiceAd = TIPI_RLI.find(t => t.key === o.tipo)?.codice || '';
  const idContratto = (an(c.rif || 'CONTRATTO', 20).replace(/[^0-9A-Z]+/g, '_').replace(/^_+|_+$/g, '') || 'CONTRATTO').slice(0, 20);
  const nomeFile = nomeFileRli(o.tipo, c, imm, loc);
  const esito = (xml: string | null): EsitoRli => ({ xml: errori.length ? null : xml, errori, avvisi, importi, nomeFile });

  // impostazioni dell'invio
  const cfForn = cfg.cfFornitore.toUpperCase();
  if (!cfForn) errori.push('Impostazioni › Locazioni › Invio RLI: indicare il codice fiscale di chi invia (intermediario Entratel).');
  else if (!cfValido(cfForn)) errori.push(`Il codice fiscale di chi invia (${cfForn}) non è corretto.`);
  if (prima && !UFFICI.some(u => u[0] === cfg.ufficio)) errori.push('Impostazioni › Locazioni › Invio RLI: scegliere l\'ufficio territoriale dell\'Agenzia per le registrazioni.');
  else if (prima && !ufficioAttivo(cfg.ufficio, o.dataInvio)) {
    const u = UFFICI.find(x => x[0] === cfg.ufficio)!;
    const vicini = UFFICI.filter(x => x[2] === u[2] && ufficioAttivo(x[0], o.dataInvio)).map(x => capitalizza(x[1]));
    errori.push(`L'ufficio di ${capitalizza(u[1])} (${u[0]}) è stato soppresso il ${dataIt(UFFICI_CHIUSI[u[0]])} e l'Agenzia scarta il file: in Impostazioni › Locazioni › Invio RLI scegli un ufficio attivo${vicini.length ? ` (in provincia: ${vicini.join(', ')})` : ''}.`);
  }
  if (o.dataInvio < oggi || giorni(oggi, o.dataInvio) > 10) errori.push('La data di invio deve essere oggi o al massimo 10 giorni dopo.');
  else avvisi.push(`Controlla e invia il file in Desktop Telematico entro il ${dataIt(o.dataInvio)}: dal giorno dopo il controllo dell'Agenzia lo scarta e va generato di nuovo.`);
  if (!imm) { errori.push('Il contratto non ha un immobile collegato.'); return esito(null); }

  // parti
  const locatori: Parte[] = imm.proprietari.flatMap(q => { const s = loc.proprietari.find(x => x.id === q.id); return s ? [{ s, quota: q.quota }] : []; });
  const conduttori: Soggetto[] = c.inquilini.map(id => loc.inquilini.find(t => t.id === id)).filter((t): t is Soggetto => !!t);
  if (!locatori.length) errori.push('Il contratto non ha locatori (proprietari dell\'immobile).');
  if (!conduttori.length) errori.push('Il contratto non ha conduttori (inquilini).');
  const somma = locatori.reduce((a, l) => a + l.quota, 0);
  if (locatori.length && (somma > 100.001 || somma < 99.9)) errori.push(`Le quote dei proprietari sommano ${pc(somma)}%: devono fare 100%.`);
  const cfs = [...locatori.map(l => l.s.doc), ...conduttori.map(s => s.doc)].map(x => x.toUpperCase()).filter(Boolean);
  if (new Set(cfs).size !== cfs.length) errori.push('Lo stesso codice fiscale compare in più parti del contratto.');

  const tip = o.tipologia;
  const abit = tip === 'L1' || tip === 'L2';
  const cedolare = !!c.cedolare && (abit || false);
  if (c.cedolare && !abit) avvisi.push('La cedolare secca non si applica alla tipologia scelta: il file la ignora.');
  if (c.cedolare && locatori.some(l => l.s.doc.replace(/\s/g, '').length === 11 || l.s.tipo === 'Società'))
    errori.push('La cedolare secca è ammessa solo per locatori persone fisiche.');

  // richiedente
  let richiedenteXml = '';
  let cfRichiedente = '';
  const tutte = [...locatori.map(l => l.s), ...conduttori];
  const variazione = (c.variazioni || []).find(v => v.id === o.variazioneId);
  const entranti = variazione ? variazione.entranti.map(id => (variazione.parte === 'locatore' ? loc.proprietari : loc.inquilini).find(x => x.id === id)).filter((x): x is Soggetto => !!x) : [];
  const uscenti = variazione ? variazione.uscenti.map(id => (variazione.parte === 'locatore' ? loc.proprietari : loc.inquilini).find(x => x.id === id)).filter((x): x is Soggetto => !!x) : [];
  if (o.richiedente === 'agenzia') {
    if (!prima) errori.push('L\'agenzia come mediatore può presentare solo la prima registrazione.');
    if (!cfg.rea) errori.push('Per presentare come mediatore indicare il numero REA dell\'agenzia nelle impostazioni.');
    cfRichiedente = cfForn;
    const email = cfg.email;
    if (!email) errori.push('Indicare l\'email dell\'agenzia nelle impostazioni dell\'invio RLI.');
    richiedenteXml = `<loc:Richiedente>${el('loc:CodiceFiscale', cfForn)}<loc:SoggettiDiversiDaPF>${el('loc:Denominazione', 'AGENZIA')}</loc:SoggettiDiversiDaPF>`
      + `${el('loc:Firma', '1')}${el('loc:TipologiaRichiedente', '2')}${el('loc:NumIscrREA', an(cfg.rea, 10))}${el('loc:Telefono', cfg.telefono.replace(/\D/g, ''))}${el('loc:Email', email)}</loc:Richiedente>`;
    if (cfForn.length === 11) avvisi.push('Come mediatore società servono anche i dati del rappresentante legale: completarli nel software dell\'Agenzia.');
  } else {
    const r = [...tutte, ...entranti, ...uscenti].find(s => s.id === o.richiedente);
    if (!r) errori.push('Scegliere chi presenta la richiesta.');
    else {
      cfRichiedente = r.doc.toUpperCase().replace(/\s/g, '');
      if (!cfValido(cfRichiedente)) errori.push(`Richiedente ${r.nome}: codice fiscale mancante o non corretto.`);
      const email = (r.email || '').trim() || cfg.email;
      if (!r.email?.trim()) {
        if (cfg.email) avvisi.push(`Il richiedente ${r.nome} non ha un'email: si usa quella dell'agenzia.`);
        else errori.push(`Il richiedente ${r.nome} non ha un'email e nelle impostazioni non c'è quella dell'agenzia.`);
      }
      const persona = cfRichiedente.length === 16 && r.tipo !== 'Società';
      const cn = persona ? cognomeNome(r) : null;
      if (persona && !cn) errori.push(`Richiedente ${r.nome}: indicare cognome e nome separati nella scheda.`);
      if (!persona) avvisi.push('Il richiedente è una società: completare i dati del rappresentante legale nel software dell\'Agenzia.');
      const tel = (r.tel || cfg.telefono).replace(/\D/g, '');
      richiedenteXml = `<loc:Richiedente>${el('loc:CodiceFiscale', cfRichiedente)}`
        + (persona ? `<loc:PersoneFisiche>${el('loc:Cognome', an(cn?.cognome || '', 80))}${el('loc:Nome', an(cn?.nome || '', 80))}</loc:PersoneFisiche>` : `<loc:SoggettiDiversiDaPF>${el('loc:Denominazione', an(r.nome, 150))}</loc:SoggettiDiversiDaPF>`)
        + `${el('loc:Firma', '1')}${el('loc:TipologiaRichiedente', '1')}${el('loc:Telefono', tel)}${el('loc:Email', email)}</loc:Richiedente>`;
    }
  }

  // durata e canone (prima registrazione, annualità, proroga)
  const proroga = o.tipo === 'proroga' ? [...(c.rinnovi || [])].sort((a, b) => a.al.localeCompare(b.al)) : [];
  // per la proroga: periodo che si proroga = dalla data di inizio alla fine della durata in corso
  const prorogaFatta = o.tipo === 'proroga' && o.data ? proroga.find(r => r.al === o.data) : undefined;
  const fineInCorso = prorogaFatta ? piuGiorni(prorogaFatta.dal, -1) : c.scadenza;
  const canoneAnnuo = Math.round(c.canone * 12 * 100) / 100;
  const durataBreve = c.inizio && c.scadenza && mesiDurata(c.inizio, c.scadenza) < 12;
  const importoCanone = durataBreve ? Math.round(c.canone * mesiDurata(c.inizio, c.scadenza) * 100) / 100 : canoneAnnuo;
  if (['registrazione', 'annualita', 'proroga'].includes(o.tipo)) {
    if (!c.inizio || !c.scadenza) errori.push('Indicare data di inizio e di scadenza del contratto.');
    if (!(c.canone > 0)) errori.push('Indicare il canone.');
    if (durataBreve) avvisi.push('Contratto di durata inferiore a un anno: come canone si indica quello dell\'intera durata.');
  }

  // estremi del contratto registrato
  let estremi = '';
  if (!prima) {
    const e = estremiRegistrazione(c, cfg.ufficio);
    if (!e) errori.push('Per gli adempimenti successivi serve il codice identificativo del contratto (17 caratteri, dalla ricevuta di registrazione) oppure il codice di registrazione «serie/numero/anno» con l\'ufficio nelle impostazioni.');
    else estremi = e;
    if (e && !(c.identificativo || '').trim()) avvisi.push(`Estremi di registrazione presi dal codice ${c.codiceReg} con l'ufficio ${cfg.ufficio}: verificare che sia l'ufficio che ha registrato il contratto.`);
  }

  // termini e calcolo delle imposte
  let riferimento = '';
  if (prima) {
    if (!o.dataStipula) errori.push('Indicare la data di stipula.');
    else if (o.dataStipula > o.dataInvio) errori.push('La data di stipula non può essere successiva alla data di invio.');
    if (!(o.fogli && o.fogli > 0)) errori.push('Indicare il numero di fogli del contratto.');
    if (!(o.copie && o.copie > 0)) errori.push('Indicare il numero di copie firmate.');
    riferimento = o.dataStipula && c.inizio && o.dataStipula > c.inizio ? c.inizio : o.dataStipula || '';
    if (!errori.length) {
      importi.registro = cedolare ? 0 : impostaCanone({ tipologia: tip, canoneAnnuo: importoCanone, dal: c.inizio, al: c.scadenza, interaDurata: !!o.interaDurata, dataRegistrazione: o.dataInvio, P });
      importi.bollo = cedolare ? 0 : 16 * (o.fogli || 0) * (o.copie || 0);
    }
  } else if (o.tipo === 'annualita') {
    if (!o.annualita) errori.push('Indicare l\'annualità.');
    if (c.cedolare) errori.push('Con la cedolare secca non si versano le annualità successive.');
    if (c.registro?.unica) errori.push('L\'imposta è stata pagata per l\'intera durata: non ci sono annualità da versare.');
    riferimento = o.annualita && c.inizio ? `${o.annualita}${c.inizio.slice(4)}` : '';
    importi.registro = Math.round(ALIQUOTA[tip] * canoneAnnuo);
  } else if (o.tipo === 'proroga') {
    if (!o.data) errori.push('Indicare la nuova scadenza.');
    else if (o.data <= fineInCorso) errori.push('La nuova scadenza deve essere successiva alla fine della durata in corso.');
    riferimento = fineInCorso;
    if (o.data && !cedolare)
      importi.registro = impostaCanone({ tipologia: tip, canoneAnnuo, dal: piuGiorni(fineInCorso, 1), al: o.data, interaDurata: !!o.interaDurata, dataRegistrazione: o.dataInvio, P });
  } else if (o.tipo === 'cessione' || o.tipo === 'subentro') {
    if (!variazione || variazione.tipo !== o.tipo) errori.push(`Scegliere la ${o.tipo} registrata nel contratto (pulsante «Cessione o subentro»).`);
    else {
      riferimento = variazione.data;
      if (!uscenti.length || !entranti.length) errori.push(`Nella ${o.tipo} mancano chi esce o chi entra.`);
      if (o.tipo === 'cessione') {
        const corr = variazione.corrispettivo || 0;
        importi.registro = Math.max(MINIMO, Math.round(corr * (tip === 'S2' ? 0.01 : 0.02)));
      }
    }
  } else if (o.tipo === 'risoluzione') {
    if (!o.data) errori.push('Indicare la data della risoluzione.');
    riferimento = o.data || '';
    const corr = o.corrispettivo || 0;
    importi.registro = cedolare ? 0 : Math.max(MINIMO, Math.round(corr * 0.03));
  }

  // ritardo, sanzioni e interessi
  if (riferimento && !errori.length && o.tipo !== 'subentro') {
    const scadenza = piuGiorni(riferimento, 30);
    const breve = prima && c.inizio && c.scadenza && giorni(c.inizio, c.scadenza) <= 30;
    const ritardo = giorni(scadenza, o.dataInvio);
    if (ritardo > 0 && !breve) {
      importi.ritardo = ritardo;
      if (scadenza < '2024-09-01')
        errori.push(`Adempimento in ritardo di ${ritardo} giorni con termine anteriore all'1/9/2024: calcolare sanzioni e interessi nel software dell'Agenzia.`);
      else if (cedolare && prima)
        errori.push(`Registrazione in ritardo di ${ritardo} giorni con cedolare secca: calcolare le sanzioni nel software dell'Agenzia.`);
      else {
        const base = importi.registro;
        importi.sanzioneRegistro = Math.round(Math.max(base * sanzionePct(ritardo, prima) / 100, prima ? minimoSanzionePrima(ritardo, scadenza) : 0) * 100) / 100;
        importi.interessiRegistro = interessi(base, scadenza, o.dataInvio, P);
        if (prima && importi.bollo) {
          importi.sanzioneBollo = Math.round(importi.bollo * sanzioneBolloPct(ritardo) / 100 * 100) / 100;
          importi.interessiBollo = interessi(importi.bollo, scadenza, o.dataInvio, P);
        }
        avvisi.push(`In ritardo di ${ritardo} giorni sul termine del ${scadenza.split('-').reverse().join('/')}: sanzioni e interessi calcolati con il ravvedimento, da confermare nel controllo dell'Agenzia.`);
      }
    }
  }
  importi.totale = Math.round((importi.registro + importi.bollo + importi.sanzioneRegistro + importi.sanzioneBollo + importi.interessiRegistro + importi.interessiBollo) * 100) / 100;

  // conto di addebito
  const iban = o.iban.toUpperCase().replace(/\s/g, '');
  const cfIban = o.cfTitolareIban.toUpperCase().replace(/\s/g, '');
  if (importi.totale > 0) {
    if (!/^IT\d{2}[A-Z]\d{10}[0-9A-Z]{12}$/.test(iban)) errori.push('Indicare l\'IBAN italiano (27 caratteri) del conto su cui addebitare le imposte.');
    if (!cfValido(cfIban)) errori.push('Indicare il codice fiscale del titolare del conto di addebito.');
  }

  // allegato
  let allegatoXml = '';
  let nonAllegato = false;
  if (prima) {
    const righe = righeImmobili(imm);
    const facoltativo = abit && locatori.length <= 3 && conduttori.length <= 3
      && [...locatori.map(l => l.s), ...conduttori].every(s => s.doc.replace(/\s/g, '').length === 16 && s.tipo !== 'Società')
      && righe.length <= 4 && righe.every(r => (r.rc ?? 0) > 0);
    if (o.allegato) {
      const pdf = /\.pdf$/i.test(o.allegato.nome), tif = /\.tiff?$/i.test(o.allegato.nome);
      if (!pdf && !tif) errori.push('Il contratto da allegare deve essere in PDF/A o TIFF.');
      if (o.allegato.dati.length > 7 * 1024 * 1024) errori.push('Il file del contratto supera 7 MB.');
      allegatoXml = `<loc:Allegati>${el('reg:FileType', pdf ? 'application/pdf' : 'image/tiff')}${el('reg:FileName', o.allegato.nome.replace(/[^\w.\- ]/g, '_'))}`
        + `${el('reg:FileDescription', 'CONTRATTO DI LOCAZIONE')}${el('reg:ImageData', base64(o.allegato.dati))}</loc:Allegati>`;
      if (pdf) avvisi.push('Il PDF allegato deve essere PDF/A (PDF/A-1a o 1b): se il controllo lo rifiuta, convertirlo con il servizio dell\'Agenzia.');
    } else if (facoltativo) nonAllegato = true;
    else errori.push('Per questo contratto va allegato il testo (PDF/A o TIFF): è facoltativo solo per abitativi con al massimo 3 locatori e 3 conduttori persone fisiche e immobile con pertinenze tutte con rendita.');
  }

  // quadri (anche con errori, per elencare subito tutto quello che manca)
  const righe = righeImmobili(imm);
  let soggetti = '', immobili = '', relazioni = '', moduli = 1;
  const regime = cedolare ? '1' : '3';
  const conCedolareSucc = !prima && abit && ['annualita', 'proroga', 'risoluzione', 'subentro'].includes(o.tipo);
  if (prima) {
    const s = quadroSoggetti(locatori.map(l => ({ s: l.s })), conduttori.map(s => ({ s })), errori);
    const i = quadroImmobili(imm, righe, tip, errori);
    soggetti = s.xml; immobili = i.xml; moduli = Math.max(s.moduli, i.moduli);
    if (abit) { const r = quadroRelazioni(righe, locatori, cedolare); relazioni = r.xml; moduli = Math.max(moduli, r.moduli); }
  } else if (o.tipo === 'cessione' || o.tipo === 'subentro') {
    const usc = uscenti.map(s => ({ s, cedente: '1' as const })), ent = entranti.map(s => ({ s, cedente: '2' as const }));
    const s = variazione?.parte === 'locatore' ? quadroSoggetti([...usc, ...ent], [], errori) : quadroSoggetti([], [...usc, ...ent], errori);
    soggetti = s.xml; moduli = s.moduli;
    if (o.tipo === 'subentro' && cedolare && variazione?.parte === 'locatore') {
      const quote = entranti.map(s => ({ s, quota: imm.proprietari.find(q => q.id === s.id)?.quota ?? 0 }));
      const i = quadroImmobili(imm, righe, tip, errori);
      const r = quadroRelazioni(righe, quote, true);
      immobili = i.xml; relazioni = r.xml; moduli = Math.max(moduli, i.moduli, r.moduli);
      avvisi.push('Subentro di un locatore con cedolare secca: controllare nel software le quote e le opzioni dei nuovi locatori.');
    }
  } else if (cedolare && (o.tipo === 'annualita' || o.tipo === 'proroga')) {
    const s = quadroSoggetti(locatori.map(l => ({ s: l.s })), [], errori);
    const i = quadroImmobili(imm, righe, tip, errori);
    const r = quadroRelazioni(righe, locatori, true);
    soggetti = s.xml; immobili = i.xml; relazioni = r.xml; moduli = Math.max(s.moduli, i.moduli, r.moduli);
  }
  if (errori.length)
    return esito(null);

  // frontespizio
  const dateContratto = ['registrazione', 'annualita', 'proroga'].includes(o.tipo);
  const imposte = gruppo('loc:Imposte', el('loc:ImpostaDiRegistro', importi.registro ? vp(importi.registro) : ''), el('loc:ImpostaDiBollo', importi.bollo ? vp(importi.bollo) : ''));
  const sanzioni = gruppo('loc:Sanzioni', el('loc:ImpostaDiRegistro', importi.sanzioneRegistro ? vp(importi.sanzioneRegistro) : ''), el('loc:ImpostaDiBollo', importi.sanzioneBollo ? vp(importi.sanzioneBollo) : ''));
  const inter = gruppo('loc:Interessi', el('loc:ImpostaDiRegistro', importi.interessiRegistro ? vp(importi.interessiRegistro) : ''), el('loc:ImpostaDiBollo', importi.interessiBollo ? vp(importi.interessiBollo) : ''));
  const interaDurata = (prima || o.tipo === 'proroga') && o.interaDurata && !cedolare;

  let sezione: string;
  if (prima)
    sezione = `<loc:Registrazione><loc:Contratto>${el('loc:DataStipula', dt(o.dataStipula!))}${el('loc:NumeroFogli', o.fogli)}${el('loc:NumeroCopie', o.copie)}</loc:Contratto>`
      + `${allegatoXml}${nonAllegato ? el('loc:ContrattoNonAllegato', '1') : ''}</loc:Registrazione>`;
  else {
    const fine = o.tipo === 'proroga' || o.tipo === 'risoluzione' ? o.data : (o.tipo === 'cessione' || o.tipo === 'subentro') ? variazione!.data : '';
    const tardiva = o.tipo === 'annualita' && abit && importi.ritardo > 0 ? '2' : '';
    sezione = `<loc:AdempSucc>${el('loc:TipologiaAdempimento', codiceAd)}${conCedolareSucc ? el('loc:CedolareSecca', regime) : ''}`
      + `${el('loc:Annualita', o.tipo === 'annualita' ? o.annualita : '')}${el('loc:DataFine', fine ? dt(fine) : '')}`
      + `${el('loc:Corrispettivo', o.tipo === 'cessione' && variazione?.corrispettivo ? vp(variazione.corrispettivo) : o.tipo === 'risoluzione' && o.corrispettivo ? vp(o.corrispettivo) : '')}`
      + `${estremi}${el('loc:TipologiaSubentro', o.tipo === 'subentro' ? CODICE_SUBENTRO[variazione?.causa || 'altro'] : '')}`
      + `${el('loc:TipologiaProroga', o.tipo === 'proroga' && abit ? (cedolare ? '2' : '1') : '')}${el('loc:TardivitaAnnualitaSuccessiva', tardiva)}</loc:AdempSucc>`;
  }
  const impegno = cfg.tipoFornitore === '10' && cfForn !== cfRichiedente
    ? `<loc:ImpegnoATrasmettere>${el('reg:CFintermediario', cfForn)}${el('reg:ImpegnoATrasmettere', '2')}${el('reg:DataImpegno', dt(o.dataInvio))}${el('reg:FirmaIntermediario', '1')}</loc:ImpegnoATrasmettere>`
    : '';
  const frontespizio = `<loc:Frontespizio>${el('loc:NumeroModuliCompilati', moduli)}${el('loc:IDContratto', idContratto)}${richiedenteXml}${el('loc:TipologiaContratto', tip)}`
    + (dateContratto ? `${el('loc:DataInizio', dt(c.inizio))}${el('loc:DataFine', dt(fineInCorso))}${el('loc:ImportoCanone', vp(o.tipo === 'registrazione' ? importoCanone : canoneAnnuo))}` : '')
    + `${interaDurata ? el('loc:PagamentoInteraDurataContratto', '1') : ''}`
    + gruppo('loc:Importi', imposte, sanzioni, inter)
    + `${sezione}${impegno}${el('loc:DataInvio', dt(o.dataInvio))}</loc:Frontespizio>`;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<loc:Fornitura xmlns:loc="${NS_LOC}" xmlns:sc="${NS_SC}" xmlns:reg="${NS_REG}">`
    + `<loc:Intestazione>${el('loc:CodiceFornitura', 'RLI12')}${el('loc:TipoFornitore', cfg.tipoFornitore)}${el('loc:CodiceFiscaleFornitore', cfForn)}</loc:Intestazione>`
    + `<loc:DatiGenerali>${prima ? `<loc:UfficioCompetente>${el('loc:UfficioTerritoriale', cfg.ufficio)}</loc:UfficioCompetente>` : ''}`
    + `${importi.totale > 0 ? `<loc:Versamento>${el('reg:IBAN', iban)}${el('reg:CodiceFiscaleTitolareCC', cfIban)}</loc:Versamento>` : ''}${el('loc:ImportoDaVersare', vp(importi.totale))}</loc:DatiGenerali>`
    + `<loc:Documento identificativo="00001">${frontespizio}${soggetti}${immobili}${relazioni}</loc:Documento>`
    + `</loc:Fornitura>\n`;
  return esito(xml);
}

function base64(d: Uint8Array) {
  let s = '';
  for (let i = 0; i < d.length; i += 0x8000)
    s += String.fromCharCode(...d.subarray(i, i + 0x8000));
  return btoa(s);
}
