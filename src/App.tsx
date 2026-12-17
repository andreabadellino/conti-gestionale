import { CvImmobili } from './views/CvImmobili';
import { allineaImmobili, collegaImmobiliCv, inLocazione, perVendita, salvaCvConImmobile } from './cvImmobili';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BookUser, Briefcase, Building2, Calculator, Search, CalendarDays, Handshake, Sparkles, ChevronDown, ChevronRight, FileText, FileUp, FolderOpen, KeyRound, LayoutGrid, Folder, Plus, Settings, SquareCheckBig, Zap } from 'lucide-react';
import { api, isDesktop } from './api';
import { days, fmtD, fmtE, praticheAnno, statoVoce, todayISO } from './logic';
import { addDays, dd, nuovaAttivita as creaAttivitaScad } from './scad';
import { controllaRitardi, eTodo } from './attivita';
import { AggiuntaRapida } from './views/AggiuntaRapida';
import { ImportaTodoAvvio } from './views/ImportaTodo';
import { impostaCfgProgetti, progettoVuoto, statoMeta } from './progetti';
import { allineaLocazioni, cambiaStato, icsAdempimenti, proposteIstat, seedLocazioni, tuttiAdempimenti } from './locazioni';
import { morosita } from './incassi';
import { LocIncassi } from './views/LocIncassi';
import { LocReport } from './views/LocReport';
import { AvvisoAvvio, avvisoDaMostrare } from './views/AvvisoAvvio';
import { aggiungiProvvigioni, etichettaCv, impostaFase, indiceFase, labelFase, nuovaCompravendita, scadenzeCv, seedCompravendite, vociProvvigione } from './compravendite';
import type { AppData, Attivita, Compravendita, Contratto, Progetto, Soggetto } from './types';
import type { Ctx, View } from './ctx';
import { Dashboard } from './views/Dashboard';
import { Pratiche, type FiltroStato } from './views/Pratiche';
import { Dettaglio } from './views/Dettaglio';
import { Report } from './views/Report';
import { Impostazioni } from './views/Impostazioni';
import { ModalHost, type ModalState } from './views/Modal';
import { Scadenziario } from './views/Scadenziario';
import { AttivitaPanel } from './views/AttivitaPanel';
import { Portafoglio } from './views/Portafoglio';
import { Home } from './views/Home';
import { ProgettoScheda } from './views/ProgettoScheda';
import { ProgettoEditor } from './views/ProgettoEditor';
import { AreaStampa, type ElencoStampa, type TipoStampa } from './views/Stampa';
import { MenuNuovo } from './views/MenuNuovo';
import { calcoloVuoto, precompila, type StatoCalcolo } from './views/LocCalcolatrice';
import { acqDaCv, Calcolatrice, prelDaCv, ravDaAdempimento, statoCalcVuoto, type StatoCalc } from './views/Calcolatrice';
import { LocIstat } from './views/LocIstat';
import { CvScadenze, CvScheda, CvTrattative } from './views/Compravendite';
import { CvEditor } from './views/CvEditor';
import { CvDocumento } from './views/CvDocumento';
import { AssistenteView, useAssistente } from './views/Assistente';
import { LocDocumento } from './views/LocDocumento';
import { LocImporta } from './views/LocImporta';
import { LocImportaCartella } from './views/LocImportaCartella';
import type { DocContratto } from './docx';
import { usePersistente } from './ordinamento';
import { Calendario } from './views/Calendario';
import { LocAdempimenti } from './views/LocAdempimenti';
import { LocAnagrafiche, LocContratti, LocImmobili } from './views/LocElenchi';
import { Rubrica } from './views/Rubrica';
import { CercaGlobale } from './views/CercaGlobale';
import { AvvisoAggiornamento, useAggiornamenti } from './views/Aggiornamento';
import { SchedaContratto, SchedaImmobile, SchedaSoggetto } from './views/LocScheda';
import { apriForm, LocForms, type FormLoc, type KindLoc } from './views/LocForm';
import { Protezione } from './views/Protezione';

export type { Ctx, View } from './ctx';

/** Data di oggi, aggiornata a mezzanotte (il programma resta aperto per giorni). */
function useToday() {
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const t = setInterval(() => setToday(todayISO()), 60000);
    return () => clearInterval(t);
  }, []);
  return today;
}

type Stampa = { tipo: TipoStampa; id?: string; modo?: 'situazione' | 'storico'; calcolo?: StatoCalcolo; doc?: DocContratto; elenco?: ElencoStampa };

