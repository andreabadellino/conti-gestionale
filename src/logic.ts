import type { Config, Metrica, Parte, Pratica, Preferenze, ReportPref, SezioneReport, StatoParte, StatoVoce, TipoPratica, Voce } from './types';

export const TIPI: TipoPratica[] = ['Compravendita', 'Locazione', 'Perizia', 'Consulenza'];
export const VOCI_DEFAULT: Record<TipoPratica, string[]> = {
  Compravendita: ['Provvigione', 'APE', 'Accesso agli atti', 'Visure e planimetrie', 'Pratica edilizia / sanatoria', 'Altro'],
  Locazione: ['Provvigione', 'Imposta di registro', 'Marche da bollo', 'Registrazione contratto', 'APE', 'Altro'],
  Perizia: ['Onorario', 'Visure e planimetrie', 'Spese', 'Altro'],
  Consulenza: ['Onorario', 'Spese', 'Altro'],
};
export const AGENTI_DEFAULT = ['M. Conti', 'L. Bertello', 'S. Giraudo'];
export const MODALITA_DEFAULT = ['Bonifico', 'Contanti', 'Assegno', 'POS / carta'];
export const MODALITA_NON_INDICATA = 'Non indicata';
export const defConfig = (): Config => ({
  agenti: [...AGENTI_DEFAULT],
  modalita: [...MODALITA_DEFAULT],
  voci: JSON.parse(JSON.stringify(VOCI_DEFAULT)),
});
export const SEZIONI_REPORT: { id: SezioneReport; titolo: string }[] = [
  { id: 'grafico', titolo: 'Incassato per mese' },
  { id: 'modalita', titolo: 'Per modalità di pagamento' },
  { id: 'agente', titolo: 'Per agente' },
  { id: 'tipo', titolo: 'Per tipo di pratica' },
  { id: 'voce', titolo: 'Per voce' },
];
export const METRICHE: { id: Metrica; label: string }[] = [
  { id: 'separati', label: 'Utile e rimborsi' },
  { id: 'utile', label: 'Solo utile' },
  { id: 'rimborsi', label: 'Solo rimborsi' },
  { id: 'totale', label: 'Totale incassato' },
];
export const reportDefault = (): ReportPref => ({
  grafico: { visibile: true, mostra: 'separati' },
  modalita: { visibile: true, mostra: 'utile' },
  agente: { visibile: true, mostra: 'separati' },
  tipo: { visibile: true, mostra: 'separati' },
  voce: { visibile: true, mostra: 'separati' },
});
/** Unisce preferenze salvate (anche parziali o di versioni precedenti) con i valori predefiniti. */
export function normalizzaReport(x: unknown): ReportPref {
  const def = reportDefault();
  if (!x || typeof x !== 'object')
    return def;
  const src = x as Record<string, { visibile?: unknown; mostra?: unknown } | undefined>;
  (Object.keys(def) as SezioneReport[]).forEach(k => {
    const v = src[k];
    if (!v)
      return;
    if (typeof v.visibile === 'boolean')
      def[k].visibile = v.visibile;
    if (METRICHE.some(m => m.id === v.mostra))
      def[k].mostra = v.mostra as Metrica;
  });
  return def;
}
export const PREF_DEFAULT: Preferenze = { giorniAvviso: 30, nascondiConcluse: false, mostraAgente: true, usaFatture: false, report: reportDefault() };
export const ROLES: Record<TipoPratica, string[]> = {
  Compravendita: ['Venditore', 'Acquirente'],
  Locazione: ['Locatore', 'Conduttore'],
  Perizia: ['Committente'],
  Consulenza: ['Committente'],
};
export const isProv = (v: string) => v === 'Provvigione' || v === 'Onorario';
/** Categorie per cui, aggiungendo una voce, il rimborso viene proposto pari all'importo. */
export const RIMBORSO_DEFAULT = ['Imposta di registro', 'Marche da bollo', 'Registrazione contratto', 'Visure e planimetrie', 'Accesso agli atti'];
export const rimborsoProposto = (voce: string, importo: number) => (RIMBORSO_DEFAULT.includes(voce) ? importo : 0);
/** Quota di rimborso di una voce, sempre tra 0 e l'importo. */
export const rimborsoVoce = (r: Voce) => Math.min(r.importo, Math.max(0, r.rimborso || 0));
export const utileVoce = (r: Voce) => r.importo - rimborsoVoce(r);
export const MESI = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];
export const MESI_L = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
export const PILL: Record<StatoParte, { label: string; bg: string; fg: string }> = {
  dafatturare: { label: 'Da fatturare', bg: '#F5E8C7', fg: '#7A5718' },
  ritardo: { label: 'Da fatturare', bg: '#F2DCD2', fg: '#A8412E' },
  fatturata: { label: 'Fatturata', bg: '#DDE4ED', fg: '#3E5870' },
  incassata: { label: 'Incassata', bg: '#E8EFE0', fg: '#4F7A3D' },
  vuota: { label: 'Nessuna rata', bg: '#EFE8D8', fg: '#5A5448' },
};
/** Data locale di sistema in formato ISO. */
export function todayISO(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/**
 * Data completa e plausibile (anni 1900–2199). Mentre si scrive l'anno in un campo data il valore passa per
 * 0002, 0020, 0202… o per anni a 5 cifre: i calcoli su quelle date non vanno fatti.
 */
export const dataPlausibile = (iso: unknown): iso is string =>
  typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) && +iso.slice(0, 4) >= 1900 && +iso.slice(0, 4) <= 2199;
