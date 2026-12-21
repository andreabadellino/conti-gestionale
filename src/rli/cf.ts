// Codice fiscale e comuni per il modello RLI: dati anagrafici ricavati dal codice fiscale,
// separazione di cognome e nome, codici catastali dei comuni.
import { COMUNI_RAW } from './dati';

export interface ComuneCat { codice: string; prov: string; nome: string; attivo: boolean }

let _comuni: ComuneCat[] | null = null;
/** Comuni e stati esteri (codice catastale, provincia, nome). */
export function comuni(): ComuneCat[] {
  if (!_comuni)
    _comuni = COMUNI_RAW.split(';').map(r => { const [codice, prov, nome, a] = r.split('|'); return { codice, prov, nome, attivo: a === '1' }; });
  return _comuni;
}

/** Testo in maiuscolo senza accenti (il modello accetta solo le lettere maiuscole non accentate più À È É Ì Ò Ù). */
export function maiuscolo(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim();
}
const chiaveNome = (s: string) => maiuscolo(s).replace(/[^A-Z0-9]/g, '');

/** Comune per codice catastale: il nome in vigore se il codice è attivo, altrimenti l'ultimo noto. */
export function comunePerCodice(codice: string): ComuneCat | null {
  const tutti = comuni().filter(c => c.codice === codice.toUpperCase());
  return tutti.find(c => c.attivo) || tutti[tutti.length - 1] || null;
}

/**
 * Comune italiano attivo per nome, ad esempio «Bra», «BRA (CN)», «Santa Vittoria d'Alba».
 * `prov` (o la sigla tra parentesi nel nome) scioglie i nomi uguali in province diverse.
 * Restituisce l'elenco dei candidati se il nome è ambiguo.
 */
export function comunePerNome(nome: string, prov = ''): { comune: ComuneCat | null; candidati: ComuneCat[] } {
  const m = nome.match(/^(.*?)\s*\(([A-Za-z]{2})\)\s*$/);
  const n = chiaveNome(m ? m[1] : nome);
  const p = (prov || (m ? m[2] : '')).toUpperCase();
  if (!n)
    return { comune: null, candidati: [] };
  let c = comuni().filter(x => x.attivo && x.prov !== 'EE' && chiaveNome(x.nome) === n);
  if (p)
    c = c.filter(x => x.prov === p);
  return { comune: c.length === 1 ? c[0] : null, candidati: c };
}

const OMOCODIA: Record<string, string> = { L: '0', M: '1', N: '2', P: '3', Q: '4', R: '5', S: '6', T: '7', U: '8', V: '9' };
const MESI = 'ABCDEHLMPRST';
const POS_NUMERICHE = [6, 7, 9, 10, 12, 13, 14];

const DISPARI = [1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23];
/** Controllo formale del codice fiscale di 16 caratteri (carattere di controllo) o di 11 cifre. */
export function cfValido(cf: string): boolean {
  const s = cf.toUpperCase();
  if (/^\d{11}$/.test(s)) {
    let t = 0;
    for (let i = 0; i < 10; i++) {
      let d = +s[i];
      if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
      t += d;
    }
    return (10 - t % 10) % 10 === +s[10];
  }
  if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(s))
    return false;
  let t = 0;
  for (let i = 0; i < 15; i++) {
    const ch = s[i];
    const v = /\d/.test(ch) ? +ch : ch.charCodeAt(0) - 65;
    t += i % 2 === 0 ? DISPARI[v] : v;
  }
  return String.fromCharCode(65 + t % 26) === s[15];
}

export interface DatiDaCf { sesso: 'M' | 'F'; nascita: string; codiceComune: string; comune: ComuneCat | null }
/** Sesso, data di nascita (ISO) e comune o stato di nascita ricavati da un codice fiscale di persona fisica. */
export function datiDaCf(cf: string, oggi = new Date().toISOString().slice(0, 10)): DatiDaCf | null {
  const s = cf.toUpperCase().trim();
  if (s.length !== 16 || !cfValido(s))
    return null;
  const c = s.split('');
  for (const i of POS_NUMERICHE)
    if (OMOCODIA[c[i]]) c[i] = OMOCODIA[c[i]];
  const yy = +(c[6] + c[7]);
  const mese = MESI.indexOf(c[8]) + 1;
  let gg = +(c[9] + c[10]);
  const sesso = gg > 40 ? 'F' : 'M';
  if (gg > 40) gg -= 40;
  if (mese < 1 || gg < 1 || gg > 31)
    return null;
  const secolo = yy > +oggi.slice(2, 4) ? 1900 : 2000;
  const nascita = `${secolo + yy}-${String(mese).padStart(2, '0')}-${String(gg).padStart(2, '0')}`;
  const codiceComune = c.slice(11, 15).join('');
  return { sesso, nascita, codiceComune, comune: comunePerCodice(codiceComune) };
}

const VOCALI = /[AEIOU]/;
function lettere(s: string) { return chiaveNome(s).replace(/[0-9]/g, '').split(''); }
/** Tre lettere del cognome nel codice fiscale. */
export function codiceCognome(cognome: string) {
  const l = lettere(cognome);
  const cons = l.filter(x => !VOCALI.test(x)), voc = l.filter(x => VOCALI.test(x));
  return (cons.join('') + voc.join('') + 'XXX').slice(0, 3);
}
/** Tre lettere del nome nel codice fiscale. */
export function codiceNome(nome: string) {
  const l = lettere(nome);
  const cons = l.filter(x => !VOCALI.test(x)), voc = l.filter(x => VOCALI.test(x));
  if (cons.length >= 4)
    return cons[0] + cons[2] + cons[3];
  return (cons.join('') + voc.join('') + 'XXX').slice(0, 3);
}

/**
 * Cognome e nome di una persona: quelli registrati in Rubrica se ci sono, altrimenti la divisione
 * del nome completo («Rossi Mario» oppure «Mario Rossi») che corrisponde alle prime sei lettere del codice fiscale.
 */
export function cognomeNome(p: { nome: string; cognome?: string; nomeProprio?: string; doc: string }): { cognome: string; nome: string } | null {
  const cf = p.doc.toUpperCase().trim();
  const salvati = p.cognome?.trim() && p.nomeProprio?.trim() ? { cognome: maiuscolo(p.cognome), nome: maiuscolo(p.nomeProprio) } : null;
  // cognome e nome della scheda, se coerenti con il codice fiscale (alcuni sono stati proposti dividendo il nominativo)
  if (salvati && (cf.length !== 16 || codiceCognome(salvati.cognome) + codiceNome(salvati.nome) === cf.slice(0, 6)))
    return salvati;
  const parole = maiuscolo(p.nome).split(' ').filter(Boolean);
  if (parole.length < 2)
    return salvati;
  const ok: { cognome: string; nome: string }[] = [];
  for (let k = 1; k < parole.length; k++) {
    const a = parole.slice(0, k).join(' '), b = parole.slice(k).join(' ');
    for (const [cog, nom] of [[a, b], [b, a]])
      if (cf.length === 16 && codiceCognome(cog) + codiceNome(nom) === cf.slice(0, 6) && !ok.some(x => x.cognome === cog && x.nome === nom))
        ok.push({ cognome: cog, nome: nom });
  }
  return ok.length === 1 ? ok[0] : salvati;
}
