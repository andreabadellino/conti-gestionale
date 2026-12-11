"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROPOSTE = exports.STRUMENTI = void 0;
exports.inputValido = inputValido;
exports.promptSistema = promptSistema;
exports.leggi = leggi;
exports.verificaProposta = verificaProposta;
exports.descriviProposta = descriviProposta;
exports.applicaProposta = applicaProposta;
// Assistente AI: strumenti di lettura dell'archivio e proposte di modifica (confermate dall'utente).
// Usato sia dal processo principale (esecuzione degli strumenti) sia dall'interfaccia (applicazione delle proposte).
const logic_1 = require("./logic");
const locazioni_1 = require("./locazioni");
const calcoli_1 = require("./calcoli");
const progetti_1 = require("./progetti");
const compravendite_1 = require("./compravendite");
const scad_1 = require("./scad");
const ogg = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const s = (description) => ({ type: 'string', description });
exports.STRUMENTI = [
    {
        name: 'leggi_locazioni',
        description: 'Legge i contratti di locazione con immobile, proprietari (con quote), inquilini, canone, date, codice di registrazione e adempimenti ancora aperti (con il loro id).',
        input_schema: ogg({ solo_attivi: { type: 'boolean', description: 'true per escludere i contratti cessati' } }),
    },
    {
        name: 'leggi_pagamenti',
        description: 'Legge le pratiche della sezione Pagamenti (compravendite, locazioni, perizie, consulenze) con parti e voci di pagamento (id, importo, scadenza, stato, data di pagamento).',
        input_schema: ogg({ solo_da_incassare: { type: 'boolean', description: 'true per leggere solo le voci non ancora pagate' } }),
    },
    {
        name: 'leggi_scadenziario',
        description: 'Legge le attività dello scadenziario (promemoria e cose da fare) con data, categoria, priorità, stato e collegamenti.',
        input_schema: ogg({ includi_completate: { type: 'boolean', description: 'true per includere anche le attività completate' } }),
    },
    {
        name: 'leggi_compravendite',
        description: 'Legge le compravendite (trattative di vendita) con immobile, venditori, acquirenti, fase, prezzi, provvigioni, scadenze (incarico, proposte, compromesso, rogito, mutuo), documenti presenti e mancanti, visite e proposte d\'acquisto.',
        input_schema: ogg({ solo_in_corso: { type: 'boolean', description: 'true per escludere le trattative concluse, perse o ritirate' } }),
    },
    {
        name: 'leggi_progetti',
        description: 'Legge i progetti immobiliari (acquisto, ristrutturazione, vendita) con costi, prezzo, plusvalenza, ROI, avanzamento e fornitori da pagare.',
        input_schema: ogg({}),
    },
    {
        name: 'calcola_registro_contratto',
        description: 'Calcola l\'imposta di registro di un contratto di locazione dell\'archivio: imposta alla registrazione, annualità, unica soluzione, scadenze di versamento (F24 Elide), proroga e risoluzione.',
        input_schema: ogg({ contratto_rif: s('Rif. del contratto, es. "Rif. 318"') }),
    },
    {
        name: 'calcola_ravvedimento',
        description: 'Calcola il ravvedimento operoso dell\'imposta di registro: sanzione ridotta, interessi legali e righe F24 Elide. Caso "tardiva_registrazione" (data_riferimento = stipula o decorrenza del contratto) o "versamento_tardivo" di un\'annualità successiva (data_riferimento = scadenza del versamento).',
        input_schema: ogg({
            caso: { type: 'string', enum: ['tardiva_registrazione', 'versamento_tardivo'] },
            imposta: { type: 'number', description: 'Imposta dovuta in euro (0 se in cedolare secca)' },
            data_riferimento: s('AAAA-MM-GG'), data_versamento: s('AAAA-MM-GG'),
            cedolare_secca: { type: 'boolean', description: 'Contratto in cedolare secca (solo per la tardiva registrazione)' },
        }),
    },
    {
        name: 'calcola_compromesso',
        description: 'Calcola le imposte per registrare un compromesso (preliminare di compravendita): registro fisso, 0,5% su caparra e acconti, bollo, scadenza di registrazione e, se registrato in ritardo, il ravvedimento con sanzioni, interessi e righe F24.',
        input_schema: ogg({
            caparra: { type: 'number', description: 'Caparra confirmatoria in euro (0 se nessuna)' },
            acconti: { type: 'number', description: 'Acconti sul prezzo in euro (0 se nessuno)' },
            data_firma: s('Data di firma AAAA-MM-GG'),
            data_registrazione: s('Data di registrazione e versamento AAAA-MM-GG (oggi se non indicata)'),
            vendita_con_iva: { type: 'boolean', description: 'Vendita da impresa soggetta a IVA' },
        }),
    },
    {
        name: 'calcola_imposte_acquisto',
        description: 'Calcola le imposte d\'acquisto di un immobile (registro, ipotecaria, catastale, IVA) e l\'imposta sostitutiva sul mutuo.',
        input_schema: ogg({
            prezzo: { type: 'number', description: 'Prezzo in atto in euro' },
            categoria: s('Categoria catastale, es. "A/2"'),
            rendita: { type: 'number', description: 'Rendita catastale non rivalutata (0 se non nota: si calcola sul prezzo)' },
            prima_casa: { type: 'boolean', description: 'Agevolazione prima casa' },
            venditore: { type: 'string', enum: ['privato', 'impresa_esente', 'impresa_iva'] },
            mutuo: { type: 'number', description: 'Importo del mutuo (0 se nessuno)' },
        }),
    },
    {
        name: 'calcola_mutuo',
        description: 'Calcola la rata di un mutuo con ammortamento alla francese, totale interessi e piano annuale.',
        input_schema: ogg({ importo: { type: 'number', description: 'Capitale in euro' }, tan: { type: 'number', description: 'Tasso nominale annuo in %' }, anni: { type: 'number', description: 'Durata in anni' } }),
    },
    {
        name: 'calcola_interessi_legali',
        description: 'Calcola gli interessi legali su un capitale tra due date (giorno per giorno con i tassi in vigore), ad esempio sul deposito cauzionale.',
        input_schema: ogg({ capitale: { type: 'number', description: 'Capitale in euro' }, dal: s('AAAA-MM-GG'), al: s('AAAA-MM-GG') }),
    },
    {
        name: 'proponi_attivita',
        description: 'Propone una nuova attività nello scadenziario. Non la crea: l\'utente la vede e la conferma.',
        input_schema: ogg({
            titolo: s('Titolo breve dell\'attività'),
            data: s('Scadenza nel formato AAAA-MM-GG'),
            priorita: { type: 'string', enum: ['alta', 'media', 'bassa'] },
            note: s('Note (anche vuote)'),
            collegamento: s('Riferimento collegato: "Rif. 318" per un contratto, "CV 003" per una compravendita, il rif. di una pratica (es. "2026/041"), oppure "" se nessuno'),
        }),
    },
    {
        name: 'proponi_segna_pagata',
        description: 'Propone di segnare come pagata (incassata) una voce di una pratica. L\'utente conferma.',
        input_schema: ogg({
            pratica_rif: s('Rif. della pratica, es. "2026/041"'), voce_id: s('id della voce letto con leggi_pagamenti'),
            data: s('Data del pagamento AAAA-MM-GG'), modalita: s('Modalità di pagamento (es. Bonifico, Contanti) oppure ""'),
        }),
    },
    {
        name: 'proponi_nuova_voce',
        description: 'Propone di aggiungere una voce da pagare a una parte di una pratica. L\'utente conferma.',
        input_schema: ogg({
            pratica_rif: s('Rif. della pratica'), ruolo_parte: s('Ruolo della parte, es. "Acquirente", "Venditore", "Locatore", "Conduttore", "Committente"'),
            voce: s('Categoria della voce, es. "Provvigione", "Imposta di registro"'), descrizione: s('Descrizione (anche vuota)'),
            importo: { type: 'number', description: 'Importo in euro' }, scadenza: s('Scadenza AAAA-MM-GG'),
        }),
    },
    {
        name: 'proponi_completa_adempimento',
        description: 'Propone di segnare come completato un adempimento di un contratto di locazione. L\'utente conferma.',
        input_schema: ogg({ contratto_rif: s('Rif. del contratto, es. "Rif. 318"'), adempimento_id: s('id letto con leggi_locazioni'), data: s('Data di completamento AAAA-MM-GG') }),
    },
    {
        name: 'proponi_nota_contratto',
        description: 'Propone di aggiungere una nota allo storico di un contratto di locazione. L\'utente conferma.',
        input_schema: ogg({ contratto_rif: s('Rif. del contratto'), testo: s('Testo della nota') }),
    },
];
exports.PROPOSTE = ['proponi_attivita', 'proponi_segna_pagata', 'proponi_nuova_voce', 'proponi_completa_adempimento', 'proponi_nota_contratto'];
/** Controllo dell'input di uno strumento contro il suo schema (campi richiesti e tipi). */
function inputValido(nome, input) {
    const st = exports.STRUMENTI.find(x => x.name === nome);
    if (!st)
        return `Strumento sconosciuto: ${nome}`;
    if (!input || typeof input !== 'object' || Array.isArray(input))
        return 'Input non valido';
    const o = input;
    for (const k of st.input_schema.required) {
        const p = st.input_schema.properties[k];
        if (!(k in o))
            return `Manca il campo "${k}"`;
        if (typeof o[k] !== p.type)
            return `Il campo "${k}" deve essere di tipo ${p.type}`;
        if (p.enum && !p.enum.includes(o[k]))
            return `Il campo "${k}" deve essere uno tra ${p.enum.join(', ')}`;
    }
    return null;
}
// ---------- Prompt di sistema ----------
function promptSistema(d, today) {
    return `Sei l'assistente di CONTI Gestionale, il programma interno di un'agenzia immobiliare italiana (CONTI Immobiliare, Bra - CN). Rispondi sempre in italiano, in modo chiaro e conciso.

Il programma ha cinque sezioni: Scadenziario (attività e promemoria), Compravendite (trattative di vendita: fasi, documenti, visite, proposte), Locazioni (contratti, immobili, proprietari, inquilini, adempimenti), Pagamenti (pratiche con le voci da incassare: provvigioni, rimborsi, imposte) e Progetti (operazioni di acquisto, ristrutturazione e vendita).

Oggi è ${(0, logic_1.fmtD)(today)} (${today}). L'archivio contiene ${d.loc.contratti.length} contratti di locazione, ${d.pratiche.length} pratiche, ${d.attivita.length} attività e ${d.progetti.length} progetti.

Come lavori:
- Per rispondere a domande sui dati leggi l'archivio con gli strumenti leggi_*: non inventare nomi, importi o date. Se un dato non c'è, dillo.
- Non puoi modificare direttamente l'archivio. Quando l'utente chiede di inserire o cambiare qualcosa, usa gli strumenti proponi_*: la proposta compare all'utente, che la conferma o la scarta. Dopo aver proposto, riassumi in una riga cosa hai proposto, senza dire che è già stato fatto.
- Per imposte di registro, ravvedimenti, imposte d'acquisto, mutui e interessi legali usa gli strumenti calcola_*: usano i parametri fiscali del programma (Impostazioni → Parametri fiscali). Presenta i risultati come stime da verificare prima di versamenti e comunicazioni.
- Per lettere, email, solleciti e comunicazioni scrivi direttamente il testo completo nella risposta, in italiano formale, usando i dati reali dell'archivio (nomi, indirizzi, importi, date). Lascia tra parentesi quadre i dati che non conosci, ad esempio [IBAN].
- Importi in euro con la virgola decimale (es. € 1.250,00) e date nel formato GG/MM/AAAA.
- Usa elenchi puntati e tabelle Markdown quando aiutano la lettura; niente preamboli.`;
}
// ---------- Strumenti di lettura ----------
const e2 = (n) => (n == null ? null : `€ ${(0, logic_1.numIt)(n, 2)}`);
function leggi(nome, input, d, today) {
    const L = d.loc;
    if (nome === 'leggi_locazioni') {
        return L.contratti.filter(c => !input.solo_attivi || c.stato === 'attivo').map(c => {
            const cx = (0, locazioni_1.contesto)(L, c);
            const pr = d.pratiche.find(p => p.id === c.praticaId);
            return {
                rif: c.rif, stato: (0, locazioni_1.statoContratto)(c, today).label, tipologia: c.tipo,
                immobile: cx.imm ? { indirizzo: (0, locazioni_1.etichettaImmobile)(cx.imm), tipologia: cx.imm.tipologia, piano: cx.imm.piano, catasto: `Fg ${cx.imm.foglio} Part. ${cx.imm.particella} Sub ${cx.imm.sub} Cat. ${cx.imm.categoria}`, rendita: e2(cx.imm.rc) } : null,
                proprietari: (0, locazioni_1.proprietariDi)(L, cx.imm).map(q => ({ nome: q.s.nome, documento: q.s.doc, residenza: q.s.residenza, telefono: q.s.tel, email: q.s.email, quota: (0, locazioni_1.fmtQuota)(q.quota) })),
                inquilini: cx.inqs.map(t => ({ nome: t.nome, documento: t.doc, residenza: t.residenza, telefono: t.tel, email: t.email })),
                canone_mensile: e2(c.canone), deposito: e2(c.deposito), cedolare_secca: c.cedolare,
                adeguamento_istat: (0, locazioni_1.istatPct)(c) ? `${(0, locazioni_1.istatPct)(c)}%` : 'non previsto', ultimo_adeguamento_istat: c.ultimoIstat ? (0, logic_1.fmtD)(c.ultimoIstat) : null,
                inizio: (0, logic_1.fmtD)(c.inizio), scadenza: (0, logic_1.fmtD)(c.scadenza), codice_registrazione: c.codiceReg || null, pratica_collegata: pr ? pr.rif : null, note: c.note || null,
                adempimenti_aperti: c.adempimenti.filter(a => a.stato !== 'completato').map(a => ({ id: a.id, adempimento: (0, locazioni_1.labelAdempimento)(d.locCfg, a), scadenza: (0, logic_1.fmtD)(a.scadenza), stato: a.stato === 'in_corso' ? 'in corso' : 'da fare', note: a.note || null })),
            };
        });
    }
    if (nome === 'leggi_pagamenti') {
        const F = d.preferenze.usaFatture;
        return d.pratiche.map(p => ({
            rif: p.rif, tipo: p.tipo, immobile: p.immobile, agente: p.agente, aperta: (0, logic_1.fmtD)(p.aperta),
            parti: p.parti.map(pt => ({
                ruolo: pt.ruolo, nome: pt.nome,
                voci: pt.rate.filter(r => !input.solo_da_incassare || !r.incasso).map(r => ({
                    id: r.id, voce: r.voce, descrizione: r.descr || null, importo: e2(r.importo), scadenza: (0, logic_1.fmtD)(r.scadenza),
                    stato: r.incasso ? `pagata il ${(0, logic_1.fmtD)(r.incasso)}${r.modalita ? ` (${r.modalita})` : ''}` : r.scadenza < today ? 'scaduta, non pagata' : 'da pagare',
                    ...(F ? { fattura: r.fattura ? `n. ${r.fattura.n} del ${(0, logic_1.fmtD)(r.fattura.data)}` : null } : {}),
                })),
            })).filter(pt => !input.solo_da_incassare || pt.voci.length),
        })).filter(p => !input.solo_da_incassare || p.parti.length);
    }
    if (nome === 'leggi_scadenziario') {
        return d.attivita.filter(a => input.includi_completate || a.status !== 'done').map(a => {
            const pr = d.pratiche.find(p => p.id === a.praticaId);
            const ct = L.contratti.find(c => c.id === a.contrattoId);
            const pg = d.progetti.find(p => p.id === a.progettoId);
            return {
                titolo: a.title, scadenza: (0, logic_1.fmtD)(a.date), categoria: (0, scad_1.categoria)(d.scad, a.cat).label, priorita: scad_1.PRIO[a.prio].label,
                stato: a.status === 'done' ? 'completata' : a.status === 'doing' ? 'in corso' : 'da fare', note: a.notes || null,
                collegata: pr ? `pratica ${pr.rif}` : ct ? `contratto ${ct.rif}` : pg ? `progetto ${pg.comune}` : null,
            };
        });
    }
    if (nome === 'leggi_compravendite') {
        const cfg = d.cvCfg;
        return d.cv.filter(c => !input.solo_in_corso || c.stato === 'attiva').map(c => ({
            rif: c.rif, immobile: (0, compravendite_1.etichettaCv)(c), tipologia: c.immobile.tipologia, fase: (0, compravendite_1.labelFase)(cfg, c.fase), stato: compravendite_1.STATO_CV[c.stato].label, agente: c.agente || null,
            venditori: (0, compravendite_1.partiCv)(c, 'venditore').map(p => ({ nome: p.nome, telefono: p.tel, email: p.email, quota: p.quota })),
            acquirenti: (0, compravendite_1.partiCv)(c, 'acquirente').map(p => ({ nome: p.nome, telefono: p.tel, email: p.email })),
            prezzo_richiesto: e2(c.prezzoRichiesto), prezzo_concordato: e2(c.prezzoTrattato), provvigione_venditore: e2(c.provvigioneVenditore), provvigione_acquirente: e2(c.provvigioneAcquirente),
            pratica: d.pratiche.find(p => p.id === c.praticaId)?.rif || null,
            scadenze: (0, compravendite_1.scadenzeCv)([c], cfg, today).map(s => ({ data: (0, logic_1.fmtD)(s.data), cosa: s.titolo })),
            documenti_mancanti_per_la_fase_successiva: (0, compravendite_1.docMancantiProssima)(c, cfg).map(x => x.nome),
            documenti: c.documenti.map(x => ({ gruppo: x.gruppo, nome: x.nome, stato: compravendite_1.STATO_DOC[x.stato].label, da: x.fornitore || null, richiesto_il: x.richiestoIl ? (0, logic_1.fmtD)(x.richiestoIl) : null })),
            visite: c.visite.map(v => ({ data: (0, logic_1.fmtD)(v.data), cliente: v.cliente, esito: compravendite_1.ESITO_VISITA[v.esito], note: v.note || null })),
            proposte: c.proposte.map(p => ({ data: (0, logic_1.fmtD)(p.data), proponente: p.acquirente, importo: e2(p.importo), deposito: e2(p.deposito), valida_fino: (0, logic_1.fmtD)(p.validaFino), esito: compravendite_1.ESITO_PROPOSTA[p.esito], condizioni: p.condizioni || null })),
            costi_acquirente_stimati: (k => (k.imposte ? { imposte: e2(k.imposte.totale), scomputo_imposta_compromesso: e2(k.scomputo), imposta_sostitutiva_mutuo: e2(k.sostitutiva), provvigione: e2(k.provvigione), notaio: e2(k.notaio), totale: e2(k.totale), regime: k.imposte.regime } : k.errore))((0, compravendite_1.costiAcquirente)(c, d.fisco)),
            note: c.note || null,
        }));
    }
    if (nome.startsWith('calcola_'))
        return calcola(nome, input, d, today);
    if (nome === 'leggi_progetti') {
        return d.progetti.map(p => {
            const m = (0, progetti_1.metriche)(p);
            return {
                comune: p.comune, indirizzo: p.indirizzo, riferimento: p.ref, tipologia: p.tipo, stato: (0, progetti_1.statoMeta)(p.status).label,
                costo_investito: e2(m.costoInvestito), prezzo_vendita: e2(m.prezzo), plusvalenza_netta: e2(m.plusNetta), roi_annuo: `${(m.roiAnn * 100).toFixed(1).replace('.', ',')}%`,
                avanzamento_lavori: `${Math.round(p.avanz * 100)}%`, durata_mesi: p.durataMesi, rogito: p.acquisto.dataRogito,
                fornitori_da_pagare: p.sal.filter(x => (0, progetti_1.daPagareSal)(x) > 0).map(x => ({ fornitore: x.fornitore, importo: e2((0, progetti_1.daPagareSal)(x)) })),
            };
        });
    }
    throw new Error(`Strumento sconosciuto: ${nome}`);
}
// ---------- Calcoli ----------
const giorno = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
function calcola(nome, x, d, today) {
    const P = d.fisco;
    try {
        if (nome === 'calcola_registro_contratto') {
            const c = trovaContratto(d, x.contratto_rif);
            if (!c)
                return { errore: `Contratto ${String(x.contratto_rif)} non trovato` };
            if (!(c.canone > 0) || !c.inizio)
                return { errore: 'Il contratto non ha canone o data di inizio' };
            const imm = d.loc.immobili.find(m => m.id === c.immobileId);
            const rg = (0, locazioni_1.registroContratto)(c, imm);
            const durata = (0, locazioni_1.durataMesi)(c);
            const r = (0, calcoli_1.registroLocazione)({ canoneAnnuo: c.canone * 12, durataMesi: durata, ...rg, cedolare: c.cedolare, dataRegistrazione: c.inizio }, P);
            const sc = (0, calcoli_1.scadenzeRegistro)({ decorrenza: c.inizio, durataMesi: durata, unica: rg.unica, giorni: d.locCfg.giorniRegistrazione }, P);
            return {
                contratto: c.rif, canone_annuo: e2(c.canone * 12), durata_mesi: durata, tipo: calcoli_1.TIPI_LOCAZIONE.find(t => t.key === rg.tipo)?.label, canone_concordato: rg.concordato,
                cedolare_secca: c.cedolare, aliquota: `${(0, logic_1.numIt)(r.aliquota, 2)}%`, imposta_alla_registrazione: e2(r.impostaRegistrazione), pagamento: rg.unica ? 'unica soluzione' : 'annuale',
                annualita: r.annualita.map(a => ({ numero: a.numero, mesi: a.mesi, imposta: e2(a.imposta) })),
                unica_soluzione: r.unicaSoluzione ? { imposta: e2(r.unicaSoluzione.imposta), sconto: e2(r.unicaSoluzione.sconto), tasso_legale: `${(0, logic_1.numIt)(r.unicaSoluzione.tasso, 2)}%` } : null,
                scadenze: sc.scadenze.map(s2 => ({ cosa: s2.tipo === 'registrazione' ? 'registrazione' : `${s2.annualita}ª annualità`, entro: (0, logic_1.fmtD)(s2.scadenza), codice_tributo: s2.codice })),
                proroga_12_mesi: e2((0, calcoli_1.registroProroga)({ canoneAnnuo: c.canone * 12, mesi: 12, tipo: rg.tipo, concordato: rg.concordato, cedolare: c.cedolare }, P).imposta),
                risoluzione: e2((0, calcoli_1.registroRisoluzione)({ cedolare: c.cedolare }, P).imposta), note: r.note,
            };
        }
        if (nome === 'calcola_ravvedimento') {
            const rif = giorno(x.data_riferimento), vers = giorno(x.data_versamento) || today;
            if (!rif)
                return { errore: 'data_riferimento non valida (AAAA-MM-GG)' };
            const r = x.caso === 'tardiva_registrazione'
                ? (0, calcoli_1.ravvedimentoRegistrazione)({ decorrenza: rif, versamento: vers, imposta: Number(x.imposta) || 0, cedolare: !!x.cedolare_secca, giorni: d.locCfg.giorniRegistrazione }, P)
                : (0, calcoli_1.ravvedimentoVersamento)({ imposta: Number(x.imposta), scadenza: rif, versamento: vers }, P);
            if (!r.inRitardo)
                return { in_ritardo: false, nota: 'Versamento nei termini: niente sanzioni.' };
            return {
                giorni_di_ritardo: r.giorni, imposta: e2(r.imposta), sanzione_piena: e2(r.sanzionePiena), riduzione: r.riduzione, sanzione_ridotta: e2(r.sanzione),
                interessi: e2(r.interessi), totale: e2(r.totale), righe_f24: r.righe.map(z => ({ codice: z.codice, descrizione: z.descrizione, importo: e2(z.importo) })),
                avvertenza: x.caso === 'tardiva_registrazione' && r.giorni <= 30 ? `Entro 30 giorni si applica la riduzione 1/${P.sanzioni.divisoreRegistrazione30}: alcune fonti indicano 1/9, da verificare con il commercialista.` : null,
            };
        }
        if (nome === 'calcola_compromesso') {
            const firma = giorno(x.data_firma), vers = giorno(x.data_registrazione) || today;
            if (!firma)
                return { errore: 'data_firma non valida (AAAA-MM-GG)' };
            const imp = (0, calcoli_1.imposteCompromesso)({ caparra: Number(x.caparra) || 0, acconti: Number(x.acconti) || 0, iva: !!x.vendita_con_iva }, P);
            const r = (0, calcoli_1.ravvedimentoCompromesso)({ firma, versamento: vers, registro: imp.registro, bollo: imp.bollo }, P);
            return {
                registro_fisso: e2(imp.fissa), su_caparra: e2(imp.suCaparra), su_acconti: e2(imp.suAcconti), imposta_registro: e2(imp.registro), bollo_4_facciate: e2(imp.bollo),
                totale_imposte: e2(imp.totale), scomputabile_al_rogito: e2(imp.scomputabile), registrare_entro: (0, logic_1.fmtD)(r.scadenza),
                ravvedimento: r.inRitardo ? {
                    giorni_di_ritardo: r.giorni, sanzione_registro: e2(r.sanzioneRegistro), riduzione: r.riduzione, sanzione_bollo: e2(r.sanzioneBollo), interessi: e2(r.interessi), totale: e2(r.totale),
                    righe_f24: r.righe.map(z => ({ codice: z.codice, descrizione: z.descrizione, importo: e2(z.importo) })),
                } : null,
                note: [...imp.note, ...(r.inRitardo ? r.note : [])],
            };
        }
        if (nome === 'calcola_imposte_acquisto') {
            const rendita = Number(x.rendita) || 0, mutuo = Number(x.mutuo) || 0;
            const r = (0, calcoli_1.imposteCompravendita)({ venditore: x.venditore, prezzo: Number(x.prezzo), primaCasa: !!x.prima_casa, prezzoValore: rendita > 0, unita: [{ categoria: String(x.categoria), rendita: rendita || null }] }, P);
            const sost = mutuo > 0 ? (0, calcoli_1.sostitutivaMutuo)(mutuo, !!x.prima_casa, P) : 0;
            return {
                regime: r.regime, base_imponibile: e2(r.base), iva: r.iva ? `${e2(r.iva)} (${(0, logic_1.numIt)(r.aliquotaIva)}%)` : null,
                registro: e2(r.registro), ipotecaria: e2(r.ipotecaria), catastale: e2(r.catastale), imposta_sostitutiva_mutuo: sost ? e2(sost) : null,
                totale: e2(r.totale + sost), note: r.note,
            };
        }
        if (nome === 'calcola_mutuo') {
            const r = (0, calcoli_1.pianoMutuo)({ capitale: Number(x.importo), tan: Number(x.tan), anni: Number(x.anni) });
            return {
                rata_mensile: e2(r.rata), numero_rate: r.rate, totale_interessi: e2(r.interessi), totale_rimborsato: e2(r.totale),
                debito_residuo_fine_anno: Array.from({ length: Math.ceil(r.rate / 12) }, (_, k) => ({ anno: k + 1, residuo: e2(r.piano[Math.min(r.rate, (k + 1) * 12) - 1].residuo) })),
            };
        }
        if (nome === 'calcola_interessi_legali') {
            const dal = giorno(x.dal), al = giorno(x.al);
            if (!dal || !al)
                return { errore: 'Date non valide (AAAA-MM-GG)' };
            const r = (0, calcoli_1.interessiLegali)({ capitale: Number(x.capitale), dal, al }, P);
            return { giorni: r.giorni, interessi: e2(r.interessi), totale: e2(r.totale), periodi: r.periodi.map(p => ({ dal: (0, logic_1.fmtD)(p.dal), al: (0, logic_1.fmtD)(p.al), giorni: p.giorni, tasso: `${(0, logic_1.numIt)(p.tasso, 2)}%`, interessi: e2(p.interessi) })) };
        }
    }
    catch (e) {
        return { errore: e.message };
    }
    throw new Error(`Strumento sconosciuto: ${nome}`);
}
// ---------- Proposte ----------
const dataOk = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const norm = (x) => x.replace(/^rif\.?\s*/i, '').trim().toLowerCase();
// compravendita solo con il prefisso "CV" (es. "CV 003"), per non confonderla con contratti e pratiche
const trovaCv = (d, rif) => (/^\s*cv\b/i.test(String(rif)) ? d.cv.find(c => +c.rif.replace(/\D/g, '') === +String(rif).replace(/\D/g, '')) : undefined);
const trovaContratto = (d, rif) => d.loc.contratti.find(c => norm(c.rif) === norm(String(rif)));
const trovaPratica = (d, rif) => d.pratiche.find(p => norm(p.rif) === norm(String(rif)));
/** Errore (per l'assistente) se la proposta non è applicabile, altrimenti null. */
function verificaProposta(p, d) {
    const x = p.dati;
    switch (p.tipo) {
        case 'proponi_attivita':
            if (!String(x.titolo).trim())
                return 'Titolo mancante';
            if (!dataOk(x.data))
                return 'Data non valida (AAAA-MM-GG)';
            if (String(x.collegamento).trim() && !trovaCv(d, x.collegamento) && !trovaContratto(d, x.collegamento) && !trovaPratica(d, x.collegamento))
                return `Collegamento "${x.collegamento}" non trovato: usa il rif. di un contratto, di una compravendita o di una pratica, oppure ""`;
            return null;
        case 'proponi_segna_pagata': {
            const pr = trovaPratica(d, x.pratica_rif);
            if (!pr)
                return `Pratica ${x.pratica_rif} non trovata`;
            const r = pr.parti.flatMap(pt => pt.rate).find(r => r.id === x.voce_id);
            if (!r)
                return `Voce ${x.voce_id} non trovata nella pratica ${pr.rif}`;
            if (r.incasso)
                return 'La voce risulta già pagata';
            return dataOk(x.data) ? null : 'Data non valida (AAAA-MM-GG)';
        }
        case 'proponi_nuova_voce': {
            const pr = trovaPratica(d, x.pratica_rif);
            if (!pr)
                return `Pratica ${x.pratica_rif} non trovata`;
            if (!pr.parti.some(pt => pt.ruolo.toLowerCase() === String(x.ruolo_parte).toLowerCase()))
                return `Nella pratica ${pr.rif} le parti sono: ${pr.parti.map(pt => pt.ruolo).join(', ')}`;
            if (!(Number(x.importo) > 0))
                return 'Importo non valido';
            return dataOk(x.scadenza) ? null : 'Scadenza non valida (AAAA-MM-GG)';
        }
        case 'proponi_completa_adempimento': {
            const c = trovaContratto(d, x.contratto_rif);
            if (!c)
                return `Contratto ${x.contratto_rif} non trovato`;
            const a = c.adempimenti.find(a => a.id === x.adempimento_id);
            if (!a)
                return `Adempimento ${x.adempimento_id} non trovato nel contratto ${c.rif}`;
            if (a.stato === 'completato')
                return 'L\'adempimento è già completato';
            return dataOk(x.data) ? null : 'Data non valida (AAAA-MM-GG)';
        }
        case 'proponi_nota_contratto':
            if (!trovaContratto(d, x.contratto_rif))
                return `Contratto ${x.contratto_rif} non trovato`;
            return String(x.testo).trim() ? null : 'Testo mancante';
    }
}
/** Titolo e dettagli della proposta, per la scheda di conferma. */
function descriviProposta(p, d) {
    const x = p.dati;
    switch (p.tipo) {
        case 'proponi_attivita': {
            const col = String(x.collegamento).trim();
            return { titolo: 'Nuova attività nello scadenziario', righe: [String(x.titolo), `Scadenza ${(0, logic_1.fmtD)(String(x.data))} · priorità ${scad_1.PRIO[x.priorita]?.label.toLowerCase() || 'media'}`, ...(col ? [`Collegata a ${col}`] : []), ...(String(x.note).trim() ? [String(x.note)] : [])] };
        }
        case 'proponi_segna_pagata': {
            const pr = trovaPratica(d, x.pratica_rif);
            const pt = pr?.parti.find(pt => pt.rate.some(r => r.id === x.voce_id));
            const r = pt?.rate.find(r => r.id === x.voce_id);
            return { titolo: 'Segna come pagata', righe: [`${r?.voce || 'Voce'}${r?.descr ? ` — ${r.descr}` : ''}: ${e2(r?.importo)}`, `Pratica ${pr?.rif} · ${pt?.ruolo} ${pt?.nome}`, `Pagata il ${(0, logic_1.fmtD)(String(x.data))}${String(x.modalita).trim() ? ` · ${x.modalita}` : ''}`] };
        }
        case 'proponi_nuova_voce': {
            const pr = trovaPratica(d, x.pratica_rif);
            return { titolo: 'Nuova voce da pagare', righe: [`${x.voce}${String(x.descrizione).trim() ? ` — ${x.descrizione}` : ''}: ${e2(Number(x.importo))}`, `Pratica ${pr?.rif} · ${x.ruolo_parte}`, `Scadenza ${(0, logic_1.fmtD)(String(x.scadenza))}`] };
        }
        case 'proponi_completa_adempimento': {
            const c = trovaContratto(d, x.contratto_rif);
            const a = c?.adempimenti.find(a => a.id === x.adempimento_id);
            return { titolo: 'Adempimento completato', righe: [a ? (0, locazioni_1.labelAdempimento)(d.locCfg, a) : 'Adempimento', `${c?.rif} · ${(0, locazioni_1.etichettaImmobile)(c && (0, locazioni_1.contesto)(d.loc, c).imm)}`, `Completato il ${(0, logic_1.fmtD)(String(x.data))}`] };
        }
        case 'proponi_nota_contratto': {
            const c = trovaContratto(d, x.contratto_rif);
            return { titolo: 'Nota nello storico del contratto', righe: [`${c?.rif} · ${(0, locazioni_1.etichettaImmobile)(c && (0, locazioni_1.contesto)(d.loc, c).imm)}`, String(x.testo)] };
        }
    }
}
/** Applica una proposta confermata; lancia un errore se nel frattempo i dati sono cambiati. */
function applicaProposta(d, p, today) {
    const err = verificaProposta(p, d);
    if (err)
        throw new Error(err);
    const x = p.dati;
    switch (p.tipo) {
        case 'proponi_attivita': {
            const col = String(x.collegamento).trim();
            const cv = col ? trovaCv(d, col) : undefined;
            const ct = col && !cv ? trovaContratto(d, col) : undefined;
            const pr = col && !cv && !ct ? trovaPratica(d, col) : undefined;
            const a = (0, scad_1.nuovaAttivita)(d.scad, today, {
                title: String(x.titolo).trim(), date: String(x.data), prio: (['alta', 'media', 'bassa'].includes(String(x.priorita)) ? x.priorita : 'media'),
                notes: String(x.note).trim(), contrattoId: ct?.id || '', praticaId: pr?.id || '', compravenditaId: cv?.id || '', cat: pr ? d.scad.pratCat : d.scad.defaultCat,
            });
            return { ...d, attivita: [...d.attivita, a] };
        }
        case 'proponi_segna_pagata':
            return {
                ...d, pratiche: d.pratiche.map(pr => (norm(pr.rif) !== norm(String(x.pratica_rif)) ? pr : {
                    ...pr, parti: pr.parti.map(pt => ({ ...pt, rate: pt.rate.map(r => (r.id === x.voce_id ? { ...r, incasso: String(x.data), modalita: String(x.modalita).trim() || r.modalita || null } : r)) })),
                })),
            };
        case 'proponi_nuova_voce':
            return {
                ...d, pratiche: d.pratiche.map(pr => (norm(pr.rif) !== norm(String(x.pratica_rif)) ? pr : {
                    ...pr, parti: pr.parti.map((pt, i) => (i !== pr.parti.findIndex(q => q.ruolo.toLowerCase() === String(x.ruolo_parte).toLowerCase()) ? pt : {
                        ...pt, rate: [...pt.rate, { id: (0, logic_1.uid)(), voce: String(x.voce).trim(), descr: String(x.descrizione).trim(), importo: Math.round(Number(x.importo) * 100) / 100, scadenza: String(x.scadenza), fattura: null, incasso: null, rimborso: 0, modalita: null, agente: null }],
                    })),
                })),
            };
        case 'proponi_completa_adempimento':
            return {
                ...d, loc: {
                    // come il completamento manuale: storico e, per le annualità, creazione di quella successiva
                    ...d.loc, contratti: d.loc.contratti.map(c => (norm(c.rif) !== norm(String(x.contratto_rif)) ? c : (0, locazioni_1.cambiaStato)(c, String(x.adempimento_id), d.locCfg, String(x.data), 'completato'))),
                },
            };
        case 'proponi_nota_contratto':
            return { ...d, loc: { ...d.loc, contratti: d.loc.contratti.map(c => (norm(c.rif) !== norm(String(x.contratto_rif)) ? c : { ...c, storico: [...c.storico, { data: today, testo: String(x.testo).trim() }] })) } };
    }
}
