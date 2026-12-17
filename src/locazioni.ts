// Locazioni: regole ricavate dal prototipo "Scadenziario Contratti" (classe Component).
import { days, fmtD, numIt, uid } from './logic';
import { addDays } from './scad';
import { normalizzaContatti } from './rubrica';
import { RIDUZIONE_IMU_CONCORDATO, modelliDefault, normalizzaModelliLoc } from './documenti';
import { PARAMETRI_DEFAULT, TIPI_LOCAZIONE, aggiungiAnni, aggiungiGiorni, aggiungiMesi, mesiTra, registroCessione, registroLocazione, registroProroga, registroRisoluzione, scadenzaAnnualita, slittaAlLavorativo } from './calcoli';
import { RLI_DEFAULT, normalizzaRli } from './rli/rli';
import type { ParametriFiscali, TipoLocazione } from './calcoli';
import type { Adempimento, CausaSubentro, Contratto, GestioneContratto, Immobile, Locazioni, LocazioniCfg, ParteVariazione, Pertinenza, QuotaProprieta, RegolaContratto, Soggetto, StatoAdempimento, TipoUtenza, Utenza, VariazioneParti } from './types';

/** Dati grezzi letti dall'archivio (forma non verificata). */
type Grezzo = any;
// ---------- Impostazioni ----------
export const TIPI_ADEMPIMENTO_DEFAULT: { key: string; label: string }[] = [
  { key: 'registrazione', label: 'Registrazione contratto' },
  { key: 'imposta', label: 'Imposta di registro annuale' },
  { key: 'istat', label: 'Adeguamento ISTAT canone' },
  { key: 'proroga', label: 'Proroga o rinnovo (RLI)' },
  { key: 'scadenza', label: 'Scadenza contratto' },
  { key: 'disdetta', label: 'Termine per la disdetta' },
  { key: 'cedolare', label: 'Opzione cedolare secca' },
  { key: 'comunicazione', label: 'Comunicazione al cliente' },
  { key: 'cessazione', label: 'Cessazione e restituzione' },
  { key: 'conguaglio', label: 'Conguaglio spese' },
  { key: 'cessione', label: 'Cessione del contratto (RLI)' },
  { key: 'subentro', label: 'Subentro (RLI)' },
  { key: 'risoluzione', label: 'Risoluzione anticipata (RLI)' },
];
/** Etichette predefinite delle versioni precedenti, sostituite con le nuove se l'utente non le ha cambiate. */
const ETICHETTE_SUPERATE: Record<string, string> = { proroga: 'Proroga / Rinnovo / Disdetta' };
/** Tipi con imposta di registro da versare (importo, ravvedimento). */
export const TIPI_CON_IMPOSTA = ['registrazione', 'imposta', 'proroga', 'cessione', 'risoluzione'];
/** Tipi che restano da fare anche dopo la cessazione del contratto. */
export const TIPI_DOPO_CESSAZIONE = ['risoluzione', 'cessazione', 'conguaglio'];
export const VOCI_SPESE_DEFAULT = ['Spese condominiali', 'Riscaldamento', 'Acqua', 'Luce parti comuni', 'Energia elettrica', 'Gas', 'Rifiuti (TARI)', 'Ascensore', 'Pulizia scale', 'Portierato'];
/** Tipi che si ripetono ogni anno: completandoli si crea l'annualità successiva. */
export const RICORRENTI: string[] = ['imposta', 'istat'];
/**
 * Preavvisi di disdetta e rinnovi per tipo di contratto (L. 431/1998 per gli abitativi, L. 392/1978 per i commerciali).
 * Il tipo si confronta con il nome della tipologia del contratto (vedi `regolaContratto`).
 */
export const REGOLE_DEFAULT: RegolaContratto[] = [
  {
    tipo: 'Residenziale 4+4', mesi: 6, rinnovoAnni: 4,
    primaScadenza: 'Alla prima scadenza il contratto si rinnova di 4 anni: il locatore può negare il rinnovo solo per i motivi dell\'art. 3 L. 431/1998, con raccomandata almeno 6 mesi prima.',
    scadenzeSuccessive: 'Entrambe le parti possono disdire o proporre il rinnovo a nuove condizioni con raccomandata almeno 6 mesi prima; altrimenti il contratto si rinnova di 4 anni.',
  },
  {
    tipo: 'Residenziale 3+2', mesi: 6, rinnovoAnni: 2,
    primaScadenza: 'Alla prima scadenza, in mancanza di accordo, il contratto è prorogato di 2 anni: il locatore può disdire solo per i motivi dell\'art. 3 L. 431/1998, con 6 mesi di preavviso.',
    scadenzeSuccessive: 'Alla fine della proroga ciascuna parte può chiedere il rinnovo a nuove condizioni o la rinuncia con raccomandata almeno 6 mesi prima; altrimenti il contratto si rinnova di 2 anni.',
  },
  {
    tipo: 'Transitorio', mesi: 1, rinnovoAnni: 0,
    primaScadenza: 'Il contratto transitorio non si rinnova: verificare la riconsegna dell\'immobile o la stipula di un nuovo contratto.',
    scadenzeSuccessive: 'Il contratto transitorio non si rinnova: verificare la riconsegna dell\'immobile o la stipula di un nuovo contratto.',
  },
  {
    tipo: 'Commerciale 6+6', mesi: 12, rinnovoAnni: 6,
    primaScadenza: 'Alla prima scadenza il contratto si rinnova di 6 anni: il locatore può negare il rinnovo solo per i motivi dell\'art. 29 L. 392/1978, con raccomandata almeno 12 mesi prima.',
    scadenzeSuccessive: 'Entrambe le parti possono comunicare la disdetta con raccomandata almeno 12 mesi prima; altrimenti il contratto si rinnova di 6 anni.',
  },
  {
    tipo: 'Uso foresteria', mesi: 3, rinnovoAnni: 0,
    primaScadenza: 'Verificare il preavviso previsto dal contratto.',
    scadenzeSuccessive: 'Verificare il preavviso previsto dal contratto.',
  },
  {
    tipo: 'Locazione box', mesi: 3, rinnovoAnni: 0,
    primaScadenza: 'Verificare il preavviso previsto dal contratto.',
    scadenzeSuccessive: 'Verificare il preavviso previsto dal contratto.',
  },
];

/**
 * Aliquote IMU 2026 "altri fabbricati" (‰) di Bra, Alba e dintorni, dai prospetti ufficiali pubblicati
 * sul sito del Dipartimento delle Finanze (verificati a dicembre 2026). Alba, Barbaresco e Verduno non
 * hanno pubblicato il prospetto 2026: valgono quelle del 2025. Abitazioni locate a canone concordato:
 * Bra 5,5‰ (anche transitori e studenti), Alba 5,3‰.
 */
const CONCORDATO_ZONA: Record<string, number> = { Bra: 5.5, Alba: 5.3 };
export const ALIQUOTE_IMU_ZONA: { comune: string; anno: number; aliquota: number; concordato: number | null }[] = [
  ['Bra', 10], ['Alba', 9.4], ['Cherasco', 9.5], ['Barbaresco', 9.9], ['Canale', 9.4], ['Cervere', 10.6],
  ["Corneliano d'Alba", 9], ["Diano d'Alba", 9.1], ['Grinzane Cavour', 10], ['Guarene', 9.5], ['La Morra', 8.1],
  ['Montelupo Albese', 9.5], ["Monticello d'Alba", 9.5], ['Narzole', 9.5], ['Neive', 9.5], ["Piobesi d'Alba", 10.1],
  ['Pocapaglia', 9.2], ['Roddi', 9], ['Sanfrè', 9], ["Santa Vittoria d'Alba", 8.6], ['Sommariva del Bosco', 9.4],
  ['Sommariva Perno', 8.6], ['Treiso', 9.6], ['Verduno', 10], ["Vezza d'Alba", 10.6],
].map(([comune, aliquota]) => ({ comune: comune as string, anno: 2026, aliquota: aliquota as number, concordato: CONCORDATO_ZONA[comune as string] ?? null }));

/** Inserisce o sostituisce (stesso comune e anno) le aliquote indicate; le altre righe restano. */
export function aggiornaAliquote(attuali: LocazioniCfg['aliquoteImu'], nuove: LocazioniCfg['aliquoteImu']) {
  const k = (a: { comune: string; anno: number }) => `${a.comune.trim().toLowerCase()}|${a.anno}`;
  const mappa = new Map(nuove.map(a => [k(a), a]));
  let cambiate = 0;
  const out = attuali.map(a => {
    const n = mappa.get(k(a));
    if (!n)
      return a;
    mappa.delete(k(a));
    if (n.aliquota !== a.aliquota || n.concordato !== a.concordato)
      cambiate++;
    return { ...a, aliquota: n.aliquota, concordato: n.concordato };
  });
  const aggiunte = [...mappa.values()].map(a => ({ ...a }));
  return { aliquote: [...out, ...aggiunte], cambiate, aggiunte: aggiunte.length };
}

export const locCfgDefault = (): LocazioniCfg => ({
  tipologieImmobile: ['Appartamento', 'Villetta', 'Negozio', 'Ufficio', 'Magazzino', 'Box auto'],
  tipiContratto: ['Residenziale 4+4', 'Residenziale 3+2', 'Transitorio 18 mesi', 'Commerciale 6+6', 'Uso foresteria', 'Locazione box'],
  adempimenti: TIPI_ADEMPIMENTO_DEFAULT.map(x => ({ ...x })),
  classiEnergetiche: ['A4', 'A3', 'A2', 'A1', 'B', 'C', 'D', 'E', 'F', 'G'],
  aliquoteImu: ALIQUOTE_IMU_ZONA.map(a => ({ ...a })),
  giorniRegistrazione: 30,
  ricorrenti: true,
  notifiche: true,
  modelli: modelliDefault(),
  indiciIstat: [],
  regole: REGOLE_DEFAULT.map(r => ({ ...r })),
  gestioneDefault: { compensoTipo: 'percentuale', compenso: 8, giorno: 5 },
  rli: { ...RLI_DEFAULT },
  avvisoAvvio: true,
  vociSpese: [...VOCI_SPESE_DEFAULT],
});
const str = (v: unknown, def = ''): string => (typeof v === 'string' ? v : v == null ? def : String(v));
const lista = (v: unknown, def: string[]): string[] => {
  const l = Array.isArray(v) ? v.map(x => str(x).trim()).filter(Boolean) : [];
  return l.length ? [...new Set(l)] : def;
};
const numN = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export function normalizzaLocCfg(x: unknown): LocazioniCfg {
  const d = locCfgDefault();
  if (!x || typeof x !== 'object')
    return d;
  const o = x as Grezzo;
  const ad: { key: string; label: string }[] = Array.isArray(o.adempimenti)
    ? (o.adempimenti as Grezzo[]).filter(a => a && typeof a.key === 'string' && a.key && typeof a.label === 'string')
      .map(a => ({ key: a.key, label: ETICHETTE_SUPERATE[a.key] === a.label ? d.adempimenti.find(x => x.key === a.key)?.label || a.label : a.label }))
    : [];
  // tipi aggiunti nelle versioni successive (es. 'disdetta') in coda a quelli salvati
  const tipiAd = ad.length ? [...ad, ...d.adempimenti.filter(x => !ad.some(y => y.key === x.key))] : d.adempimenti;
  const regole: RegolaContratto[] = Array.isArray(o.regole)
    ? (o.regole as Grezzo[]).filter(r => r && typeof r.tipo === 'string' && r.tipo.trim()).map(r => ({
      tipo: str(r.tipo).trim(), mesi: Math.max(0, Math.min(24, Math.round(+r.mesi || 0))), rinnovoAnni: Math.max(0, Math.min(12, Math.round(+r.rinnovoAnni || 0))),
      primaScadenza: str(r.primaScadenza), scadenzeSuccessive: str(r.scadenzeSuccessive),
    }))
    : d.regole;
  const gd = (o.gestioneDefault && typeof o.gestioneDefault === 'object' ? o.gestioneDefault : {}) as Grezzo;
  return {
    tipologieImmobile: lista(o.tipologieImmobile, d.tipologieImmobile),
    tipiContratto: lista(o.tipiContratto, d.tipiContratto),
    adempimenti: tipiAd,
    classiEnergetiche: lista(o.classiEnergetiche, d.classiEnergetiche),
    aliquoteImu: Array.isArray(o.aliquoteImu)
      ? (o.aliquoteImu as Grezzo[]).filter(a => a && typeof a.comune === 'string').map(a => ({ comune: a.comune, anno: Math.round(+a.anno || 0), aliquota: +a.aliquota || 0, concordato: numN(a.concordato) }))
      : d.aliquoteImu,
    giorniRegistrazione: Math.max(0, Math.min(365, Math.round(numN(o.giorniRegistrazione) ?? d.giorniRegistrazione))),
    ricorrenti: typeof o.ricorrenti === 'boolean' ? o.ricorrenti : d.ricorrenti,
    notifiche: typeof o.notifiche === 'boolean' ? o.notifiche : d.notifiche,
    modelli: o.modelli === undefined ? d.modelli : normalizzaModelliLoc(o.modelli),
    indiciIstat: Array.isArray(o.indiciIstat)
      ? (o.indiciIstat as Grezzo[]).filter(x => x && /^\d{4}-\d{2}$/.test(String(x.mese)) && Number.isFinite(+x.variazione)).map(x => ({ mese: String(x.mese), variazione: +x.variazione }))
        .sort((a, b) => b.mese.localeCompare(a.mese))
      : [],
    regole,
    gestioneDefault: {
      compensoTipo: gd.compensoTipo === 'fisso' ? 'fisso' : 'percentuale',
      compenso: Math.max(0, numN(gd.compenso) ?? d.gestioneDefault.compenso),
      giorno: Math.max(1, Math.min(28, Math.round(numN(gd.giorno) ?? d.gestioneDefault.giorno))),
    },
    rli: normalizzaRli(o.rli),
    avvisoAvvio: typeof o.avvisoAvvio === 'boolean' ? o.avvisoAvvio : d.avvisoAvvio,
    vociSpese: Array.isArray(o.vociSpese) ? [...new Set((o.vociSpese as unknown[]).map(v => str(v).trim()).filter(Boolean))] : d.vociSpese,
  };
}
/**
 * Aliquota IMU (‰) del comune: quella dell'anno più recente; con `concordato` quella per le abitazioni
 * locate a canone concordato, se il comune ne ha una. null se non impostata.
 */
