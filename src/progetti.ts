import { uid } from './logic';
import type { CategoriaLavori, FaseLavori, Milestone, Progetto, ProgettiCfg, Sal, StatoFase, StatoProgetto, VoceCosto } from './types';
// Progetti immobiliari: motore di calcolo ripreso dal prototipo "Gestione Progetti" (classe Component).
// ---------- Impostazioni ----------
export const progCfgDefault = (): ProgettiCfg => ({
  aliquotaSostitutiva: 0.26, aliquotaIrpef: 0.43, anniEsenzione: 5, costiTecniciPct: 0.09, scenarioPess: 0.10, scenarioOtt: 0.08,
  intestazione: 'Conti Immobiliare', sottotitoloStampa: 'Gestione Progetti · Bra (CN)', sottotitoloPortafoglio: 'territorio braidese e albese',
  categorieSal: ['Opere murarie', 'Impianti', 'Serramenti', 'Finiture', 'Arredi', 'Costi tecnici', 'Altro'],
  categorieSpesa: ['Opere murarie', 'Impianti', 'Serramenti', 'Finiture', 'Arredi'],
  nuovo: { aliquotaImu: 10.6, categoriaCatastale: 'A', durataMesi: 12, workMonths: 8, epc: 'D' },
  vociAcquisto: voci(['Imposte (registro/IVA, ipo-catastali)', 'Notaio', 'Provvigione agenzia', 'Perizie']),
  vociMant: voci(['TARI', 'Condominio', 'Utenze', 'Assicurazione durante i lavori']),
  vociUscita: voci(['Provvigione di vendita', ['APE', 250], 'Notaio', 'Home staging']),
});
function voci(v: (string | [string, number])[]): VoceCosto[] {
  return v.map(x => (typeof x === 'string' ? { nome: x, importo: 0 } : { nome: x[0], importo: x[1] }));
}
/** Elenco di voci valido: scarta righe senza nome e importi non numerici. */
export function normalizzaVoci(v: unknown, def: VoceCosto[]): VoceCosto[] {
  if (!Array.isArray(v))
    return def;
  return (v as { nome?: unknown; importo?: unknown }[]).filter(x => x && typeof x === 'object' && typeof x.nome === 'string')
    .map(x => ({ nome: String(x.nome), importo: Number.isFinite(+(x.importo as number)) ? +(x.importo as number) : 0 }));
}
export const sommaVoci = (v: VoceCosto[]) => v.reduce((a, x) => a + (+x.importo || 0), 0);
const num = (v: unknown, def: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const lista = (v: unknown, def: string[]): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim()) : def);
export function normalizzaProgCfg(x: unknown): ProgettiCfg {
  const d = progCfgDefault();
  if (!x || typeof x !== 'object')
    return d;
  const o = x as Partial<Record<keyof ProgettiCfg, unknown>>;
  const n = (o.nuovo || {}) as Partial<Record<keyof ProgettiCfg['nuovo'] | 'ape', unknown>>;
  const sal = lista(o.categorieSal, d.categorieSal);
  // fino alla 2.5 il costo dell'APE proposto era un campo a sé
  const apeOld = typeof n.ape === 'number' ? n.ape : null;
  const uscitaDef = apeOld == null ? d.vociUscita : d.vociUscita.map(x => (x.nome === 'APE' ? { ...x, importo: apeOld } : x));
  return {
    aliquotaSostitutiva: num(o.aliquotaSostitutiva, d.aliquotaSostitutiva, 0, 1),
    aliquotaIrpef: num(o.aliquotaIrpef, d.aliquotaIrpef, 0, 1),
    anniEsenzione: num(o.anniEsenzione, d.anniEsenzione, 0, 50),
    costiTecniciPct: num(o.costiTecniciPct, d.costiTecniciPct, 0, 1),
    scenarioPess: num(o.scenarioPess, d.scenarioPess, 0, 0.9),
    scenarioOtt: num(o.scenarioOtt, d.scenarioOtt, 0, 2),
    intestazione: typeof o.intestazione === 'string' ? o.intestazione : d.intestazione,
    sottotitoloStampa: typeof o.sottotitoloStampa === 'string' ? o.sottotitoloStampa : d.sottotitoloStampa,
    sottotitoloPortafoglio: typeof o.sottotitoloPortafoglio === 'string' ? o.sottotitoloPortafoglio : d.sottotitoloPortafoglio,
    categorieSal: sal.length ? sal : d.categorieSal,
    categorieSpesa: lista(o.categorieSpesa, d.categorieSpesa),
    nuovo: {
      aliquotaImu: num(n.aliquotaImu, d.nuovo.aliquotaImu, 0, 100),
      categoriaCatastale: CAT_CATASTALI.some(c => c.id === n.categoriaCatastale) ? n.categoriaCatastale as string : d.nuovo.categoriaCatastale,
      durataMesi: Math.round(num(n.durataMesi, d.nuovo.durataMesi, 1, 600)),
      workMonths: Math.round(num(n.workMonths, d.nuovo.workMonths, 0, 600)),
      epc: EPC.includes(n.epc as string) ? n.epc as string : d.nuovo.epc,
    },
    vociAcquisto: normalizzaVoci(o.vociAcquisto, d.vociAcquisto),
    vociMant: normalizzaVoci(o.vociMant, d.vociMant),
    vociUscita: normalizzaVoci(o.vociUscita, uscitaDef),
  };
}
// Impostazioni in uso: aggiornate dall'App a ogni modifica (applicazione monoutente)
let CFG = progCfgDefault();
export const cfgProgetti = () => CFG;
export function impostaCfgProgetti(c: ProgettiCfg) { CFG = c; }
// ---------- Formattazione ----------
const migliaia = (n: number) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const eur = (n: number) => (Math.round(n) < 0 ? '− ' : '') + '€ ' + migliaia(n);
export const eurC = (n: number) => (Math.round(n) < 0 ? '− ' : '') + '€ ' + migliaia(n);
export const pct = (n: number, d = 1) => (n * 100).toFixed(d).replace('.', ',') + '%';
export function monthLabel(baseISO: string, add: number) {
  const [y, m] = (baseISO || '2026-01').split('-').map(Number);
  return new Date(y, m - 1 + Math.round(add), 1).toLocaleDateString('it-IT', { month: 'short', year: '2-digit' });
}
// ---------- Tabelle ----------
export const STATI_PROGETTO: { id: StatoProgetto; label: string; color: string; bg: string; dot: string }[] = [
  { id: 'acquisto', label: 'In acquisto', color: 'var(--info)', bg: 'var(--info-bg)', dot: 'var(--info)' },
  { id: 'ristrutturazione', label: 'In ristrutturazione', color: 'var(--warning)', bg: 'var(--warning-bg)', dot: 'var(--warning)' },
  { id: 'vendita', label: 'In vendita', color: 'var(--bosco-600)', bg: 'var(--bosco-50)', dot: 'var(--bosco-500)' },
  { id: 'venduto', label: 'Venduto', color: 'var(--success)', bg: 'var(--success-bg)', dot: 'var(--success)' },
];
export const statoMeta = (s: StatoProgetto) => STATI_PROGETTO.find(x => x.id === s) || STATI_PROGETTO[0];
export const EPC = ['A4', 'A3', 'A2', 'A1', 'B', 'C', 'D', 'E', 'F', 'G'];
export function epcColor(letter: string | null | undefined) {
  const c = (letter || '').trim().toUpperCase();
  const map: Record<string, string> = { A4: '#1F7A34', A3: '#2A8C3F', A2: '#3D9E2E', A1: '#5CA82E', B: '#6FAE2E', C: '#B7C732', D: '#E2C12E', E: '#E69426', F: '#E2662E', G: '#C6502E' };
  return map[c] || map[c.charAt(0)] || '#B7C732';
}
export const CAT_CATASTALI = [
  { id: 'A', label: 'Abitazioni gruppo A (×160)', coeff: 160 },
  { id: 'A10', label: 'A/10 uffici (×80)', coeff: 80 },
  { id: 'B', label: 'Gruppo B (×140)', coeff: 140 },
  { id: 'C1', label: 'C/1 negozi (×55)', coeff: 55 },
  { id: 'C267', label: 'C/2 · C/6 · C/7 (×160)', coeff: 160 },
  { id: 'C345', label: 'C/3 · C/4 · C/5 (×140)', coeff: 140 },
  { id: 'D', label: 'Gruppo D (×65)', coeff: 65 },
  { id: 'D5', label: 'D/5 (×80)', coeff: 80 },
];
export const STATI_FASE: StatoFase[] = ['Previsto', 'In corso', 'Completata'];
export const coloreFase = (s: StatoFase) => (s === 'Completata' ? 'var(--success)' : s === 'In corso' ? 'var(--warning)' : 'var(--ink-400)');
// ---------- Calcoli ----------
/** IMU annua = rendita × 1,05 × coefficiente categoria × aliquota ‰. */
export function imu(m: { rendita: number; aliquotaImu: number; categoriaCatastale: string }) {
  const coeff = CAT_CATASTALI.find(c => c.id === m.categoriaCatastale)?.coeff ?? 160;
  return Math.round((+m.rendita || 0) * 1.05 * coeff * (+m.aliquotaImu || 0) / 1000);
}
export function categorie(p: Progetto) {
  return (p.categorie || []).map(c => {
    const av = c.avanz != null ? c.avanz : p.avanz;
    return { nome: c.nome, budget: c.budget, consFinale: c.consFinale, cons: Math.round(c.consFinale * av) };
  });
}
export const lavoriFinale = (p: Progetto) => categorie(p).reduce((a, c) => a + c.consFinale, 0);
export const lavoriAdOggi = (p: Progetto) => categorie(p).reduce((a, c) => a + c.cons, 0);
export type Totali = ReturnType<typeof totali>;
export function totali(p: Progetto) {
  const a = p.acquisto;
  const acquistoTot = (+a.prezzo || 0) + sommaVoci(a.voci);
  const lavoriFin = lavoriFinale(p);
  const imuAnnua = imu(p.mant);
  const mantTot = imuAnnua + sommaVoci(p.mant.voci);
  const fin = p.financing && p.financing.attivo ? Math.round(p.financing.importo * p.financing.tasso * (p.financing.mesi / 12)) : 0;
  const bonus = p.superbonus ? p.superbonus.importo : 0;
  const uscitaTot = sommaVoci(p.vendita.uscita);
  const costoInvestito = acquistoTot + lavoriFin + mantTot + fin - bonus;
  const costoTotale = costoInvestito + uscitaTot;
  const prezzo = p.vendita.prezzoRealizzato != null ? p.vendita.prezzoRealizzato : p.vendita.prezzoTarget;
  const ricavoNetto = prezzo - uscitaTot;
  const plusLorda = ricavoNetto - costoInvestito;
  const breakEven = costoInvestito + uscitaTot;
  return { acquistoTot, lavoriFin, imuAnnua, mantTot, fin, bonus, uscitaTot, costoInvestito, costoTotale, prezzo, ricavoNetto, plusLorda, breakEven };
}
/** Esente se abitazione principale o detenzione oltre gli anni di esenzione (5); altrimenti imposta sostitutiva. */
export type Regime = 'esente' | 'sostitutiva' | 'irpef';
export const regimeApplicabile = (p: Progetto): Regime => (p.abitazionePrincipale || p.durataMesi > CFG.anniEsenzione * 12 ? 'esente' : 'sostitutiva');
export function imposta(plusLorda: number, regime: Regime) {
  if (plusLorda <= 0 || regime === 'esente')
    return 0;
  return plusLorda * (regime === 'irpef' ? CFG.aliquotaIrpef : CFG.aliquotaSostitutiva);
}
export const costiTecnici = (p: Progetto) => Math.round(p.lavoriBudget * CFG.costiTecniciPct);
/** Etichette e spiegazioni dei regimi, con le aliquote delle impostazioni. */
export function testiRegime(): { etichetta: Record<Regime, string>; aliquota: Record<Regime, string>; spiegazione: Record<Regime, string>; nota: string } {
  const s = pct(CFG.aliquotaSostitutiva, 0), i = pct(CFG.aliquotaIrpef, 0), a = CFG.anniEsenzione;
  const anni = a === 1 ? '1 anno' : `${String(a).replace('.', ',')} anni`;
  return {
    etichetta: { esente: 'Esente', sostitutiva: `Sostitutiva ${s}`, irpef: 'IRPEF ordinaria' },
    aliquota: { esente: 'aliquota 0%', sostitutiva: `aliquota ${s}`, irpef: `aliquota marginale ${i}` },
    spiegazione: {
      esente: `Plusvalenza esente: l’immobile è detenuto oltre ${anni} oppure adibito ad abitazione principale. Nessuna imposta dovuta sulla plusvalenza.`,
      irpef: `Tassazione IRPEF ordinaria: la plusvalenza concorre al reddito complessivo. Stima con aliquota marginale del ${i} (ipotesi — dipende dal reddito personale).`,
      sostitutiva: `Imposta sostitutiva del ${s} richiesta al notaio in sede di rogito. Applicabile se la vendita avviene entro ${anni} dall’acquisto e l’immobile non è stato abitazione principale.`,
    },
    nota: `Stime indicative: sostitutiva ${s} entro ${anni} (se non abitazione principale), esente oltre ${anni} o se abitazione principale; IRPEF stimata con aliquota marginale ${i}. Verificare con il commercialista.`,
  };
}
export const roiAnnualizzato = (roi: number, mesi: number) => (mesi > 0 ? Math.pow(1 + roi, 12 / mesi) - 1 : roi);
export type Metriche = ReturnType<typeof metriche>;
export function metriche(p: Progetto, modo: Regime | 'auto' = 'auto') {
  const t = totali(p);
  const regime = modo === 'auto' ? regimeApplicabile(p) : modo;
  const imp = imposta(t.plusLorda, regime);
  const plusNetta = t.plusLorda - imp;
  const roi = t.costoInvestito > 0 ? plusNetta / t.costoInvestito : 0;
  return { ...t, regime, imposta: imp, plusNetta, roi, roiAnn: roiAnnualizzato(roi, p.durataMesi) };
}
/** Saldo cumulato mese per mese dal rogito alla vendita; picco = massima esposizione. */
export type Cashflow = ReturnType<typeof cashflow>;
export function cashflow(p: Progetto) {
  const t = totali(p);
  const N = Math.max(1, p.durataMesi);
  const wm = p.workMonths;
  const mantMon = t.mantTot / N, finMon = t.fin / N;
  const lavMon = lavoriAdOggi(p) / Math.max(1, wm);
  let cum = 0;
  const arr: number[] = [];
  for (let mn = 0; mn <= N; mn++) {
    if (mn === 0)
      cum -= t.acquistoTot;
    if (mn >= 1 && mn <= wm)
      cum -= lavMon;
    cum -= mantMon;
    cum -= finMon;
    if (mn === N)
      cum += t.ricavoNetto;
    arr.push(cum);
  }
  return { arr, picco: Math.max(0, -Math.min(...arr)) };
}
export type Scenario = ReturnType<typeof scenari>[number];
export function scenari(p: Progetto, regime: Regime) {
  const t = totali(p);
  const base = p.vendita.prezzoTarget;
  return ([['Pessimistico', Math.round(base * (1 - CFG.scenarioPess))], ['Base', base], ['Ottimistico', Math.round(base * (1 + CFG.scenarioOtt))]] as [string, number][]).map(([nome, prezzo]) => {
    const plusL = prezzo - t.uscitaTot - t.costoInvestito;
    const plusN = plusL - imposta(plusL, regime);
    const roi = t.costoInvestito > 0 ? plusN / t.costoInvestito : 0;
    return { nome, prezzo, plusNetta: plusN, roiAnn: roiAnnualizzato(roi, p.durataMesi) };
  });
}
/** Da pagare a un fornitore = importo × avanzamento − pagato − ritenuta. */
export function daPagareSal(s: Sal) {
  const av = Math.max(0, Math.min(100, +s.pct || 0));
  return Math.round((+s.importo || 0) * av / 100 - (+s.pagato || 0) - (+s.ritenuta || 0));
}
export function portafoglio(progetti: Progetto[]) {
  let capitale = 0, plusNetta = 0, roiW = 0, wsum = 0, attivi = 0, venduti = 0, picco = 0;
  progetti.forEach(p => {
    const m = metriche(p);
    plusNetta += m.plusNetta;
    if (p.status !== 'venduto') {
      capitale += m.costoInvestito;
      attivi++;
      picco += cashflow(p).picco;
    }
    else
      venduti++;
    roiW += m.roiAnn * m.costoInvestito;
    wsum += m.costoInvestito;
  });
  return { capitale, plusNetta, roiMedio: wsum > 0 ? roiW / wsum : 0, attivi, venduti, picco };
}
// ---------- Nuovo progetto e dati di esempio ----------
export function progettoVuoto(today: string): Progetto {
  const n = CFG.nuovo;
  return {
    id: uid(), comune: '', indirizzo: '', ref: 'Rif. ', tipo: '', epc: n.epc, status: 'acquisto',
    acquisto: { prezzo: 0, dataRogito: today.slice(0, 7), voci: structuredClone(CFG.vociAcquisto) },
    lavoriBudget: 0, avanz: 0, durataMesi: n.durataMesi, workMonths: n.workMonths,
    mant: { rendita: 0, aliquotaImu: n.aliquotaImu, categoriaCatastale: n.categoriaCatastale, voci: structuredClone(CFG.vociMant) },
    financing: null, superbonus: null, abitazionePrincipale: false,
    vendita: { prezzoTarget: 0, prezzoRealizzato: null, giorni: null, uscita: structuredClone(CFG.vociUscita) },
    categorie: CFG.categorieSpesa.map(nome => ({ nome, budget: 0, consFinale: 0, avanz: 0 })), fasi: [], milestones: [], sal: [],
  };
}
const CAT_RATIOS: [string, number, number][] = [['Opere murarie', 0.30, 1.05], ['Impianti', 0.24, 0.99], ['Serramenti', 0.14, 1.0], ['Finiture', 0.20, 1.11], ['Arredi', 0.12, 0.92]];
const FORNITORI: Record<string, string> = { 'Opere murarie': 'Impresa Edile Boasso', Impianti: 'Impianti Rossi srl', Serramenti: 'Serramenti Langhe', Finiture: 'Finiture & Co', Arredi: 'Arredo Design Alba' };
function completa(b: Progetto): Progetto {
  const cats: CategoriaLavori[] = CAT_RATIOS.map(([nome, ratio, varf]) => {
    const budget = Math.round(b.lavoriBudget * ratio);
    return { nome, budget, consFinale: Math.round(budget * varf), avanz: b.avanz };
  });
  const p0: Progetto = { ...b, categorie: cats, fasi: [], milestones: [], sal: [] };
  const wm = b.workMonths, slip = 1.08, now = b.avanz * wm;
  const defs: [string, number, number][] = [['Demolizioni', 0, 0.12], ['Opere murarie', 0.10, 0.45], ['Impianti', 0.35, 0.62], ['Serramenti', 0.55, 0.72], ['Finiture', 0.62, 0.92], ['Collaudo e agibilità', 0.90, 1.0]];
  const fasi: FaseLavori[] = defs.map(([nome, s, e]) => {
    const ps = Math.round(s * wm), pe = Math.max(ps + 1, Math.round(e * wm));
    let as: number | null = null, ae: number | null = null, stato: StatoFase = 'Previsto';
    if (s * wm < now) {
      as = ps;
      if (e * wm * slip <= now) {
        stato = 'Completata';
        ae = Math.round(e * wm * slip);
      }
      else {
        stato = 'In corso';
        ae = Math.round(now);
      }
    }
    return { nome, ps, pe, as, ae, stato };
  });
  const milestones: Milestone[] = ([['Fine demolizioni', Math.round(0.12 * wm)], ['Chiusura tracce', Math.round(0.48 * wm)], ['Fine impianti', Math.round(0.62 * wm)], ['Agibilità', wm]] as [string, number][])
    .map(([nome, mese]) => ({ nome, mese, stato: (mese <= now ? 'Completata' : mese - now < 1.5 ? 'In corso' : 'Previsto') as StatoFase }));
  const sal: Sal[] = categorie(p0).map(c => {
    const importo = c.consFinale, avv = Math.round(Math.min(1, b.avanz) * 100), maturato = importo * avv / 100;
    let fiscale = c.nome === 'Arredi' ? 'detraibile' : 'incrementativa';
    if (b.superbonus && (c.nome === 'Impianti' || c.nome === 'Opere murarie'))
      fiscale = 'detraibile';
    return { fornitore: FORNITORI[c.nome], categoria: c.nome, importo, pct: avv, pagato: Math.round(maturato * 0.72), ritenuta: Math.round(maturato * 0.005), fiscale };
  });
  return { ...p0, fasi, milestones, sal };
}
export function seedProgetti(): Progetto[] {
  const m = (rendita: number, tari: number, condominio: number, utenze: number, assicurazione: number) => ({ rendita, aliquotaImu: 10.6, categoriaCatastale: 'A', tari, condominio, utenze, assicurazione });
  // scritti nel formato a campi fissi (fino alla 2.5) e convertiti da normalizzaProgetto
  const base: Record<string, unknown>[] = [
    { id: uid(), comune: 'Guarene', indirizzo: 'Str. della Serra 12', ref: 'Rif. 402', tipo: 'Villetta con giardino · Prestigio', epc: 'B', status: 'acquisto',
      acquisto: { prezzo: 320000, imposte: 9000, notaio: 4200, provvigione: 8000, perizie: 1500, dataRogito: '2026-05' },
      lavoriBudget: 180000, avanz: 0.05, durataMesi: 30, workMonths: 14, mant: m(2230, 340, 0, 2400, 1400),
      financing: { attivo: true, tipo: 'Mutuo ponte', importo: 250000, tasso: 0.052, mesi: 24 }, superbonus: null, abitazionePrincipale: false,
      vendita: { prezzoTarget: 720000, prezzoRealizzato: null, giorni: null, uscita: { provvigione: 21600, ape: 250, notaio: 0, staging: 6000 } } },
    { id: uid(), comune: 'Alba', indirizzo: 'Via Vernazza 8', ref: 'Rif. 218', tipo: 'Casa indipendente', epc: 'D', status: 'ristrutturazione',
      acquisto: { prezzo: 210000, imposte: 6000, notaio: 3000, provvigione: 5200, perizie: 800, dataRogito: '2025-11' },
      lavoriBudget: 140000, avanz: 0.42, durataMesi: 16, workMonths: 10, mant: m(1540, 300, 0, 1600, 900),
      financing: null, superbonus: null, abitazionePrincipale: false,
      vendita: { prezzoTarget: 430000, prezzoRealizzato: null, giorni: null, uscita: { provvigione: 12900, ape: 250, notaio: 0, staging: 3500 } } },
    { id: uid(), comune: 'Pollenzo', indirizzo: 'Via Amedeo di Savoia 3', ref: 'Rif. 331', tipo: 'Cascinale', epc: 'E', status: 'ristrutturazione',
      acquisto: { prezzo: 175000, imposte: 5000, notaio: 2800, provvigione: 4500, perizie: 1200, dataRogito: '2025-09' },
      lavoriBudget: 260000, avanz: 0.18, durataMesi: 22, workMonths: 15, mant: m(1800, 320, 0, 2000, 1100),
      financing: { attivo: true, tipo: 'Finanziamento ponte', importo: 180000, tasso: 0.049, mesi: 20 }, superbonus: { tipo: 'cessione', importo: 90000 }, abitazionePrincipale: false,
      vendita: { prezzoTarget: 560000, prezzoRealizzato: null, giorni: null, uscita: { provvigione: 16800, ape: 250, notaio: 0, staging: 5000 } } },
    { id: uid(), comune: 'Bra', indirizzo: 'Via Rambaudi 14', ref: 'Rif. 405', tipo: 'Trilocale centro storico', epc: 'A3', status: 'vendita',
      acquisto: { prezzo: 118000, imposte: 3500, notaio: 2200, provvigione: 3000, perizie: 500, dataRogito: '2025-06' },
      lavoriBudget: 62000, avanz: 1.0, durataMesi: 9, workMonths: 6, mant: m(770, 200, 600, 800, 400),
      financing: null, superbonus: null, abitazionePrincipale: false,
      vendita: { prezzoTarget: 235000, prezzoRealizzato: null, giorni: 38, uscita: { provvigione: 7050, ape: 200, notaio: 0, staging: 2200 } } },
    { id: uid(), comune: 'Cherasco', indirizzo: 'Via Ospedale 22', ref: 'Rif. 190', tipo: 'Bilocale', epc: 'C', status: 'venduto',
      acquisto: { prezzo: 78000, imposte: 2400, notaio: 1900, provvigione: 2100, perizie: 400, dataRogito: '2024-10' },
      lavoriBudget: 39000, avanz: 1.0, durataMesi: 14, workMonths: 7, mant: m(600, 170, 900, 700, 350),
      financing: null, superbonus: null, abitazionePrincipale: false,
      vendita: { prezzoTarget: 145000, prezzoRealizzato: 149000, giorni: 47, uscita: { provvigione: 4470, ape: 200, notaio: 0, staging: 1500 } } },
  ];
  return base.map(b => completa(normalizzaProgetto(b)));
}
// Campi fissi delle versioni fino alla 2.5, convertiti in voci libere con questi nomi
type Mappa = [string, string][];
const VECCHI_ACQ: Mappa = [['imposte', 'Imposte (registro/IVA, ipo-catastali)'], ['notaio', 'Notaio'], ['provvigione', 'Provvigione agenzia'], ['perizie', 'Perizie']];
const VECCHI_MANT: Mappa = [['tari', 'TARI'], ['condominio', 'Condominio'], ['utenze', 'Utenze'], ['assicurazione', 'Assicurazione durante i lavori']];
const VECCHI_USC: Mappa = [['provvigione', 'Provvigione di vendita'], ['ape', 'APE'], ['notaio', 'Notaio'], ['staging', 'Home staging']];
const daCampi = (o: Record<string, unknown>, mappa: Mappa): VoceCosto[] => mappa.map(([k, nome]) => ({ nome, importo: Number.isFinite(+(o[k] as number)) ? +(o[k] as number) : 0 }));
function vociDaVecchio<T extends { voci: VoceCosto[] }>(x: unknown, def: T, fissi: (keyof T & string)[], mappa: Mappa): T {
  if (!x || typeof x !== 'object')
    return def;
  const o = x as Record<string, unknown>;
  const r = { ...def };
  fissi.forEach(k => {
    if (o[k] !== undefined)
      r[k] = o[k] as T[typeof k];
  });
  r.voci = Array.isArray(o.voci) ? normalizzaVoci(o.voci, def.voci) : mappa.some(([k]) => k in o) ? daCampi(o, mappa) : def.voci;
  return r;
}
function vociUscita(x: unknown, def: VoceCosto[]): VoceCosto[] {
  if (Array.isArray(x))
    return normalizzaVoci(x, def);
  if (x && typeof x === 'object')
    return daCampi(x as Record<string, unknown>, VECCHI_USC);
  return def;
}
/** Completa progetti importati da JSON (prototipo o versioni precedenti) con i campi mancanti. */
/** Progetto letto da JSON: forma non verificata. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ProgettoGrezzo = Record<string, any>;
export function normalizzaProgetto(x: ProgettoGrezzo): Progetto {
  const v = progettoVuoto(new Date().toISOString().slice(0, 10));
  return {
    ...v, ...x,
    id: String(x.id || v.id),
    acquisto: vociDaVecchio(x.acquisto, v.acquisto, ['prezzo', 'dataRogito'], VECCHI_ACQ),
    mant: vociDaVecchio(x.mant, v.mant, ['rendita', 'aliquotaImu', 'categoriaCatastale'], VECCHI_MANT),
    vendita: { ...v.vendita, ...(x.vendita || {}), uscita: vociUscita(x.vendita?.uscita, v.vendita.uscita) },
    financing: x.financing ?? null,
    superbonus: x.superbonus ?? null,
    abitazionePrincipale: !!x.abitazionePrincipale,
    categorie: Array.isArray(x.categorie) ? x.categorie : [],
    fasi: Array.isArray(x.fasi) ? x.fasi : [],
    milestones: Array.isArray(x.milestones) ? x.milestones : [],
    sal: Array.isArray(x.sal) ? x.sal : [],
  };
}
