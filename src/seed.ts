// Pratiche di esempio (Pagamenti), caricate dalle impostazioni quando l'archivio è vuoto.
import { VOCI_DEFAULT, rimborsoProposto, uid } from './logic';
import type { Parte, Pratica, Voce } from './types';

/** Voce prima del completamento: la voce può mancare (= prima voce del tipo) e il rimborso è calcolato dopo. */
type VoceSeed = Omit<Voce, 'voce' | 'rimborso'> & { voce: string | null };
type ParteSeed = Omit<Parte, 'rate'> & { rate: VoceSeed[] };
type PraticaSeed = Omit<Pratica, 'id' | 'parti'> & { parti: ParteSeed[] };

/** Rata di una parte: con fattura (numero e data) e incasso facoltativi; la modalità si deduce dall'importo. */
const rata = (descr: string, importo: number, scadenza: string, fattura?: string, dataFattura?: string, incasso?: string, voce?: string): VoceSeed => ({
  id: uid(),
  voce: voce || null,
  descr,
  importo,
  scadenza,
  fattura: fattura ? { n: fattura, data: dataFattura ?? '' } : null,
  incasso: incasso || null,
  agente: null,
  modalita: incasso ? (importo < 200 ? 'Contanti' : 'Bonifico') : null,
});

/** Spesa con una voce specifica (rimborsi, APE…). */
const spesa = (voce: string, descr: string, importo: number, scadenza: string, fattura?: string, dataFattura?: string, incasso?: string): VoceSeed =>
  rata(descr, importo, scadenza, fattura, dataFattura, incasso, voce);

const parte = (ruolo: string, nome: string, prov: number, perc: number | null, rate: VoceSeed[]): ParteSeed => ({ ruolo, nome, prov, perc, rate });

/** Assegna l'id alla pratica e completa le voci (voce predefinita del tipo e rimborso proposto). */
const completa = (p: PraticaSeed): Pratica => ({
  ...p,
  id: uid(),
  parti: p.parti.map((pt) => ({
    ...pt,
    rate: pt.rate.map((r) => {
      const voce: string = r.voce || VOCI_DEFAULT[p.tipo][0];
      return { ...r, voce, rimborso: rimborsoProposto(voce, r.importo) };
    }),
  })),
});