export function aliquotaComune(cfg: LocazioniCfg, comune: string, concordato = false) {
  const c = comune.trim().toLowerCase();
  if (!c)
    return null;
  const r = cfg.aliquoteImu.filter(a => a.comune.trim().toLowerCase() === c).sort((a, b) => b.anno - a.anno)[0];
  if (!r)
    return null;
  return concordato && r.concordato != null ? r.concordato : r.aliquota;
}
export { RIDUZIONE_IMU_CONCORDATO };
export const CATEGORIE_CATASTALI = ['A/1', 'A/2', 'A/3', 'A/4', 'A/5', 'A/6', 'A/7', 'A/8', 'A/9', 'A/10', 'A/11', 'B/1', 'C/1', 'C/2', 'C/3', 'C/4', 'C/5', 'C/6', 'C/7', 'D', 'D/5'];
const CAT_PER_TIPOLOGIA: Record<string, string> = { Appartamento: 'A/2', Villetta: 'A/7', Negozio: 'C/1', Ufficio: 'A/10', Magazzino: 'C/2', 'Box auto': 'C/6' };
export const categoriaPerTipologia = (t: string) => CAT_PER_TIPOLOGIA[t] || '';
/** Moltiplicatore catastale IMU per categoria (rendita rivalutata del 5%). */
export function moltiplicatore(cat: string) {
  const c = cat.toUpperCase().replace(/\s/g, '');
  if (!c)
    return null;
  if (c === 'A/10' || c === 'D/5')
    return 80;
  if (c.startsWith('A') || ['C/2', 'C/6', 'C/7'].includes(c))
    return 160;
  if (c.startsWith('B') || ['C/3', 'C/4', 'C/5'].includes(c))
    return 140;
  if (c === 'C/1')
    return 55;
  if (c.startsWith('D'))
    return 65;
  return null;
}
// ---------- Utenze ----------
export const TIPI_UTENZA: { key: TipoUtenza; label: string; codice: string; inTesto: string; esempio: string }[] = [
  { key: 'luce', label: 'Luce', codice: 'POD', inTesto: 'POD', esempio: 'es. IT001E12345678' },
  { key: 'gas', label: 'Gas', codice: 'PDR', inTesto: 'PDR', esempio: '14 cifre' },
  { key: 'acqua', label: 'Acqua', codice: 'Matricola contatore', inTesto: 'matricola contatore', esempio: 'numero sul contatore' },
  { key: 'altro', label: 'Altra utenza', codice: 'Codice', inTesto: 'codice', esempio: 'es. codice cliente' },
];
export const tipoUtenza = (t: TipoUtenza) => TIPI_UTENZA.find(x => x.key === t) || TIPI_UTENZA[3];
export const nuovaUtenza = (tipo: TipoUtenza = 'luce'): Utenza => ({ id: uid(), tipo, descrizione: '', codice: '', fornitore: '', note: '' });
/** Nome dell'utenza: «Luce», «Gas», «Acqua» o la descrizione scritta per le altre. */
export const nomeUtenza = (u: Utenza) => (u.tipo === 'altro' ? u.descrizione.trim() || 'Altra utenza' : tipoUtenza(u.tipo).label);
/** "Luce · POD IT001E… · Enel" */
export const etichettaUtenza = (u: Utenza) =>
  [nomeUtenza(u), u.codice && `${tipoUtenza(u.tipo).codice} ${u.codice}`, u.fornitore].filter(Boolean).join(' · ');
/** Testo per i contratti: "luce (POD IT001E…), gas (PDR 0034…) e acqua (matricola contatore 123)"; vuoto se non ce ne sono. */
export function testoUtenze(m: Pick<Immobile, 'utenze'> | undefined) {
  const us = (m?.utenze || []).filter(u => u.codice.trim());
  const xs = us.map(u => `${nomeUtenza(u).toLowerCase()} (${tipoUtenza(u.tipo).inTesto} ${u.codice.trim()})`);
  return xs.length <= 1 ? xs[0] || '' : `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}`;
}
// ---------- IBAN ----------
/** IBAN senza spazi e in maiuscolo. */
export const normalizzaIban = (s: string) => (s || '').replace(/[\s-]/g, '').toUpperCase();
/** IBAN a gruppi di 4 caratteri, come si legge sui documenti. */
export const fmtIban = (s: string) => normalizzaIban(s).replace(/(.{4})(?=.)/g, '$1 ');
/** Controllo formale dell'IBAN (lunghezza italiana e cifre di controllo, modulo 97). */
export function ibanValido(s: string) {
  const x = normalizzaIban(s);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(x) || (x.startsWith('IT') && x.length !== 27)) return false;
  const num = (x.slice(4) + x.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55));
  let r = 0;
  for (const ch of num) r = (r * 10 + +ch) % 97;
  return r === 1;
}
/** Intestatario del conto: quello indicato nel contratto, altrimenti i locatori. */
export const intestatarioIban = (loc: Locazioni, c: Contratto) => c.ibanIntestatario?.trim() || elencoNomi(proprietariDi(loc, loc.immobili.find(m => m.id === c.immobileId)).map(x => x.s), '');
/** Testo per i contratti: ", mediante bonifico bancario sul conto IBAN IT60 X054… intestato a Rossi Mario"; vuoto senza IBAN. */
export function testoPagamento(loc: Locazioni, c: Contratto) {
  if (!c.iban) return '';
  const int = intestatarioIban(loc, c);
  return `, mediante bonifico bancario sul conto IBAN ${fmtIban(c.iban)}${int ? ` intestato a ${int}` : ''}`;
}
// ---------- Pertinenze (altri subalterni dello stesso immobile) ----------
/** Descrizione proposta per la categoria catastale di una pertinenza. */
const DESCR_PERTINENZA: Record<string, string> = { 'C/6': 'Box auto', 'C/2': 'Cantina', 'C/7': 'Tettoia' };
export const descrizionePerCategoria = (cat: string) => DESCR_PERTINENZA[cat] || '';
export const nuovaPertinenza = (categoria = 'C/6'): Pertinenza => ({ id: uid(), descrizione: descrizionePerCategoria(categoria), categoria, rc: null, foglio: '', particella: '', sub: '' });
/** "Fg 10 · Part. 120 · Sub 12" di una pertinenza (foglio e particella dell'immobile se non indicati). */
export function catastoPertinenza(m: Pick<Immobile, 'foglio' | 'particella'>, p: Pertinenza, sep = ' · ') {
  const fg = p.foglio || m.foglio, part = p.particella || m.particella;
  return [fg && `Fg ${fg}`, part && `Part. ${part}`, p.sub && `Sub ${p.sub}`].filter(Boolean).join(sep);
}
/** Riga breve di una pertinenza: "Box auto · C/6 · Sub 12 · R.C. € 85,00". */
export function etichettaPertinenza(m: Pick<Immobile, 'foglio' | 'particella'>, p: Pertinenza) {
  const diversi = (p.foglio && p.foglio !== m.foglio) || (p.particella && p.particella !== m.particella);
  const cat = diversi ? catastoPertinenza(m, p) : p.sub ? `Sub ${p.sub}` : '';
  return [p.descrizione || 'Pertinenza', p.categoria, cat, p.rc != null ? `R.C. € ${numIt(p.rc, 2)}` : ''].filter(Boolean).join(' · ');
}
/**
 * Testo per i contratti: ", unitamente a box auto (subalterno 12, categoria C/6) e cantina (subalterno 18, categoria C/2)";
 * vuoto se l'immobile non ha pertinenze.
 */
export function testoPertinenze(m: Pick<Immobile, 'foglio' | 'particella' | 'pertinenze'> | undefined) {
  const ps = m?.pertinenze || [];
  if (!ps.length) return '';
  const una = (p: Pertinenza) => {
    const dati = [
      p.sub && `subalterno ${p.sub}`,
      (p.foglio && p.foglio !== m!.foglio) || (p.particella && p.particella !== m!.particella) ? `foglio ${p.foglio || m!.foglio} particella ${p.particella || m!.particella}` : '',
      p.categoria && `categoria ${p.categoria}`,
    ].filter(Boolean).join(', ');
    return `${(p.descrizione || 'pertinenza').toLowerCase()}${dati ? ` (${dati})` : ''}`;
  };
  const xs = ps.map(una);
  return `, unitamente ${ps.length > 1 ? 'alle pertinenze' : 'alla pertinenza'}: ${xs.length <= 1 ? xs[0] : `${xs.slice(0, -1).join('; ')} e ${xs[xs.length - 1]}`}`;
}
/** Unità catastali dell'immobile per l'IMU: l'immobile e le pertinenze con rendita. */
export const unitaImu = (m: Pick<Immobile, 'categoria' | 'rc' | 'pertinenze'>) => [
  { descrizione: 'Immobile', categoria: m.categoria, rc: m.rc },
  ...(m.pertinenze || []).map(p => ({ descrizione: p.descrizione || 'Pertinenza', categoria: p.categoria, rc: p.rc })),
];
/**
 * IMU annua stimata: rendita × 1,05 × moltiplicatore × aliquota ‰, sommata su immobile e pertinenze; null se mancano dati.
 * Se l'immobile è abitativo e locato con il contratto indicato a canone concordato, usa l'aliquota
 * agevolata del comune e la riduzione di legge del 25%.
 */
