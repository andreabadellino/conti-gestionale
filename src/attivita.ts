// Attività: ricorrenze, inserimento rapido, condizioni, regole automatiche, modelli e importazione
// dalla To-do Conti. Funzioni pure sui dati dello scadenziario.
import { days, uid } from './logic';
import { PALETTE, PRIO, addDays, nuovaAttivita } from './scad';
import type { Attivita, Categoria, Commento, Etichetta, ModelloAttivita, PaletteKey, Prio, RegolaAttivita, Ricorrenza, ScadenziarioCfg, SottoAttivita } from './types';

const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const MESI3 = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const WD: Record<string, number> = { dom: 0, lun: 1, mar: 2, mer: 3, gio: 4, ven: 5, sab: 6 };
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daIso = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

// ---------- Priorità ----------

/** p1…p4 dell'inserimento rapido. */
export const PRIO_P: Record<string, Prio> = { 1: 'alta', 2: 'media', 3: 'bassa', 4: 'nessuna' };
export const P_DI: Record<Prio, string> = { alta: 'p1', media: 'p2', bassa: 'p3', nessuna: 'p4' };

// ---------- Ricorrenze ----------

export const RICORRENZE: [string, string][] = [
  ['day', 'Ogni giorno'],
  ['weekdays', 'Ogni giorno feriale'],
  ['week', 'Ogni settimana'],
  ['month', 'Ogni mese'],
  ['year', 'Ogni anno'],
  ...GIORNI.map((g, i) => [`dow${i}`, `Ogni ${g}`] as [string, string]).slice(1).concat([['dow0', 'Ogni domenica']]),
];
export const chiaveRicorrenza = (r: Ricorrenza | null) => (!r ? '' : r.type === 'dow' ? `dow${r.dow ?? 0}` : r.type);
export const daChiaveRicorrenza = (k: string): Ricorrenza | null =>
  !k ? null : k.startsWith('dow') ? { type: 'dow', dow: +k.slice(3) } : { type: k as Ricorrenza['type'] };