export default function App() {
  const today = useToday();
  const [data, setData] = useState<AppData | null>(null);
  const chat = useAssistente(data, today);
  const dataRef = useRef<AppData | null>(null);
  const [dbPath, setDbPath] = useState('');
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<View>('home');
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [fTipo, setFTipo] = useState('Tutte');
  const [fStato, setFStato] = useState<FiltroStato>('Tutti');
  const [anno, setAnno] = useState(() => +todayISO().slice(0, 4));
  const [modal, setModal] = useState<ModalState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [attSel, setAttSelState] = useState<string | null>(null);
  const attSelRef = useRef<string | null>(null);
  const setAttSel = useCallback((id: string | null) => {
    attSelRef.current = id;
    setAttSelState(id);
  }, []);
  const [attNuova, setAttNuova] = useState<string | null>(null);
  /** Inserimento rapido aperto (con i valori di partenza). */
  const [rapida, setRapida] = useState<Partial<Attivita> | null>(null);
  /** Archivio della To-do Conti da proporre di importare. */
  const [todo, setTodo] = useState<{ tasks: { done?: boolean; parentId?: string | null }[] } | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [attQ, setAttQ] = useState('');
  const [progSel, setProgSel] = useState<string | null>(null);
  const [progEdit, setProgEdit] = useState<{ p: Progetto; nuovo: boolean } | null>(null);
  const progEditRef = useRef(false);
  progEditRef.current = !!progEdit;
  const [stampa, setStampa] = useState<Stampa | null>(null);
  const [avvisoAvvio, setAvvisoAvvio] = useState(false);
  const [calcolo, setCalcolo] = useState<StatoCalc>(() => statoCalcVuoto(todayISO()));
  const [importaN, setImportaN] = useState(0);
  const [locSel, setLocSel] = useState<{ kind: KindLoc; id: string } | null>(null);
  const [listaImm, setListaImm] = useState<View>('loc-immobili');
  const [cvSel, setCvSel] = useState<string | null>(null);
  const [personaSel, setPersonaSel] = useState<string | null>(null);
  const [cercaAperta, setCercaAperta] = useState(false);
  const [aggiornamento, setAggiornamento] = useAggiornamenti(today);
  const [cvDoc, setCvDoc] = useState<string | undefined>(undefined);
  const [cvEdit, setCvEdit] = useState<{ c: Compravendita; nuovo: boolean } | null>(null);
  const [formLoc, setFormLoc] = useState<FormLoc[]>([]);
  const [{ aperti }, setGruppi] = usePersistente<{ aperti: string[] }>('barra-gruppi', { aperti: ['att'] });
  const toggleGruppo = (g: string) => setGruppi({ aperti: aperti.includes(g) ? aperti.filter(x => x !== g) : [...aperti, g] });
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const salvataggioInSospeso = useRef(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    api.load().then(({ dbPath, ...rest }) => {
      // dati salvati con versioni precedenti: scadenze dell'imposta annuale e promemoria della disdetta
      const { loc, modifiche } = allineaLocazioni(rest.loc, rest.locCfg, todayISO());
      // trattative delle versioni precedenti alla 2.24: collegamento all'archivio Immobili
      const coll = collegaImmobiliCv(modifiche ? { ...rest, loc } : rest, todayISO());
      const d = allineaImmobili(coll.data);
      dataRef.current = d;
      setData(d);
      setDbPath(dbPath);
      if (d !== rest) api.save(d);
      if (coll.collegate + coll.create)
        setTimeout(() => toast(`Compravendite collegate all'archivio Immobili: ${coll.collegate + coll.create}${coll.create ? ` (${coll.create} ${coll.create === 1 ? 'immobile aggiunto' : 'immobili aggiunti'})` : ''}`), 800);
      setAvvisoAvvio(avvisoDaMostrare({ data: d, today: todayISO() }));
      // To-do Conti nei Documenti: proposta di importazione finché non viene fatta o rifiutata
      if (d.scad.todo === 'proponi') {
        api.leggiTodo(false).then(r => {
          if (r && 'json' in r && eTodo(r.json) && (r.json as { tasks: unknown[] }).tasks.length)
            setTodo(r.json as { tasks: { done?: boolean; parentId?: string | null }[] });
        }, () => { /* nessun archivio */ });
      }
    }, e => setLoadError(String(e)));
  }, []);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const salva = useCallback((d: AppData, msg?: string) => {
    clearTimeout(saveTimer.current);
    salvataggioInSospeso.current = false;
    api.save(d).then(() => msg && toast(msg), e => toast(`Errore durante il salvataggio: ${e instanceof Error ? e.message : e}`));
  }, [toast]);

  /** Sostituisce l'archivio e lo salva subito. */
  const commit = useCallback((d0: AppData, msg?: string) => {
    const d = allineaImmobili(d0);
    dataRef.current = d;
    setData(d);
    setModal(null);
    salva(d, msg);
  }, [salva]);

  /** Modifica l'archivio; con `differito` il salvataggio aspetta la fine della digitazione. */
  const mutate = useCallback((fn: (d: AppData) => AppData, opts: { toast?: string; differito?: boolean } = {}) => {
    if (!dataRef.current) return;
    const d = allineaImmobili(fn(dataRef.current));
    dataRef.current = d;
    setData(d);
    if (opts.differito) {
      salvataggioInSospeso.current = true;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => dataRef.current && salva(dataRef.current), 500);
    } else salva(d, opts.toast);
  }, [salva]);

  // chiudendo la finestra con un salvataggio in sospeso, salva subito
  useEffect(() => {
    const h = () => {
      if (salvataggioInSospeso.current && dataRef.current) api.saveSync?.(dataRef.current);
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, []);

  /** Ripristino da backup: l'archivio è già stato salvato dal processo principale. */
  const replaceData = useCallback((d: AppData) => {
    dataRef.current = d;
    setData(d);
  }, []);

  const go = (v: View, praticaId?: string, progettoId?: string) => {
    setView(v);
    const g = v.startsWith('att-') ? 'att' : v.startsWith('cv-') ? 'cv' : v.startsWith('loc-') ? 'loc' : v.startsWith('prog-') ? 'prog' : ['dashboard', 'pratiche', 'dettaglio', 'report'].includes(v) ? 'pag' : '';
    if (g && !aperti.includes(g)) setGruppi({ aperti: [...aperti, g] });
    if (praticaId !== undefined) setSel(praticaId);
    if (progettoId !== undefined) setProgSel(progettoId);
    mainRef.current?.scrollTo({ top: 0 });
  };

  /** Chiude il pannello dell'attività; un'attività nuova lasciata senza titolo viene scartata. */
  const chiudiAttivita = useCallback(() => {
    const a = dataRef.current?.attivita.find(x => x.id === attSelRef.current);
    if (a && !a.title.trim()) mutate(d => ({ ...d, attivita: d.attivita.filter(x => x.id !== a.id) }));
    setAttSel(null);
    setAttNuova(null);
  }, [mutate, setAttSel]);

  const creaAttivita = useCallback((extra: Partial<Attivita> = {}) => {
    const d0 = dataRef.current;
    if (!d0) return;
    const a = creaAttivitaScad(d0.scad, todayISO(), extra);
    mutate(d => ({ ...d, attivita: [...d.attivita, a] }));
    setAttSel(a.id);
    setAttNuova(a.id);
  }, [mutate, setAttSel]);

  // regole "in ritardo": all'avvio e ogni ora
  useEffect(() => {
    if (!data)
      return;
    const controlla = () => {
      const d0 = dataRef.current;
      if (!d0)
        return;
      const r = controllaRitardi(d0, todayISO());
      if (r)
        mutate(d => ({ ...d, attivita: r.b.attivita, scad: r.b.scad }), { toast: `${r.nomi.length === 1 ? `Automazione «${r.nomi[0]}» applicata` : `${r.nomi.length} automazioni applicate`} a ${r.n} attività` });
    };
    const t = setTimeout(controlla, 1500);
    const i = setInterval(controlla, 3_600_000);
    return () => {
      clearTimeout(t);
      clearInterval(i);
    };
  }, [!data, mutate]); // eslint-disable-line react-hooks/exhaustive-deps

  // clic su una notifica di Windows
  useEffect(() => api.onApriAttivita?.(id => {
    if (id?.startsWith('ct:') && dataRef.current?.loc.contratti.some(c => c.id === id.slice(3))) {
      setLocSel({ kind: 'contratto', id: id.slice(3) });
      setView('loc-scheda');
    } else if (id === 'loc') setView('loc-adempimenti');
    else if (id === 'istat') setView('loc-istat');
    else if (id?.startsWith('cv:') && dataRef.current?.cv.some(c => c.id === id.slice(3))) {
      setCvSel(id.slice(3));
      setView('cv-scheda');
    } else if (id && dataRef.current?.attivita.some(a => a.id === id)) setAttSel(id);
    else setView('att-oggi');
  }), [setAttSel]);

  // Esc chiude il modale o il pannello; Ctrl+N crea un'attività
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('.overlay:not(.pe-overlay)')) setModal(null);
        else if (!progEditRef.current) chiudiAttivita();
      }
      const tag = ((e.target as HTMLElement)?.tagName || '').toLowerCase();
      const scrive = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target as HTMLElement)?.isContentEditable;
      if (!scrive && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'q' && !document.querySelector('.overlay')) {
        e.preventDefault();
        setRapida({});
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCercaAperta(true);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n' && !document.querySelector('.overlay')) {
        e.preventDefault();
        creaAttivita();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [chiudiAttivita, creaAttivita]);

  // stampa: attende che l'area di stampa sia disegnata
  useEffect(() => {
    if (!stampa) return;
    let r2 = 0;
    const fine = () => setStampa(null);
    window.addEventListener('afterprint', fine, { once: true });
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => window.print());
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
      window.removeEventListener('afterprint', fine);
    };
  }, [stampa]);

  if (loadError) return <div className="splash">Impossibile caricare l'archivio: {loadError}</div>;
  if (!data) return <div className="splash">Caricamento…</div>;

  impostaCfgProgetti(data.progCfg);

  const ctx: Ctx = {
    data,
    today,
    commit,
    mutate,
    toast,
    openModal: setModal,
    openPratica: id => go('dettaglio', id),
    anno,
    setAnno,
    apriAttivita: id => {
      chiudiAttivita();
      setAttSel(id);
      setAttNuova(null);
    },
    nuovaAttivita: creaAttivita,
    aggiuntaRapida: base => setRapida(base || {}),
    attSel,
    apriPersona: chiave => {
      setPersonaSel(chiave);
      go('rubrica');
    },
    cerca: () => setCercaAperta(true),
    mostraAggiornamento: setAggiornamento,
    listaImmobili: listaImm,
    vaiA: v => {
      if (v === 'rubrica') setPersonaSel(null);
      go(v);
    },
    stampaElenco: elenco => setStampa({ tipo: 'elenco', elenco }),
    progetti: {
      apri: id => go('prog-scheda', undefined, id),
      nuovo: () => setProgEdit({ p: progettoVuoto(today), nuovo: true }),
      modifica: id => {
        const p = data.progetti.find(x => x.id === id);
        if (p) setProgEdit({ p, nuovo: false });
      },
      elimina: id => {
        const p = data.progetti.find(x => x.id === id);
        if (!p) return;
        const n = data.attivita.filter(a => a.progettoId === id).length;
        setModal({
          kind: 'conferma',
          f: {
            titolo: 'Elimina progetto', ok: 'Elimina',
            testo: `Il progetto ${p.comune || 'senza nome'} verrà eliminato definitivamente.${n ? `${n === 1 ? ' L\'attività collegata resta' : ` Le ${n} attività collegate restano`} nello scadenziario, senza progetto.` : ''} Il backup giornaliero conserva comunque lo stato all'ultimo avvio.`,
          },
          azione: () => {
            mutate(d => ({ ...d, progetti: d.progetti.filter(x => x.id !== id), attivita: d.attivita.map(a => (a.progettoId === id ? { ...a, progettoId: '' } : a)) }), { toast: 'Progetto eliminato' });
            go('prog-portafoglio');
          },
        });
      },
      stampa: (tipo, id) => {
        if (!tipo) return setModal({ kind: 'stampa', pid: id });
        setStampa({ tipo, id });
      },
    },
    cv: {
      apri: id => { setCvSel(id); go('cv-scheda'); },
      nuova: (extra = {}) => setCvEdit({ c: nuovaCompravendita(data.cvCfg, data.cv, today, { agente: data.config.agenti[0] || '', ...extra }), nuovo: true }),
      modifica: id => {
        const c = data.cv.find(x => x.id === id);
        if (c) setCvEdit({ c, nuovo: false });
      },
      salva: (c, msg) => mutate(d => salvaCvConImmobile(d, c), { toast: msg }),
      aggiorna: (id, fn, opts) => mutate(d => ({ ...d, cv: d.cv.map(x => (x.id === id ? fn(x) : x)) }), opts),
      fase: (id, key) => {
        const c = data.cv.find(x => x.id === id);
        const cfg = data.cvCfg;
        if (!c || c.fase === key) return;
        mutate(d => ({ ...d, cv: d.cv.map(x => (x.id === id ? impostaFase(x, d.cvCfg, key, today) : x)) }), { toast: `${c.rif}: ${labelFase(cfg, key)}` });
        // arrivando alla fase delle provvigioni propone di aggiungerle nella pratica
        const voci = vociProvvigione(c);
        if (!c.provvigioniCreate && voci.length && indiceFase(cfg, key) >= indiceFase(cfg, cfg.faseProvvigioni) && indiceFase(cfg, c.fase) < indiceFase(cfg, cfg.faseProvvigioni)) {
          const pratica = data.pratiche.find(p => p.id === c.praticaId);
          setModal({
            kind: 'conferma',
            f: {
              titolo: 'Aggiungere le provvigioni?', ok: 'Aggiungi',
              testo: `${voci.map(v => `Provvigione ${v.ruolo.toLowerCase()} ${fmtE(v.importo)}`).join(' e ')} ${pratica ? `nella pratica ${pratica.rif}` : 'in una nuova pratica di compravendita'}, con scadenza ${fmtD(c.rogito.data || c.compromesso.rogitoEntro || addDays(today, 30))}. Si potranno poi modificare in Pagamenti.`,
            },
            azione: () => mutate(d => aggiungiProvvigioni(d, id, today), { toast: 'Provvigioni aggiunte in Pagamenti' }),
          });
        }
      },
      elimina: id => {
        const c = data.cv.find(x => x.id === id);
        if (!c) return;
        setModal({
          kind: 'conferma',
          f: { titolo: 'Eliminare la compravendita?', ok: 'Elimina', testo: `${c.rif} — ${etichettaCv(c)} verrà eliminata con documenti, visite e proposte. La pratica in Pagamenti e le attività restano.` },
          azione: () => {
            mutate(d => ({ ...d, cv: d.cv.filter(x => x.id !== id), attivita: d.attivita.map(a => (a.compravenditaId === id ? { ...a, compravenditaId: '' } : a)) }), { toast: 'Compravendita eliminata' });
            go('cv-trattative');
          },
        });
      },
      documento: (id, modelloId) => { setCvSel(id); setCvDoc(modelloId); go('cv-documento'); },
      esempi: () => mutate(d => ({ ...d, cv: d.cv.length ? d.cv : seedCompravendite(today, d.cvCfg) }), { toast: 'Compravendite di esempio caricate' }),
      costi: id => { setCalcolo(s => ({ ...s, tab: 'acquisto', acq: acqDaCv(ctx, s.acq, id) })); go('calcolatrice'); },
      compromesso: id => { setCalcolo(s => ({ ...s, tab: 'compromesso', prel: prelDaCv(ctx, s.prel, id) })); go('calcolatrice'); },
    },
    loc: {
      apri: (kind, id, da) => {
        if (kind === 'immobile')
          {
          const m = data.loc.immobili.find(x => x.id === id);
          const solo = m && !inLocazione(m) ? 'cv-immobili' : 'loc-immobili';
          setListaImm(da || (['immobili', 'loc-immobili', 'cv-immobili'].includes(view) ? view : view === 'loc-scheda' && locSel?.kind === 'immobile' ? listaImm : view.startsWith('cv-') && m && perVendita(m) ? 'cv-immobili' : solo));
        }
        setLocSel({ kind, id });
        go('loc-scheda');
      },
      nuovo: (kind, extra = {}) => {
        const f = apriForm(data, kind, undefined, extra, today);
        if (f) setFormLoc([f]);
      },
      modifica: (kind, id, contrattoId) => {
        const f = apriForm(data, kind, id, { contrattoId }, today);
        if (f) setFormLoc([f]);
      },
      elimina: (kind, id) => {
        const L = data.loc;
        let testo = '';
        let titolo = '';
        let vista: View = 'loc-contratti';
        let fn: (d: AppData) => AppData;
        // toglie i contratti indicati e scollega le attività
        const senzaContratti = (d: AppData, ids: Set<string>): AppData => ({
          ...d,
          loc: { ...d.loc, contratti: d.loc.contratti.filter(c => !ids.has(c.id)) },
          attivita: d.attivita.map(a => (a.contrattoId && ids.has(a.contrattoId) ? { ...a, contrattoId: '' } : a)),
        });
        const conta = (n: number, uno: string, piu: string) => (n === 1 ? `1 ${uno}` : `${n} ${piu}`);
        if (kind === 'contratto') {
          const c = L.contratti.find(x => x.id === id);
          if (!c) return;
          titolo = 'Elimina contratto';
          testo = `Il contratto ${c.rif} e i suoi ${c.adempimenti.length} adempimenti verranno eliminati definitivamente.`;
          fn = d => senzaContratti(d, new Set([id]));
        } else if (kind === 'immobile') {
          const m = L.immobili.find(x => x.id === id);
          if (!m) return;
          const contratti = new Set(L.contratti.filter(c => c.immobileId === id).map(c => c.id));
          titolo = 'Elimina immobile';
          vista = 'loc-immobili';
          testo = `L'immobile ${[m.indirizzo, m.civico].filter(Boolean).join(' ')}${m.comune ? `, ${m.comune}` : ''}${contratti.size ? ` e ${conta(contratti.size, 'contratto collegato', 'contratti collegati')}` : ''} verranno eliminati definitivamente.${data.cv.some(c => c.immobileId === id) ? ` Le compravendite di questo immobile restano, con i dati che hanno ora, ma non saranno più collegate all'archivio.` : ''}`;
          fn = d => {
            const x = senzaContratti(d, contratti);
            return { ...x, loc: { ...x.loc, immobili: x.loc.immobili.filter(m2 => m2.id !== id) } };
          };
        } else {
          const prop = kind === 'proprietario';
          const s = (prop ? L.proprietari : L.inquilini).find(x => x.id === id);
          if (!s) return;
          // immobili e contratti intestati solo a questa anagrafica vengono eliminati; negli altri si toglie il nome
          const immobili = prop ? new Set(L.immobili.filter(m => m.proprietari.length === 1 && m.proprietari[0].id === id).map(m => m.id)) : new Set<string>();
          const contratti = new Set(L.contratti.filter(c => (prop ? immobili.has(c.immobileId) : c.inquilini.length === 1 && c.inquilini[0] === id)).map(c => c.id));
          const condivisi = prop ? L.immobili.filter(m => m.proprietari.length > 1 && m.proprietari.some(q2 => q2.id === id)).length : L.contratti.filter(c => c.inquilini.length > 1 && c.inquilini.includes(id)).length;
          titolo = prop ? 'Elimina proprietario' : 'Elimina inquilino';
          vista = 'loc-anagrafiche';
          testo = `${s.nome || 'L\'anagrafica'}${immobili.size ? `, ${conta(immobili.size, 'immobile', 'immobili')}` : ''}${contratti.size ? ` e ${conta(contratti.size, 'contratto collegato', 'contratti collegati')}` : ''} verranno eliminati definitivamente.${condivisi ? ` Da ${conta(condivisi, prop ? 'immobile in comproprietà' : 'contratto cointestato', prop ? 'immobili in comproprietà' : 'contratti cointestati')} verrà solo tolto${prop ? ': controllare poi le quote degli altri proprietari' : ''}.` : ''}`;
          fn = d => {
            const x = senzaContratti(d, contratti);
            if (prop) {
              return {
                ...x, loc: {
                  ...x.loc,
                  proprietari: x.loc.proprietari.filter(y => y.id !== id),
                  immobili: x.loc.immobili.filter(m => !immobili.has(m.id)).map(m => ({ ...m, proprietari: m.proprietari.filter(q2 => q2.id !== id) })),
                },
              };
            }
            return { ...x, loc: { ...x.loc, inquilini: x.loc.inquilini.filter(y => y.id !== id), contratti: x.loc.contratti.map(c => ({ ...c, inquilini: c.inquilini.filter(t => t !== id) })) } };
          };
        }
        setModal({
          kind: 'conferma', f: { titolo, ok: 'Elimina', testo: testo + ' Il backup giornaliero conserva comunque lo stato all\'ultimo avvio.' },
          azione: () => { mutate(fn, { toast: titolo.replace('Elimina', '').trim().replace(/^./, c => c.toUpperCase()) + ' eliminato' }); go(vista); },
        });
      },
      stampa: (kind, id, modo) => {
        if (!modo) return setModal({ kind: 'stampa', pid: id, f: { loc: kind } });
        setStampa({ tipo: ('loc-' + kind) as TipoStampa, id, modo });
      },
      cicla: (cid, aid) => mutate(d => ({ ...d, loc: { ...d.loc, contratti: d.loc.contratti.map(c => (c.id === cid ? cambiaStato(c, aid, d.locCfg, today) : c)) } })),
      cessa: cid => mutate(d => ({
        ...d, loc: {
          ...d.loc, contratti: d.loc.contratti.map(c => (c.id !== cid ? c : {
            ...c, stato: c.stato === 'attivo' ? 'cessato' : 'attivo',
            storico: [...c.storico, { data: today, testo: c.stato === 'attivo' ? 'Contratto segnato come cessato' : 'Contratto riattivato' }],
          })),
        },
      }), { toast: data.loc.contratti.find(c => c.id === cid)?.stato === 'attivo' ? 'Contratto segnato come cessato' : 'Contratto riattivato' }),
      ics: async refs => {
        if (!refs.length) return;
        const nome = refs.length === 1 ? `promemoria-${refs[0].c.rif.replace(/\D/g, '')}-${refs[0].a.tipo}.ics` : `promemoria-adempimenti-${today}.ics`;
        if (await api.salvaIcs(nome, icsAdempimenti(refs, data.locCfg))) toast(refs.length === 1 ? 'Promemoria per il calendario salvato' : `${refs.length} promemoria salvati: aprire il file per importarli nel calendario`);
      },
      calcola: (immobileId, contrattoId) => {
        setCalcolo(s => ({ ...s, tab: 'annue', annue: immobileId ? precompila(ctx, { ...calcoloVuoto(), modo: 'archivio' }, immobileId, contrattoId) : s.annue }));
        go('calcolatrice');
      },
      ravvedimento: (cid, aid) => { setCalcolo(s => ({ ...s, tab: 'ravvedimento', rav: ravDaAdempimento(ctx, s.rav, cid, aid) })); go('calcolatrice'); },
      stampaCalcolo: c => setStampa({ tipo: 'loc-calcolo', calcolo: c }),
      documento: id => { setLocSel({ kind: 'contratto', id }); go('loc-documento'); },
      importa: () => { setImportaN(n => n + 1); go('loc-importa'); },
      importaCartella: () => { setImportaN(n => n + 1); go('loc-importa-cartella'); },
      stampaDocumento: doc => setStampa({ tipo: 'documento', doc }),
      esempi: () => mutate(d => (d.loc.contratti.length || d.loc.immobili.length ? d : { ...d, loc: seedLocazioni(today) }), { toast: 'Dati di esempio delle locazioni caricati' }),
    },
  };

  // voci da incassare entro il periodo di avviso (badge di Pagamenti)
  const avviso = data.preferenze.giorniAvviso;
  let badge = 0;
  praticheAnno(data.pratiche, anno).forEach(p => p.parti.forEach(pt => pt.rate.forEach(r => {
    const st = statoVoce(r, today, data.preferenze.usaFatture);
    if ((st === 'dafatturare' || st === 'ritardo') && days(today, r.scadenza) <= avviso) badge++;
  })));
  const aperte = data.attivita.filter(a => a.status !== 'done');
  const scadute = aperte.filter(a => dd(a, today) <= 0).length;
  const pratica = data.pratiche.find(p => p.id === sel);
  const progetto = data.progetti.find(p => p.id === progSel);
  const L = data.loc;
  const schedaLocDati: Contratto | Soggetto | (typeof L.immobili)[number] | undefined = locSel
    ? locSel.kind === 'contratto' ? L.contratti.find(c => c.id === locSel.id)
      : locSel.kind === 'immobile' ? L.immobili.find(m => m.id === locSel.id)
        : (locSel.kind === 'proprietario' ? L.proprietari : L.inquilini).find(s => s.id === locSel.id)
    : undefined;
  // viste che puntano a un elemento eliminato tornano all'elenco
  const effView: View = view === 'dettaglio' && !pratica ? 'pratiche'
    : view === 'prog-scheda' && !progetto ? 'prog-portafoglio'
      : view === 'loc-documento' && (locSel?.kind !== 'contratto' || !schedaLocDati) ? 'loc-contratti'
        : view === 'loc-scheda' && !schedaLocDati ? (locSel?.kind === 'immobile' ? 'loc-immobili' : locSel?.kind === 'contratto' ? 'loc-contratti' : 'loc-anagrafiche')
          : view;
  const adScaduti = tuttiAdempimenti(L).filter(r => r.c.stato === 'attivo' && r.a.stato !== 'completato' && r.a.scadenza < today).length;
  const nIstat = proposteIstat(L, data.locCfg, today).length;
  const nMorosi = morosita(L, today).length;
  const cvAttive = data.cv.filter(c => c.stato === 'attiva').length;
  const cvScadute = scadenzeCv(data.cv, data.cvCfg, today).filter(s => s.data < today).length;
  const cvCorrente = data.cv.find(c => c.id === cvSel);
  const schedaLoc = effView === 'loc-scheda' ? locSel?.kind : undefined;
  const attivitaAperta = data.attivita.find(a => a.id === attSel);

  const navBtn = (v: View, icon: React.ReactNode, label: string, active: boolean, extra?: React.ReactNode, sub = false) => (
    <button className={`nav-item${sub ? ' nav-sub2' : ''}${active ? ' active' : ''}`} onClick={() => go(v)}>
      {icon}<span className="lbl">{label}</span>{extra}
    </button>
  );
  const gruppo = (id: string, icon: React.ReactNode, label: string, vista: View, viste: View[], extra: React.ReactNode, onAdd: () => void, addLabel: string, subs: React.ReactNode) => {
    const open = aperti.includes(id);
    const active = viste.includes(effView);
    return (
      <div className={`grp${open ? ' open' : ''}`}>
        <div className={`grp-row${active && !open ? ' active' : ''}`}>
          <button className="nav-item" onClick={() => { go(vista); if (!open) toggleGruppo(id); }}>{icon}<span className="lbl">{label}</span>{!open && extra}</button>
          <button className="grp-btn" onClick={onAdd} title={addLabel} aria-label={addLabel}><Plus size={15} strokeWidth={1.75} /></button>
          <button className="grp-btn" onClick={() => toggleGruppo(id)} title={open ? 'Chiudi elenco' : 'Apri elenco'} aria-label={`${open ? 'Chiudi' : 'Apri'} elenco ${label}`} aria-expanded={open}>
            {open ? <ChevronDown size={16} strokeWidth={1.5} /> : <ChevronRight size={16} strokeWidth={1.5} />}
          </button>
        </div>
        {open && <div className="grp-subs">{subs}</div>}
      </div>
    );
  };
  const nuovaPratica = () => setModal({
    kind: 'nuova',
    f: { tipo: 'Compravendita', agente: data.config.agenti[0] || '', immobile: '', nomeA: '', provA: '', nomeB: '', provB: '', scadenza: today },
  });
  const ic = { size: 18, strokeWidth: 1.5 };

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="wordmark-box">
          <div className="wordmark-main">conti</div>
          <div className="wordmark-sub">IMMOBILIARE</div>
        </div>
        <MenuNuovo voci={[
          { icon: <SquareCheckBig size={16} strokeWidth={1.5} />, label: 'Nuova attività', tasto: 'Ctrl+N', azione: () => creaAttivita() },
          { icon: <Zap size={16} strokeWidth={1.5} />, label: 'Aggiunta rapida', tasto: 'Q', azione: () => setRapida({}) },
          { icon: <Handshake size={16} strokeWidth={1.5} />, label: 'Nuova compravendita', azione: () => ctx.cv.nuova() },
          { icon: <FileText size={16} strokeWidth={1.5} />, label: 'Nuovo contratto di locazione', azione: () => ctx.loc.nuovo('contratto') },
          { icon: <FileUp size={16} strokeWidth={1.5} />, label: 'Importa contratto da PDF o Word', azione: () => ctx.loc.importa() },
          { icon: <FolderOpen size={16} strokeWidth={1.5} />, label: 'Importa contratti da una cartella', azione: () => ctx.loc.importaCartella() },
          { icon: <Folder size={16} strokeWidth={1.5} />, label: 'Nuova pratica', azione: nuovaPratica },
          { icon: <Briefcase size={16} strokeWidth={1.5} />, label: 'Nuovo progetto', azione: () => ctx.progetti.nuovo() },
        ]} />
        <button className="nav-cerca" onClick={() => setCercaAperta(true)} title="Cerca in tutto l'archivio">
          <Search size={15} strokeWidth={1.5} /><span>Cerca…</span><kbd>Ctrl K</kbd>
        </button>
        <div className="nav">
          {navBtn('home', <LayoutGrid {...ic} />, 'Dashboard', effView === 'home')}
          {navBtn('calendario', <CalendarDays {...ic} />, 'Calendario', effView === 'calendario')}
          {navBtn('rubrica', <BookUser {...ic} />, 'Rubrica', effView === 'rubrica')}
          {navBtn('immobili', <Building2 {...ic} />, 'Immobili', effView === 'immobili' || (schedaLoc === 'immobile' && listaImm === 'immobili'))}
          {navBtn('calcolatrice', <Calculator {...ic} />, 'Calcolatrice', effView === 'calcolatrice')}
          {isDesktop && navBtn('assistente', <Sparkles {...ic} />, 'Assistente AI', effView === 'assistente', chat.inCorso && effView !== 'assistente' ? <span className="nav-count">…</span> : null)}
        </div>
        <div className="nav" style={{ marginTop: 12 }}>
          {gruppo('att', <SquareCheckBig {...ic} />, 'Attività', 'att-oggi', ['att-oggi', 'att-prossimi', 'att-riepilogo', 'att-lista', 'att-kanban'],
            scadute > 0 ? <span className="nav-badge">{scadute}</span> : null, () => setRapida({}), 'Aggiunta rapida (Q)', <>
              {navBtn('att-oggi', null, 'Oggi', effView === 'att-oggi', scadute > 0 ? <span className="nav-badge">{scadute}</span> : null, true)}
              {navBtn('att-prossimi', null, 'Prossimi giorni', effView === 'att-prossimi', null, true)}
              {navBtn('att-riepilogo', null, 'Riepilogo', effView === 'att-riepilogo', null, true)}
              {navBtn('att-lista', null, 'Liste', effView === 'att-lista', aperte.length ? <span className="nav-count">{aperte.length}</span> : null, true)}
              {navBtn('att-kanban', null, 'Board', effView === 'att-kanban', null, true)}
            </>)}
          {gruppo('cv', <Handshake {...ic} />, 'Compravendite', 'cv-trattative', ['cv-trattative', 'cv-scheda', 'cv-documento', 'cv-immobili', 'cv-scadenze'],
            cvAttive ? <span className="nav-count">{cvAttive}</span> : null, () => ctx.cv.nuova(), 'Nuova compravendita', <>
              {navBtn('cv-trattative', null, 'Trattative', effView === 'cv-trattative' || effView === 'cv-scheda' || effView === 'cv-documento', cvAttive ? <span className="nav-count">{cvAttive}</span> : null, true)}
              {navBtn('cv-immobili', null, 'Immobili in vendita', effView === 'cv-immobili' || (schedaLoc === 'immobile' && listaImm === 'cv-immobili'), null, true)}
              {navBtn('cv-scadenze', null, 'Scadenze', effView === 'cv-scadenze', cvScadute ? <span className="nav-badge">{cvScadute}</span> : null, true)}
            </>)}
          {gruppo('loc', <KeyRound {...ic} />, 'Locazioni', 'loc-adempimenti', ['loc-adempimenti', 'loc-contratti', 'loc-immobili', 'loc-anagrafiche', 'loc-scheda', 'loc-documento', 'loc-importa', 'loc-importa-cartella', 'loc-istat', 'loc-incassi', 'loc-report'],
            adScaduti > 0 ? <span className="nav-badge">{adScaduti}</span> : null, () => ctx.loc.nuovo('contratto'), 'Nuovo contratto', <>
              {navBtn('loc-adempimenti', null, 'Adempimenti', effView === 'loc-adempimenti', adScaduti > 0 ? <span className="nav-badge">{adScaduti}</span> : null, true)}
              {navBtn('loc-contratti', null, 'Contratti', effView === 'loc-contratti' || effView === 'loc-documento' || effView === 'loc-importa' || effView === 'loc-importa-cartella' || schedaLoc === 'contratto', L.contratti.length ? <span className="nav-count">{L.contratti.filter(c => c.stato === 'attivo').length}</span> : null, true)}
              {navBtn('loc-immobili', null, 'Immobili', effView === 'loc-immobili' || (schedaLoc === 'immobile' && listaImm === 'loc-immobili'), null, true)}
              {navBtn('loc-anagrafiche', null, 'Anagrafiche', effView === 'loc-anagrafiche' || schedaLoc === 'proprietario' || schedaLoc === 'inquilino', null, true)}
              {navBtn('loc-incassi', null, 'Incassi canoni', effView === 'loc-incassi', nMorosi ? <span className="nav-badge">{nMorosi}</span> : null, true)}
              {navBtn('loc-istat', null, 'Adeguamento ISTAT', effView === 'loc-istat', nIstat ? <span className="nav-count">{nIstat}</span> : null, true)}
              {navBtn('loc-report', null, 'Report locazioni', effView === 'loc-report', null, true)}
            </>)}
          {gruppo('pag', <Folder {...ic} />, 'Pagamenti', 'dashboard', ['dashboard', 'pratiche', 'dettaglio', 'report'],
            badge > 0 ? <span className="nav-badge">{badge}</span> : null, nuovaPratica, 'Nuova pratica', <>
              {navBtn('dashboard', null, 'Panoramica', effView === 'dashboard', badge > 0 ? <span className="nav-badge">{badge}</span> : null, true)}
              {navBtn('pratiche', null, 'Pratiche', effView === 'pratiche' || effView === 'dettaglio', null, true)}
              {navBtn('report', null, 'Report', effView === 'report', null, true)}
            </>)}
          {gruppo('prog', <Briefcase {...ic} />, 'Progetti', 'prog-portafoglio', ['prog-portafoglio', 'prog-scheda'],
            data.progetti.length ? <span className="nav-count">{data.progetti.length}</span> : null, () => ctx.progetti.nuovo(), 'Nuovo progetto', <>
              {navBtn('prog-portafoglio', null, 'Portafoglio', effView === 'prog-portafoglio', data.progetti.length ? <span className="nav-count">{data.progetti.length}</span> : null, true)}
              {data.progetti.map(p => (
                <button key={p.id} className={'nav-item nav-sub2' + (effView === 'prog-scheda' && progetto?.id === p.id ? ' active' : '')} onClick={() => go('prog-scheda', undefined, p.id)}>
                  <i className="nav-dot" style={{ background: statoMeta(p.status).dot }} />
                  <span className="lbl">{p.comune || 'Senza nome'}</span>
                </button>
              ))}
            </>)}
        </div>
        <div className="sidebar-foot">
          {navBtn('impostazioni', <Settings {...ic} />, 'Impostazioni', effView === 'impostazioni')}
        </div>
      </nav>

      <main className="main" ref={mainRef}>
        <div className="content">
          {effView === 'home' && <Home ctx={ctx} />}
          {effView === 'dashboard' && <Dashboard ctx={ctx} />}
          {effView === 'pratiche' && <Pratiche ctx={ctx} q={q} setQ={setQ} fTipo={fTipo} setFTipo={setFTipo} fStato={fStato} setFStato={setFStato} />}
          {effView === 'dettaglio' && pratica && <Dettaglio ctx={ctx} p={pratica} back={() => go('pratiche')} />}
          {effView === 'report' && <Report ctx={ctx} anno={anno} setAnno={setAnno} />}
          {effView === 'assistente' && <AssistenteView ctx={ctx} chat={chat} />}
          {effView === 'impostazioni' && <Impostazioni ctx={ctx} dbPath={dbPath} replaceData={replaceData} />}
          {(effView === 'att-oggi' || effView === 'att-prossimi' || effView === 'att-riepilogo' || effView === 'att-lista' || effView === 'att-kanban') && <Scadenziario ctx={ctx} vista={effView} cat={cat} setCat={setCat} q={attQ} setQ={setAttQ} />}
          {effView === 'prog-portafoglio' && <Portafoglio ctx={ctx} />}
          {effView === 'calendario' && <Calendario ctx={ctx} />}
          {effView === 'loc-adempimenti' && <LocAdempimenti ctx={ctx} />}
          {effView === 'cv-trattative' && <CvTrattative ctx={ctx} />}
          {effView === 'cv-scheda' && cvCorrente && <CvScheda key={cvCorrente.id} ctx={ctx} c={cvCorrente} />}
          {effView === 'cv-documento' && cvCorrente && <CvDocumento key={cvCorrente.id + (cvDoc || '')} ctx={ctx} c={cvCorrente} modelloId={cvDoc} />}
          {effView === 'loc-contratti' && <LocContratti ctx={ctx} />}
          {effView === 'loc-immobili' && <LocImmobili ctx={ctx} />}
          {effView === 'immobili' && <LocImmobili ctx={ctx} ambito="tutti" />}
          {effView === 'cv-immobili' && <CvImmobili ctx={ctx} />}
          {effView === 'cv-scadenze' && <CvScadenze ctx={ctx} />}
          {effView === 'loc-anagrafiche' && <LocAnagrafiche ctx={ctx} />}
          {effView === 'rubrica' && <Rubrica ctx={ctx} sel={personaSel} setSel={setPersonaSel} />}
          {effView === 'loc-importa' && <LocImporta key={importaN} ctx={ctx} />}
          {effView === 'loc-importa-cartella' && <LocImportaCartella key={importaN} ctx={ctx} />}
          {effView === 'loc-istat' && <LocIstat ctx={ctx} />}
          {effView === 'loc-incassi' && <LocIncassi ctx={ctx} />}
          {effView === 'loc-report' && <LocReport ctx={ctx} />}
          {effView === 'calcolatrice' && <Calcolatrice ctx={ctx} stato={calcolo} setStato={setCalcolo} />}
          {effView === 'loc-documento' && locSel && <LocDocumento key={locSel.id} ctx={ctx} c={schedaLocDati as Contratto} />}
          {schedaLoc === 'contratto' && locSel && <SchedaContratto key={locSel.id} ctx={ctx} c={schedaLocDati as Contratto} />}
          {schedaLoc === 'immobile' && locSel && <SchedaImmobile key={locSel.id} ctx={ctx} id={locSel.id} />}
          {(schedaLoc === 'proprietario' || schedaLoc === 'inquilino') && locSel && <SchedaSoggetto key={locSel.id} ctx={ctx} kind={schedaLoc} s={schedaLocDati as Soggetto} />}
          {effView === 'prog-scheda' && progetto && <ProgettoScheda ctx={ctx} p={progetto} />}
        </div>
      </main>

      {attivitaAperta && <AttivitaPanel ctx={ctx} a={attivitaAperta} nuova={attNuova === attivitaAperta.id} chiudi={chiudiAttivita} />}
      {cvEdit && <CvEditor ctx={ctx} iniziale={cvEdit.c} nuovo={cvEdit.nuovo} chiudi={() => setCvEdit(null)} />}
      {progEdit && <ProgettoEditor ctx={ctx} iniziale={progEdit.p} nuovo={progEdit.nuovo} chiudi={() => setProgEdit(null)} />}
      {avvisoAvvio && !todo && <AvvisoAvvio ctx={ctx} chiudi={() => setAvvisoAvvio(false)} />}
      {todo && <ImportaTodoAvvio ctx={ctx} json={todo} chiudi={() => setTodo(null)} />}
      {rapida && <AggiuntaRapida ctx={ctx} base={rapida} chiudi={() => setRapida(null)} />}
      {stampa && <AreaStampa tipo={stampa.tipo} progetti={data.progetti} p={data.progetti.find(x => x.id === stampa.id)} today={today} data={data} id={stampa.id} modo={stampa.modo} calcolo={stampa.calcolo} doc={stampa.doc} elenco={stampa.elenco} />}
      {formLoc.length > 0 && (
        <Protezione dove="modulo" onChiudi={() => setFormLoc([])}>
          <LocForms ctx={ctx} pila={formLoc} setPila={setFormLoc} />
        </Protezione>
      )}
      {aggiornamento && <AvvisoAggiornamento a={aggiornamento} data={data} chiudi={() => setAggiornamento(null)} />}
      {cercaAperta && <CercaGlobale ctx={ctx} chiudi={() => setCercaAperta(false)} />}
      {modal && <ModalHost ctx={ctx} modal={modal} setModal={setModal} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}