export function imuImmobile(m: Immobile, cfg: LocazioniCfg, contratto?: Contratto | null) {
  const molt = moltiplicatore(m.categoria);
  const rg = contratto && contratto.stato === 'attivo' ? registroContratto(contratto, m) : null;
  const concordato = !!rg && rg.tipo === 'abitativo' && rg.concordato;
  const aliquota = aliquotaComune(cfg, m.comune, concordato);
  if (!m.rc || molt == null || aliquota == null)
    return null;
  const base = unitaImu(m).reduce((t, u) => {
    const k = u.rc ? moltiplicatore(u.categoria) : null;
    return t + (k == null ? 0 : (u.rc as number) * 1.05 * k);
  }, 0);
  const lordo = base * aliquota / 1000;
  const pertinenze = (m.pertinenze || []).filter(p => p.rc && moltiplicatore(p.categoria) != null).length;
  return { imu: Math.round(lordo * (concordato ? 1 - RIDUZIONE_IMU_CONCORDATO : 1) * 100) / 100, aliquota, molt, concordato, pertinenze };
}
// ---------- Normalizzazione ----------
export const locVuote = (): Locazioni => ({ proprietari: [], inquilini: [], immobili: [], contratti: [] });
export function nuovoSoggetto(extra: Partial<Soggetto> = {}): Soggetto {
  return { id: uid(), nome: '', tipo: 'Persona fisica', doc: '', tel: '', email: '', residenza: '', note: '', ...extra };
}
export function nuovoImmobile(extra: Partial<Immobile> = {}): Immobile {
  return { id: uid(), nome: '', proprietari: [], indirizzo: '', civico: '', comune: '', tipologia: '', piano: '', mq: null, vani: '', classe: '', categoria: '', rc: null, foglio: '', particella: '', sub: '', pertinenze: [], amministratoreId: '', utenze: [], note: '', ...extra };
}
function soggetto(x: Grezzo): Soggetto {
  return {
    id: str(x.id) || uid(), nome: str(x.nome ?? x.name), tipo: (x.tipo === 'Società' ? 'Società' : 'Persona fisica'),
    doc: str(x.doc), residenza: str(x.residenza), note: str(x.note),
    ...normalizzaContatti(x),
  };
}
/** Proprietari con quota; fino alla 2.5 c'era un solo `proprietarioId` (quota 100%). */
function quote(x: Grezzo): QuotaProprieta[] {
  if (Array.isArray(x.proprietari)) {
    return (x.proprietari as Grezzo[]).filter(q => q && str(q.id))
      .map(q => ({ id: str(q.id), quota: Number.isFinite(+q.quota) ? Math.max(0, Math.min(100, +q.quota)) : 0 }));
  }
  return str(x.proprietarioId) ? [{ id: str(x.proprietarioId), quota: 100 }] : [];
}
function immobile(x: Grezzo): Immobile {
  const { proprietarioId: _old, ...base } = { ...nuovoImmobile(), ...Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === 'string')) } as Immobile & { proprietarioId?: string };
  const pertinenze: Pertinenza[] = Array.isArray(x.pertinenze)
    ? (x.pertinenze as Grezzo[]).filter(p => p && typeof p === 'object').map(p => ({
      id: str(p.id) || uid(), descrizione: str(p.descrizione), categoria: str(p.categoria), rc: numN(p.rc),
      foglio: str(p.foglio), particella: str(p.particella), sub: str(p.sub),
    }))
    : [];
  const utenze: Utenza[] = Array.isArray(x.utenze)
    ? (x.utenze as Grezzo[]).filter(u => u && typeof u === 'object').map(u => ({
      id: str(u.id) || uid(), tipo: TIPI_UTENZA.some(t => t.key === u.tipo) ? u.tipo : 'altro',
      descrizione: str(u.descrizione), codice: str(u.codice), fornitore: str(u.fornitore), note: str(u.note),
    }))
    : [];
  const d = x.destinazione && typeof x.destinazione === 'object' ? x.destinazione : null;
  return {
    ...base, id: str(x.id) || uid(), proprietari: quote(x), mq: numN(x.mq), rc: numN(x.rc), pertinenze, utenze,
    ...(d ? { destinazione: { locazione: d.locazione === true, vendita: d.vendita === true } } : {}),
  };
}
const STATI_AD: StatoAdempimento[] = ['da_fare', 'in_corso', 'completato'];
function adempimento(x: Grezzo): Adempimento {
  const stato: StatoAdempimento = STATI_AD.includes(x.stato) ? x.stato : 'da_fare';
  return {
    id: str(x.id) || uid(), tipo: str(x.tipo) || 'custom', etichetta: str(x.etichetta), scadenza: str(x.scadenza),
    stato, completatoIl: stato === 'completato' ? str(x.completatoIl) || null : null, note: str(x.note),
    ...(numN(x.importo) != null ? { importo: numN(x.importo) } : {}),
  };
}
function contratto(x: Grezzo): Contratto {
  return {
    id: str(x.id) || uid(), rif: str(x.rif), immobileId: str(x.immobileId), tipo: str(x.tipo),
    // fino alla 2.5 un solo `inquilinoId`
    inquilini: Array.isArray(x.inquilini) ? [...new Set((x.inquilini as unknown[]).map(v => str(v)).filter(Boolean))] : str(x.inquilinoId) ? [str(x.inquilinoId)] : [],
    canone: +x.canone || 0, deposito: numN(x.deposito), cedolare: !!x.cedolare,
    ...(normalizzaIban(str(x.iban)) ? { iban: normalizzaIban(str(x.iban)) } : {}),
    ...(str(x.ibanIntestatario).trim() ? { ibanIntestatario: str(x.ibanIntestatario).trim() } : {}),
    inizio: str(x.inizio), scadenza: str(x.scadenza), codiceReg: str(x.codiceReg), stato: x.stato === 'cessato' ? 'cessato' : 'attivo',
    praticaId: str(x.praticaId), note: str(x.note), identificativo: x.identificativo ? str(x.identificativo) : undefined,
    istatPct: numN(x.istatPct) != null ? Math.max(0, Math.min(100, numN(x.istatPct)!)) : undefined,
    ultimoIstat: x.ultimoIstat ? str(x.ultimoIstat) : undefined,
    registro: x.registro && typeof x.registro === 'object' ? (r => ({
      tipo: TIPI_LOCAZIONE.some(t => t.key === r.tipo) ? r.tipo : 'abitativo', concordato: !!r.concordato, unica: !!r.unica,
    }))(x.registro) : undefined,
    rli: x.rli && typeof x.rli === 'object' ? {
      tipologia: str(x.rli.tipologia) || undefined, dataStipula: /^\d{4}-\d{2}-\d{2}$/.test(str(x.rli.dataStipula)) ? str(x.rli.dataStipula) : undefined,
      fogli: numN(x.rli.fogli) ?? undefined, copie: numN(x.rli.copie) ?? undefined,
    } : undefined,
    allegati: Array.isArray(x.allegati) ? (x.allegati as Grezzo[]).filter(a => a && a.file).map(a => ({ nome: str(a.nome), file: str(a.file) })) : undefined,
    // fino alla 2.12.1 l'acconto spese stava nella gestione degli incassi
    accontoSpese: numN(x.accontoSpese) != null ? Math.max(0, numN(x.accontoSpese)!) : x.gestione && +x.gestione.accontoSpese > 0 ? +x.gestione.accontoSpese : undefined,
    conguaglioDal: /^\d{4}-\d{2}-\d{2}$/.test(str(x.conguaglioDal)) ? str(x.conguaglioDal) : undefined,
    gestione: x.gestione && typeof x.gestione === 'object' ? gestione(x.gestione) : undefined,
    incassi: Array.isArray(x.incassi) ? (x.incassi as Grezzo[]).filter(i => i && /^\d{4}-\d{2}$/.test(str(i.mese))).map(i => ({
      id: str(i.id) || uid(), mese: str(i.mese), data: str(i.data), importo: +i.importo || 0, modalita: str(i.modalita), note: str(i.note), versatoIl: i.versatoIl ? str(i.versatoIl) : null,
    })) : undefined,
    solleciti: Array.isArray(x.solleciti) ? (x.solleciti as Grezzo[]).filter(z => z && z.data).map(z => ({ data: str(z.data), mesi: Array.isArray(z.mesi) ? z.mesi.map((m: unknown) => str(m)) : [], note: str(z.note) })) : undefined,
    conguagli: Array.isArray(x.conguagli) ? (x.conguagli as Grezzo[]).filter(z => z && Number.isFinite(+z.anno)).map(z => ({
      // 2.12.2: conguaglio per anno solare (anno = anno delle spese), fatto l'anno dopo
      anno: Math.round(+z.anno) + (/^\d{4}-\d{2}-\d{2}$/.test(str(z.data)) ? 0 : 1), data: /^\d{4}-\d{2}-\d{2}$/.test(str(z.data)) ? str(z.data) : undefined,
      consuntivo: +z.consuntivo || 0, regolatoIl: z.regolatoIl ? str(z.regolatoIl) : null, note: str(z.note),
      voci: Array.isArray(z.voci) ? (z.voci as Grezzo[]).filter(v => v && typeof v === 'object').map(v => ({ voce: str(v.voce), importo: +v.importo || 0 })) : undefined,
      acconti: numN(z.acconti),
    })) : undefined,
    depositoInfo: x.depositoInfo && typeof x.depositoInfo === 'object' ? {
      interessi: Array.isArray(x.depositoInfo.interessi) ? (x.depositoInfo.interessi as Grezzo[]).map(z => ({ anno: Math.round(+z.anno), importo: +z.importo || 0, data: str(z.data) })) : [],
      restituzione: x.depositoInfo.restituzione && typeof x.depositoInfo.restituzione === 'object' ? {
        data: str(x.depositoInfo.restituzione.data), importo: +x.depositoInfo.restituzione.importo || 0,
        trattenute: Array.isArray(x.depositoInfo.restituzione.trattenute) ? (x.depositoInfo.restituzione.trattenute as Grezzo[]).map(t => ({ nome: str(t.nome), importo: +t.importo || 0 })) : [],
      } : null,
    } : undefined,
    canoni: Array.isArray(x.canoni) ? (x.canoni as Grezzo[]).filter(z => z && /^\d{4}-\d{2}/.test(str(z.dal))).map(z => ({ dal: str(z.dal).slice(0, 7), canone: +z.canone || 0 })) : undefined,
    rinnovi: Array.isArray(x.rinnovi) ? (x.rinnovi as Grezzo[]).filter(z => z && z.al).map(z => ({ data: str(z.data), dal: str(z.dal), al: str(z.al), tipo: z.tipo === 'proroga' ? 'proroga' as const : 'rinnovo' as const })) : undefined,
    variazioni: Array.isArray(x.variazioni) ? (x.variazioni as Grezzo[]).filter(z => z && typeof z === 'object').map(z => ({
      id: str(z.id) || uid(), data: str(z.data), tipo: z.tipo === 'cessione' ? 'cessione' as const : 'subentro' as const,
      parte: z.parte === 'locatore' ? 'locatore' as const : 'conduttore' as const,
      causa: CAUSE_SUBENTRO.some(k => k.key === z.causa) ? z.causa as CausaSubentro : null,
      uscenti: Array.isArray(z.uscenti) ? z.uscenti.map(str).filter(Boolean) : [],
      entranti: Array.isArray(z.entranti) ? z.entranti.map(str).filter(Boolean) : [],
      corrispettivo: numN(z.corrispettivo),
    })) : undefined,
    cessatoIl: /^\d{4}-\d{2}-\d{2}$/.test(str(x.cessatoIl)) ? str(x.cessatoIl) : undefined,
    risolto: x.risolto === true ? true : undefined,
    adempimenti: Array.isArray(x.adempimenti) ? (x.adempimenti as Grezzo[]).map(a => adempimento(a)) : [],
    storico: Array.isArray(x.storico) ? (x.storico as Grezzo[]).map(s => ({ data: str(s.data), testo: str(s.testo) })) : [],
  };
}
function gestione(g: Grezzo): GestioneContratto {
  return {
    attiva: g.attiva !== false, incassa: g.incassa === 'proprietario' ? 'proprietario' : 'agenzia',
    compensoTipo: g.compensoTipo === 'fisso' ? 'fisso' : 'percentuale', compenso: Math.max(0, +g.compenso || 0),
    giorno: Math.max(1, Math.min(28, Math.round(+g.giorno || 5))),
    dal: /^\d{4}-\d{2}$/.test(str(g.dal)) ? str(g.dal) : new Date().toISOString().slice(0, 7),
  };
}
export function normalizzaLoc(x: unknown): Locazioni {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const arr = (k: string): Grezzo[] => (Array.isArray(o[k]) ? o[k] : []);
  return {
    proprietari: arr('proprietari').map(soggetto),
    inquilini: arr('inquilini').map(soggetto),
    immobili: arr('immobili').map(immobile),
    contratti: arr('contratti').map(contratto),
  };
}
export const normalizza = { soggetto, immobile, contratto };
// ---------- Etichette e ricerche ----------
export const indirizzoImmobile = (m: Immobile | null | undefined) => m ? [m.indirizzo, m.civico].filter(Boolean).join(' ') : '—';
/** Indirizzo seguito dal nome personalizzato, per elenchi e scelte (non per i documenti). */
export const indirizzoConNome = (m: Immobile | null | undefined) => m ? [indirizzoImmobile(m), m.nome?.trim()].filter(Boolean).join(' · ') : '—';
export const etichettaImmobile = (m: Immobile | null | undefined) => m ? `${indirizzoImmobile(m)}${m.comune ? ', ' + m.comune : ''}` : 'Immobile non trovato';
/** Elenco di nomi leggibile: "A", "A e B", "A, B e C". */
export function elencoNomi(xs: (Soggetto | null | undefined)[], vuoto = '—') {
  const n = xs.filter((x): x is Soggetto => !!x).map(x => x.nome || 'Senza nome');
  return !n.length ? vuoto : n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}`;
}
/** Proprietari dell'immobile con la loro quota (in %). */
export function proprietariDi(loc: Locazioni, imm: Immobile | null | undefined): { s: Soggetto; quota: number }[] {
  return (imm?.proprietari || []).flatMap(q => {
    const s = loc.proprietari.find(p => p.id === q.id);
    return s ? [{ s, quota: q.quota }] : [];
  });
}
export const inquiliniDi = (loc: Locazioni, c: Contratto | null | undefined) => (c?.inquilini || []).map(id => loc.inquilini.find(t => t.id === id)).filter((t): t is Soggetto => !!t);
export const haProprietario = (imm: Immobile, id: string) => imm.proprietari.some(q => q.id === id);
export const haInquilino = (c: Contratto, id: string) => c.inquilini.includes(id);
/** Etichetta di quota: "50%", "33,33%". */
export const fmtQuota = (q: number) => `${String(Math.round(q * 100) / 100).replace('.', ',')}%`;
export const sommaQuote = (qs: QuotaProprieta[]) => Math.round(qs.reduce((a, q) => a + (+q.quota || 0), 0) * 100) / 100;
/** Quote uguali che sommano 100 (l'ultimo assorbe l'arrotondamento). */
export function quoteUguali(ids: string[]): QuotaProprieta[] {
  const base = Math.floor((100 / Math.max(1, ids.length)) * 100) / 100;
  return ids.map((id, i) => ({ id, quota: i === ids.length - 1 ? Math.round((100 - base * (ids.length - 1)) * 100) / 100 : base }));
}
export type Contesto = ReturnType<typeof contesto>;
export function contesto(loc: Locazioni, c: Contratto) {
  const imm = loc.immobili.find(m => m.id === c.immobileId);
  const props = proprietariDi(loc, imm).map(x => x.s);
  const inqs = inquiliniDi(loc, c);
  // prop/inq: primo intestatario; propNomi/inqNomi: tutti, per le etichette
  return { imm, props, inqs, prop: props[0], inq: inqs[0], propNomi: elencoNomi(props), inqNomi: elencoNomi(inqs) };
}
/** Adempimento con il suo contratto e il contesto (immobile, parti). */
export interface AdRef extends Contesto {
  a: Adempimento;
  c: Contratto;
}
export function labelAdempimento(cfg: LocazioniCfg, a: Adempimento) {
  if (a.tipo === 'custom')
    return a.etichetta || 'Adempimento';
  return cfg.adempimenti.find(t => t.key === a.tipo)?.label || TIPI_ADEMPIMENTO_DEFAULT.find(t => t.key === a.tipo)?.label || a.etichetta || a.tipo;
}
export const STATO_AD: Record<StatoAdempimento, { label: string; color: string; bg: string }> = {
  da_fare: { label: 'Da fare', color: 'var(--ink-600)', bg: 'var(--paper-100)' },
  in_corso: { label: 'In corso', color: 'var(--info)', bg: 'var(--info-bg)' },
  completato: { label: 'Completato', color: 'var(--success)', bg: 'var(--success-bg)' },
};
export type ChiaveUrgenza = 'scadute' | 'settimana' | 'mese' | 'prossime' | 'completate';
export const GRUPPI_URGENZA: { key: ChiaveUrgenza; label: string; color: string }[] = [
  { key: 'scadute', label: 'Scadute', color: 'var(--danger)' },
  { key: 'settimana', label: 'Questa settimana', color: 'var(--warning)' },
  { key: 'mese', label: 'Entro il mese', color: 'var(--info)' },
  { key: 'prossime', label: 'Prossime', color: 'var(--ink-500)' },
  { key: 'completate', label: 'Completate', color: 'var(--success)' },
];
/** Urgenza: giorni residui rispetto a oggi (<0 scaduto; 0 oggi; ≤7 settimana; ≤30 mese). */
export function urgenza(a: Adempimento, today: string): { key: ChiaveUrgenza; label: string; color: string; giorni: number } {
  const d = days(today, a.scadenza);
  if (a.stato === 'completato')
    return { key: 'completate', label: a.completatoIl ? `Completato il ${fmtD(a.completatoIl)}` : 'Completato', color: 'var(--success)', giorni: d };
  if (d < 0)
    return { key: 'scadute', label: `${-d} gg di ritardo`, color: 'var(--danger)', giorni: d };
  if (d === 0)
    return { key: 'settimana', label: 'Oggi', color: 'var(--danger)', giorni: d };
  if (d <= 7)
    return { key: 'settimana', label: d === 1 ? 'Domani' : `Tra ${d} gg`, color: 'var(--warning)', giorni: d };
  if (d <= 30)
    return { key: 'mese', label: `Tra ${d} gg`, color: 'var(--info)', giorni: d };
  return { key: 'prossime', label: `Tra ${d} gg`, color: 'var(--ink-500)', giorni: d };
}
/** «Cessato il …» (o «Risolto il …» per la risoluzione anticipata) con la data di fine effettiva. */
export function etichettaCessato(c: Contratto) {
  const fine = fineContratto(c);
  return `${c.risolto ? 'Risolto' : 'Cessato'}${fine ? ` il ${fmtD(fine)}` : ''}`;
}
/** Stato sintetico del contratto (badge nel dettaglio e negli elenchi). */
export function statoContratto(c: Contratto, today: string) {
  if (c.stato === 'cessato')
    return { label: etichettaCessato(c), color: 'var(--ink-500)', bg: 'var(--paper-100)' };
  const aperti = c.adempimenti.filter(a => a.stato !== 'completato');
  if (aperti.some(a => a.scadenza < today))
    return { label: 'Scadenze in ritardo', color: 'var(--danger)', bg: 'var(--danger-bg)' };
  if ((c.scadenza && days(today, c.scadenza) <= 90) || aperti.some(a => days(today, a.scadenza) <= 7))
    return { label: 'In scadenza', color: 'var(--warning)', bg: 'var(--warning-bg)' };
  return { label: 'In regola', color: 'var(--success)', bg: 'var(--success-bg)' };
}
export function tuttiAdempimenti(loc: Locazioni): AdRef[] {
  const out: AdRef[] = [];
  loc.contratti.forEach(c => {
    const ctx = contesto(loc, c);
    c.adempimenti.forEach(a => out.push({ a, c, ...ctx }));
  });
  return out;
}
export function nextRifContratto(contratti: Contratto[]) {
  const n = Math.max(0, ...contratti.map(c => parseInt(c.rif.replace(/\D/g, '')) || 0));
  return `Rif. ${n + 1}`;
}
/** Impostazioni del registro del contratto; se non indicate si deducono da tipo di contratto e categoria dell'immobile. */
export function registroContratto(c: Contratto, imm: Immobile | null | undefined): NonNullable<Contratto['registro']> {
  if (c.registro)
    return c.registro;
  const t = c.tipo.toLowerCase();
  const cat = (imm?.categoria || categoriaPerTipologia(imm?.tipologia || '') || '').toUpperCase();
  const abit = cat ? cat.startsWith('A/') && cat !== 'A/10' : !/commerc|negozio|uffic|box|garage|capannon/.test(t);
  return { tipo: abit && !/commerc/.test(t) ? 'abitativo' : 'non_abitativo', concordato: /3\s*\+\s*2|concordat|student/.test(t), unica: false };
}
/** Durata del contratto in mesi (senza scadenza: 12). */
export const durataMesi = (c: Contratto) => {
  if (!c.inizio || !c.scadenza || c.scadenza <= c.inizio)
    return 12;
  return Math.max(1, mesiTra(c.inizio, addDays(c.scadenza, 1)));
};
/**
 * Imposta di registro di un adempimento, con i parametri fiscali: registrazione e annualità arrotondate all'euro
 * (minimo solo sulla prima, concordato e unica soluzione); proroga sulla prima annualità del nuovo periodo;
 * cessione e risoluzione con l'importo fissato quando sono state registrate. Con la cedolare secca solo la cessione paga.
 */
export function impostaAdempimento(c: Contratto, a: Adempimento, imm: Immobile | null | undefined, P: ParametriFiscali = PARAMETRI_DEFAULT) {
  if (!TIPI_CON_IMPOSTA.includes(a.tipo))
    return null;
  if (a.importo != null && (a.tipo === 'cessione' || a.tipo === 'risoluzione' || a.tipo === 'proroga'))
    return a.importo;
  if (a.tipo === 'cessione')
    return registroCessione({}, P).imposta;
  if (c.cedolare)
    return a.tipo === 'risoluzione' || a.tipo === 'proroga' ? 0 : null;
  if (a.tipo === 'risoluzione')
    return registroRisoluzione({}, P).imposta;
  if (!(c.canone > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(c.inizio) || !/^\d{4}-\d{2}-\d{2}$/.test(a.scadenza))
    return null;
  const rg = registroContratto(c, imm);
  if (a.tipo === 'proroga') {
    // periodo di proroga che inizia subito prima della scadenza del versamento (altrimenti l'ultimo registrato)
    const rr = c.rinnovi || [];
    const r = [...rr].reverse().find(z => z.dal && z.dal <= a.scadenza) || rr[rr.length - 1];
    const mesi = r ? Math.max(1, mesiTra(r.dal, addDays(r.al, 1))) : 12;
    return registroProroga({ canoneAnnuo: c.canone * 12, mesi, tipo: rg.tipo, concordato: rg.concordato }, P).imposta;
  }
  const r = registroLocazione({ canoneAnnuo: c.canone * 12, durataMesi: durataMesi(c), tipo: rg.tipo, concordato: rg.concordato, unica: rg.unica, dataRegistrazione: c.inizio }, P);
  if (a.tipo === 'registrazione')
    return r.impostaRegistrazione;
  // annualità che inizia nell'anniversario precedente la scadenza del versamento
  const k = Math.max(1, Math.min(r.annualita.length, Math.floor(mesiTra(c.inizio, a.scadenza) / 12) + 1));
  return r.annualita[k - 1].imposta;
}
// ---------- Operazioni ----------
export function nuovoAdempimento(extra: Partial<Adempimento> = {}): Adempimento {
  return { id: uid(), tipo: 'comunicazione', etichetta: '', scadenza: '', stato: 'da_fare', completatoIl: null, note: '', ...extra };
}
/** Prima annualità successiva a `dopo` (anniversario della decorrenza), entro la scadenza. */
export function prossimaAnnualita(c: Pick<Contratto, 'inizio' | 'scadenza'>, dopo: string) {
  if (!c.inizio)
    return null;
  const [y, m, d] = c.inizio.split('-').map(Number);
  for (let k = 1; k < 100; k++) {
    const dt = new Date(y + k, m - 1, d);
    const iso = `${String(dt.getFullYear()).padStart(4, '0')}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    if (c.scadenza && iso >= c.scadenza)
      return null;
    if (iso > dopo)
      return iso;
  }
  return null;
}
/** Adempimenti proposti alla creazione di un contratto. */
export function adempimentiIniziali(c: Contratto, cfg: LocazioniCfg, today: string): Adempimento[] {
  const out: Adempimento[] = [];
  const registrato = !!c.codiceReg.trim();
  out.push(nuovoAdempimento({
    tipo: 'registrazione', scadenza: slittaAlLavorativo(addDays(c.inizio || today, cfg.giorniRegistrazione)),
    stato: registrato ? 'completato' : 'da_fare', completatoIl: registrato ? today : null,
    note: registrato ? '' : `Da registrare presso l'Agenzia delle Entrate entro ${cfg.giorniRegistrazione} giorni`,
  }));
  if (!c.cedolare && !c.registro?.unica) {
    // il versamento dell'annualità scade N giorni dopo l'anniversario (sabati e festivi slittano)
    const ann = prossimaAnnualita(c, addDays(today < c.inizio ? c.inizio : today, -cfg.giorniRegistrazione - 1));
    if (ann)
      out.push(nuovoAdempimento({ tipo: 'imposta', scadenza: scadenzaAnnualita(ann, cfg.giorniRegistrazione), note: `Versamento annualità ${ann.slice(0, 4)} (F24 Elide), entro ${cfg.giorniRegistrazione} giorni dall'anniversario` }));
  }
  // termine già passato (contratto inserito in ritardo): nessun promemoria, la disdetta non è più possibile
  const t = terminiDisdetta(c, cfg);
  if (t && t.termine >= today)
    out.push(adempimentoDisdetta(t));
  if (c.scadenza)
    out.push(nuovoAdempimento({ tipo: 'scadenza', scadenza: c.scadenza, note: 'Verificare le intenzioni di rinnovo o disdetta' }));
  return out;
}