export function etichettaRicorrenza(r: Ricorrenza | null) {
  if (!r)
    return '';
  return ({ day: 'ogni giorno', weekdays: 'ogni giorno feriale', week: 'ogni settimana', month: 'ogni mese', year: 'ogni anno' } as Record<string, string>)[r.type]
    || `ogni ${GIORNI[r.dow ?? 0]}`;
}
function prossimaUna(r: Ricorrenza, s: string) {
  const d = daIso(s);
  if (r.type === 'day')
    d.setDate(d.getDate() + 1);
  else if (r.type === 'week')
    d.setDate(d.getDate() + 7);
  else if (r.type === 'month') {
    const g = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(g, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  else if (r.type === 'year')
    d.setFullYear(d.getFullYear() + 1);
  else if (r.type === 'weekdays') {
    do d.setDate(d.getDate() + 1);
    while (d.getDay() === 0 || d.getDay() === 6);
  }
  else {
    do d.setDate(d.getDate() + 1);
    while (d.getDay() !== (r.dow ?? 0));
  }
  return iso(d);
}
/** Prossima scadenza di un'attività ricorrente, non prima di domani. */
export function prossimaData(r: Ricorrenza, da: string, today: string) {
  let n = prossimaUna(r, da || today);
  while (n <= today)
    n = prossimaUna(r, n);
  return n;
}
/** Primo giorno (da oggi) con quel giorno della settimana. */
function primoGiorno(dow: number, today: string, escludiOggi: boolean) {
  const d = daIso(today);
  if (escludiOggi)
    d.setDate(d.getDate() + 1);
  while (d.getDay() !== dow)
    d.setDate(d.getDate() + 1);
  return iso(d);
}

// ---------- Inserimento rapido ----------

export interface Analisi {
  title: string;
  prio: Prio | null;
  cat: string | null;
  labels: string[];
  /** Etichette scritte con @ che non esistono ancora. */
  nuoveEtichette: string[];
  date: string | null;
  time: string | null;
  recur: Ricorrenza | null;
  /** Elementi riconosciuti, per l'anteprima. */
  chips: { tipo: 'data' | 'prio' | 'lista' | 'etichetta' | 'ricorrenza'; testo: string }[];
}
const normNome = (s: string) => s.toLowerCase().replace(/\s+/g, '');
const WDRE = '(luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica)';
const MRE = '(gen(?:naio)?|feb(?:braio)?|mar(?:zo)?|apr(?:ile)?|mag(?:gio)?|giu(?:gno)?|lug(?:lio)?|ago(?:sto)?|set(?:tembre)?|ott(?:obre)?|nov(?:embre)?|dic(?:embre)?)';

/** Data in parole: "Oggi", "Domani", "Lunedì", "12 mar". */
export function dataInParole(s: string, today: string) {
  const n = days(today, s);
  if (n === 0)
    return 'Oggi';
  if (n === 1)
    return 'Domani';
  if (n === -1)
    return 'Ieri';
  const d = daIso(s);
  if (n > 1 && n < 7)
    return GIORNI[d.getDay()].charAt(0).toUpperCase() + GIORNI[d.getDay()].slice(1);
  return `${d.getDate()} ${MESI3[d.getMonth()]}${d.getFullYear() !== daIso(today).getFullYear() ? ` ${d.getFullYear()}` : ''}`;
}

/**
 * Riconosce in una frase priorità (p1…p4), lista (#nome), etichette (@nome), ricorrenza ("ogni lunedì"),
 * ora ("alle 9", "15:30") e data ("domani", "tra 3 giorni", "12 marzo", "12/3", "venerdì").
 */
export function analizza(testo: string, cfg: Pick<ScadenziarioCfg, 'cats' | 'etichette'>, today: string): Analisi {
  let s = ` ${testo} `;
  const o: Analisi = { title: '', prio: null, cat: null, labels: [], nuoveEtichette: [], date: null, time: null, recur: null, chips: [] };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = s.match(re);
    if (m && fn(m) !== false) {
      s = s.replace(m[0], ' ');
      return true;
    }
    return false;
  };
  take(/\s[pP]([1-4])(?=\s)/, m => {
    o.prio = PRIO_P[m[1]];
    o.chips.push({ tipo: 'prio', testo: `Priorità ${PRIO[o.prio].label.toLowerCase()}` });
  });
  take(/\s#([^\s#@]+)(?=\s)/, m => {
    const k = normNome(m[1]);
    const c = cfg.cats.find(x => normNome(x.label) === k) || cfg.cats.find(x => normNome(x.label).startsWith(k));
    if (!c)
      return false;
    o.cat = c.id;
    o.chips.push({ tipo: 'lista', testo: c.label });
  });
  while (take(/\s@([^\s#@]+)(?=\s)/, m => {
    const e = cfg.etichette.find(x => x.nome.toLowerCase() === m[1].toLowerCase());
    if (e) {
      if (!o.labels.includes(e.id))
        o.labels.push(e.id);
      o.chips.push({ tipo: 'etichetta', testo: e.nome });
    }
    else {
      o.nuoveEtichette.push(m[1]);
      o.chips.push({ tipo: 'etichetta', testo: `${m[1]} (nuova)` });
    }
  }));
  const wdN = (w: string) => WD[w.slice(0, 3).toLowerCase()];
  take(new RegExp(`\\sogni\\s+(giorno feriale|giorno|settimana|mese|anno|${WDRE.slice(1, -1)})(?=\\s)`, 'i'), m => {
    const w = m[1].toLowerCase();
    o.recur = w === 'giorno feriale' ? { type: 'weekdays' } : w === 'giorno' ? { type: 'day' } : w === 'settimana' ? { type: 'week' } : w === 'mese' ? { type: 'month' } : w === 'anno' ? { type: 'year' } : { type: 'dow', dow: wdN(w) };
    o.chips.push({ tipo: 'ricorrenza', testo: etichettaRicorrenza(o.recur) });
  });
  if (!take(/\s(?:alle\s+|ore\s+)?(\d{1,2})[:.](\d{2})(?=\s)/i, m => {
    const h = +m[1], mi = +m[2];
    if (h > 23 || mi > 59)
      return false;
    o.time = `${pad(h)}:${pad(mi)}`;
  }))
    take(/\s(?:alle|ore)\s+(\d{1,2})(?=\s)/i, m => {
      const h = +m[1];
      if (h > 23)
        return false;
      o.time = `${pad(h)}:00`;
    });
  const y0 = daIso(today).getFullYear();
  const crea = (g: number, mi: number, a: number | null) => {
    if (mi < 0 || mi > 11)
      return false;
    let d = new Date(a || y0, mi, g);
    if (d.getMonth() !== mi)
      return false;
    if (!a && iso(d) < today)
      d = new Date(y0 + 1, mi, g);
    o.date = iso(d);
  };
  void (take(/\s(oggi|stasera|stamattina)(?=\s)/i, () => {
    o.date = today;
  })
    || take(/\sdopodomani(?=\s)/i, () => {
      o.date = addDays(today, 2);
    })
    || take(/\sdomani(?=\s)/i, () => {
      o.date = addDays(today, 1);
    })
    || take(/\stra\s+(\d{1,3})\s+(giorni|giorno|settimane|settimana|mesi|mese)(?=\s)/i, m => {
      const n = +m[1], u = m[2].toLowerCase();
      if (u.startsWith('giorn'))
        o.date = addDays(today, n);
      else if (u.startsWith('settiman'))
        o.date = addDays(today, 7 * n);
      else {
        const d = daIso(today);
        d.setMonth(d.getMonth() + n);
        o.date = iso(d);
      }
    })
    || take(/\s(?:la\s+)?prossima\s+settimana(?=\s)/i, () => {
      o.date = primoGiorno(1, today, true);
    })
    || take(new RegExp(`\\s(\\d{1,2})\\s+${MRE}(?:\\s+(\\d{4}))?(?=\\s)`, 'i'), m => crea(+m[1], MESI3.indexOf(m[2].slice(0, 3).toLowerCase()), m[3] ? +m[3] : null))
    || take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, m => crea(+m[1], +m[2] - 1, m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null))
    || take(new RegExp(`\\s(?:(?:il|di|questo|questa)\\s+)?${WDRE}(?:\\s+prossim[oa])?(?=\\s)`, 'i'), m => {
      o.date = primoGiorno(wdN(m[1]), today, true);
    }));
  if (o.time && !o.date && !o.recur)
    o.date = today;
  if (o.recur && !o.date)
    o.date = o.recur.type === 'dow' ? primoGiorno(o.recur.dow ?? 0, today, false) : today;
  if (o.date)
    o.chips.unshift({ tipo: 'data', testo: dataInParole(o.date, today) + (o.time ? ` ${o.time}` : '') });
  o.title = s.replace(/\s+/g, ' ').trim();
  return o;
}

