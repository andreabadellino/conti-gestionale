// Importazione in massa dei contratti di locazione da una cartella: ogni sottocartella con un contratto
// (Word o PDF) e le ricevute dell'Agenzia delle Entrate diventa un contratto. Le schede di proprietari,
// inquilini e immobili si agganciano a quelle in archivio (codice fiscale, dati catastali) e a quelle
// create nella stessa importazione, così ogni persona e ogni immobile compare una volta sola.
import type { AppData, Contratto, Immobile, LocazioniCfg, Pertinenza, Soggetto, TipoSoggetto } from './types';
import type { Affid, AltraParte, Estrazione, PertinenzaLetta, Ruolo } from './importa';
import { cfCoerente, numDa, pertinenzeDa } from './importa';
import { adempimentiIniziali, ibanValido, nextRifContratto, normalizza, nuovoImmobile, nuovoSoggetto, quoteUguali, registraRisoluzione } from './locazioni';
import { fmtD, uid } from './logic';

// ---------- File e cartelle ----------

/** File di una cartella scelta (`rel` relativo alla cartella, con «/»). */
export interface FileCartella { percorso: string; rel: string; nome: string; dimensione: number }
export type RuoloFile = 'contratto' | 'registrazione' | 'risoluzione' | 'proroga' | 'contatti' | 'altro';

/** Utenze, tributi e documenti personali: non sono il contratto anche se ne portano il nome. */
const RE_NON_CONTRATTO = /acqua|\bgas\b|luce|enel|egea|tari\b|utenz|bollett|voltura|fattura|privacy|\bdoc\b|document|iban|coordinate|ape\b|planimetr|proposta|contabile|ricevuta cauzione|pdr|pod\b|lettura|contator/i;
const RE_TESTO = /\.(pdf|docx?)$/i;

/** Ruolo di un file dal nome. */
export function ruoloFile(nome: string): RuoloFile {
  const n = nome.normalize('NFC');
  if (!RE_TESTO.test(n)) return 'altro';
  if (/contatti/i.test(n) && /\.docx?$/i.test(n)) return 'contatti';
  if (/registrazion|\bRLI\b/i.test(n) && !/tari/i.test(n)) return 'registrazione';
  if (/risoluzion|disdett/i.test(n) && !/tari/i.test(n)) return 'risoluzione';
  if (/proroga|rinnovo/i.test(n)) return 'proroga';
  const base = n.replace(/\.[^.]+$/, '');
  if (RE_NON_CONTRATTO.test(base)) return 'altro';
  if (/contratto|locazione|affitto/i.test(base)) return 'contratto';
  return 'altro';
}

/** Cartella di un contratto: i suoi file e i documenti da leggere. */
export interface GruppoCartella {
  /** Cartella del contratto, relativa a quella scelta ('' = la cartella scelta). */
  cartella: string;
  /** Cartella che la contiene (l'appartamento, se i contratti sono divisi per immobile). */
  unita: string;
  /** Tutti i file della cartella (non delle sottocartelle). */
  files: FileCartella[];
  /** Ricevute dell'Agenzia delle Entrate (registrazione, proroga, risoluzione). */
  ricevute: FileCartella[];
  /** File del contratto in ordine di preferenza: prima Word (testo esatto), poi i PDF. */
  contratti: FileCartella[];
  contatti: FileCartella[];
}

const dirDi = (rel: string) => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '');

/** Raggruppa i file per cartella: è un contratto ogni cartella con un contratto o una ricevuta. */
export function raggruppa(files: FileCartella[]): GruppoCartella[] {
  const perDir = new Map<string, FileCartella[]>();
  files.forEach((f) => {
    const d = dirDi(f.rel);
    perDir.set(d, [...perDir.get(d) || [], f]);
  });
  const out: GruppoCartella[] = [];
  perDir.forEach((elenco, cartella) => {
    const ruoli = elenco.map((f) => ({ f, r: ruoloFile(f.nome) }));
    const contratti = ruoli.filter((x) => x.r === 'contratto').map((x) => x.f);
    const ricevute = ruoli.filter((x) => x.r === 'registrazione' || x.r === 'risoluzione' || x.r === 'proroga').map((x) => x.f);
    if (!contratti.length && !ricevute.some((f) => ruoloFile(f.nome) === 'registrazione')) return;
    // Word prima (testo esatto, niente OCR); tra i PDF prima quelli firmati
    const peso = (f: FileCartella) => (/\.docx?$/i.test(f.nome) ? 0 : /firmat/i.test(f.nome) && !/non firmat/i.test(f.nome) ? 1 : 2);
    contratti.sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'it'));
    out.push({ cartella, unita: dirDi(cartella), files: elenco, ricevute, contratti, contatti: ruoli.filter((x) => x.r === 'contatti').map((x) => x.f) });
  });
  return out.sort((a, b) => a.cartella.localeCompare(b.cartella, 'it'));
}