export const fmtE = (n: number) => '€ ' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** Numero all'italiana con punto delle migliaia: 1.030,55 (decimali solo se servono, salvo `dec`). */
export function numIt(n: number, dec?: number) {
  const d = dec ?? (Math.round(n * 100) % 100 ? 2 : 0);
  const [i, f] = Math.abs(n).toFixed(d).split('.');
  return (n < 0 ? '-' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + f : '');
}
export const fmtE2 = (n: number) => '€ ' + numIt(n, 2);
export const fmtD = (s: string | null | undefined) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '—');
export const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const oggiLabel = (today: string) => `${+today.slice(8, 10)} ${MESI_L[+today.slice(5, 7) - 1]} ${today.slice(0, 4)}`;
export const fmtPerc = (p: number | null | undefined) => (p ? ` (${String(p).replace('.', ',')}%)` : '');
/** Numero per un campo di input: 4500 → "4500", 4500.5 → "4500,5". */
export const numInput = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',');
export const uid = (): string => typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2, 11);
/**
 * Converte un importo digitato: accetta "4500", "4.500", "4500,50", "€ 4.500,50".
 * Restituisce NaN se non valido.
 */
export function parseImporto(v: string | number) {
  let s = String(v).replace(/[€\s]/g, '');
  if (!s)
    return NaN;
  if (s.includes(','))
    s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s))
    s = s.replace(/\./g, '');
  return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
}
/** Etichette e colori della pill; senza fatture gli stati sono solo "Da pagare" e "Pagata". */
export function pill(st: StatoParte, usaFatture: boolean) {
  const p = PILL[st];
  if (usaFatture)
    return p;
  if (st === 'dafatturare' || st === 'ritardo')
    return { ...p, label: 'Da pagare' };
  if (st === 'incassata')
    return { ...p, label: 'Pagata' };
  return p;
}
/**
 * Stato calcolato di una voce. Con usaFatture = false il passaggio "Fatturata" non esiste:
 * una voce è da pagare (eventualmente scaduta) finché non viene registrato il pagamento.
 */