// ---------- Disdetta, rinnovi e proroghe ----------

/** Regola del tipo di contratto: per nome, oppure per somiglianza (4+4, 3+2, transitorio, commerciale…). */
export function regolaContratto(cfg: LocazioniCfg, tipo: string): RegolaContratto | null {
  const t = tipo.trim().toLowerCase();
  if (!t)
    return null;
  const esatta = cfg.regole.find(r => r.tipo.trim().toLowerCase() === t);
  if (esatta)
    return esatta;
  const chiavi: [RegExp, RegExp][] = [
    [/4\s*\+\s*4/, /4\s*\+\s*4/], [/3\s*\+\s*2|concordat/, /3\s*\+\s*2|concordat/], [/transitor/, /transitor/],
    [/6\s*\+\s*6|commerc|divers/, /6\s*\+\s*6|commerc|divers/], [/foresteria/, /foresteria/], [/box|garage|autorimessa/, /box|garage|autorimessa/],
  ];
  for (const [delTipo, dellaRegola] of chiavi) {
    if (delTipo.test(t)) {
      const r = cfg.regole.find(x => dellaRegola.test(x.tipo.toLowerCase()));
      if (r)
        return r;
    }
  }
  return null;
}

/** Termine entro cui inviare la disdetta per la scadenza attuale del contratto (null se non c'è una regola o una scadenza). */
export function terminiDisdetta(c: Pick<Contratto, 'tipo' | 'scadenza' | 'rinnovi'>, cfg: LocazioniCfg) {
  const regola = regolaContratto(cfg, c.tipo);
  if (!regola || !/^\d{4}-\d{2}-\d{2}$/.test(c.scadenza))
    return null;
  const prima = !(c.rinnovi || []).length;
  return { regola, prima, termine: aggiungiMesi(c.scadenza, -regola.mesi), nota: prima ? regola.primaScadenza : regola.scadenzeSuccessive };
}