/** Nome leggibile per l'immobile dalla cartella dell'appartamento ("PALAZZINA DI DX/BILOCALE (SX)" → "Palazzina di DX · Bilocale (SX)"). */
export function nomeDaCartella(unita: string): string {
  return unita.split('/').filter(Boolean).map((p) => {
    const t = p.trim().toLowerCase().replace(/\b(dx|sx)\b/g, (m) => m.toUpperCase());
    return t.charAt(0).toUpperCase() + t.slice(1);
  }).join(' · ');
}

// ---------- Contatti ----------

export interface ContattoLetto { cognome: string; nome: string; tel: string; email: string }

/** Telefoni ed email del conduttore dal foglio «Contatti di entrambe le parti». */
export function leggiContatti(testo: string): ContattoLetto[] {
  const i = testo.search(/CONDUTTOR[EI]/i);
  if (i < 0) return [];
  const parte = testo.slice(i);
  const blocchi = parte.split(/COGNOME\s*:/i).slice(1);
  return blocchi.map((b) => {
    const val = (re: RegExp) => (b.match(re)?.[1] || '').trim();
    return {
      cognome: val(/^\s*([^\n]+)/),
      nome: val(/NOME\s*:\s*([^\n]*)/i),
      tel: val(/(?:CELL|TEL)[^:\n]*:\s*([+\d][\d /.-]{5,})/i).replace(/\s+$/, ''),
      email: val(/E-?MAIL\s*:\s*([^\s\n]+@[^\s\n]+)/i),
    };
  }).filter((c) => c.cognome && (c.tel || c.email));
}

// ---------- Righe dell'importazione ----------

/** Contratto letto da una cartella, con i dati modificabili prima dell'importazione. */
export interface RigaImport {
  id: string;
  cartella: string;
  unita: string;
  files: FileCartella[];
  /** Documenti effettivamente usati per i dati. */
  usati: string[];
  val: Record<string, string>;
  affid: Record<string, Affid>;
  altri: AltraParte[];
  pertinenze: PertinenzaLetta[];
  contatti: ContattoLetto[];
  /** Avvisi della lettura (OCR poco leggibile, contratto diverso dalla ricevuta…). */
  avvisiLettura: string[];
  /** Inclusa nell'importazione. */
  includi: boolean;
  /** Errore di lettura dei file. */
  errore?: string;
}

/** Riga dai dati estratti. */
export function rigaDa(g: GruppoCartella, e: Estrazione, usati: string[], contatti: ContattoLetto[]): RigaImport {
  const val: Record<string, string> = {};
  const affid: Record<string, Affid> = {};
  Object.entries(e.campi).forEach(([k, c]) => {
    val[k] = c.v;
    affid[k] = c.affid;
  });
  return { id: uid(), cartella: g.cartella, unita: g.unita, files: g.files, usati, val, affid, altri: e.altri, pertinenze: e.pertinenze, contatti, avvisiLettura: e.avvisi, includi: true };
}

// ---------- Confronti ----------

/** Chiave di confronto: senza accenti, spazi e punteggiatura. */
export const chiave = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Codice fiscale / partita IVA di un soggetto, senza il prefisso "C.F." / "P. IVA". */
export const codiceDi = (s: Pick<Soggetto, 'doc'>) => s.doc.toUpperCase().replace(/^\s*(C\.?F\.?|P\.?\s*IVA)\s*/i, '').replace(/[^A-Z0-9]/g, '');
const cfPieno = (cf: string) => /^[A-Z0-9]{16}$/.test(cf) || /^\d{11}$/.test(cf);

/** Distanza di modifica tra due stringhe (Levenshtein). */
function distanza(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_x, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prec = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prec + (a[i - 1] === b[j - 1] ? 0 : 1));
      prec = t;
    }
  }
  return d[b.length];
}
/** Stesso nome a meno di qualche lettera letta male (o con un nome in più: "Rossi Mario" e "Rossi Mario Luigi"). */
export function nomiSimili(a: string, b: string): boolean {
  const x = chiave(a);
  const y = chiave(b);
  if (!x || !y) return false;
  if (x === y || x.startsWith(y) || y.startsWith(x)) return true;
  return distanza(x, y) <= Math.max(2, Math.floor(Math.min(x.length, y.length) * 0.15));
}