export const statoVoce = (r: Voce, today: string, usaFatture = true): StatoVoce => r.incasso ? 'incassata' : usaFatture && r.fattura ? 'fatturata' : r.scadenza < today ? 'ritardo' : 'dafatturare';
export function statoParte(pt: Parte, today: string, usaFatture = true): StatoParte {
  if (!pt.rate.length)
    return 'vuota';
  const s = pt.rate.map(r => statoVoce(r, today, usaFatture));
  if (s.includes('ritardo'))
    return 'ritardo';
  if (s.includes('dafatturare'))
    return 'dafatturare';
  if (s.includes('fatturata'))
    return 'fatturata';
  return 'incassata';
}
/** prov − Σ voci principali: > 0 resta da pianificare, < 0 eccedenza. */
export const diffProvvigione = (pt: Parte) => pt.prov - pt.rate.filter(r => isProv(r.voce)).reduce((t, r) => t + r.importo, 0);
export function avvisoProvvigione(pt: Parte) {
  const diff = diffProvvigione(pt);
  if (Math.abs(diff) < 0.005)
    return null;
  return diff > 0
    ? `Restano ${fmtE(diff)} di provvigione da pianificare`
    : `Le rate di provvigione superano l'importo concordato di ${fmtE(-diff)}`;
}
export function nextRif(pratiche: Pratica[], today: string) {
  const y = today.slice(0, 4);
  let m = 0;
  pratiche.forEach(p => {
    if (p.rif.startsWith(y + '/'))
      m = Math.max(m, parseInt(p.rif.slice(5)) || 0);
  });
  return y + '/' + String(m + 1).padStart(3, '0');
}
export function nextFattura(pratiche: Pratica[], today: string) {
  const y = today.slice(0, 4);
  let m = 0;
  pratiche.forEach(p => p.parti.forEach(pt => pt.rate.forEach(r => {
    if (r.fattura && r.fattura.data.startsWith(y))
      m = Math.max(m, parseInt(r.fattura.n) || 0);
  })));
  return String(m + 1);
}
export interface VoceRef { p: Pratica; pt: Parte; pi: number; r: Voce; st: StatoVoce }
export function tutteLeVoci(pratiche: Pratica[], today: string, usaFatture = true): VoceRef[] {
  const all: VoceRef[] = [];
  pratiche.forEach(p => p.parti.forEach((pt, pi) => pt.rate.forEach(r => all.push({ p, pt, pi, r, st: statoVoce(r, today, usaFatture) }))));
  return all;
}
/** Agente che ha generato il pagamento: quello della voce, altrimenti quello della pratica. */
export const agenteVoce = (p: Pratica, r: Voce) => r.agente || p.agente;
/** Numero di pratiche e di pagamenti attribuiti a un agente. */
export function usoAgente(pratiche: Pratica[], a: string) {
  let pr = 0, pag = 0;
  pratiche.forEach(p => {
    if (p.agente === a)
      pr++;
    p.parti.forEach(pt => pt.rate.forEach(r => { if (r.agente === a) pag++; }));
  });
  return { pr, pag };
}
export const somma = (a: { r: Voce }[]) => a.reduce((t, x) => t + x.r.importo, 0);
/** Anni presenti nei dati (fatture, incassi, aperture) più l'anno corrente, in ordine crescente. */
/** Anno a cui appartiene una pratica: quello del Rif. ("2026/041"), altrimenti quello di apertura. */
export const annoPratica = (p: Pratica) => (/^\d{4}\//.test(p.rif) ? +p.rif.slice(0, 4) : +p.aperta.slice(0, 4));
export const praticheAnno = (pratiche: Pratica[], anno: number) => pratiche.filter(p => annoPratica(p) === anno);
/** Rate non ancora pagate di pratiche degli anni precedenti, raggruppate per anno (dal più recente). */
export function arretrati(pratiche: Pratica[], anno: number, today: string, usaFatture: boolean) {
  const g = new Map<number, { anno: number; importo: number; n: number }>();
  tutteLeVoci(pratiche.filter(p => annoPratica(p) < anno), today, usaFatture)
    .filter(x => !x.r.incasso)
    .forEach(x => {
    const y = annoPratica(x.p);
    const e = g.get(y) || { anno: y, importo: 0, n: 0 };
    e.importo += x.r.importo;
    e.n++;
    g.set(y, e);
  });
  return [...g.values()].sort((a, b) => b.anno - a.anno);
}
export function anniPresenti(pratiche: Pratica[], today: string) {
  const ys = new Set([+today.slice(0, 4)]);
  pratiche.forEach(p => {
    ys.add(annoPratica(p));
    ys.add(+p.aperta.slice(0, 4));
    p.parti.forEach(pt => pt.rate.forEach(r => {
      if (r.fattura)
        ys.add(+r.fattura.data.slice(0, 4));
      if (r.incasso)
        ys.add(+r.incasso.slice(0, 4));
    }));
  });
  return [...ys].filter(y => y > 1900).sort((a, b) => a - b);
}
export function report(pratiche: Pratica[], anno: number, today: string) {
  const Y = String(anno);
  const all = tutteLeVoci(pratiche, today);
  const fm: number[] = Array(12).fill(0);
  const im: number[] = Array(12).fill(0);
  const um: number[] = Array(12).fill(0);
  const rm: number[] = Array(12).fill(0);
  let fatt = 0, inc = 0, aperto = 0, daIncassare = 0, incU = 0, incR = 0;
  all.forEach(x => {
    if (x.r.fattura && x.r.fattura.data.startsWith(Y)) {
      fm[+x.r.fattura.data.slice(5, 7) - 1] += x.r.importo;
      fatt += x.r.importo;
      if (!x.r.incasso)
        aperto += x.r.importo;
    }
    if (!x.r.incasso && x.r.scadenza.startsWith(Y))
      daIncassare += x.r.importo;
    if (x.r.incasso && x.r.incasso.startsWith(Y)) {
      const mi = +x.r.incasso.slice(5, 7) - 1;
      im[mi] += x.r.importo;
      um[mi] += utileVoce(x.r);
      rm[mi] += rimborsoVoce(x.r);
      inc += x.r.importo;
      incU += utileVoce(x.r);
      incR += rimborsoVoce(x.r);
    }
  });
  const grp = (keyFn: (x: VoceRef) => string) => {
    const g: Record<string, { f: number; i: number; u: number; r: number; n: number; nU: number; nR: number }> = {};
    all.forEach(x => {
      const k = keyFn(x);
      g[k] = g[k] || { f: 0, i: 0, u: 0, r: 0, n: 0, nU: 0, nR: 0 };
      if (x.r.fattura && x.r.fattura.data.startsWith(Y))
        g[k].f += x.r.importo;
      if (x.r.incasso && x.r.incasso.startsWith(Y)) {
        g[k].i += x.r.importo;
        g[k].n++;
        if (utileVoce(x.r) > 0)
          g[k].nU++;
        if (rimborsoVoce(x.r) > 0)
          g[k].nR++;
        g[k].u += utileVoce(x.r);
        g[k].r += rimborsoVoce(x.r);
      }
    });
    const mx = Math.max(1, ...Object.values(g).map(v => v.f));
    const mxI = Math.max(1, ...Object.values(g).map(v => v.i));
    const mxU = Math.max(1, ...Object.values(g).map(v => v.u));
    return Object.entries(g)
      .filter(([, v]) => v.f || v.i)
      .sort((a, b) => b[1].f - a[1].f || b[1].i - a[1].i)
      .map(([k, v]) => ({ label: k, ...v, w: (v.f / mx) * 100, wI: (v.i / mxI) * 100, wU: (v.u / mxU) * 100 }));
  };
  const mx = Math.max(1, ...fm, ...im);
  return {
    fatt, inc, aperto, daIncassare, incU, incR,
    bars: MESI.map((m, i) => ({ m, f: fm[i], i: im[i], u: um[i], r: rm[i], hF: (fm[i] / mx) * 100, hI: (im[i] / mx) * 100 })),
    perTipo: grp(x => x.p.tipo),
    perAgente: grp(x => agenteVoce(x.p, x.r)),
    perVoce: grp(x => x.r.voce),
    perModalita: grp(x => x.r.modalita || MODALITA_NON_INDICATA),
  };
}
// ---------- Aggiornamenti immutabili ----------
export function updParte(pratiche: Pratica[], pid: string, pi: number, fn: (pt: Parte) => Parte): Pratica[] {
  return pratiche.map(p => (p.id !== pid ? p : { ...p, parti: p.parti.map((pt, i) => (i !== pi ? pt : fn(pt))) }));
}
export function updVoce(pratiche: Pratica[], pid: string, pi: number, rid: string, fn: (r: Voce) => Voce): Pratica[] {
  return updParte(pratiche, pid, pi, pt => ({ ...pt, rate: pt.rate.map(r => (r.id !== rid ? r : fn(r))) }));
}
/**
 * Registra un pagamento su una voce. Se l'importo pagato è inferiore a quello della voce, la voce
 * si divide in due: la parte pagata e il residuo ancora da pagare (con la scadenza indicata).
 * Il rimborso spese si ripartisce in proporzione.
 */
export function registraPagamento(r: Voce, pagato: number, dati: { data: string; modalita: string | null; agente?: string | null }, scadenzaResiduo: string): Voce[] {
  const cent = (n: number) => Math.round(n * 100) / 100;
  const pag = cent(Math.min(pagato, r.importo));
  const paid: Voce = { ...r, incasso: dati.data, modalita: dati.modalita, agente: dati.agente || r.agente };
  if (pag >= r.importo - 0.005)
    return [paid];
  const rimb = rimborsoVoce(r);
  const rimbPag = cent(rimb * (pag / r.importo));
  return [
    { ...paid, importo: pag, rimborso: rimbPag },
    { ...r, id: uid(), importo: cent(r.importo - pag), rimborso: cent(rimb - rimbPag), scadenza: scadenzaResiduo, incasso: null, modalita: null },
  ];
}
/** Annulla un passo: incassata → fatturata, fatturata → da fatturare. */
export const annullaVoce = (r: Voce): Voce => (r.incasso ? { ...r, incasso: null, modalita: null } : { ...r, fattura: null });
export function rinominaAgente(pratiche: Pratica[], vecchio: string, nuovo: string): Pratica[] {
  return pratiche.map(p => ({
    ...p,
    agente: p.agente === vecchio ? nuovo : p.agente,
    parti: p.parti.map(pt => ({ ...pt, rate: pt.rate.map(r => (r.agente === vecchio ? { ...r, agente: nuovo } : r)) })),
  }));
}
export function rinominaModalita(pratiche: Pratica[], vecchio: string, nuovo: string): Pratica[] {
  return pratiche.map(p => ({
    ...p,
    parti: p.parti.map(pt => ({ ...pt, rate: pt.rate.map(r => (r.modalita === vecchio ? { ...r, modalita: nuovo } : r)) })),
  }));
}
export function usoModalita(pratiche: Pratica[], m: string) {
  let n = 0;
  pratiche.forEach(p => p.parti.forEach(pt => pt.rate.forEach(r => { if (r.incasso && r.modalita === m) n++; })));
  return n;
}
export function rinominaVoce(pratiche: Pratica[], tipo: TipoPratica, vecchio: string, nuovo: string): Pratica[] {
  return pratiche.map(p => p.tipo !== tipo
    ? p
    : { ...p, parti: p.parti.map(pt => ({ ...pt, rate: pt.rate.map(r => (r.voce === vecchio ? { ...r, voce: nuovo } : r)) })) });
}