const adempimentoDisdetta = (t: NonNullable<ReturnType<typeof terminiDisdetta>>) => nuovoAdempimento({
  tipo: 'disdetta', scadenza: t.termine,
  note: `${t.regola.mesi} ${t.regola.mesi === 1 ? 'mese' : 'mesi'} di preavviso${t.prima ? ' (prima scadenza)' : ''}. ${t.nota}`,
});

/** Imposta della proroga dal `dal` al `al` (prima annualità del periodo, con il minimo; 0 con la cedolare). */
function impostaProroga(c: Contratto, dal: string, al: string, P: ParametriFiscali, imm?: Immobile | null) {
  if (c.cedolare)
    return 0;
  if (!(c.canone > 0))
    return null;
  const rg = registroContratto(c, imm);
  return registroProroga({ canoneAnnuo: c.canone * 12, mesi: Math.max(1, mesiTra(dal, addDays(al, 1))), tipo: rg.tipo, concordato: rg.concordato }, P).imposta;
}

/**
 * Rinnovo o proroga: sposta la scadenza, chiude gli adempimenti della scadenza precedente, crea la comunicazione
 * all'Agenzia delle Entrate (entro N giorni dalla vecchia scadenza) e quelli della nuova scadenza.
 */
export function rinnovaContratto(c: Contratto, cfg: LocazioniCfg, today: string, opz: { al: string; tipo: 'rinnovo' | 'proroga' }, P: ParametriFiscali = PARAMETRI_DEFAULT, imm?: Immobile | null): Contratto {
  const dal = addDays(c.scadenza, 1);
  const rinnovi = [...(c.rinnovi || []), { data: today, dal, al: opz.al, tipo: opz.tipo }];
  const chiusi = ['scadenza', 'disdetta', 'proroga'];
  let adempimenti = c.adempimenti.map(a => (chiusi.includes(a.tipo) && a.stato !== 'completato' ? { ...a, stato: 'completato' as const, completatoIl: today } : a));
  adempimenti.push(nuovoAdempimento({
    tipo: 'proroga', scadenza: slittaAlLavorativo(addDays(c.scadenza, cfg.giorniRegistrazione)),
    note: c.cedolare
      ? `Comunicare ${opz.tipo === 'proroga' ? 'la proroga' : 'il rinnovo'} all'Agenzia delle Entrate con il modello RLI (cedolare secca: nessuna imposta)`
      : `Comunicare ${opz.tipo === 'proroga' ? 'la proroga' : 'il rinnovo'} con il modello RLI e versare l'imposta di registro (F24 Elide, codice ${P.codici.proroga})`,
    importo: impostaProroga(c, dal, opz.al, P, imm),
  }));
  const x: Contratto = { ...c, scadenza: opz.al, rinnovi, adempimenti };
  const t = terminiDisdetta(x, cfg);
  if (t && t.termine >= today)
    adempimenti.push(adempimentoDisdetta(t));
  adempimenti.push(nuovoAdempimento({ tipo: 'scadenza', scadenza: opz.al, note: 'Verificare le intenzioni di rinnovo o disdetta' }));
  // imposta annuale: riprende con l'annualità successiva se non ce n'è una aperta
  // (la prima annualità del nuovo periodo si paga con la proroga stessa)
  if (!c.cedolare && !c.registro?.unica && !adempimenti.some(a => a.tipo === 'imposta' && a.stato !== 'completato')) {
    const ann = prossimaAnnualita(x, [dal, addDays(today, -cfg.giorniRegistrazione - 1)].sort()[1]);
    if (ann)
      adempimenti.push(nuovoAdempimento({ tipo: 'imposta', scadenza: scadenzaAnnualita(ann, cfg.giorniRegistrazione), note: `Versamento annualità ${ann.slice(0, 4)} (F24 Elide), entro ${cfg.giorniRegistrazione} giorni dall'anniversario` }));
  }
  adempimenti = adempimenti.sort((a, b) => a.scadenza.localeCompare(b.scadenza));
  const anni = Math.round(mesiTra(dal, addDays(opz.al, 1)) / 12 * 10) / 10;
  return {
    ...x, adempimenti, stato: 'attivo',
    storico: [...c.storico, { data: today, testo: `${opz.tipo === 'proroga' ? 'Proroga' : 'Rinnovo'} dal ${fmtD(dal)} al ${fmtD(opz.al)}${anni ? ` (${String(anni).replace('.', ',')} ${anni === 1 ? 'anno' : 'anni'})` : ''}` }],
  };
}

// ---------- Cessioni, subentri e risoluzione ----------

/** Cause del subentro con la tipologia del modello RLI e la parte a cui si applicano. */
export const CAUSE_SUBENTRO: { key: CausaSubentro; label: string; rli: number; parti: ParteVariazione[] }[] = [
  { key: 'decesso', label: 'Decesso', rli: 1, parti: ['locatore', 'conduttore'] },
  { key: 'vendita', label: "Vendita o donazione dell'immobile", rli: 2, parti: ['locatore'] },
  { key: 'separazione', label: 'Separazione o divorzio (casa assegnata)', rli: 6, parti: ['conduttore'] },
  { key: 'trasformazione', label: 'Trasformazione della società', rli: 3, parti: ['locatore', 'conduttore'] },
  { key: 'fusione', label: 'Fusione di società', rli: 4, parti: ['locatore', 'conduttore'] },
  { key: 'scissione', label: 'Scissione di società', rli: 5, parti: ['locatore', 'conduttore'] },
  { key: 'altro', label: 'Altro caso', rli: 6, parti: ['locatore', 'conduttore'] },
];

/** Nomi delle persone (proprietari o inquilini) separati da virgola. */
const nomiDi = (xs: Soggetto[], ids: string[]) => ids.map(id => xs.find(s => s.id === id)?.nome || '—').join(', ');

/** Quote dei proprietari dopo il subentro: la quota di chi esce va divisa in parti uguali tra chi entra. */
export function quoteDopoSubentro(attuali: QuotaProprieta[], uscenti: string[], entranti: string[]): QuotaProprieta[] {
  const daDividere = attuali.filter(q => uscenti.includes(q.id)).reduce((t, q) => t + q.quota, 0);
  const resto = attuali.filter(q => !uscenti.includes(q.id)).map(q => ({ ...q }));
  if (!entranti.length)
    return resto;
  const parte = Math.floor((daDividere / entranti.length) * 100) / 100;
  entranti.forEach((id, i) => {
    const quota = i === entranti.length - 1 ? Math.round((daDividere - parte * (entranti.length - 1)) * 100) / 100 : parte;
    const gia = resto.find(q => q.id === id);
    if (gia)
      gia.quota = Math.round((gia.quota + quota) * 100) / 100;
    else
      resto.push({ id, quota });
  });
  return resto;
}