const PESO: Record<Affid, number> = { alta: 3, media: 2, bassa: 1 };
const piuGiorni = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const piuAnni = (iso: string, n: number) => `${+iso.slice(0, 4) + n}${iso.slice(4)}`;

// ---------- Piano dell'importazione ----------

export type StatoRiga = 'pronto' | 'verifica' | 'presente' | 'errore';

/** Persona letta in una riga. */
interface PersonaRiga { ruolo: Ruolo; nome: string; cf: string; tipo: TipoSoggetto; nascita: string; residenza: string; affid: Affid; riga: string }

/** Scheda (esistente o nuova) a cui si aggancia una persona. */
interface SchedaPersona {
  s: Soggetto;
  nuovo: boolean;
  /** Nomi diversi trovati per lo stesso codice fiscale. */
  nomi: Set<string>;
  righe: Set<string>;
}

export interface EsitoRiga {
  id: string;
  stato: StatoRiga;
  avvisi: string[];
  /** Contratto che verrà creato (assente se già presente o con errori). */
  contratto?: Contratto;
  immobile?: Immobile;
  immobileNuovo: boolean;
  proprietari: Soggetto[];
  inquilini: Soggetto[];
  /** Contratto già in archivio con lo stesso codice di registrazione. */
  presente?: Contratto;
  /** La data di fine è dedotta dal contratto successivo (nessuna risoluzione trovata). */
  finePresunta?: boolean;
}

export interface PianoImport {
  righe: EsitoRiga[];
  proprietariNuovi: Soggetto[];
  inquiliniNuovi: Soggetto[];
  immobiliNuovi: Immobile[];
}

/** Valore pulito di un campo della riga. */
const v = (r: RigaImport, k: string) => (r.val[k] || '').trim();

/** Persone (locatori e conduttori) di una riga. */
function personeDi(r: RigaImport): PersonaRiga[] {
  const out: PersonaRiga[] = [];
  (['loc', 'inq'] as const).forEach((k) => {
    if (v(r, `${k}.nome`) || v(r, `${k}.cf`)) {
      out.push({ ruolo: k, nome: v(r, `${k}.nome`), cf: v(r, `${k}.cf`).toUpperCase().replace(/\s/g, ''), tipo: v(r, `${k}.tipo`) === 'Società' ? 'Società' : 'Persona fisica', nascita: v(r, `${k}.nascita`), residenza: v(r, `${k}.residenza`), affid: r.affid[`${k}.nome`] || 'media', riga: r.id });
    }
    r.altri.filter((a) => a.ruolo === k && (a.nome.trim() || a.cf.trim())).forEach((a) => {
      out.push({ ruolo: k, nome: a.nome.trim(), cf: a.cf.toUpperCase().replace(/\s/g, ''), tipo: a.tipo, nascita: a.nascita, residenza: a.residenza, affid: a.affid, riga: r.id });
    });
  });
  return out;
}

const documento = (cf: string) => (cf ? (/^\d{11}$/.test(cf) ? `P. IVA ${cf}` : `C.F. ${cf}`) : '');
const nascitaNota = (n: string) => (n ? `Nato/a a ${n.replace(/, (\d)/, ' il $1')}` : '');

/**
 * Piano dell'importazione: schede da creare o riusare, contratti, stato e avvisi di ogni riga.
 * Le righe non incluse non creano nulla ma vengono comunque controllate.
 */