/** Stato modificabile durante le automazioni. */
export interface Bozza { attivita: Attivita[]; scad: ScadenziarioCfg }
const PALETTE_ETICHETTE: PaletteKey[] = ['ardesia', 'terracotta', 'bosco', 'ocra', 'vigna', 'pietra'];

/** Crea l'attività descritta da una frase già analizzata (aggiungendo le etichette nuove). */
export function inserisci(b: Bozza, p: Analisi, today: string, base: Partial<Attivita> = {}): Attivita {
  const labels = [...(base.labels || []), ...p.labels];
  p.nuoveEtichette.forEach(n => {
    let e = b.scad.etichette.find(x => x.nome.toLowerCase() === n.toLowerCase());
    if (!e) {
      e = { id: uid(), nome: n, palette: PALETTE_ETICHETTE[b.scad.etichette.length % PALETTE_ETICHETTE.length] };
      b.scad.etichette.push(e);
    }
    labels.push(e.id);
  });
  const cat = p.cat || base.cat || b.scad.defaultCat;
  const a = nuovaAttivita(b.scad, today, {
    ...base,
    title: p.title,
    cat,
    sezioneId: p.cat && p.cat !== base.cat ? '' : base.sezioneId || '',
    prio: p.prio || base.prio || b.scad.defaultPrio,
    date: p.date ?? base.date ?? '',
    time: p.time || '',
    recur: p.recur,
    labels: [...new Set(labels)],
  });
  b.attivita.push(a);
  return a;
}