/**
 * Registra una cessione o un subentro: aggiorna i conduttori del contratto (o i proprietari dell'immobile),
 * scrive lo storico e crea l'adempimento RLI entro N giorni dall'evento. La cessione paga l'imposta fissa
 * o il 2% del corrispettivo (anche con la cedolare); il subentro non paga imposta. Se cambia il locatore,
 * un promemoria ricorda l'opzione per la cedolare secca del nuovo proprietario.
 */
export function variaParti(loc: Locazioni, cid: string, v: Omit<VariazioneParti, 'id'>, cfg: LocazioniCfg, today: string, P: ParametriFiscali = PARAMETRI_DEFAULT): Locazioni {
  const c = loc.contratti.find(x => x.id === cid);
  if (!c || !v.uscenti.length || !v.entranti.length)
    return loc;
  const imm = loc.immobili.find(m => m.id === c.immobileId);
  const locatore = v.parte === 'locatore';
  const elenco = locatore ? loc.proprietari : loc.inquilini;
  const da = nomiDi(elenco, v.uscenti), a = nomiDi(elenco, v.entranti);
  const scadenza = slittaAlLavorativo(addDays(v.data, cfg.giorniRegistrazione));
  const causa = CAUSE_SUBENTRO.find(k => k.key === v.causa);
  const chi = locatore ? 'locatore' : 'conduttore';
  const corr = v.tipo === 'cessione' && v.corrispettivo && v.corrispettivo > 0 ? v.corrispettivo : null;
  const nuovi: Adempimento[] = [];
  let testo: string;
  if (v.tipo === 'cessione') {
    const imp = registroCessione({ corrispettivo: corr }, P).imposta;
    testo = `Cessione del contratto (${chi}) dal ${fmtD(v.data)}: da ${da} a ${a}${corr ? `, corrispettivo € ${numIt(corr, 2)}` : ', senza corrispettivo'}`;
    nuovi.push(nuovoAdempimento({
      tipo: 'cessione', scadenza, importo: imp,
      note: `RLI quadro A codice 3 (cessione), cedente ${da}, cessionario ${a}. Imposta con F24 Elide, codice ${P.codici.cessione}, dovuta anche con la cedolare secca`,
    }));
  }
  else {
    testo = `Subentro del ${chi} dal ${fmtD(v.data)}${causa ? ` (${causa.label.toLowerCase()})` : ''}: ${a} al posto di ${da}`;
    nuovi.push(nuovoAdempimento({
      tipo: 'subentro', scadenza,
      note: `RLI quadro A codice 6 (subentro)${causa ? `, tipologia ${causa.rli} (${causa.label.toLowerCase()})` : ''}: ${a} al posto di ${da}. Nessuna imposta da versare`,
    }));
    if (locatore)
      nuovi.push(nuovoAdempimento({
        tipo: 'cedolare', scadenza,
        note: `Il nuovo locatore (${a}) può scegliere la cedolare secca con il modello RLI entro ${cfg.giorniRegistrazione} giorni dal subentro${c.cedolare ? ': senza opzione la cedolare non vale per la sua quota' : ''}`,
      }));
  }
  const variazione: VariazioneParti = { ...v, id: uid(), corrispettivo: corr };
  const inquilini = locatore ? c.inquilini : (() => {
    const pos = Math.max(0, c.inquilini.findIndex(id => v.uscenti.includes(id)));
    const resto = c.inquilini.filter(id => !v.uscenti.includes(id) && !v.entranti.includes(id));
    return [...resto.slice(0, pos), ...v.entranti, ...resto.slice(pos)];
  })();
  const nc: Contratto = {
    ...c, inquilini,
    variazioni: [...(c.variazioni || []), variazione],
    adempimenti: [...c.adempimenti, ...nuovi].sort((x, y) => x.scadenza.localeCompare(y.scadenza)),
    storico: [...c.storico, { data: today, testo }],
  };
  return {
    ...loc,
    contratti: loc.contratti.map(x => (x.id === cid ? nc : x)),
    immobili: locatore && imm ? loc.immobili.map(m => (m.id === imm.id ? { ...m, proprietari: quoteDopoSubentro(m.proprietari, v.uscenti, v.entranti) } : m)) : loc.immobili,
  };
}

/**
 * Cessazione del contratto alla data indicata. Se è una risoluzione anticipata crea la comunicazione RLI
 * entro N giorni (imposta fissa, nulla con la cedolare) e toglie i promemoria da fare successivi
 * (annualità, ISTAT, disdetta, scadenza, proroga).
 */
export function cessaContratto(c: Contratto, cfg: LocazioniCfg, today: string, opz: { data: string; anticipata: boolean }, P: ParametriFiscali = PARAMETRI_DEFAULT): Contratto {
  const futuri = ['imposta', 'istat', 'disdetta', 'scadenza', 'proroga'];
  let adempimenti = c.adempimenti;
  if (opz.anticipata) {
    adempimenti = adempimenti.filter(a => !(a.stato === 'da_fare' && futuri.includes(a.tipo) && a.scadenza > opz.data));
    const imp = c.cedolare ? 0 : registroRisoluzione({}, P).imposta;
    adempimenti = [...adempimenti, nuovoAdempimento({
      tipo: 'risoluzione', scadenza: slittaAlLavorativo(addDays(opz.data, cfg.giorniRegistrazione)), importo: imp,
      note: c.cedolare
        ? `Comunicare la risoluzione con il modello RLI (cedolare secca: nessuna imposta)`
        : `Comunicare la risoluzione con il modello RLI e versare l'imposta (F24 Elide, codice ${P.codici.risoluzione})${c.registro?.unica ? ". Imposta pagata in unica soluzione: chiedere il rimborso delle annualità intere non godute" : ''}`,
    })].sort((x, y) => x.scadenza.localeCompare(y.scadenza));
  }
  return {
    ...c, stato: 'cessato', cessatoIl: opz.data, risolto: opz.anticipata || undefined, adempimenti,
    storico: [...c.storico, { data: today, testo: `Contratto segnato come cessato il ${fmtD(opz.data)}${opz.anticipata ? ' (risoluzione anticipata)' : ''}` }],
  };
}

/**
 * Risoluzione già comunicata all'Agenzia delle Entrate (letta dalla ricevuta): contratto cessato alla data,
 * adempimento di risoluzione completato e promemoria successivi tolti. «Risolto» se la data non è la scadenza.
 */
export function registraRisoluzione(c: Contratto, data: string, comunicataIl: string | null, today: string): Contratto {
  const futuri = ['imposta', 'istat', 'disdetta', 'scadenza', 'proroga'];
  const il = comunicataIl || data;
  const adempimenti = [
    ...c.adempimenti.filter(a => !(a.stato !== 'completato' && futuri.includes(a.tipo) && a.scadenza > data)),
    nuovoAdempimento({ tipo: 'risoluzione', scadenza: il, stato: 'completato', completatoIl: il, note: `Risoluzione al ${fmtD(data)}${comunicataIl ? ` comunicata il ${fmtD(comunicataIl)}` : ''} (da ricevuta)` }),
  ].sort((x, y) => x.scadenza.localeCompare(y.scadenza));
  return {
    ...c, stato: 'cessato', cessatoIl: data, risolto: data !== c.scadenza || undefined, adempimenti,
    storico: [...c.storico, { data: il > today ? today : il, testo: `Risoluzione al ${fmtD(data)} (da ricevuta dell'Agenzia delle Entrate)` }],
  };
}

/** Riattiva un contratto cessato (gli adempimenti tolti alla risoluzione non vengono ricreati). */
export function riattivaContratto(c: Contratto, today: string): Contratto {
  return { ...c, stato: 'attivo', cessatoIl: undefined, risolto: undefined, storico: [...c.storico, { data: today, testo: 'Contratto riattivato' }] };
}

/**
 * Allinea i dati salvati con versioni precedenti: imposta annuale con la scadenza nell'anniversario (prima della 2.10)
 * spostata a N giorni dopo; promemoria della disdetta per i contratti attivi che non ce l'hanno.
 */
/** Fine effettiva del contratto: la scadenza o, se è stato segnato cessato prima, il giorno in cui è stato segnato. */
export function fineContratto(c: Contratto): string {
  if (c.stato !== 'cessato')
    return c.scadenza;
  if (c.cessatoIl)
    return !c.scadenza || c.cessatoIl < c.scadenza ? c.cessatoIl : c.scadenza;
  const segnato = [...c.storico].reverse().find(s => /segnato come cessato/i.test(s.testo))?.data;
  return segnato && (!c.scadenza || segnato < c.scadenza) ? segnato : c.scadenza;
}

/** Data del primo conguaglio delle spese: quella impostata o 12 mesi dopo l'inizio. */
export function primoConguaglio(c: Contratto): string | null {
  if (c.conguaglioDal)
    return c.conguaglioDal;
  return /^\d{4}-\d{2}-\d{2}$/.test(c.inizio) ? aggiungiMesi(c.inizio, 12) : null;
}

export interface PeriodoConguaglio {
  /** Anno della data del conguaglio. */
  anno: number;
  /** Data prevista del conguaglio. */
  data: string;
  /** Periodo coperto: i 12 mesi che finiscono il giorno prima (il primo parte dall'inizio del contratto). */
  dal: string;
  al: string;
}

/** Annualità di conguaglio iniziate fino a oggi (o fino alla fine del contratto), dalla più vecchia. */
export function periodiConguaglio(c: Contratto, today: string): PeriodoConguaglio[] {
  const primo = primoConguaglio(c);
  if (!primo)
    return [];
  const fine = fineContratto(c);
  const limite = fine && fine < today ? fine : today;
  const out: PeriodoConguaglio[] = [];
  for (let k = 0; k < 200; k++) {
    const data = aggiungiMesi(primo, 12 * k);
    const dal = k === 0 ? c.inizio : aggiungiMesi(primo, 12 * (k - 1));
    if (dal > limite)
      break;
    const fineP = aggiungiGiorni(data, -1);
    const al = fine && fine < fineP ? fine : fineP;
    if (al >= dal)
      out.push({ anno: +data.slice(0, 4), data, dal, al });
  }
  return out;
}

/** Promemoria di un conguaglio: alla data prevista, o 30 giorni dopo la fine se il contratto termina prima. */
export const scadenzaConguaglio = (p: PeriodoConguaglio) => (p.al < aggiungiGiorni(p.data, -1) ? aggiungiGiorni(p.al, 30) : p.data);
export const promemoriaDi = (a: Adempimento, p: PeriodoConguaglio) => a.tipo === 'conguaglio' && (a.note.includes(fmtD(p.dal)) || a.scadenza === scadenzaConguaglio(p));