export function pianifica(data: AppData, righe: RigaImport[], today: string): PianoImport {
  const loc = data.loc;
  const cfg: LocazioniCfg = data.locCfg;
  const avvisi = new Map<string, string[]>(righe.map((r) => [r.id, [...r.avvisiLettura]]));
  const avvisa = (id: string, t: string) => {
    const a = avvisi.get(id)!;
    if (!a.includes(t)) a.push(t);
  };
  const attive = righe.filter((r) => !r.errore);

  // --- persone: una scheda per codice fiscale (o per nome se manca), in archivio o nuova
  const schede: Record<Ruolo, SchedaPersona[]> = { loc: [], inq: [] };
  const schedaDi = new Map<PersonaRiga, SchedaPersona>();
  const personeRiga = new Map(attive.map((r) => [r.id, personeDi(r)]));
  // conduttore senza nome (letto solo dalla ricevuta): il nome dal foglio dei contatti, se è uno solo a mancare
  attive.forEach((r) => {
    const senza = personeRiga.get(r.id)!.filter((p) => p.ruolo === 'inq' && !p.nome);
    const liberi = r.contatti.filter((ct) => !personeRiga.get(r.id)!.some((p) => p.nome && chiave(p.nome).startsWith(chiave(ct.cognome))));
    if (senza.length === 1 && liberi.length === 1) {
      const ct = liberi[0];
      senza[0].nome = [ct.cognome, ct.nome].map((x) => x.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase())).join(' ').trim();
      avvisa(r.id, `Nome del conduttore (C.F. ${senza[0].cf}) preso dal foglio dei contatti: ${senza[0].nome}.`);
    }
  });
  attive.forEach((r) => personeRiga.get(r.id)!.forEach((p) => {
    if (p.ruolo === 'inq' && p.nome && !p.cf) avvisa(r.id, `Codice fiscale di ${p.nome} non trovato nei documenti.`);
  }));
  const tutte = [...personeRiga.values()].flat();
  // prima chi ha il codice fiscale, i nomi letti meglio per primi
  tutte.sort((a, b) => Number(!cfPieno(b.cf)) - Number(!cfPieno(a.cf)) || PESO[b.affid] - PESO[a.affid]);
  for (const p of tutte) {
    const archivio = p.ruolo === 'loc' ? loc.proprietari : loc.inquilini;
    const elenco = schede[p.ruolo];
    let sc = cfPieno(p.cf) ? elenco.find((x) => codiceDi(x.s) === p.cf) : undefined;
    if (!sc && p.nome) sc = elenco.find((x) => (!cfPieno(p.cf) || !cfPieno(codiceDi(x.s))) && nomiSimili(x.s.nome, p.nome));
    if (!sc) {
      const s = (cfPieno(p.cf) ? archivio.find((x) => codiceDi(x) === p.cf) : undefined)
        || (p.nome ? archivio.find((x) => (!cfPieno(p.cf) || !cfPieno(codiceDi(x))) && chiave(x.nome) === chiave(p.nome)) : undefined);
      sc = s
        ? { s, nuovo: false, nomi: new Set([s.nome]), righe: new Set() }
        : { s: nuovoSoggetto({ nome: p.nome, tipo: p.tipo, doc: documento(cfPieno(p.cf) ? p.cf : ''), residenza: p.residenza, note: nascitaNota(p.nascita) }), nuovo: true, nomi: new Set(), righe: new Set() };
      elenco.push(sc);
    }
    if (sc.nuovo) {
      // completa la scheda nuova con i dati mancanti
      if (!sc.s.nome && p.nome) sc.s.nome = p.nome;
      if (!sc.s.doc && cfPieno(p.cf)) sc.s.doc = documento(p.cf);
      if (!sc.s.residenza && p.residenza) sc.s.residenza = p.residenza;
      if (!sc.s.note && p.nascita) sc.s.note = nascitaNota(p.nascita);
    }
    if (p.nome) sc.nomi.add(p.nome);
    sc.righe.add(p.riga);
    schedaDi.set(p, sc);
  }
  // nome della scheda nuova: tra quelli letti, uno che corrisponde al codice fiscale; altrimenti avviso
  (['loc', 'inq'] as const).forEach((k) => schede[k].forEach((sc) => {
    const cf = codiceDi(sc.s);
    if (!sc.nuovo || !cfPieno(cf) || cfCoerente(sc.s.nome, cf)) return;
    const giusto = [...sc.nomi].find((n) => cfCoerente(n, cf));
    if (giusto) sc.s.nome = giusto;
    else sc.righe.forEach((id) => avvisa(id, `Il codice fiscale ${cf} non corrisponde al nome «${sc.s.nome}»: controllare (lettera letta male o codice di un'altra persona).`));
  }));
  // stesso codice fiscale con nomi diversi (non solo lettere lette male)
  (['loc', 'inq'] as const).forEach((k) => schede[k].forEach((sc) => {
    const nomi = [...sc.nomi];
    const diversi = nomi.filter((n) => !nomiSimili(n, sc.s.nome));
    if (diversi.length && codiceDi(sc.s)) {
      const testo = sc.nuovo
        ? `Lo stesso codice fiscale ${codiceDi(sc.s)} compare con nomi diversi: ${[sc.s.nome, ...diversi].join(', ')}.`
        : `Il codice fiscale ${codiceDi(sc.s)} in archivio è di «${sc.s.nome}», nei documenti c'è «${diversi.join('», «')}»: verrà usata la scheda in archivio.`;
      sc.righe.forEach((id) => avvisa(id, testo));
    }
  }));

  // --- immobili: per dati catastali, altrimenti per cartella dell'appartamento
  const catastoDi = (r: RigaImport) => (v(r, 'imm.foglio') && v(r, 'imm.particella') && v(r, 'imm.sub') ? `${v(r, 'imm.foglio')}/${v(r, 'imm.particella')}/${v(r, 'imm.sub')}` : '');
  // catasto prevalente per cartella dell'appartamento
  const perUnita = new Map<string, Map<string, number>>();
  attive.forEach((r) => {
    const c = catastoDi(r);
    if (!c || !r.unita) return;
    const m = perUnita.get(r.unita) || new Map<string, number>();
    m.set(c, (m.get(c) || 0) + 1);
    perUnita.set(r.unita, m);
  });
  const catastoUnita = (u: string) => [...perUnita.get(u)?.entries() || []].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const chiaveImm = new Map<string, string>();
  attive.forEach((r) => {
    let c = catastoDi(r);
    const prev = r.unita ? catastoUnita(r.unita) : '';
    if (!c && prev) {
      c = prev;
      avvisa(r.id, `Dati catastali non letti: si usa lo stesso immobile degli altri contratti della cartella (Fg. ${prev.split('/')[0]} Part. ${prev.split('/')[1]} Sub. ${prev.split('/')[2]}).`);
    } else if (c && prev && c !== prev && (perUnita.get(r.unita)?.size || 0) > 1) {
      avvisa(r.id, `Il subalterno letto (${c.split('/')[2]}) è diverso da quello degli altri contratti della stessa cartella (${prev.split('/')[2]}): verificare l'immobile.`);
    }
    chiaveImm.set(r.id, c ? `cat:${c}` : r.unita ? `dir:${r.unita}` : `riga:${r.id}`);
  });
  const immobili = new Map<string, { imm: Immobile; nuovo: boolean }>();
  // le righe più recenti per prime: i loro dati (rendita, proprietari) sono quelli attuali
  const perData = [...attive].sort((a, b) => v(b, 'con.inizio').localeCompare(v(a, 'con.inizio')));
  perData.forEach((r) => {
    const k = chiaveImm.get(r.id)!;
    if (immobili.has(k)) return;
    const [foglio, particella, sub] = k.startsWith('cat:') ? k.slice(4).split('/') : [v(r, 'imm.foglio'), v(r, 'imm.particella'), v(r, 'imm.sub')];
    const esistente = k.startsWith('cat:') ? loc.immobili.find((m) => m.foglio === foglio && m.particella === particella && (m.sub || '') === sub) : undefined;
    if (esistente) {
      immobili.set(k, { imm: esistente, nuovo: false });
      return;
    }
    const proprietari = personeRiga.get(r.id)!.filter((p) => p.ruolo === 'loc').map((p) => schedaDi.get(p)!.s.id);
    const unici = [...new Set(proprietari)];
    // pertinenze di tutti i contratti dello stesso immobile, una per subalterno
    const pert: PertinenzaLetta[] = [];
    perData.filter((x) => chiaveImm.get(x.id) === k).forEach((x) => x.pertinenze.forEach((p) => {
      const gia = pert.find((q) => q.sub === p.sub && q.particella === p.particella);
      if (!gia) pert.push({ ...p });
      else if (gia.rc == null && p.rc != null) gia.rc = p.rc;
    }));
    const primo = (campo: string) => perData.filter((x) => chiaveImm.get(x.id) === k).map((x) => v(x, campo)).find(Boolean) || '';
    const cat = primo('imm.categoria');
    // indirizzo non letto: quello di tutti gli altri contratti, se è sempre lo stesso
    let [indirizzo, civico, comune] = [primo('imm.indirizzo'), primo('imm.civico'), primo('imm.comune')];
    if (!indirizzo) {
      const altri = new Set(attive.filter((x) => v(x, 'imm.indirizzo')).map((x) => `${v(x, 'imm.indirizzo')}|${v(x, 'imm.civico')}|${v(x, 'imm.comune')}`));
      if (altri.size === 1) {
        [indirizzo, civico, comune] = [...altri][0].split('|');
        perData.filter((x) => chiaveImm.get(x.id) === k).forEach((x) => avvisa(x.id, `Indirizzo non letto: si usa quello degli altri contratti (${indirizzo} ${civico}, ${comune}).`));
      }
    }
    immobili.set(k, {
      nuovo: true,
      imm: nuovoImmobile({
        nome: nomeDaCartella(r.unita),
        proprietari: quoteUguali(unici),
        indirizzo,
        civico,
        comune,
        tipologia: !cat || /^A\//.test(cat) ? 'Appartamento' : cat === 'C/6' ? 'Box auto' : cat === 'C/1' ? 'Negozio' : 'Altro',
        piano: primo('imm.piano'),
        vani: primo('imm.vani'),
        categoria: cat,
        rc: numDa(primo('imm.rc')),
        foglio,
        particella,
        sub,
        pertinenze: pertinenzeDa(pert, foglio, particella) as Pertinenza[],
      }),
    });
  });

  // --- contratti, in ordine di decorrenza
  const esiti: EsitoRiga[] = [];
  const contratti: Contratto[] = [...loc.contratti];
  const identificativi = new Map<string, string>();
  const ordinate = [...righe].sort((a, b) => (v(a, 'con.inizio') || '9999').localeCompare(v(b, 'con.inizio') || '9999') || a.cartella.localeCompare(b.cartella, 'it'));
  for (const r of ordinate) {
    const esito: EsitoRiga = { id: r.id, stato: 'pronto', avvisi: avvisi.get(r.id)!, immobileNuovo: false, proprietari: [], inquilini: [] };
    esiti.push(esito);
    if (r.errore) {
      esito.stato = 'errore';
      esito.avvisi.unshift(r.errore);
      continue;
    }
    const persone = personeRiga.get(r.id)!;
    esito.proprietari = [...new Set(persone.filter((p) => p.ruolo === 'loc').map((p) => schedaDi.get(p)!.s))];
    esito.inquilini = [...new Set(persone.filter((p) => p.ruolo === 'inq').map((p) => schedaDi.get(p)!.s))];
    const im = immobili.get(chiaveImm.get(r.id)!);
    esito.immobile = im?.imm;
    esito.immobileNuovo = !!im?.nuovo;
    // già in archivio (o già in questa importazione) con lo stesso codice
    const id = v(r, 'con.identificativo');
    const codiceReg = v(r, 'con.codiceReg');
    const presente = loc.contratti.find((c) => (id && c.identificativo === id) || (codiceReg && c.codiceReg && chiave(c.codiceReg) === chiave(codiceReg)));
    if (presente) {
      esito.stato = 'presente';
      esito.presente = presente;
      esito.avvisi.unshift(`Contratto già in archivio (${presente.rif}): non verrà importato.`);
      continue;
    }
    if (id && identificativi.has(id)) {
      esito.stato = 'presente';
      esito.avvisi.unshift(`Stesso codice identificativo del contratto della cartella «${identificativi.get(id)}»: non verrà importato due volte.`);
      continue;
    }
    // dati obbligatori
    const mancanti: string[] = [];
    if (!esito.inquilini.length) mancanti.push('il conduttore');
    esito.inquilini.forEach((s) => {
      if (!s.nome.trim()) mancanti.push(`il nome del conduttore con ${s.doc || 'codice fiscale non letto'}`);
    });
    if (!esito.proprietari.length) mancanti.push('il locatore');
    if (!im?.imm.indirizzo) mancanti.push(`l'indirizzo dell'immobile`);
    if (!v(r, 'con.inizio')) mancanti.push('la data di inizio');
    const canone = numDa(v(r, 'con.canoneMensile')) ?? (numDa(v(r, 'con.canoneAnnuo')) != null ? Math.round(numDa(v(r, 'con.canoneAnnuo'))! / 12 * 100) / 100 : null);
    if (canone == null) mancanti.push('il canone');
    let scadenza = v(r, 'con.scadenza');
    const tipo = v(r, 'con.tipo').replace(/\s*\(concordato\)$/, '') || cfg.tipiContratto[0] || '';
    if (!scadenza && v(r, 'con.inizio')) {
      const anni = tipo.match(/(\d+)\s*\+/)?.[1];
      if (anni) {
        scadenza = piuGiorni(piuAnni(v(r, 'con.inizio'), +anni), -1);
        esito.avvisi.push(`Scadenza non trovata: calcolata dalla durata (${anni} anni) al ${fmtD(scadenza)}.`);
      } else mancanti.push('la scadenza');
    }
    if (mancanti.length) {
      esito.stato = 'errore';
      esito.avvisi.unshift(`Manca ${mancanti.join(', ')}.`);
      continue;
    }
    if (id) identificativi.set(id, r.cartella);
    if (!v(r, 'con.codiceReg') && !v(r, 'con.registratoIl')) esito.avvisi.push('Nessuna ricevuta di registrazione trovata nella cartella.');
    if (v(r, 'con.iban') && !ibanValido(v(r, 'con.iban'))) esito.avvisi.push(`IBAN ${v(r, 'con.iban')} non valido (cifre di controllo): verificare.`);
    const mensile = numDa(v(r, 'con.canoneMensile'));
    const annuo = numDa(v(r, 'con.canoneAnnuo'));
    if (mensile != null && annuo != null && Math.abs(mensile * 12 - annuo) > 1) esito.avvisi.push(`Il canone mensile (${mensile}) per 12 non corrisponde al canone annuo della ricevuta (${annuo}): si usa il mensile, verificare (aggiornamenti ISTAT?).`);
    const c: Contratto = normalizza.contratto({
      id: uid(),
      rif: nextRifContratto(contratti),
      immobileId: im!.imm.id,
      inquilini: esito.inquilini.map((s) => s.id),
      tipo,
      canone: canone!,
      deposito: numDa(v(r, 'con.deposito')),
      iban: v(r, 'con.iban') || undefined,
      cedolare: v(r, 'con.cedolare') === 'Sì',
      inizio: v(r, 'con.inizio'),
      scadenza,
      codiceReg: v(r, 'con.codiceReg'),
      identificativo: id || undefined,
      stato: 'attivo',
      praticaId: '',
      note: [
        /\(concordato\)/.test(v(r, 'con.tipo')) ? 'Canone concordato (locazione agevolata).' : '',
        v(r, 'con.stipula') ? `Stipulato il ${fmtD(v(r, 'con.stipula'))}.` : '',
        `Importato dalla cartella «${r.cartella || '.'}».`,
      ].filter(Boolean).join(' '),
    });
    c.storico = [{ data: today, testo: `Contratto importato dalla cartella «${r.cartella || '.'}»: ${r.usati.join(', ')}` }];
    const registratoIl = v(r, 'con.registratoIl');
    if (registratoIl) c.storico.unshift({ data: registratoIl, testo: 'Registrazione contratto — completato' });
    contratti.push(c);
    esito.contratto = c;
  }

  // --- stato: risoluzione dalla ricevuta, altrimenti fine presunta se nello stesso immobile c'è un contratto successivo
  // inizi dei contratti di ogni immobile: in archivio e in questa importazione (anche quelli con errori)
  const perImmobile = (immId: string) => [
    ...loc.contratti.filter((c) => c.immobileId === immId).map((c) => ({ id: c.id, inizio: c.inizio })),
    ...esiti.filter((e) => e.immobile?.id === immId && e.stato !== 'presente').map((e) => ({ id: e.contratto?.id || e.id, inizio: v(righe.find((x) => x.id === e.id)!, 'con.inizio') })).filter((x) => x.inizio),
  ];
  for (const e of esiti) {
    const c = e.contratto;
    if (!c) continue;
    const r = righe.find((x) => x.id === e.id)!;
    const registratoIl = v(r, 'con.registratoIl');
    const ris = v(r, 'con.risoluzioneIl');
    const successivo = perImmobile(c.immobileId).filter((x) => x.id !== c.id && x.inizio > c.inizio).sort((a, b) => a.inizio.localeCompare(b.inizio))[0];
    let fine = ris;
    if (!fine && successivo) {
      fine = piuGiorni(successivo.inizio, -1);
      e.finePresunta = true;
      e.avvisi.push(`Nessuna risoluzione trovata: segnato cessato il ${fmtD(fine)}, il giorno prima del contratto successivo nello stesso immobile (${fmtD(successivo.inizio)}).`);
    }
    if (ris && successivo && ris >= successivo.inizio) e.avvisi.push(`La risoluzione (${fmtD(ris)}) è successiva all'inizio del contratto seguente nello stesso immobile (${fmtD(successivo.inizio)}).`);
    let adempimenti = fine ? [] : adempimentiIniziali(c, cfg, today);
    const reg = adempimentiIniziali(c, cfg, today).find((a) => a.tipo === 'registrazione')!;
    if (registratoIl || c.codiceReg) {
      const il = registratoIl || c.inizio;
      const fatto = { ...reg, scadenza: il, stato: 'completato' as const, completatoIl: il, note: `Registrato${registratoIl ? ` il ${fmtD(registratoIl)}` : ''}${c.codiceReg ? ` al n. ${c.codiceReg}` : ''}` };
      adempimenti = [fatto, ...adempimenti.filter((a) => a.tipo !== 'registrazione')];
    }
    c.adempimenti = adempimenti;
    if (ris) {
      Object.assign(c, registraRisoluzione(c, ris, v(r, 'con.risoluzioneComunicataIl') || null, today));
    } else if (fine) {
      Object.assign(c, { stato: 'cessato', cessatoIl: fine, risolto: undefined });
      c.storico = [...c.storico, { data: today, testo: `Segnato cessato il ${fmtD(fine)} all'importazione (contratto successivo nello stesso immobile)` }];
    } else if (c.scadenza < today) {
      e.avvisi.push(`Scaduto il ${fmtD(c.scadenza)} e senza risoluzione: probabilmente rinnovato tacitamente, verificare e registrare il rinnovo.`);
    }
    // contatti del conduttore (solo per le schede nuove)
    r.contatti.forEach((ct) => {
      const s = e.inquilini.find((x) => chiave(x.nome).startsWith(chiave(ct.cognome)));
      const sc = s && schede.inq.find((x) => x.s === s);
      if (sc?.nuovo) {
        if (!sc.s.tel && ct.tel) sc.s.tel = ct.tel;
        if (!sc.s.email && ct.email) sc.s.email = ct.email;
      }
    });
    // dati letti male o da controllare
    const deboli = ['inq.nome', 'inq.cf', 'con.inizio', 'con.canoneMensile'].filter((k) => r.affid[k] === 'bassa' && r.val[k] === v(r, k));
    if (deboli.length) e.avvisi.push('Scansione poco leggibile: controllare nominativi, date e canone.');
    if (e.avvisi.length && e.stato === 'pronto') e.stato = 'verifica';
  }

  // ordine originale delle righe
  const ordine = new Map(righe.map((r, i) => [r.id, i]));
  esiti.sort((a, b) => ordine.get(a.id)! - ordine.get(b.id)!);
  const usate = new Set(esiti.filter((e) => e.contratto && righe.find((r) => r.id === e.id)?.includi).flatMap((e) => [...e.proprietari, ...e.inquilini].map((s) => s.id)));
  const immUsati = new Set(esiti.filter((e) => e.contratto && righe.find((r) => r.id === e.id)?.includi).map((e) => e.immobile?.id));
  return {
    righe: esiti,
    proprietariNuovi: schede.loc.filter((x) => x.nuovo && usate.has(x.s.id)).map((x) => x.s),
    inquiliniNuovi: schede.inq.filter((x) => x.nuovo && usate.has(x.s.id)).map((x) => x.s),
    immobiliNuovi: [...immobili.values()].filter((x) => x.nuovo && immUsati.has(x.imm.id)).map((x) => x.imm),
  };
}