// ---------- Condizioni ----------

/**
 * Condizione nel linguaggio della To-do: "|" = oppure, "&" = e, "!" = non. Termini: p1…p4, @etichetta,
 * #lista, oggi, domani, in ritardo, senza data, 7 giorni, ricorrenti; altrimenti testo contenuto nel titolo.
 */
export function soddisfa(a: Attivita, q: string, cfg: Pick<ScadenziarioCfg, 'cats' | 'etichette'>, today: string) {
  if (!q.trim())
    return true;
  return q.split('|').some(or => or.split('&').every(raw => {
    let t = raw.trim().toLowerCase();
    if (!t)
      return true;
    let neg = false;
    if (t[0] === '!') {
      neg = true;
      t = t.slice(1).trim();
    }
    let r: boolean;
    if (/^p[1-4]$/.test(t))
      r = a.prio === PRIO_P[t[1]];
    else if (t[0] === '@') {
      const e = cfg.etichette.find(x => x.nome.toLowerCase() === t.slice(1));
      r = !!e && a.labels.includes(e.id);
    }
    else if (t[0] === '#') {
      const c = cfg.cats.find(x => normNome(x.label) === normNome(t.slice(1)));
      r = !!c && a.cat === c.id;
    }
    else if (t === 'oggi')
      r = a.date === today;
    else if (t === 'domani')
      r = a.date === addDays(today, 1);
    else if (t === 'in ritardo' || t === 'scadute')
      r = !!a.date && a.date < today;
    else if (t === 'senza data')
      r = !a.date;
    else if (t === '7 giorni' || t === 'settimana')
      r = !!a.date && a.date >= today && a.date <= addDays(today, 6);
    else if (t === 'ricorrenti')
      r = !!a.recur;
    else
      r = a.title.toLowerCase().includes(t);
    return neg ? !r : r;
  }));
}

// ---------- Modelli ----------

/** Riempie {nome} e toglie un trattino rimasto in fondo. */
const riempi = (s: string, nome: string) => s.split('{nome}').join(nome).replace(/\s*[—–-]\s*$/, '').trim();

/**
 * Applica un modello: un'attività per ogni passo, con la scadenza a `offset` giorni da `inizio`
 * e gli stessi collegamenti di `base` (pratica, compravendita, contratto, progetto).
 */
export function applicaModello(b: Bozza, m: ModelloAttivita, nome: string, inizio: string, base: Partial<Attivita> = {}): Attivita[] {
  const nm = nome.trim();
  const cat = b.scad.cats.some(c => c.id === m.cat) ? m.cat : b.scad.defaultCat;
  const sez = b.scad.cats.find(c => c.id === cat)?.sezioni.some(z => z.id === m.sezioneId) ? m.sezioneId : '';
  const nuove = m.passi.filter(p => p.titolo.trim()).map(p => nuovaAttivita(b.scad, inizio, {
    praticaId: base.praticaId || '',
    compravenditaId: base.compravenditaId || '',
    contrattoId: base.contrattoId || '',
    progettoId: base.progettoId || '',
    title: p.titolo.includes('{nome}') ? riempi(p.titolo, nm) : nm ? `${p.titolo.trim()} — ${nm}` : p.titolo.trim(),
    date: addDays(inizio, p.offset),
    cat,
    sezioneId: sez,
    prio: m.prio,
    // segna il modello di provenienza: la regola che lo applica non scatta sui suoi passi
    auto: { modello: m.id },
  }));
  b.attivita.push(...nuove);
  b.scad.modelli = b.scad.modelli.map(x => (x.id === m.id ? { ...x, usi: x.usi + 1 } : x));
  return nuove;
}

// ---------- Regole automatiche ----------