/** Pratiche dimostrative (2025–2026). */
export function seed(): Pratica[] {
  const pratiche: PraticaSeed[] = [
    {
      rif: '2026/041',
      tipo: 'Compravendita',
      immobile: 'Trilocale, Via Vittorio Emanuele — Bra',
      agente: 'M. Conti',
      aperta: '2026-09-12',
      parti: [
        parte('Venditore', 'Giovanni Rossi', 4500, 3, [
          rata('Acconto alla proposta', 1500, '2026-09-20', '112', '2026-09-21', '2026-10-02'),
          rata('Saldo al rogito', 3000, '2026-10-18'),
          spesa('APE', 'Attestato di prestazione energetica', 180, '2026-09-20', '112', '2026-09-21', '2026-10-02'),
          spesa('Accesso agli atti', 'Comune di Bra', 120, '2026-10-18'),
        ]),
        parte('Acquirente', 'Laura Ferrero', 4500, 3, [
          rata('Acconto alla proposta', 1500, '2026-09-20', '113', '2026-09-21'),
          rata('Saldo al rogito', 3000, '2026-10-18'),
        ]),
      ],
    },
    {
      rif: '2026/038',
      tipo: 'Compravendita',
      immobile: 'Casa indipendente, fraz. Pollenzo — Bra',
      agente: 'S. Giraudo',
      aperta: '2026-08-03',
      parti: [
        parte('Venditore', 'Franco Bosio', 7200, 3, [
          rata('Provvigione al rogito', 7200, '2026-10-30'),
        ]),
        parte('Acquirente', 'Elisa Marengo', 7200, 3, [
          rata('Acconto alla proposta', 2000, '2026-08-10', '98', '2026-08-11', '2026-08-25'),
          rata('Saldo al rogito', 5200, '2026-10-30'),
        ]),
      ],
    },
    {
      rif: '2026/044',
      tipo: 'Locazione',
      immobile: 'Bilocale arredato, Corso Garibaldi — Bra',
      agente: 'L. Bertello',
      aperta: '2026-10-05',
      parti: [
        parte('Locatore', 'Anna Cravero', 650, null, [
          rata('Provvigione alla firma', 650, '2026-10-15', '118', '2026-10-15', '2026-10-20'),
          spesa('Imposta di registro', 'Quota 50%', 96, '2026-10-15', '118', '2026-10-15', '2026-10-20'),
        ]),
        parte('Conduttore', 'Marco Toselli', 650, null, [
          rata('Provvigione alla firma', 650, '2026-10-15', '119', '2026-10-15'),
          spesa('Imposta di registro', 'Quota 50%', 96, '2026-10-15', '119', '2026-10-15'),
          spesa('Marche da bollo', 'Contratto in duplice copia', 32, '2026-10-15'),
        ]),
      ],
    },
    {
      rif: '2026/045',
      tipo: 'Perizia',
      immobile: 'Stima capannone, zona industriale — Alba',
      agente: 'M. Conti',
      aperta: '2026-10-08',
      parti: [
        parte('Committente', 'Banca Alpi Marittime', 1200, null, [
          rata('Onorario perizia', 1200, '2026-10-25'),
          spesa('Visure e planimetrie', 'Visure ipotecarie', 85, '2026-10-25'),
        ]),
      ],
    },
    {
      rif: '2026/033',
      tipo: 'Compravendita',
      immobile: 'Villetta a schiera, Via Montenero — Bra',
      agente: 'L. Bertello',
      aperta: '2026-06-20',
      parti: [
        parte('Venditore', 'Pietro Gallo', 6000, 2.5, [
          rata('Saldo al rogito', 6000, '2026-07-28', '85', '2026-07-28', '2026-08-05'),
        ]),
        parte('Acquirente', 'Chiara Rinaldi', 6000, 2.5, [
          rata('Saldo al rogito', 6000, '2026-07-28', '86', '2026-07-28', '2026-09-10'),
        ]),
      ],
    },
    {
      rif: '2026/040',
      tipo: 'Consulenza',
      immobile: 'Consulenza per successione immobiliare — Bra',
      agente: 'M. Conti',
      aperta: '2026-09-01',
      parti: [
        parte('Committente', 'Famiglia Arnaudo', 800, null, [
          rata('Prima tranche', 400, '2026-09-15', '108', '2026-09-15', '2026-09-30'),
          rata('Seconda tranche', 400, '2026-11-15'),
        ]),
      ],
    },
    {
      rif: '2026/046',
      tipo: 'Compravendita',
      immobile: 'Quadrilocale con box auto, Via Cavour — Alba',
      agente: 'S. Giraudo',
      aperta: '2026-10-14',
      parti: [
        parte('Venditore', 'Ugo Pellegrino', 5400, 3, [
          rata('Acconto alla proposta', 1000, '2026-10-20'),
          rata('Saldo al rogito', 4400, '2027-01-15'),
        ]),
        parte('Acquirente', 'Davide Sacco', 5400, 3, [
          rata('Acconto alla proposta', 1000, '2026-10-20'),
          rata('Saldo al rogito', 4400, '2027-01-15'),
        ]),
      ],
    },
    {
      rif: '2026/036',
      tipo: 'Locazione',
      immobile: 'Negozio, Via Principi di Piemonte — Bra',
      agente: 'M. Conti',
      aperta: '2026-07-15',
      parti: [
        parte('Locatore', 'Immobiliare Roero srl', 1800, null, [
          rata('Provvigione alla firma', 1800, '2026-07-30', '92', '2026-07-30', '2026-08-12'),
        ]),
        parte('Conduttore', 'Ottica Bianco snc', 1800, null, [
          rata('Prima rata', 900, '2026-07-30', '93', '2026-07-30', '2026-08-20'),
          rata('Seconda rata', 900, '2026-10-30'),
          spesa('Registrazione contratto', 'Imposta di registro e bolli', 248, '2026-10-30'),
        ]),
      ],
    },
    {
      rif: '2026/029',
      tipo: 'Compravendita',
      immobile: 'Cascinale da ristrutturare — Monforte d\'Alba',
      agente: 'M. Conti',
      aperta: '2026-05-04',
      parti: [
        parte('Venditore', 'Elio Scarzello', 9000, 3, [
          rata('Provvigione al rogito', 9000, '2026-09-30', '104', '2026-09-30'),
          spesa('Pratica edilizia / sanatoria', 'CILA in sanatoria tettoia', 650, '2026-11-10'),
          spesa('Visure e planimetrie', 'Catasto fabbricati', 60, '2026-10-12'),
        ]),
        parte('Acquirente', 'Thomas Müller', 9000, 3, [
          rata('Acconto alla proposta', 3000, '2026-05-20', '61', '2026-05-20', '2026-06-01'),
          rata('Saldo al rogito', 6000, '2026-09-30', '105', '2026-09-30', '2026-10-10'),
        ]),
      ],
    },
    {
      rif: '2026/043',
      tipo: 'Perizia',
      immobile: 'Stima appartamento per divisione ereditaria — Cherasco',
      agente: 'L. Bertello',
      aperta: '2026-09-28',
      parti: [
        parte('Committente', 'Avv. Fissore', 450, null, [
          rata('Onorario perizia', 450, '2026-10-10'),
        ]),
      ],
    },
    {
      rif: '2026/012',
      tipo: 'Locazione',
      immobile: 'Ufficio, Via Mandelli — Alba',
      agente: 'S. Giraudo',
      aperta: '2026-02-10',
      parti: [
        parte('Locatore', 'Paolo Ferrua', 1100, null, [
          rata('Provvigione alla firma', 1100, '2026-02-20', '22', '2026-02-20', '2026-03-01'),
        ]),
        parte('Conduttore', 'Studio Tecnico Sandri', 1100, null, [
          rata('Provvigione alla firma', 1100, '2026-02-20', '23', '2026-02-20', '2026-03-05'),
        ]),
      ],
    },
    {
      rif: '2026/020',
      tipo: 'Compravendita',
      immobile: 'Bilocale, Via Cuneo — Bra',
      agente: 'L. Bertello',
      aperta: '2026-03-18',
      parti: [
        parte('Venditore', 'Rosa Abbona', 3600, 3, [
          rata('Saldo al rogito', 3600, '2026-04-29', '41', '2026-04-29', '2026-05-12'),
        ]),
        parte('Acquirente', 'Luca Prandi', 3600, 3, [
          rata('Saldo al rogito', 3600, '2026-04-29', '42', '2026-04-29', '2026-05-06'),
        ]),
      ],
    },
    {
      rif: '2025/112',
      tipo: 'Compravendita',
      immobile: 'Attico, Piazza Caduti — Bra',
      agente: 'M. Conti',
      aperta: '2025-11-10',
      parti: [
        parte('Venditore', 'Mario Costa', 5000, 2.5, [
          rata('Saldo al rogito', 5000, '2025-12-15', '201', '2025-12-15', '2026-01-08'),
        ]),
        parte('Acquirente', 'Sara Dogliani', 5000, 2.5, [
          rata('Saldo al rogito', 5000, '2025-12-15', '202', '2025-12-15', '2025-12-28'),
        ]),
      ],
    },
    {
      rif: '2025/090',
      tipo: 'Perizia',
      immobile: 'Stima terreno agricolo — La Morra',
      agente: 'S. Giraudo',
      aperta: '2025-08-30',
      parti: [
        parte('Committente', 'Az. Agricola Revello', 600, null, [
          rata('Onorario perizia', 600, '2025-09-12', '164', '2025-09-12', '2025-09-30'),
        ]),
      ],
    },
    {
      rif: '2025/071',
      tipo: 'Locazione',
      immobile: 'Trilocale, Via Senatore Sartori — Bra',
      agente: 'L. Bertello',
      aperta: '2025-06-02',
      parti: [
        parte('Locatore', 'Giulia Taricco', 750, null, [
          rata('Provvigione alla firma', 750, '2025-06-15', '118', '2025-06-15', '2025-06-30'),
        ]),
        parte('Conduttore', 'Andrea Mollo', 750, null, [
          rata('Provvigione alla firma', 750, '2025-06-15', '119', '2025-06-15', '2025-07-03'),
        ]),
      ],
    },
  ];
  return pratiche.map(completa);
}