/** Archivio con i contratti delle righe incluse (e le schede nuove che usano); `allegati` per id del contratto. */
export function applica(data: AppData, piano: PianoImport, righe: RigaImport[], allegati: Record<string, { nome: string; file: string }[]> = {}): AppData {
  const incluse = new Set(righe.filter((r) => r.includi).map((r) => r.id));
  const nuovi = piano.righe.filter((e) => e.contratto && incluse.has(e.id)).map((e) => ({ ...e.contratto!, allegati: allegati[e.contratto!.id] || [] }));
  // riferimenti in ordine, dopo quelli già in archivio
  let n = Math.max(0, ...data.loc.contratti.map((c) => parseInt(c.rif.replace(/\D/g, '')) || 0));
  [...nuovi].sort((a, b) => a.inizio.localeCompare(b.inizio)).forEach((c) => {
    c.rif = `Rif. ${++n}`;
  });
  return {
    ...data,
    loc: {
      ...data.loc,
      proprietari: [...data.loc.proprietari, ...piano.proprietariNuovi],
      inquilini: [...data.loc.inquilini, ...piano.inquiliniNuovi],
      immobili: [...data.loc.immobili, ...piano.immobiliNuovi],
      contratti: [...data.loc.contratti, ...nuovi],
    },
  };
}