export const EVENTI: [RegolaAttivita['trigger'], string][] = [['add', 'Quando aggiungo'], ['complete', 'Quando completo'], ['overdue', 'Quando è in ritardo di']];
export const AZIONI: [RegolaAttivita['action'], string][] = [
  ['priority', 'Imposta la priorità'],
  ['label', "Aggiungi l'etichetta"],
  ['move', 'Sposta nella lista'],
  ['date', 'Sposta la scadenza a oggi +'],
  ['create', "Crea un'attività"],
  ['template', 'Applica il modello'],
];

/** Descrizione della regola, se non ha un nome. */
export function fraseRegola(r: RegolaAttivita, cfg: ScadenziarioCfg) {
  const ev = r.trigger === 'overdue' ? `Quando un'attività è in ritardo di ${r.days} giorni` : r.trigger === 'add' ? "Quando aggiungo un'attività" : "Quando completo un'attività";
  const se = r.cond.trim() ? ` che corrisponde a «${r.cond.trim()}»` : '';
  const az = r.action === 'priority' ? `priorità ${PRIO[r.value as Prio]?.label.toLowerCase() || r.value}`
    : r.action === 'label' ? `etichetta @${cfg.etichette.find(e => e.id === r.value)?.nome || '?'}`
      : r.action === 'move' ? `sposta in ${cfg.cats.find(c => c.id === r.value.split('|')[0])?.label || '?'}`
        : r.action === 'date' ? `scadenza a oggi + ${r.value || 0} giorni`
          : r.action === 'create' ? `crea «${r.value}»`
            : `applica il modello «${cfg.modelli.find(m => m.id === r.value)?.nome || '?'}»`;
  return `${ev}${se}: ${az}`;
}

function esegui(b: Bozza, r: RegolaAttivita, a: Attivita, today: string, profondita: number) {
  const v = r.value;
  if (r.action === 'priority') {
    const p = (String(v) in PRIO ? v : 'alta') as Prio;
    if (PRIO[p].rank < PRIO[a.prio].rank)
      a.prio = p;
  }
  else if (r.action === 'label') {
    if (b.scad.etichette.some(e => e.id === v) && !a.labels.includes(v))
      a.labels = [...a.labels, v];
  }
  else if (r.action === 'move') {
    const [c, z] = v.split('|');
    const cat = b.scad.cats.find(x => x.id === c);
    if (cat) {
      a.cat = cat.id;
      a.sezioneId = cat.sezioni.some(x => x.id === z) ? z : '';
    }
  }
  else if (r.action === 'date')
    a.date = addDays(today, Number(v) || 0);
  else if (r.action === 'create') {
    const p = analizza(v.split('{nome}').join(a.title), b.scad, today);
    if (p.title) {
      const n = inserisci(b, p, today, {
        cat: a.cat, sezioneId: a.sezioneId,
        praticaId: a.praticaId, compravenditaId: a.compravenditaId, contrattoId: a.contrattoId, progettoId: a.progettoId,
      });
      regole(b, 'add', n, today, profondita + 1);
    }
  }
  else if (r.action === 'template') {
    const m = b.scad.modelli.find(x => x.id === v);
    if (m)
      applicaModello(b, m, a.title, today, a);
  }
}

/** Applica le regole attive per l'evento; restituisce i nomi delle regole scattate. */
export function regole(b: Bozza, evento: 'add' | 'complete', a: Attivita, today: string, profondita = 0): string[] {
  const scattate: string[] = [];
  if (profondita > 2)
    return scattate;
  b.scad.regole.filter(r => r.on && r.trigger === evento).forEach(r => {
    if (!soddisfa(a, r.cond, b.scad, today) || (r.action === 'template' && a.auto.modello === r.value))
      return;
    esegui(b, r, a, today, profondita);
    b.scad.regole = b.scad.regole.map(x => (x.id === r.id ? { ...x, runs: x.runs + 1 } : x));
    scattate.push(r.nome || fraseRegola(r, b.scad));
  });
  return scattate;
}

/** Copia modificabile di attività e impostazioni. */
export const bozza = (d: Bozza): Bozza => structuredClone({ attivita: d.attivita, scad: d.scad });