/** Data di uscita della 2.12.0: i promemoria di disdetta scaduti prima di questa data li aveva creati l'allineamento. */
const DISDETTE_2_12 = '2026-12-12';
export function allineaLocazioni(loc: Locazioni, cfg: LocazioniCfg, today: string): { loc: Locazioni; modifiche: number } {
  let modifiche = 0;
  const contratti = loc.contratti.map(c => {
    let x = c;
    const mmgg = c.inizio.slice(5);
    if (/^\d{4}-\d{2}-\d{2}$/.test(c.inizio) && !c.registro?.unica) {
      const adempimenti = c.adempimenti.map(a => {
        if (a.tipo !== 'imposta' || a.stato === 'completato' || a.scadenza.slice(5) !== mmgg || a.scadenza <= c.inizio)
          return a;
        modifiche++;
        return { ...a, scadenza: scadenzaAnnualita(a.scadenza, cfg.giorniRegistrazione) };
      });
      if (adempimenti.some((a, i) => a !== c.adempimenti[i]))
        x = { ...x, adempimenti };
    }
    // 2.12.0 aggiungeva il promemoria anche con il termine già passato: si tolgono quelli mai toccati
    const vecchi = x.adempimenti.filter(a => a.tipo === 'disdetta' && a.stato === 'da_fare' && a.scadenza < today && a.scadenza < DISDETTE_2_12 && /di preavviso/.test(a.note));
    if (vecchi.length) {
      modifiche += vecchi.length;
      x = { ...x, adempimenti: x.adempimenti.filter(a => !vecchi.includes(a)) };
    }
    // promemoria del conguaglio spese dell'annualità in corso (non per quelle il cui conguaglio è già passato)
    if (x.accontoSpese) {
      const p = periodiConguaglio(x, today).at(-1);
      if (p && scadenzaConguaglio(p) >= today && !x.conguagli?.some(k => k.anno === p.anno && k.regolatoIl) && !x.adempimenti.some(a => promemoriaDi(a, p))) {
        modifiche++;
        x = { ...x, adempimenti: [...x.adempimenti, nuovoAdempimento({ tipo: 'conguaglio', scadenza: scadenzaConguaglio(p), note: `Conguaglio spese dal ${fmtD(p.dal)} al ${fmtD(p.al)}: inserire le spese effettive e consegnare il prospetto all'inquilino` })] };
      }
    }
    const t = x.stato === 'attivo' && x.scadenza >= today ? terminiDisdetta(x, cfg) : null;
    if (t && t.termine >= today && !x.adempimenti.some(a => a.tipo === 'disdetta' && (a.stato !== 'completato' || a.scadenza >= t.termine))) {
      modifiche++;
      x = { ...x, adempimenti: [...x.adempimenti, adempimentoDisdetta(t)] };
    }
    return x;
  });
  return { loc: modifiche ? { ...loc, contratti } : loc, modifiche };
}

/** Canone mensile in vigore in un mese (AAAA-MM), dallo storico dei canoni. */
export function canoneAl(c: Pick<Contratto, 'canone' | 'canoni'>, mese: string) {
  let v: number | null = null;
  for (const x of [...(c.canoni || [])].sort((a, b) => a.dal.localeCompare(b.dal)))
    if (x.dal <= mese)
      v = x.canone;
  return v ?? c.canone;
}
const prossimo = (s: StatoAdempimento): StatoAdempimento => (s === 'da_fare' ? 'in_corso' : s === 'in_corso' ? 'completato' : 'da_fare');
/**
 * Cambia lo stato di un adempimento (senza `stato`: ciclo Da fare → In corso → Completato).
 * Al completamento scrive lo storico e, per i tipi annuali, crea l'annualità successiva.
 */
