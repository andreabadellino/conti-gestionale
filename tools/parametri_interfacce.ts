// Interfacce originali di src/calcoli/parametri.ts (versione 2.11.0), da reinserire nel file.

export interface RegimeSanzioni {
  /** Violazioni commesse da questa data. */
  dal: string;
  entro30Pct: number; entro30Min: number;
  oltrePct: number; oltreMin: number;
}
export interface FasciaRavvedimento {
  /** Giorni di ritardo massimi della fascia (null = oltre). */
  fino: number | null;
  /** Riduzione della sanzione: 1/divisore. */
  divisore: number;
}

export interface ParametriFiscali {
  verificatiIl: string;
  /** Tasso legale (art. 1284 c.c.), in vigore da `dal` fino alla voce successiva. */
  tassiLegali: { dal: string; tasso: number }[];
  /** Raccordo tra basi FOI: indice in base `nuova` × coeff = indice in base `vecchia`. */
  raccordiFoi: { vecchia: number; nuova: number; coeff: number }[];
  /** Variazione FOI negativa: se true riduce il canone. */
  istatNegativo: boolean;
  registro: {
    abitativo: number; nonAbitativo: number; strumentaleIva: number; fondoRustico: number;
    /** Canone concordato: base imponibile in % del canone (abitativo). */
    baseConcordato: number;
    /** Minimo per prima annualità, unica soluzione e proroga. */
    minimo: number;
    /** Imposta fissa per risoluzione e cessione senza corrispettivo. */
    impostaFissa: number;
    bolloFoglio: number; facciateFoglio: number;
  };
  compravendita: {
    registroPrimaCasa: number; registroAltro: number; minimoRegistro: number;
    /** Ipotecaria e catastale fisse (ciascuna) con registro proporzionale. */
    ipoCatFisse: number;
    /** Registro, ipotecaria e catastale fisse (ciascuna) con vendita soggetta a IVA. */
    impostaFissaIva: number;
    ipotecariaStrumentali: number; catastaleStrumentali: number;
    rivalutazioneRendita: number;
    moltPrimaCasa: number; moltAC: number; moltB: number; moltA10D: number; moltC1E: number;
    ivaPrimaCasa: number; ivaAbitazioni: number; ivaLusso: number;
    /** Imposta sostitutiva sul mutuo (% dell'importo). */
    sostitutivaPrimaCasa: number; sostitutivaAltro: number;
  };
  sanzioni: {
    /** Tardiva registrazione (art. 69 DPR 131/1986). */
    regimi: RegimeSanzioni[];
    /** Cedolare secca: sanzioni fisse per tardiva registrazione. */
    cedolareEntro30: number; cedolareOltre: number;
    /** Omesso o tardivo versamento (art. 13 D.Lgs. 471/1997). */
    omessoPct: number; omessoEntro90Pct: number;
    /** Entro questi giorni la sanzione ridotta è ulteriormente ridotta a 1/n per giorno di ritardo. */
    giorniRiduzioneGiornaliera: number;
    /** Ravvedimento (art. 13 D.Lgs. 472/1997). */
    ravvedimento: FasciaRavvedimento[];
    /** Tardiva registrazione entro 30 giorni: riduzione 1/divisore (da confermare: alcune fonti indicano 1/9). */
    divisoreRegistrazione30: number;
    /** Prima data di violazione gestita. */
    violazioniDal: string;
  };
  /** Preliminare di compravendita (compromesso): Tariffa parte I art. 10 e 6, DPR 131/1986, come modificata dal D.Lgs. 139/2024. */
  preliminare: {
    impostaFissa: number;
    /** % sulla caparra confirmatoria e sugli acconti di prezzo non soggetti a IVA. */
    caparraPct: number; accontiPct: number;
    /** Bollo forfettario per atto pubblico o scrittura privata autenticata. */
    bolloAttoPubblico: number;
  };
  /** Codici tributo F24 Elide (locazioni) e F24 per gli atti privati (Ris. 9/E/2020). */
  codici: {
    primaRegistrazione: string; annualita: string; cessione: string; risoluzione: string; proroga: string; bollo: string;
    sanzionePrima: string; interessiPrima: string; sanzioneSuccessivi: string; interessiSuccessivi: string;
    attiRegistro: string; attiSanzione: string; attiBollo: string; attiSanzioneBollo: string; attiInteressi: string;
  };
}