export const testoScattate = (f: string[]) => (f.length ? ` · ${f.length === 1 ? `automazione «${f[0]}»` : `${f.length} automazioni`}` : '');

/**
 * Completa (o riapre) un'attività. Un'attività ricorrente non si chiude: passa alla prossima scadenza
 * con le sotto-attività di nuovo da fare.
 */
export function completa(d: Bozza, id: string, today: string): { b: Bozza; msg: string } | null {
  const b = bozza(d);
  const a = b.attivita.find(x => x.id === id);
  if (!a)
    return null;
  if (a.status === 'done') {
    a.status = 'todo';
    a.completedAt = null;
    return { b, msg: 'Attività riaperta' };
  }
  if (a.recur) {
    a.date = prossimaData(a.recur, a.date, today);
    a.subs = a.subs.map(s => ({ ...s, done: false }));
    if (a.status === 'doing')
      a.status = 'todo';
    const f = regole(b, 'complete', a, today);
    return { b, msg: `Prossima scadenza: ${dataInParole(a.date, today).toLowerCase()}${testoScattate(f)}` };
  }
  a.status = 'done';
  a.completedAt = today;
  const f = regole(b, 'complete', a, today);
  return { b, msg: `Attività completata${testoScattate(f)}` };
}

/** Aggiunge un'attività da una frase (inserimento rapido) e applica le regole "quando aggiungo". */
export function aggiungiDaTesto(d: Bozza, testo: string, today: string, base: Partial<Attivita> = {}): { b: Bozza; a: Attivita; msg: string } | null {
  const b = bozza(d);
  const p = analizza(testo, b.scad, today);
  if (!p.title)
    return null;
  const a = inserisci(b, p, today, base);
  const f = regole(b, 'add', a, today);
  return { b, a, msg: `Attività aggiunta${testoScattate(f)}` };
}

/** Regole "in ritardo": ognuna si applica una volta per ogni scadenza dell'attività. */
export function controllaRitardi(d: Bozza, today: string): { b: Bozza; n: number; nomi: string[] } | null {
  const attive = d.scad.regole.filter(r => r.on && r.trigger === 'overdue');
  const colpita = (r: RegolaAttivita, a: Attivita) => a.status !== 'done' && !!a.date && days(a.date, today) >= Math.max(1, r.days)
    && a.auto[r.id] !== a.date && soddisfa(a, r.cond, d.scad, today);
  if (!attive.some(r => d.attivita.some(a => colpita(r, a))))
    return null;
  const b = bozza(d);
  let n = 0;
  const nomi: string[] = [];
  attive.forEach(r => [...b.attivita].forEach(a => {
    if (!colpita(r, a))
      return;
    const prima = a.date;
    esegui(b, r, a, today, 0);
    a.auto = { ...a.auto, [r.id]: prima };
    b.scad.regole = b.scad.regole.map(x => (x.id === r.id ? { ...x, runs: x.runs + 1 } : x));
    n++;
    const nm = r.nome || fraseRegola(r, b.scad);
    if (!nomi.includes(nm))
      nomi.push(nm);
  }));
  return { b, n, nomi };
}

// ---------- Importazione dalla To-do Conti ----------

/** Colori dei progetti e delle etichette della To-do → tavolozza del gestionale. */
const COLORI: Record<string, PaletteKey> = {
  '#3f5e37': 'bosco', '#b8634a': 'terracotta', '#3e5870': 'ardesia', '#b3812a': 'ocra', '#756f62': 'pietra',
  '#819d74': 'vigna', '#9c4f38': 'terracotta', '#5a5448': 'pietra', '#a8412e': 'terracotta',
};
const paletteDi = (c: unknown) => COLORI[String(c || '').toLowerCase()] || 'pietra';
type Grezzo = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface EsitoTodo { b: Bozza; attivita: number; liste: number; etichette: number; modelli: number; regole: number }

/** Riconosce un file della To-do Conti. */
export const eTodo = (j: unknown) => !!j && typeof j === 'object' && Array.isArray((j as Grezzo).tasks) && Array.isArray((j as Grezzo).projects);