export function cambiaStato(c: Contratto, aid: string, cfg: LocazioniCfg, today: string, stato?: StatoAdempimento): Contratto {
  const a = c.adempimenti.find(x => x.id === aid);
  if (!a)
    return c;
  const next = stato ?? prossimo(a.stato);
  if (next === a.stato)
    return c;
  const label = labelAdempimento(cfg, a);
  let adempimenti = c.adempimenti.map(x => (x.id === aid ? { ...x, stato: next, completatoIl: next === 'completato' ? today : null } : x));
  let storico = c.storico;
  if (next === 'completato') {
    storico = [...storico, { data: today, testo: `${label} — completato` }];
    if (cfg.ricorrenti && RICORRENTI.includes(a.tipo) && c.stato === 'attivo') {
      const ann = prossimaAnnualita(c, a.scadenza);
      const succ = ann && a.tipo === 'imposta' ? scadenzaAnnualita(ann, cfg.giorniRegistrazione) : ann;
      const note = ann && a.tipo === 'imposta' ? a.note.replace(/annualità \d{4}/, `annualità ${ann.slice(0, 4)}`) : a.note;
      if (succ && !c.adempimenti.some(x => x.tipo === a.tipo && x.scadenza === succ)) {
        adempimenti = [...adempimenti, nuovoAdempimento({ tipo: a.tipo, scadenza: succ, note })];
        storico = [...storico, { data: today, testo: `${label} — creata l'annualità del ${fmtD(succ)}` }];
      }
    }
  }
  else if (a.stato === 'completato') {
    storico = [...storico, { data: today, testo: `${label} — riaperto` }];
  }
  return { ...c, adempimenti, storico };
}
// ---------- Adeguamento ISTAT ----------
/** Quota della variazione FOI applicata al canone (0 = nessun adeguamento). Con la cedolare secca non si applica. */
export const istatPct = (c: Contratto) => (c.cedolare ? 0 : c.istatPct ?? 75);
/** Mese dell'indice di riferimento: quello precedente l'anniversario (es. anniversario 01/11 → ottobre). */
export function meseRiferimento(ann: string) {
  const [y, m] = ann.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export const nomeMese = (mese: string) => {
  const [y, m] = mese.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
};
export const variazioneIstat = (cfg: LocazioniCfg, mese: string) => cfg.indiciIstat.find(x => x.mese === mese)?.variazione ?? null;
/** Nuovo canone mensile: canone × (1 + variazione% × quota%), arrotondato ai centesimi. Una variazione negativa riduce il canone solo se `negativo`. */
export const canoneAdeguato = (canone: number, variazione: number, pct: number, negativo = false) => Math.round(canone * (1 + (Math.max(variazione, negativo ? -Infinity : 0) / 100) * (pct / 100)) * 100) / 100;
/** Adeguamento ISTAT proposto per un contratto. */
export interface PropostaIstat {
  c: Contratto;
  /** Anniversario da cui decorre l'adeguamento. */
  ann: string;
  /** Mese dell'indice FOI di riferimento (AAAA-MM). */
  mese: string;
  variazione: number | null;
  pct: number;
  nuovo: number | null;
}
/**
 * Adeguamenti ISTAT da applicare: per ogni contratto attivo con adeguamento previsto, il primo anniversario
 * non ancora gestito entro i prossimi 30 giorni. Senza storico si considerano solo gli ultimi 60 giorni.
 */
export function proposteIstat(loc: Locazioni, cfg: LocazioniCfg, today: string, negativo = false): PropostaIstat[] {
  const out: PropostaIstat[] = [];
  const limite = addDays(today, 30);
  loc.contratti.forEach(c => {
    const pct = istatPct(c);
    if (c.stato !== 'attivo' || !pct || !c.inizio)
      return;
    const da = c.ultimoIstat || [c.inizio, addDays(today, -60)].sort()[1];
    const ann = prossimaAnnualita({ inizio: c.inizio, scadenza: '' }, da);
    if (!ann || ann > limite)
      return;
    const mese = meseRiferimento(ann);
    const variazione = variazioneIstat(cfg, mese);
    out.push({ c, ann, mese, variazione, pct, nuovo: variazione == null ? null : canoneAdeguato(c.canone, variazione, pct, negativo) });
  });
  return out.sort((a, b) => a.ann.localeCompare(b.ann));
}
/** Chiude l'eventuale adempimento ISTAT aperto vicino all'anniversario (con creazione dell'annualità successiva). */
function chiudiAdempimentoIstat(c: Contratto, ann: string, cfg: LocazioniCfg, today: string) {
  const a = c.adempimenti.find(x => x.tipo === 'istat' && x.stato !== 'completato' && Math.abs(days(x.scadenza, ann)) <= 45);
  return a ? cambiaStato(c, a.id, cfg, today, 'completato') : c;
}
/** Applica l'adeguamento: nuovo canone, storico e anniversario registrato. */
export function applicaIstat(c: Contratto, p: PropostaIstat, cfg: LocazioniCfg, today: string, negativo = false): Contratto {
  if (p.variazione == null)
    return c;
  const nuovo = canoneAdeguato(c.canone, p.variazione, p.pct, negativo);
  const v = String(p.variazione).replace('.', ',');
  const canoni = [...(c.canoni?.length ? c.canoni : [{ dal: (c.inizio || p.ann).slice(0, 7), canone: c.canone }]).filter(z => z.dal < p.ann.slice(0, 7)), { dal: p.ann.slice(0, 7), canone: nuovo }];
  const x: Contratto = {
    ...c, canone: nuovo, ultimoIstat: p.ann, canoni,
    storico: [...c.storico, { data: today, testo: `Canone adeguato ISTAT dal ${fmtD(p.ann)}: da € ${numIt(c.canone, 2)} a € ${numIt(nuovo, 2)} al mese (FOI ${nomeMese(p.mese)} ${p.variazione >= 0 ? '+' : ''}${v}% × ${p.pct}%)` }],
  };
  return chiudiAdempimentoIstat(x, p.ann, cfg, today);
}
/** Salta l'adeguamento di quest'anno (canone invariato). */
export function saltaIstat(c: Contratto, ann: string, cfg: LocazioniCfg, today: string): Contratto {
  const x: Contratto = { ...c, ultimoIstat: ann, storico: [...c.storico, { data: today, testo: `Adeguamento ISTAT del ${fmtD(ann)} non applicato` }] };
  return chiudiAdempimentoIstat(x, ann, cfg, today);
}
/** Notifiche ISTAT: il giorno dell'anniversario e 7 giorni prima. */
export function daNotificareIstat(loc: Locazioni, cfg: LocazioniCfg, today: string, negativo = false) {
  return proposteIstat(loc, cfg, today, negativo)
    .map(p => ({ p, n: days(today, p.ann) }))
    .filter(x => x.n === 0 || x.n === 7)
    .map(({ p, n }) => ({
    id: `istat:${p.c.id}:${p.ann}:${n}`,
    titolo: n === 0 ? 'Adeguamento ISTAT da applicare oggi' : 'Adeguamento ISTAT tra 7 giorni',
    testo: `${p.c.rif} — ${etichettaImmobile(contesto(loc, p.c).imm)}${p.nuovo != null ? `: nuovo canone € ${numIt(p.nuovo, 2)}` : ': inserire l\'indice FOI'}`,
  }));
}
// ---------- Calendario (.ics) ----------
const ymd = (iso: string) => iso.replace(/-/g, '');
const escIcs = (t: unknown) => String(t).replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
/** File .ics con un evento per adempimento (allarme 7 giorni prima). */
export function icsAdempimenti(refs: AdRef[], cfg: LocazioniCfg) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const ev = refs.flatMap(({ a, c, imm, prop, inq, propNomi, inqNomi }) => {
    const summary = escIcs(`${labelAdempimento(cfg, a)} — ${prop ? propNomi : inq ? inqNomi : c.rif}`);
    const desc = escIcs(`Immobile: ${etichettaImmobile(imm)} | Inquilino: ${inqNomi} | Cod. reg.: ${c.codiceReg || '—'} | Contratto: ${c.tipo} | ${c.rif}${a.note ? ' | ' + a.note : ''}`);
    return [
      'BEGIN:VEVENT', `UID:${a.id}@conti-gestionale`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(a.scadenza)}`, `DTEND;VALUE=DATE:${ymd(addDays(a.scadenza, 1))}`,
      `SUMMARY:${summary}`, `DESCRIPTION:${desc}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P7D', `DESCRIPTION:${summary}`, 'END:VALARM', 'END:VEVENT',
    ];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CONTI Gestionale//Locazioni//IT', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}
// ---------- Notifiche ----------
/** Adempimenti da notificare oggi: in scadenza oggi o tra 7 giorni. */
export function daNotificareLoc(loc: Locazioni, cfg: LocazioniCfg, today: string) {
  return tuttiAdempimenti(loc)
    .filter(r => r.a.stato !== 'completato' && r.c.stato === 'attivo' && r.a.scadenza)
    .map(r => ({ r, n: days(today, r.a.scadenza) }))
    .filter(x => x.n === 0 || x.n === 7)
    .map(({ r, n }) => ({
    id: `ad:${r.a.id}:${n}`, contrattoId: r.c.id,
    titolo: n === 0 ? 'Adempimento in scadenza oggi' : 'Adempimento tra 7 giorni',
    testo: `${labelAdempimento(cfg, r.a)} — ${r.prop ? r.propNomi : r.inq ? r.inqNomi : r.c.rif}, ${etichettaImmobile(r.imm)}`,
  }));
}
// ---------- Dati di esempio ----------
export function seedLocazioni(today: string): Locazioni {
  const cfg = locCfgDefault();
  const persone = ['Rossi Giovanni', 'Ferrero Anna', 'Bianco Piero', 'Gallo Marta', 'Vietti Carlo', 'Bosio Elena', 'Marengo Luca', 'Cravero Silvia'];
  const societa = ['Immobiliare Langhe S.r.l.', 'Tenuta Pollenzo S.s.'];
  const vie: [string, string, string][] = [
    ['Via Rambaudi', '7', 'Bra'], ['Via Vittorio Emanuele', '42', 'Bra'], ['Via Cavour', '18', 'Bra'], ['Piazza Roma', '3', 'Bra'],
    ['Corso IV Novembre', '7', 'Bra'], ['Via Mandelli', '1', 'Alba'], ['Corso Langhe', '60', 'Alba'], ['Via Maestra', '12', 'Alba'],
    ['Via Cuneo', '8', 'Alba'], ['Via Vittorio Veneto', '5', 'Cherasco'], ['Via Roma', '14', 'Pollenzo'], ['Via San Michele', '9', 'Sanfrè'],
    ['Via Marconi', '27', 'La Morra'], ['Via Guala', '11', 'Bra'], ['Corso Piave', '34', 'Alba'],
  ];
  const proprietari = [...persone, ...societa].map((nome, i) => {
    const soc = i >= persone.length;
    const [via, civ, com] = vie[(i * 3) % vie.length];
    return nuovoSoggetto({
      nome, tipo: soc ? 'Società' : 'Persona fisica',
      doc: soc ? 'P. IVA ' + String(3200000000 + i * 173137).slice(0, 11) : 'C.F. ' + (nome.replace(/[^A-Za-z]/g, '').toUpperCase() + 'XXXXXX').slice(0, 6) + '80A01B111' + String.fromCharCode(65 + i),
      tel: soc ? '0172 ' + String(440000 + i * 137) : '335 ' + String(1200000 + i * 84631).slice(0, 7),
      email: soc ? 'info@' + nome.split(' ')[1].toLowerCase() + '.it' : `${nome.split(' ')[1][0].toLowerCase()}.${nome.split(' ')[0].toLowerCase()}@email.it`,
      residenza: `${via} ${civ}, ${com}`,
    });
  });
  const tipologie = ['Appartamento', 'Appartamento', 'Negozio', 'Ufficio', 'Villetta', 'Box auto', 'Appartamento', 'Magazzino'];
  const quanti = [2, 1, 2, 1, 1, 2, 1, 1, 3, 1];
  const immobili: Immobile[] = [];
  let k = 0;
  proprietari.forEach((p, pi) => {
    for (let j = 0; j < quanti[pi]; j++, k++) {
      const [via, civ, com] = vie[k % vie.length];
      const t = tipologie[k % tipologie.length];
      const mq = t === 'Box auto' ? 15 + k % 10 : ['Negozio', 'Ufficio', 'Magazzino'].includes(t) ? 60 + (k * 13) % 150 : 55 + (k * 11) % 90;
      immobili.push(nuovoImmobile({
        proprietari: [{ id: p.id, quota: 100 }], indirizzo: via, civico: civ, comune: com, tipologia: t,
        piano: t === 'Villetta' ? 'Su due livelli' : t === 'Box auto' ? 'Piano interrato' : ['Piano terra', 'Piano primo', 'Piano secondo', 'Piano terzo'][k % 4],
        mq, vani: t === 'Box auto' ? '' : `${2 + k % 4} vani`, classe: ['A2', 'B', 'C', 'D', 'E'][k % 5], categoria: categoriaPerTipologia(t),
        rc: Math.round((t === 'Box auto' ? mq * 3.2 + 60 : mq * 6.4 + 140) * 100) / 100,
        foglio: String(10 + k % 40), particella: String(100 + (k * 7) % 400), sub: String(1 + k % 12),
      }));
    }
  });
  // un immobile in comproprietà, per mostrare le quote
  if (immobili[1] && proprietari[3])
    immobili[1].proprietari = [{ id: immobili[1].proprietari[0].id, quota: 50 }, { id: proprietari[3].id, quota: 50 }];
  const nomiInq = ['Costa Michele', 'Nebiolo Ivano', 'Panero Sara', 'Ghigo Fabio', 'Vacchetto Ilaria', 'Bongiovanni Remo', 'Aimar Debora', 'Racca Stefano', 'Vinovo S.r.l.', 'Caffè del Peso S.r.l.', 'Studio Legale Rocca', 'Occelli Miriam', 'Fresia Dario'];
  const inquilini = nomiInq.map((nome, i) => {
    const soc = /s\.r\.l\.|studio/i.test(nome);
    return nuovoSoggetto({
      nome, tipo: soc ? 'Società' : 'Persona fisica',
      doc: soc ? 'P. IVA ' + String(3600000000 + i * 211711).slice(0, 11) : 'C.F. ' + (nome.replace(/[^A-Za-z]/g, '').toUpperCase() + 'XXXXXX').slice(0, 6) + '85M01D205' + String.fromCharCode(65 + i),
      tel: soc ? '0173 ' + String(220000 + i * 137) : '347 ' + String(1500000 + i * 76543).slice(0, 7),
      email: soc ? `info@${nome.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '')}.it` : `${nome.split(' ')[1][0].toLowerCase()}.${nome.split(' ')[0].toLowerCase()}@email.it`,
    });
  });
  const scadOff = [-20, 40, 95, 160, 330, 620, 900, 1200];
  const contratti: Contratto[] = [];
  let n = 0;
  immobili.forEach((imm, i) => {
    if (i % 7 === 3)
      return; // sfitto
    const comm = ['Negozio', 'Ufficio', 'Magazzino'].includes(imm.tipologia);
    const tipo = comm ? 'Commerciale 6+6' : imm.tipologia === 'Box auto' ? 'Locazione box' : ['Residenziale 4+4', 'Residenziale 3+2', 'Transitorio 18 mesi'][i % 3];
    const canone = Math.round((imm.tipologia === 'Box auto' ? 90 + (imm.mq || 0) * 2 : comm ? (imm.mq || 0) * 11 + 300 : (imm.mq || 0) * 7 + 120) / 10) * 10;
    const cedolare = !comm && i % 3 !== 0;
    const scadenza = addDays(today, scadOff[i % scadOff.length]);
    const inizio = addDays(scadenza, -(comm ? 2190 : 1460));
    const c: Contratto = {
      id: uid(), rif: `Rif. ${300 + n}`, immobileId: imm.id, inquilini: [inquilini[n % inquilini.length].id], tipo, canone, deposito: canone * 2, cedolare,
      inizio, scadenza, codiceReg: `${1 + n % 3}T/${String(4000 + (n * 137) % 5800).padStart(6, '0')}/${inizio.slice(0, 4)}`, stato: 'attivo', praticaId: '', note: '',
      adempimenti: [], storico: [{ data: inizio, testo: 'Contratto stipulato e archiviato' }],
    };
    // acconto spese su metà dei contratti abitativi; il primo ha già il conguaglio dell'anno scorso
    if (!comm && imm.tipologia !== 'Box auto' && n % 2 === 0) {
      c.accontoSpese = 40 + (n % 4) * 10;
      if (n === 0) {
        // ultimo conguaglio già passato (anniversario dell'inizio), regolato pochi giorni dopo
        let data = `${today.slice(0, 4)}${inizio.slice(4)}`;
        if (data > today) data = `${+today.slice(0, 4) - 1}${inizio.slice(4)}`;
        c.conguagli = [{ anno: +data.slice(0, 4), data, consuntivo: 642.3, voci: [{ voce: 'Spese condominiali', importo: 318.4 }, { voce: 'Riscaldamento', importo: 241.9 }, { voce: 'Rifiuti (TARI)', importo: 82 }], acconti: null, regolatoIl: addDays(data, 6), note: '' }];
      }
    }
    const ad = [nuovoAdempimento({ tipo: 'registrazione', scadenza: addDays(inizio, 18), stato: 'completato', completatoIl: addDays(inizio, 16), note: 'Registrata telematicamente presso l\'Agenzia delle Entrate' })];
    const pool: [string, number, StatoAdempimento][] = [['imposta', -9, 'da_fare'], ['istat', 5, 'da_fare'], ['comunicazione', 2, 'in_corso'], ['cedolare', 14, 'in_corso'], ['imposta', 40, 'da_fare'], ['istat', -3, 'in_corso'], ['comunicazione', 9, 'da_fare'], ['imposta', 75, 'da_fare']];
    for (let j = 0; j < 1 + (n % 2); j++) {
      const [t, off, st] = pool[(n * 3 + j) % pool.length];
      if (t === 'imposta' && cedolare)
        continue;
      ad.push(nuovoAdempimento({ tipo: t, scadenza: addDays(today, off + (n % 5) - 2), stato: st }));
    }
    if (scadOff[i % scadOff.length] <= 180)
      ad.push(nuovoAdempimento({ tipo: scadOff[i % scadOff.length] < 0 ? 'proroga' : 'scadenza', scadenza, note: scadOff[i % scadOff.length] < 0 ? 'Contratto scaduto: valutare rinnovo o disdetta' : 'Verificare le intenzioni di rinnovo del conduttore' }));
    c.adempimenti = ad;
    c.storico.push({ data: addDays(inizio, 16), testo: `${labelAdempimento(cfg, ad[0])} — completato` });
    contratti.push(c);
    n++;
    if (i % 4 === 0) {
      // contratto precedente, cessato
      const fine = addDays(inizio, -30);
      const ini = addDays(fine, -1460);
      contratti.push({
        ...c, id: uid(), rif: `Rif. ${300 + n}`, inquilini: [inquilini[(n + 5) % inquilini.length].id], canone: Math.round(canone * 0.92 / 10) * 10, deposito: null,
        inizio: ini, scadenza: fine, stato: 'cessato', codiceReg: `${1 + n % 3}T/${String(2000 + n * 91).padStart(6, '0')}/${ini.slice(0, 4)}`,
        adempimenti: [
          nuovoAdempimento({ tipo: 'registrazione', scadenza: addDays(ini, 20), stato: 'completato', completatoIl: addDays(ini, 15) }),
          nuovoAdempimento({ tipo: 'cessazione', scadenza: fine, stato: 'completato', completatoIl: fine, note: 'Cessazione registrata, immobile riconsegnato' }),
        ],
        storico: [{ data: ini, testo: 'Contratto stipulato e archiviato' }, { data: fine, testo: 'Cessazione e restituzione — completato' }],
      });
      n++;
    }
  });
  // un contratto con due conduttori
  if (contratti[1] && inquilini.length > 12)
    contratti[1].inquilini = [...contratti[1].inquilini, inquilini[12].id];
  inquilini.forEach(t => {
    const c = contratti.find(x => x.inquilini.includes(t.id) && x.stato === 'attivo');
    const imm = c && immobili.find(m => m.id === c.immobileId);
    if (imm)
      t.residenza = etichettaImmobile(imm);
  });
  return { proprietari, inquilini, immobili, contratti };
}
