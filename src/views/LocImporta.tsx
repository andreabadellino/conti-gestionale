// Importazione di un contratto di locazione da PDF: scelta dei file, lettura (testo o OCR),
// verifica e correzione dei dati, confronto con un contratto già in archivio, salvataggio.
import { useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { ArrowLeft, Check, FileText, LoaderCircle, Plus, RefreshCw, Trash, TriangleAlert, Upload, X } from 'lucide-react';
import type { Ctx } from '../App';
import type { AppData, Contratto, Immobile, Soggetto } from '../types';
import { api } from '../api';
import { estrai, numDa, pertinenzeDa, datiIdentificativo, type Affid, type AltraParte, type Estrazione, type Fonte, type Ruolo, type TipoDocumento } from '../importa';
import { leggiDocumento, type DocumentoLetto } from '../pdftesto';
import { adempimentiIniziali, etichettaImmobile, registraRisoluzione, fmtQuota, inquiliniDi, nextRifContratto, normalizza, nuovoAdempimento, nuovoImmobile, nuovoSoggetto, quoteUguali, sommaQuote } from '../locazioni';
import { fmtD, fmtE2, uid } from '../logic';
import { Num } from './ProgettoEditor';
import { Cerca } from './Cerca';

/** File scelto o trascinato (`percorso` solo per quelli scelti dal disco). */
interface FileImport {
  nome: string;
  percorso?: string;
  dati: Uint8Array;
}
type Fase = 'scelta' | 'lettura' | 'verifica';
type Gruppo = 'prop' | 'inq' | 'imm' | 'con';
type TipoCampo = 'testo' | 'data' | 'euro' | 'sino';
/** Altro comproprietario o conduttore, con la quota di proprietà (solo per i locatori). */
type AltraParteQuota = AltraParte & { quota: number };
/** Differenza tra il contratto in archivio e i documenti. */
interface Differenza {
  k: string;
  label: string;
  arch: string;
  pdf: string;
  /** Il dato manca in archivio: spuntato in partenza. */
  vuoto: boolean;
  applica: (c: Contratto, imm?: Immobile) => void;
}
interface Corrispondenze {
  prop?: Soggetto;
  inq?: Soggetto;
  imm?: Immobile;
  con?: Contratto;
}

const AFFID: Record<Affid, { l: string; c: string; bg: string }> = {
  alta: { l: 'Alta', c: 'var(--success)', bg: 'var(--success-bg)' },
  media: { l: 'Media', c: 'var(--info)', bg: 'var(--info-bg)' },
  bassa: { l: 'Bassa', c: 'var(--warning)', bg: 'var(--warning-bg)' },
};
const FONTE: Record<Fonte, string> = {
  ricevuta: 'dalla ricevuta',
  proroga: 'dalla proroga',
  risoluzione: 'dalla risoluzione',
  contratto: 'dal contratto',
};
const TIPO_DOC: Record<TipoDocumento, string> = {
  ricevuta: 'Ricevuta di registrazione',
  proroga: 'Ricevuta di proroga',
  risoluzione: 'Ricevuta di risoluzione',
  contratto: 'Contratto',
  altro: 'Documento non riconosciuto',
};

/** Chiave di confronto: senza accenti, spazi e punteggiatura. */
const chiave = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Codice fiscale / partita IVA di un soggetto, senza il prefisso "C.F." / "P. IVA". */
const codiceDi = (s: Soggetto) => s.doc.toUpperCase().replace(/^\s*(C\.?F\.?|P\.?\s*IVA)\s*/i, '').replace(/[^A-Z0-9]/g, '');
/** Soggetto in archivio con lo stesso codice fiscale o, in mancanza, lo stesso nome. */
const trovaSoggetto = (elenco: Soggetto[], cf?: string, nome?: string): Soggetto | undefined =>
  (cf ? elenco.find((s) => codiceDi(s) === cf.toUpperCase()) : undefined) || (nome ? elenco.find((s) => chiave(s.nome) === chiave(nome)) : undefined) || undefined;

/** Proprietario, inquilino, immobile e contratto già in archivio che corrispondono ai dati letti. */
function corrispondenze({ loc }: AppData, v: Record<string, string>): Corrispondenze {
  const imm = loc.immobili.find((m) => v['imm.foglio'] && m.foglio === v['imm.foglio'] && m.particella === v['imm.particella'] && (m.sub || '') === (v['imm.sub'] || ''))
    || loc.immobili.find((m) => v['imm.indirizzo'] && chiave(m.indirizzo + m.civico) === chiave((v['imm.indirizzo'] || '') + (v['imm.civico'] || '')) && chiave(m.comune) === chiave(v['imm.comune'] || ''));
  const id = v['con.identificativo'];
  const daId = id ? datiIdentificativo(id) : null;
  const codiceReg = v['con.codiceReg'];
  // stesso codice identificativo, oppure stesso numero e anno di registrazione
  const con = loc.contratti.find((c) => id && c.identificativo === id) || loc.contratti.find((c) => {
    const m = c.codiceReg.match(/(\d{3,})\D+(\d{4})\s*$/);
    if (!m) return false;
    const [numero, anno] = [String(+m[1]), m[2]];
    if (daId && String(+daId.numero) === numero && daId.anno === anno) return true;
    const r = codiceReg?.match(/(\d{3,})\D+(\d{4})$/);
    return !!r && String(+r[1]) === numero && r[2] === anno;
  });
  return {
    prop: trovaSoggetto(loc.proprietari, v['loc.cf'], v['loc.nome']),
    inq: trovaSoggetto(loc.inquilini, v['inq.cf'], v['inq.nome']),
    imm,
    con,
  };
}

/** Dati dei documenti diversi da quelli del contratto (e del suo immobile) in archivio. */
function differenze(c: Contratto, imm: Immobile | undefined, v: Record<string, string>, today: string): Differenza[] {
  const out: Differenza[] = [];
  const val = (k: string) => (v[k] || '').trim();
  const aggiungi = (k: string, label: string, arch: string, pdf: string, applica: Differenza['applica']) => {
    if (pdf && pdf !== arch) out.push({ k, label, arch, pdf, vuoto: !arch, applica });
  };
  const euro = (n: number | null | undefined) => {
    if (n == null || !n) return '';
    return fmtE2(n);
  };
  const canone = numDa(val('con.canoneMensile'));
  if (canone != null) {
    aggiungi('canone', 'Canone mensile', euro(c.canone), euro(canone), (x) => {
      x.canone = canone;
    });
  }
  const deposito = numDa(val('con.deposito'));
  if (deposito != null) {
    aggiungi('deposito', 'Deposito cauzionale', euro(c.deposito), euro(deposito), (x) => {
      x.deposito = deposito;
    });
  }
  if (val('con.cedolare') === 'Sì' && !c.cedolare) {
    aggiungi('cedolare', 'Cedolare secca', 'No', 'Sì', (x) => {
      x.cedolare = true;
    });
  }
  if (val('con.inizio')) {
    aggiungi('inizio', 'Decorrenza', c.inizio ? fmtD(c.inizio) : '', fmtD(val('con.inizio')), (x) => {
      x.inizio = val('con.inizio');
    });
  }
  if (val('con.scadenza') && !val('con.prorogaAl')) {
    aggiungi('scadenza', 'Scadenza', c.scadenza ? fmtD(c.scadenza) : '', fmtD(val('con.scadenza')), (x) => {
      x.adempimenti = x.adempimenti.map((a) => {
        if (a.tipo === 'scadenza' && a.stato !== 'completato' && a.scadenza === x.scadenza) return { ...a, scadenza: val('con.scadenza') };
        return a;
      });
      x.scadenza = val('con.scadenza');
    });
  }
  aggiungi('codiceReg', 'Codice registrazione', c.codiceReg, val('con.codiceReg'), (x) => {
    x.codiceReg = val('con.codiceReg');
  });
  aggiungi('identificativo', 'Codice identificativo', c.identificativo || '', val('con.identificativo'), (x) => {
    x.identificativo = val('con.identificativo');
  });
  const completatoIl = val('con.registratoIl');
  const reg = c.adempimenti.find((a) => a.tipo === 'registrazione' && a.stato !== 'completato');
  if (completatoIl && reg) {
    aggiungi('registrazione', 'Registrazione', `${reg.stato === 'in_corso' ? 'in corso' : 'da fare'}`, `registrato il ${fmtD(completatoIl)}`, (x) => {
      x.adempimenti = x.adempimenti.map((a) => {
        if (a.id === reg.id) return { ...a, stato: 'completato', completatoIl, note: a.note || `Registrato il ${fmtD(completatoIl)}` };
        return a;
      });
      x.storico = [...x.storico, { data: today, testo: 'Registrazione contratto — completato (da ricevuta)' }];
    });
  }
  if (imm) {
    const rc = numDa(val('imm.rc'));
    if (rc != null) {
      aggiungi('rc', 'Rendita catastale', euro(imm.rc), euro(rc), (_x, m) => {
        if (m) m.rc = rc;
      });
    }
    ([
      ['imm.categoria', 'categoria', 'Categoria catastale'],
      ['imm.foglio', 'foglio', 'Foglio'],
      ['imm.particella', 'particella', 'Particella'],
      ['imm.sub', 'sub', 'Subalterno'],
      ['imm.piano', 'piano', 'Piano'],
      ['imm.vani', 'vani', 'Vani'],
    ] as const).forEach(([k, campo, label]) => aggiungi(campo, label, imm[campo], val(k), (_x, m) => {
      if (m) m[campo] = val(k);
    }));
  }
  return out;
}

/** Tipologia dell'immobile proposta dalla categoria catastale. */
const tipologiaDa = (cat: string): string => {
  if (cat) {
    if (cat === 'C/1') return 'Negozio';
    if (cat === 'C/6') return 'Box auto';
    if (cat === 'C/2') return 'Magazzino';
    if (cat === 'A/10') return 'Ufficio';
    if (cat === 'A/7') return 'Villetta';
    return 'Appartamento';
  }
  return 'Appartamento';
};

const NESSUN_NUOVO: Record<Gruppo, boolean> = { prop: false, inq: false, imm: false, con: false };

export function LocImporta({ ctx }: { ctx: Ctx }) {
  const { data, today } = ctx;
  const cfg = data.locCfg;
  const [files, setFiles] = useState<FileImport[]>([]);
  const [fase, setFase] = useState<Fase>('scelta');
  const [progresso, setProgresso] = useState('');
  const [letti, setLetti] = useState<DocumentoLetto[]>([]);
  const [estr, setEstr] = useState<Estrazione | null>(null);
  const [val, setVal] = useState<Record<string, string>>({});
  /** Gruppi per cui si crea una scheda nuova anche se ne esiste una corrispondente. */
  const [nuovi, setNuovi] = useState<Record<Gruppo, boolean>>(NESSUN_NUOVO);
  const [allega, setAllega] = useState(true);
  const [praticaId, setPraticaId] = useState('');
  const [errore, setErrore] = useState('');
  const [sopra, setSopra] = useState(false);
  const [altri, setAltri] = useState<AltraParteQuota[]>([]);
  /** Quota del primo proprietario. */
  const [quota, setQuota] = useState(100);
  /** Differenze spuntate/tolte a mano (le altre seguono `vuoto`). */
  const [spunte, setSpunte] = useState<Record<string, boolean>>({});

  const aggiungiFile = (nuoviFile: FileImport[]) => setFiles((fs) => [...fs, ...nuoviFile.filter((f) => !fs.some((x) => x.nome === f.nome && x.dati.length === f.dati.length))]);
  const scegli = async () => aggiungiFile(await api.scegliPdf());
  const onDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setSopra(false);
    const fs = await Promise.all([...e.dataTransfer.files].filter((f) => /\.(pdf|docx?|png|jpe?g|tiff?)$/i.test(f.name)).map(async (f) => ({ nome: f.name, dati: new Uint8Array(await f.arrayBuffer()) })));
    aggiungiFile(fs);
  };

  const leggi = async () => {
    setFase('lettura');
    setErrore('');
    try {
      const docs: DocumentoLetto[] = [];
      for (const f of files) docs.push(await leggiDocumento(f.nome, f.dati, setProgresso));
      const r = estrai(docs);
      const v: Record<string, string> = {};
      Object.keys(r.campi).forEach((k) => {
        v[k] = r.campi[k].v;
      });
      setLetti(docs);
      setEstr(r);
      setVal(v);
      setNuovi(NESSUN_NUOVO);
      // quote uguali tra il proprietario principale e gli altri locatori
      const nLoc = r.altri.filter((p) => p.ruolo === 'loc').length;
      const quote = quoteUguali(Array.from({ length: nLoc + 1 }, (_x, i) => String(i)));
      setQuota(quote[0].quota);
      let i = 0;
      setAltri(r.altri.map((p) => ({ ...p, quota: p.ruolo === 'loc' ? quote[++i].quota : 0 })));
      setSpunte({});
      setFase('verifica');
    } catch (error) {
      setErrore(`Impossibile leggere i file: ${error instanceof Error ? error.message : String(error)}`);
      setFase('scelta');
    }
  };

  const trovati = useMemo(() => corrispondenze(data, val), [data, val]);
  const esistente = nuovi.con ? undefined : trovati.con;
  const immEsistente = esistente ? data.loc.immobili.find((m) => m.id === esistente.immobileId) : undefined;
  const diff = useMemo(() => {
    if (esistente) return differenze(esistente, immEsistente, val, today);
    return [];
  }, [esistente, immEsistente, val, today]);
  const spuntata = (d: Differenza) => spunte[d.k] ?? d.vuoto;
  const nProprietari = 1 + altri.filter((p) => p.ruolo === 'loc').length;

  const salva = async () => {
    const v = (k: string) => (val[k] || '').trim();
    const num = (k: string) => numDa(v(k));
    const nomiFile = files.map((f) => f.nome).join(', ');
    const salvaAllegati = async (contrattoId: string) => {
      if (allega && files.length) return api.salvaAllegati(contrattoId, files.map((f) => ({ nome: f.nome, percorso: f.percorso, dati: f.percorso ? undefined : f.dati })));
      return [];
    };

    // contratto già in archivio: documenti, proroga e dati spuntati
    if (esistente) {
      const c = esistente;
      const allegati = await salvaAllegati(c.id);
      const storico = [...c.storico];
      let adempimenti = [...c.adempimenti];
      let scadenza = c.scadenza;
      const prorogaAl = v('con.prorogaAl');
      if (prorogaAl && prorogaAl > c.scadenza) {
        scadenza = prorogaAl;
        storico.push({ data: today, testo: `Proroga registrata fino al ${fmtD(prorogaAl)}${v('con.prorogaIl') ? ` (comunicata il ${fmtD(v('con.prorogaIl'))})` : ''}` });
        adempimenti = adempimenti.map((a) => {
          if (a.tipo === 'scadenza' && a.stato !== 'completato' && a.scadenza === c.scadenza) return { ...a, scadenza: prorogaAl };
          return a;
        });
        adempimenti.push(nuovoAdempimento({ tipo: 'proroga', scadenza: v('con.prorogaIl') || today, stato: 'completato', completatoIl: v('con.prorogaIl') || today, note: `Proroga fino al ${fmtD(prorogaAl)}` }));
      }
      let nuovo: Contratto = { ...c, scadenza, adempimenti, storico, allegati: [...c.allegati || [], ...allegati] };
      if (v('con.risoluzioneIl') && c.stato === 'attivo') nuovo = registraRisoluzione(nuovo, v('con.risoluzioneIl'), v('con.risoluzioneComunicataIl') || null, today);
      const imm = immEsistente ? { ...immEsistente } : undefined;
      const applicate = diff.filter(spuntata);
      applicate.forEach((d) => d.applica(nuovo, imm));
      nuovo.storico = [...nuovo.storico, { data: today, testo: `Documenti importati da PDF: ${nomiFile}${applicate.length ? ` — aggiornati: ${applicate.map((d) => d.label.toLowerCase()).join(', ')}` : ''}` }];
      ctx.mutate((d) => ({
        ...d,
        loc: {
          ...d.loc,
          contratti: d.loc.contratti.map((x) => {
            if (x.id === c.id) return nuovo;
            return x;
          }),
          immobili: imm ? d.loc.immobili.map((m) => {
            if (m.id === imm.id) return imm;
            return m;
          }) : d.loc.immobili,
        },
      }), { toast: `Contratto ${c.rif} aggiornato` });
      ctx.loc.apri('contratto', c.id);
      return;
    }

    // nuovo contratto
    if (!v('loc.nome') || !v('inq.nome')) return setErrore('Indicare il nome del locatore e del conduttore.');
    if (!v('imm.indirizzo')) return setErrore(`Indicare l'indirizzo dell'immobile.`);
    if (!v('con.inizio') || !v('con.scadenza')) return setErrore('Indicare le date di inizio e di scadenza del contratto.');
    const nascita = (k: Ruolo) => {
      if (v(`${k}.nascita`)) return `Nato/a a ${v(`${k}.nascita`).replace(/, (\d)/, ' il $1')}`;
      return '';
    };
    const documento = (k: Ruolo) => {
      const cf = v(`${k}.cf`).toUpperCase();
      if (cf) {
        if (/^\d{11}$/.test(cf)) return `P. IVA ${cf}`;
        return `C.F. ${cf}`;
      }
      return '';
    };
    const prop: Soggetto = trovati.prop && !nuovi.prop ? trovati.prop : nuovoSoggetto({
      nome: v('loc.nome'),
      tipo: v('loc.tipo') === 'Società' ? 'Società' : 'Persona fisica',
      doc: documento('loc'),
      residenza: v('loc.residenza'),
      note: nascita('loc'),
    });
    const inq: Soggetto = trovati.inq && !nuovi.inq ? trovati.inq : nuovoSoggetto({
      nome: v('inq.nome'),
      tipo: v('inq.tipo') === 'Società' ? 'Società' : 'Persona fisica',
      doc: documento('inq'),
      residenza: v('inq.residenza'),
      note: nascita('inq'),
    });
    const extra: { ruolo: Ruolo; s: Soggetto; nuovo: boolean; quota: number }[] = [];
    for (const p of altri) {
      const trovato = trovaSoggetto(p.ruolo === 'loc' ? data.loc.proprietari : data.loc.inquilini, p.cf.trim() || undefined, p.nome.trim() || undefined);
      if (!trovato && !p.nome.trim()) return setErrore(`Indicare il nome ${p.ruolo === 'loc' ? 'del comproprietario' : 'del conduttore'}${p.cf ? ` con C.F. ${p.cf}` : ''}, oppure toglierlo.`);
      const cf = p.cf.trim().toUpperCase();
      const s: Soggetto = trovato || nuovoSoggetto({
        nome: p.nome.trim(),
        tipo: p.tipo,
        doc: cf ? /^\d{11}$/.test(cf) ? `P. IVA ${cf}` : `C.F. ${cf}` : '',
        residenza: p.residenza.trim(),
        note: p.nascita ? `Nato/a a ${p.nascita.replace(/, (\d)/, ' il $1')}` : '',
      });
      if (![prop, inq, ...extra.map((x) => x.s)].some((x) => x.id === s.id)) extra.push({ ruolo: p.ruolo, s, nuovo: !trovato, quota: p.quota });
    }
    const comproprietari = extra.filter((x) => x.ruolo === 'loc');
    const quote = comproprietari.length ? [{ id: prop.id, quota }, ...comproprietari.map((x) => ({ id: x.s.id, quota: x.quota }))] : [{ id: prop.id, quota: 100 }];
    if ((!trovati.imm || nuovi.imm) && Math.abs(sommaQuote(quote) - 100) > 0.01) return setErrore(`Le quote dei proprietari devono sommare 100% (ora ${fmtQuota(sommaQuote(quote))}).`);
    const imm: Immobile = trovati.imm && !nuovi.imm ? trovati.imm : nuovoImmobile({
      proprietari: quote,
      indirizzo: v('imm.indirizzo'),
      civico: v('imm.civico'),
      comune: v('imm.comune'),
      tipologia: tipologiaDa(v('imm.categoria')),
      piano: v('imm.piano'),
      vani: v('imm.vani'),
      categoria: v('imm.categoria'),
      rc: num('imm.rc'),
      foglio: v('imm.foglio'),
      particella: v('imm.particella'),
      sub: v('imm.sub'),
      pertinenze: pertinenzeDa(estr?.pertinenze ?? [], v('imm.foglio'), v('imm.particella')),
    });
    const prorogaAl = v('con.prorogaAl');
    const c: Contratto = normalizza.contratto({
      id: uid(),
      rif: nextRifContratto(data.loc.contratti),
      immobileId: imm.id,
      inquilini: [inq.id, ...extra.filter((x) => x.ruolo === 'inq').map((x) => x.s.id)],
      tipo: v('con.tipo').replace(/\s*\(concordato\)$/, '') || cfg.tipiContratto[0] || '',
      canone: num('con.canoneMensile') ?? (num('con.canoneAnnuo') ?? 0) / 12,
      deposito: num('con.deposito'),
      iban: v('con.iban') || undefined,
      cedolare: v('con.cedolare') === 'Sì',
      inizio: v('con.inizio'),
      scadenza: prorogaAl && prorogaAl > v('con.scadenza') ? prorogaAl : v('con.scadenza'),
      codiceReg: v('con.codiceReg'),
      identificativo: v('con.identificativo') || undefined,
      stato: 'attivo',
      praticaId,
      note: [
        /\(concordato\)/.test(v('con.tipo')) ? 'Canone concordato (locazione agevolata).' : '',
        v('con.stipula') ? `Stipulato il ${fmtD(v('con.stipula'))}.` : '',
      ].filter(Boolean).join(' '),
    });
    // adempimenti calcolati sulla scadenza originaria; la proroga li sposta dopo
    let adempimenti = adempimentiIniziali({ ...c, scadenza: v('con.scadenza') }, cfg, today);
    const registratoIl = v('con.registratoIl');
    if (registratoIl) {
      adempimenti = adempimenti.map((a) => {
        if (a.tipo === 'registrazione') return { ...a, scadenza: registratoIl, stato: 'completato', completatoIl: registratoIl, note: `Registrato il ${fmtD(registratoIl)}${c.codiceReg ? ` al n. ${c.codiceReg}` : ''}` };
        return a;
      });
    }
    const storico = [{ data: today, testo: `Contratto importato da PDF: ${nomiFile}` }];
    if (registratoIl) storico.unshift({ data: registratoIl, testo: 'Registrazione contratto — completato' });
    if (prorogaAl && prorogaAl > v('con.scadenza')) {
      adempimenti = adempimenti.map((a) => {
        if (a.tipo === 'scadenza') return { ...a, scadenza: prorogaAl };
        return a;
      });
      adempimenti.push(nuovoAdempimento({ tipo: 'proroga', scadenza: v('con.prorogaIl') || today, stato: 'completato', completatoIl: v('con.prorogaIl') || today, note: `Proroga fino al ${fmtD(prorogaAl)} (scadenza originaria ${fmtD(v('con.scadenza'))})` }));
      storico.push({ data: v('con.prorogaIl') || today, testo: `Proroga fino al ${fmtD(prorogaAl)}` });
    }
    c.adempimenti = adempimenti;
    c.storico = storico;
    c.allegati = await salvaAllegati(c.id);
    const salvato = v('con.risoluzioneIl') ? registraRisoluzione(c, v('con.risoluzioneIl'), v('con.risoluzioneComunicataIl') || null, today) : c;
    ctx.mutate((d) => ({
      ...d,
      loc: {
        proprietari: [...d.loc.proprietari, ...[prop, ...extra.filter((x) => x.ruolo === 'loc' && x.nuovo).map((x) => x.s)].filter((s) => !d.loc.proprietari.some((x) => x.id === s.id))],
        inquilini: [...d.loc.inquilini, ...[inq, ...extra.filter((x) => x.ruolo === 'inq' && x.nuovo).map((x) => x.s)].filter((s) => !d.loc.inquilini.some((x) => x.id === s.id))],
        immobili: d.loc.immobili.some((m) => m.id === imm.id) ? d.loc.immobili : [...d.loc.immobili, imm],
        contratti: [...d.loc.contratti, salvato],
      },
    }), { toast: `Contratto ${c.rif} importato` });
    ctx.loc.apri('contratto', c.id);
  };

  /** Campo da verificare, con affidabilità e fonte del dato letto. */
  const campo = (k: string, label: string, tipo: TipoCampo = 'testo', obbligatorio = false) => {
    const letto = estr?.campi[k];
    const valore = val[k] ?? '';
    const modificato = letto && valore !== letto.v;
    return (
      <div key={k} className="imp-campo">
        <span className="imp-label">{label}{obbligatorio && ' *'}</span>
        {tipo === 'sino' ? (
          <div className="seg-soft">
            {['Sì', 'No'].map((o) => <button key={o} className={(valore || 'No') === o ? 'on' : ''} onClick={() => setVal({ ...val, [k]: o })}>{o}</button>)}
          </div>
        ) : (
          <input className={`input h36${!valore && obbligatorio ? ' imp-manca' : ''}`} type={tipo === 'data' ? 'date' : 'text'} inputMode={tipo === 'euro' ? 'decimal' : undefined} value={tipo === 'euro' ? valore.replace('.', ',') : valore} onChange={(e) => setVal({ ...val, [k]: tipo === 'euro' ? e.target.value.replace(',', '.') : e.target.value })} />
        )}
        <span className="imp-info">
          {letto ? (
            <><span className="imp-badge" style={{ color: AFFID[letto.affid].c, background: AFFID[letto.affid].bg }}>{modificato ? 'Modificato' : AFFID[letto.affid].l}</span>{FONTE[letto.fonte]}</>
          ) : (
            <span className="imp-badge" style={{ color: 'var(--ink-500)', background: 'var(--paper-100)' }}>Non trovato</span>
          )}
          {letto?.alt && letto.alt !== valore && <button className="link xs" onClick={() => setVal({ ...val, [k]: letto.alt as string })}>{'altro valore: '}{tipo === 'data' ? fmtD(letto.alt) : letto.alt}</button>}
        </span>
      </div>
    );
  };

  /** Gruppo di campi (proprietario, inquilino, immobile), con la scheda trovata in archivio. */
  const gruppo = (titolo: string, g: Gruppo, trovato: { nome: string } | undefined, contenuto: ReactNode) => (
    <section className="card imp-gruppo">
      <div className="imp-gtesta">
        <h3>{titolo}</h3>
        {trovato && !nuovi[g] ? (
          <span className="imp-stato ok"><Check size={13} strokeWidth={2} />{'Trovato in archivio: '}{trovato.nome}{' '}<button className="link xs" onClick={() => setNuovi({ ...nuovi, [g]: true })}>crea nuovo</button></span>
        ) : (
          <span className="imp-stato nuovo">{'Nuovo — verrà creato'}{trovato && <>{' '}<button className="link xs" onClick={() => setNuovi({ ...nuovi, [g]: false })}>{'usa '}{trovato.nome}</button></>}</span>
        )}
      </div>
      {trovato && !nuovi[g] ? <span className="note">Si userà la scheda esistente; i dati letti qui sotto servono solo di confronto.</span> : null}
      <div className="imp-campi">{contenuto}</div>
    </section>
  );

  const intestazione = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
      <div className="page-title">
        <button className="link muted" style={{ color: 'var(--ink-500)', marginBottom: 8 }} onClick={() => ctx.vaiA('loc-contratti')}><ArrowLeft size={15} strokeWidth={1.5} />Contratti</button>
        <span className="eyebrow">Locazioni · importazione</span>
        <h1 className="h1">Importa contratto da PDF</h1>
      </div>
    </div>
  );

  // ---------- Scelta dei file ----------
  if (fase !== 'verifica' || !estr) {
    return (
      <div className="view g24">
        {intestazione}
        <p className="note" style={{ margin: 0, maxWidth: 820, fontSize: 14 }}>
          {'Caricare insieme il '}<strong>contratto</strong>{' (PDF digitale o scansione, oppure Word) e, se disponibili, la '}<strong>ricevuta di registrazione</strong>{' e le eventuali'}<strong>{' ricevute di proroga o di risoluzione'}</strong>{` dell'Agenzia delle Entrate. La ricevuta rende i dati più affidabili. Una ricevuta di proroga da sola aggiorna un contratto già in archivio. Prima di salvare si potranno controllare e correggere tutti i dati.`}
        </p>
        <div className={`card imp-drop${sopra ? ' sopra' : ''}`} onDragOver={(e) => { e.preventDefault(); setSopra(true); }} onDragLeave={() => setSopra(false)} onDrop={onDrop}>
          <Upload size={28} strokeWidth={1.25} />
          <span style={{ fontSize: 15 }}>Trascinare qui i file PDF, Word o le immagini</span>
          <button className="btn btn-secondary sm" onClick={scegli} disabled={fase === 'lettura'}>oppure scegli i file…</button>
        </div>
        {files.length > 0 && (
          <div className="card">
            {files.map((f, i) => (
              <div key={i} className="pref-row" style={{ padding: '10px 20px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><FileText size={16} strokeWidth={1.5} />{f.nome}<span className="note">{(f.dati.length / 1024).toFixed(0)}{' KB'}</span></span>
                <button className="icon-btn" aria-label={`Togli ${f.nome}`} disabled={fase === 'lettura'} onClick={() => setFiles(files.filter((_x, j) => j !== i))}><X size={15} /></button>
              </div>
            ))}
          </div>
        )}
        {errore && <span className="err">{errore}</span>}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button className="btn btn-primary" disabled={!files.length || fase === 'lettura'} onClick={leggi}>{fase === 'lettura' ? <LoaderCircle size={16} className="gira" /> : <RefreshCw size={16} strokeWidth={1.5} />}Leggi i documenti</button>
          {fase === 'lettura' && <span className="note">{progresso}{' Le scansioni richiedono qualche secondo per pagina.'}</span>}
        </div>
      </div>
    );
  }

  // ---------- Verifica ----------

  /** Altri comproprietari (con le quote) o conduttori. */
  const altreParti = (ruolo: Ruolo) => {
    const modifica = (i: number, p: Partial<AltraParteQuota>) => setAltri(altri.map((x, j) => {
      if (j === i) return { ...x, ...p };
      return x;
    }));
    const conQuote = ruolo === 'loc' && nProprietari > 1 && (!trovati.imm || nuovi.imm);
    /** Ripartisce in parti uguali le quote dei proprietari. */
    const ripartisci = (elenco: AltraParteQuota[]) => {
      const n = 1 + elenco.filter((x) => x.ruolo === 'loc').length;
      const quote = quoteUguali(Array.from({ length: n }, (_x, i) => String(i)));
      setQuota(quote[0].quota);
      let i = 0;
      return elenco.map((x) => {
        if (x.ruolo === 'loc') return { ...x, quota: quote[++i].quota };
        return x;
      });
    };
    const righe = altri.map((a, i) => ({ a, i })).filter((x) => x.a.ruolo === ruolo);
    const etichetta = ruolo === 'loc' ? 'Comproprietario' : 'Conduttore';
    const input = (i: number, a: AltraParteQuota, k: 'nome' | 'cf' | 'nascita' | 'residenza', label: string, obbligatorio = false) => (
      <div className="imp-campo">
        <span className="imp-label">{label}{obbligatorio && ' *'}</span>
        <input className={`input h36${obbligatorio && !a[k] ? ' imp-manca' : ''}`} value={a[k]} onChange={(e) => modifica(i, { [k]: e.target.value })} />
        <span className="imp-info">{a[k] ? <><span className="imp-badge" style={{ color: AFFID[a.affid].c, background: AFFID[a.affid].bg }}>{AFFID[a.affid].l}</span>{FONTE[a.fonte]}</> : null}</span>
      </div>
    );
    const totale = quota + altri.filter((x) => x.ruolo === 'loc').reduce((acc, item) => acc + item.quota, 0);
    return (
      <>
        {conQuote && (
          <div className="imp-campo">
            <span className="imp-label">Quota di proprietà (%)</span>
            <Num value={quota} onChange={(n) => setQuota(n ?? 0)} />
            <span className="imp-info"><span className="imp-badge" style={{ color: AFFID.media.c, background: AFFID.media.bg }}>Proposta</span>in parti uguali</span>
          </div>
        )}
        {righe.map(({ a, i }, n) => {
          const trovato = trovaSoggetto(ruolo === 'loc' ? data.loc.proprietari : data.loc.inquilini, a.cf.trim() || undefined, a.nome.trim() || undefined);
          return (
            <div key={i} className="imp-altro">
              <div className="imp-altro-testa">
                <strong>{etichetta}{' '}{n + 2}</strong>
                {trovato ? <span className="imp-stato ok"><Check size={13} strokeWidth={2} />{'Trovato in archivio: '}{trovato.nome}</span> : <span className="imp-stato nuovo">{'Nuovo — verrà creato'}</span>}
                <button className="icon-btn" aria-label={`Togli ${etichetta.toLowerCase()} ${n + 2}`} title="Togli" onClick={() => setAltri(ruolo === 'loc' ? ripartisci(altri.filter((_x, j) => j !== i)) : altri.filter((_x, j) => j !== i))}><Trash size={15} strokeWidth={1.5} /></button>
              </div>
              <div className="imp-campi">
                {input(i, a, 'nome', 'Nominativo', !trovato)}
                {input(i, a, 'cf', 'Codice fiscale / P. IVA')}
                {input(i, a, 'nascita', 'Nascita (luogo, data)')}
                {input(i, a, 'residenza', 'Residenza / sede')}
                {conQuote && (
                  <div className="imp-campo">
                    <span className="imp-label">Quota di proprietà (%)</span>
                    <Num value={a.quota} onChange={(q) => modifica(i, { quota: q ?? 0 })} />
                    <span className="imp-info" />
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div className="imp-altro-piede">
          <button className="link" onClick={() => {
            const nuova: AltraParteQuota = { ruolo, nome: '', tipo: 'Persona fisica', cf: '', nascita: '', residenza: '', fonte: 'contratto', affid: 'media', quota: 0 };
            setAltri(ruolo === 'loc' ? ripartisci([...altri, nuova]) : [...altri, nuova]);
          }}><Plus size={13} strokeWidth={2} />{ruolo === 'loc' ? 'Aggiungi comproprietario' : 'Aggiungi conduttore'}</button>
          {conQuote && <span className="note" style={{ color: Math.abs(totale - 100) > 0.01 ? 'var(--danger)' : undefined }}>{'Totale quote '}{fmtQuota(totale)}</span>}
        </div>
      </>
    );
  };

  const tipiContratto = [...new Set([...val['con.tipo'] ? [val['con.tipo']] : [], ...cfg.tipiContratto])];

  return (
    <div className="view g24">
      {intestazione}
      <div className="imp-docs">
        {estr.documenti.map((d, i) => (
          <div key={i} className="imp-doc">
            <FileText size={16} strokeWidth={1.5} />
            <div className="stack">
              <span style={{ fontWeight: 500 }}>{d.tipi.map((t) => TIPO_DOC[t]).join(' + ')}</span>
              <span className="small muted">{d.nome}{' · '}{d.pagine}{' '}{d.pagine === 1 ? 'pagina' : 'pagine'}{' · '}{d.ocr ? `scansione letta con OCR${d.confidenza == null ? '' : ` (${d.confidenza}%)`}` : 'testo digitale'}</span>
            </div>
          </div>
        ))}
        <button className="btn btn-secondary sm" style={{ alignSelf: 'center' }} onClick={() => { setFase('scelta'); setEstr(null); }}>Cambia file</button>
      </div>
      {estr.avvisi.map((a, i) => <div key={i} className="doc-avviso"><TriangleAlert size={16} strokeWidth={1.5} /><span>{a}</span></div>)}
      {trovati.con && !nuovi.con ? (
        <section className="card imp-gruppo imp-esistente">
          <div className="imp-gtesta">
            <h3>Contratto già in archivio</h3>
            <span className="imp-stato ok"><Check size={13} strokeWidth={2} />{trovati.con.rif}{' · '}{etichettaImmobile(immEsistente)}{' · '}{inquiliniDi(data.loc, trovati.con).map((s) => s.nome).join(', ') || '—'}</span>
          </div>
          <span style={{ fontSize: 14 }}>
            {'Il codice di registrazione corrisponde a un contratto esistente. Verranno aggiunti i documenti'}
            {val['con.prorogaAl'] && val['con.prorogaAl'] > trovati.con.scadenza ? <>{' e registrata la '}<strong>{'proroga fino al '}{fmtD(val['con.prorogaAl'])}</strong>{' (scadenza attuale '}{fmtD(trovati.con.scadenza)}{')'}</> : ''}
            {val['con.risoluzioneIl'] && trovati.con.stato === 'attivo' ? <>{' e segnata la '}<strong>{'risoluzione al '}{fmtD(val['con.risoluzioneIl'])}</strong></> : ''}
            {diff.length ? ' e aggiornati i dati spuntati qui sotto' : ''}
            {'.'}
          </span>
          {(val['con.prorogaAl'] || estr.campi['con.prorogaAl']) && (
            <div className="imp-campi">
              {campo('con.prorogaAl', 'Proroga fino al', 'data')}
              {campo('con.prorogaIl', 'Proroga comunicata il', 'data')}
            </div>
          )}
          {diff.length > 0 ? (
            <div className="imp-diff">
              <div className="imp-diff-r imp-diff-h"><span /><span>Dato</span><span>In archivio</span><span>Dai documenti</span></div>
              {diff.map((d) => (
                <label key={d.k} className="imp-diff-r">
                  <input type="checkbox" checked={spuntata(d)} onChange={(e) => setSpunte({ ...spunte, [d.k]: e.target.checked })} aria-label={`Aggiorna ${d.label}`} />
                  <span>{d.label}</span>
                  <span className={d.arch ? '' : 'muted'}>{d.arch || 'non indicato'}</span>
                  <span style={{ fontWeight: spuntata(d) ? 600 : 400 }}>{d.pdf}</span>
                </label>
              ))}
              <span className="note">I dati mancanti in archivio sono già spuntati; quelli diversi si aggiornano solo se spuntati (es. il canone in archivio può essere già adeguato ISTAT).</span>
            </div>
          ) : (
            <span className="note">Nessuna differenza rispetto ai dati in archivio.</span>
          )}
          <button className="link xs" style={{ alignSelf: 'flex-start' }} onClick={() => setNuovi({ ...nuovi, con: true })}>Importa comunque come nuovo contratto</button>
        </section>
      ) : (
        <>
          {gruppo(nProprietari > 1 ? 'Proprietari (locatori)' : 'Proprietario (locatore)', 'prop', trovati.prop, <>
            {campo('loc.nome', 'Nominativo', 'testo', true)}
            {campo('loc.cf', 'Codice fiscale / P. IVA')}
            {campo('loc.nascita', 'Nascita (luogo, data)')}
            {campo('loc.residenza', 'Residenza / sede')}
            {altreParti('loc')}
          </>)}
          {gruppo(altri.some((p) => p.ruolo === 'inq') ? 'Inquilini (conduttori)' : 'Inquilino (conduttore)', 'inq', trovati.inq, <>
            {campo('inq.nome', 'Nominativo', 'testo', true)}
            {campo('inq.cf', 'Codice fiscale / P. IVA')}
            {campo('inq.nascita', 'Nascita (luogo, data)')}
            {campo('inq.residenza', 'Residenza / sede')}
            {altreParti('inq')}
          </>)}
          {gruppo('Immobile', 'imm', trovati.imm ? { nome: etichettaImmobile(trovati.imm) } : undefined, <>
            {campo('imm.indirizzo', 'Via', 'testo', true)}
            {campo('imm.civico', 'Civico')}
            {campo('imm.comune', 'Comune')}
            {campo('imm.piano', 'Piano')}
            {campo('imm.vani', 'Vani')}
            {campo('imm.categoria', 'Categoria catastale')}
            {campo('imm.rc', 'Rendita catastale (€)', 'euro')}
            {campo('imm.foglio', 'Foglio')}
            {campo('imm.particella', 'Particella')}
            {campo('imm.sub', 'Subalterno')}
          </>)}
          <section className="card imp-gruppo">
            <div className="imp-gtesta">
              <h3>Contratto</h3>
              <span className="imp-stato nuovo">{'Nuovo — verrà creato come '}{nextRifContratto(data.loc.contratti)}</span>
            </div>
            <div className="imp-campi">
              <div className="imp-campo">
                <span className="imp-label">Tipologia</span>
                <select className="select" value={val['con.tipo'] || cfg.tipiContratto[0]} onChange={(e) => setVal({ ...val, 'con.tipo': e.target.value })}>
                  {tipiContratto.map((t) => <option key={t}>{t}</option>)}
                </select>
                <span className="imp-info">{estr.campi['con.tipo'] ? <><span className="imp-badge" style={{ color: AFFID.media.c, background: AFFID.media.bg }}>Proposta</span>dalla durata indicata nel contratto</> : null}</span>
              </div>
              {campo('con.inizio', 'Decorrenza', 'data', true)}
              {campo('con.scadenza', 'Scadenza', 'data', true)}
              {val['con.prorogaAl'] && campo('con.prorogaAl', 'Prorogato fino al', 'data')}
              {(val['con.risoluzioneIl'] || estr.campi['con.risoluzioneIl']) && campo('con.risoluzioneIl', 'Risolto il', 'data')}
              {campo('con.canoneMensile', 'Canone mensile (€)', 'euro', true)}
              {campo('con.canoneAnnuo', 'Canone annuo (€)', 'euro')}
              {campo('con.deposito', 'Deposito cauzionale (€)', 'euro')}
              {campo('con.iban', 'IBAN per il canone')}
              {campo('con.cedolare', 'Cedolare secca', 'sino')}
              {campo('con.codiceReg', 'Codice registrazione')}
              {campo('con.identificativo', 'Codice identificativo')}
              {campo('con.registratoIl', 'Registrato il', 'data')}
              {campo('con.stipula', 'Data di stipula', 'data')}
              <div className="imp-campo">
                <span className="imp-label">Pratica collegata</span>
                <Cerca ariaLabel="Pratica collegata" vuoto="Nessuna pratica" value={praticaId} onChange={setPraticaId} options={data.pratiche.filter((p) => p.tipo === 'Locazione').map((p) => ({ value: p.id, label: `Rif. ${p.rif} — ${p.immobile}`, sub: p.parti.map((x) => x.nome).filter(Boolean).join(', ') }))} />
                <span className="imp-info" />
              </div>
            </div>
          </section>
        </>
      )}
      <details className="card imp-testo">
        <summary>Testo letto dai documenti (per confronto)</summary>
        {letti.map((d, i) => <div key={i}><h4>{d.nome}</h4><pre>{d.testo.trim()}</pre></div>)}
      </details>
      <div className="imp-azioni">
        <label className="check"><input type="checkbox" checked={allega} onChange={(e) => setAllega(e.target.checked)} />Allega i file al contratto (copiati nella cartella dati)</label>
        {errore && <span className="err">{errore}</span>}
        <span style={{ flex: 1 }} />
        <button className="btn btn-secondary" onClick={() => ctx.vaiA('loc-contratti')}>Annulla</button>
        <button className="btn btn-primary" style={{ padding: '0 18px' }} onClick={salva}>{trovati.con && !nuovi.con ? 'Aggiorna il contratto' : 'Crea contratto'}</button>
      </div>
    </div>
  );
}