/**
 * Porta nel gestionale i dati della To-do: i progetti diventano liste (con le stesse sezioni), le sotto-attività
 * diventano voci della lista di controllo, commenti, etichette, ricorrenze, modelli e regole vengono conservati.
 * Liste ed etichette con lo stesso nome di quelle esistenti vengono riutilizzate.
 */
export function importaTodo(d: Bozza, json: unknown, today: string): EsitoTodo {
  const j = json as Grezzo;
  if (!eTodo(j))
    throw new Error('Il file scelto non è un archivio della To-do Conti.');
  const b = bozza(d);
  const esito: EsitoTodo = { b, attivita: 0, liste: 0, etichette: 0, modelli: 0, regole: 0 };
  const tasks: Grezzo[] = j.tasks.filter((t: Grezzo) => t && t.id);
  // liste
  const mappaCat = new Map<string, string>();
  const mappaSez = new Map<string, string>();
  (j.projects as Grezzo[]).forEach(p => {
    if (!p || !p.id)
      return;
    const usata = tasks.some(t => t.projectId === p.id);
    if (p.id === 'inbox' && !usata)
      return;
    const nome = String(p.name || 'Lista');
    let c: Categoria | undefined = b.scad.cats.find(x => normNome(x.label) === normNome(nome));
    if (!c) {
      c = { id: `td-${uid()}`, label: nome, palette: paletteDi(p.color), sezioni: [], board: j.layouts?.[`project:${p.id}`] === 'board' ? 'sezione' : 'stato' };
      b.scad.cats.push(c);
      esito.liste++;
    }
    const cat = c;
    mappaCat.set(String(p.id), cat.id);
    (Array.isArray(p.sections) ? p.sections : []).forEach((z: Grezzo) => {
      let s = cat.sezioni.find(x => normNome(x.nome) === normNome(String(z.name || '')));
      if (!s) {
        s = { id: uid(), nome: String(z.name || 'Sezione') };
        cat.sezioni.push(s);
      }
      mappaSez.set(String(z.id), s.id);
    });
  });
  // etichette
  const mappaEt = new Map<string, string>();
  (Array.isArray(j.labels) ? j.labels : []).forEach((l: Grezzo) => {
    if (!l || !l.name)
      return;
    let e: Etichetta | undefined = b.scad.etichette.find(x => x.nome.toLowerCase() === String(l.name).toLowerCase());
    if (!e) {
      e = { id: uid(), nome: String(l.name), palette: paletteDi(l.color) };
      b.scad.etichette.push(e);
      esito.etichette++;
    }
    mappaEt.set(String(l.id), e.id);
  });
  // attività: le sotto-attività (anche annidate) diventano voci della lista di controllo
  const perId = new Map(tasks.map(t => [String(t.id), t]));
  const radice = (t: Grezzo) => {
    let x = t;
    for (let i = 0; i < 20 && x.parentId && perId.has(String(x.parentId)); i++)
      x = perId.get(String(x.parentId));
    return x;
  };
  const giorno = (ms: unknown) => (Number.isFinite(Number(ms)) && Number(ms) > 0 ? iso(new Date(Number(ms))) : today);
  const nuove = new Map<string, Attivita>();
  const dataOk = (s: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : '');
  [...tasks].sort((x, y) => (Number(x.order) || 0) - (Number(y.order) || 0)).filter(t => radice(t) === t).forEach(t => {
    const cat = mappaCat.get(String(t.projectId)) || b.scad.defaultCat;
    const r = t.recur && typeof t.recur === 'object' ? t.recur : null;
    const commenti: Commento[] = (Array.isArray(t.comments) ? t.comments : []).filter((c: Grezzo) => c && c.text)
      .map((c: Grezzo) => ({ id: uid(), testo: String(c.text), at: Number(c.at) > 0 ? new Date(Number(c.at)).toISOString() : '' }));
    const a = nuovaAttivita(b.scad, today, {
      title: String(t.title || ''),
      notes: String(t.desc || ''),
      cat,
      sezioneId: t.sectionId ? mappaSez.get(String(t.sectionId)) || '' : '',
      prio: PRIO_P[String(t.priority)] || 'nessuna',
      date: dataOk(t.date),
      time: /^\d{2}:\d{2}$/.test(String(t.time || '')) ? String(t.time) : '',
      recur: r && ['day', 'weekdays', 'week', 'month', 'year', 'dow'].includes(r.type) ? (r.type === 'dow' ? { type: 'dow', dow: Number(r.dow) || 0 } : { type: r.type }) : null,
      labels: (Array.isArray(t.labels) ? t.labels : []).map((l: string) => mappaEt.get(String(l))).filter(Boolean) as string[],
      commenti,
      reminder: 'Nessuno',
      status: t.done ? 'done' : 'todo',
      completedAt: t.done ? giorno(t.doneAt) : null,
    });
    nuove.set(String(t.id), a);
  });
  tasks.filter(t => radice(t) !== t).sort((x, y) => (Number(x.order) || 0) - (Number(y.order) || 0)).forEach(t => {
    const a = nuove.get(String(radice(t).id));
    if (!a)
      return;
    const dt = dataOk(t.date);
    const sub: SottoAttivita = { id: uid(), text: `${String(t.title || '')}${dt && !t.done ? ` (entro il ${+dt.slice(8)}/${+dt.slice(5, 7)})` : ''}`, done: !!t.done };
    a.subs.push(sub);
  });
  b.attivita.push(...nuove.values());
  esito.attivita = nuove.size;
  // modelli e regole (quelli con lo stesso nome già presenti non vengono duplicati)
  const mappaMod = new Map<string, string>();
  (Array.isArray(j.templates) ? j.templates : []).forEach((tp: Grezzo) => {
    if (!tp || !tp.id)
      return;
    const nome = String(tp.name || tp.title || 'Modello');
    const gia = b.scad.modelli.find(m => m.nome.toLowerCase() === nome.toLowerCase());
    if (gia) {
      mappaMod.set(String(tp.id), gia.id);
      return;
    }
    const subs: Grezzo[] = Array.isArray(tp.subs) ? tp.subs : [];
    const m: ModelloAttivita = {
      id: uid(), nome,
      cat: mappaCat.get(String(tp.projectId)) || b.scad.defaultCat,
      sezioneId: tp.sectionId ? mappaSez.get(String(tp.sectionId)) || '' : '',
      prio: PRIO_P[String(tp.priority)] || 'media',
      usi: 0,
      passi: subs.length
        ? subs.map(s => ({ titolo: String(s.title || ''), offset: Number(s.offset) || 0 }))
        : [{ titolo: String(tp.title || nome), offset: Number(tp.offset) || 0 }],
    };
    b.scad.modelli.push(m);
    mappaMod.set(String(tp.id), m.id);
    esito.modelli++;
  });
  (Array.isArray(j.rules) ? j.rules : []).forEach((r: Grezzo) => {
    if (!r || !r.id || b.scad.regole.some(x => x.nome && x.nome.toLowerCase() === String(r.name || '').toLowerCase()))
      return;
    const action = String(r.action);
    let value = String(r.value ?? '');
    if (action === 'priority')
      value = PRIO_P[value] || 'alta';
    else if (action === 'label')
      value = mappaEt.get(value) || '';
    else if (action === 'move') {
      const [p, z] = value.split('|');
      value = `${mappaCat.get(p) || ''}|${mappaSez.get(z) || ''}`;
    }
    else if (action === 'template')
      value = mappaMod.get(value) || '';
    else if (action !== 'create' && action !== 'date')
      return;
    b.scad.regole.push({
      id: uid(), nome: String(r.name || ''), on: r.on !== false,
      trigger: (['add', 'complete', 'overdue'].includes(r.trigger) ? r.trigger : 'add'),
      days: Math.max(1, Number(r.days) || 1), cond: String(r.cond || ''),
      action: action as RegolaAttivita['action'], value, runs: 0,
    });
    esito.regole++;
  });
  b.scad.todo = 'fatto';
  return esito;
}

/** Colore di un'etichetta. */
export const coloreEtichetta = (e: Etichetta) => PALETTE[e.palette];
