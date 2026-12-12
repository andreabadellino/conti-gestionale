// Posta: lettura in sola lettura delle caselle dell'agenzia (Gmail e PEC) per mostrare, nella scheda
// di ogni persona della Rubrica, le mail scambiate con i suoi indirizzi. Qui le parti senza rete
// (caselle predefinite, ricerca, riconoscimento della PEC), usate dal processo principale e dai test.

/** Casella configurata su questo computer. La password resta nel processo principale, cifrata. */
export interface Casella {
  id: string;
  /** Nome mostrato (es. «Gmail», «PEC»). */
  nome: string;
  tipo: 'gmail' | 'pec' | 'imap';
  /** Indirizzo e nome utente IMAP. */
  indirizzo: string;
  host: string;
  porta: number;
  attiva: boolean;
}

/** Caselle proposte: Gmail (con password per le app) e PEC Aruba. */
export const CASELLE_PREDEFINITE: Casella[] = [
  { id: 'gmail', nome: 'Gmail', tipo: 'gmail', indirizzo: '', host: 'imap.gmail.com', porta: 993, attiva: false },
  { id: 'pec', nome: 'PEC', tipo: 'pec', indirizzo: '', host: 'imaps.pec.aruba.it', porta: 993, attiva: false },
];

const testo = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Unisce le caselle salvate con quelle predefinite (sempre presenti, nell'ordine). */
export function normalizzaCaselle(v: unknown): Casella[] {
  const salvate = Array.isArray(v) ? v as Record<string, unknown>[] : [];
  return CASELLE_PREDEFINITE.map(d => {
    const s = salvate.find(x => x && x.id === d.id) || {};
    const porta = Number(s.porta);
    return {
      ...d,
      indirizzo: testo(s.indirizzo),
      host: testo(s.host) || d.host,
      porta: Number.isInteger(porta) && porta > 0 && porta < 65536 ? porta : d.porta,
      attiva: s.attiva === true,
    };
  });
}

/** Indirizzi email validi e distinti (minuscoli), al massimo 10. */
export function indirizziValidi(xs: string[]): string[] {
  const out: string[] = [];
  for (const x of xs) {
    const s = x.trim().toLowerCase();
    if (/^[^@\s"()<>,;:\\[\]]+@[^@\s"()<>,;:\\[\]]+\.[a-z]{2,}$/.test(s) && !out.includes(s))
      out.push(s);
  }
  return out.slice(0, 10);
}

/** Ricerca Gmail (X-GM-RAW) delle mail da, a o in copia a uno degli indirizzi. */
export function ricercaGmail(indirizzi: string[]): string {
  return indirizzi.flatMap(a => [`from:${a}`, `to:${a}`, `cc:${a}`]).join(' OR ');
}

/** Criterio di ricerca IMAP: da, a, in copia o «rispondi a» (la PEC riporta il mittente vero in Reply-To). */
export type CriterioImap = { from: string } | { to: string } | { cc: string } | { header: Record<string, string> };
export function criteriImap(indirizzi: string[]): CriterioImap[] {
  return indirizzi.flatMap(a => [{ from: a }, { to: a }, { cc: a }, { header: { 'reply-to': a } }] as CriterioImap[]);
}

/** Indirizzo (minuscolo) da «Nome <a@b.it>» o da «Per conto di: a@b.it». */
export function estraiIndirizzo(s: string): string {
  const m = s.match(/[^\s<>"():,;]+@[^\s<>"():,;]+/);
  return m ? m[0].toLowerCase() : '';
}

export interface Indirizzo { nome: string; indirizzo: string }

/**
 * Mittente da mostrare: nelle PEC il From è il gestore («Per conto di: x@pec.it» <posta-certificata@…>),
 * il mittente vero è in Reply-To o nel nome.
 */
export function mittenteReale(da: Indirizzo[], rispondiA: Indirizzo[]): Indirizzo | null {
  const f = da[0];
  if (!f)
    return rispondiA[0] || null;
  if (/^per conto di:/i.test(f.nome)) {
    const vero = rispondiA[0]?.indirizzo || estraiIndirizzo(f.nome);
    return { nome: rispondiA[0]?.nome || '', indirizzo: vero };
  }
  return f;
}

/** Tipo di messaggio PEC dall'oggetto: posta certificata, ricevute del gestore o normale. */
export function tipoPec(oggetto: string): 'pec' | 'ricevuta' | '' {
  if (/^POSTA CERTIFICATA:/i.test(oggetto))
    return 'pec';
  // le ricevute del gestore hanno l'oggetto in maiuscolo seguito da «:»
  if (/^(ACCETTAZIONE|NON ACCETTAZIONE|CONSEGNA|AVVISO DI (NON )?(ACCETTAZIONE|CONSEGNA|MANCATA CONSEGNA)|ANOMALIA MESSAGGIO|PRESA IN CARICO|ERRORE CONSEGNA|PREAVVISO DI MANCATA CONSEGNA):/.test(oggetto))
    return 'ricevuta';
  return '';
}
/** Oggetto senza il prefisso «POSTA CERTIFICATA: ». */
export const oggettoPulito = (s: string) => s.replace(/^POSTA CERTIFICATA:\s*/i, '').trim();

/** Estensioni che non si aprono direttamente dal programma (si possono solo salvare). */
const PERICOLOSE = /\.(exe|com|bat|cmd|msi|msp|scr|pif|cpl|js|jse|vbs|vbe|wsf|wsh|ps1|psm1|hta|jar|lnk|reg|dll|application|appref-ms|iso|img|vhd|vhdx|url|scf|chm|msc|gadget)$/i;
export const allegatoApribile = (nome: string) => !PERICOLOSE.test(nome.trim());

/** Nome di file sicuro per il disco (senza percorsi né caratteri vietati da Windows). */
export function nomeFileSicuro(nome: string): string {
  const s = nome.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '').trim().slice(0, 150);
  return s || 'allegato';
}

/** Messaggio dell'elenco (solo intestazioni). */
export interface MessaggioPosta {
  /** Chiave unica: casella, cartella e UID. */
  id: string;
  casella: string;
  nomeCasella: string;
  cartella: string;
  uid: number;
  data: string;
  oggetto: string;
  da: Indirizzo | null;
  a: Indirizzo[];
  /** Inviata dalla casella dell'agenzia. */
  inviata: boolean;
  allegati: boolean;
  pec: boolean;
  messageId: string;
}

/** Messaggio aperto: testo e allegati. */
export interface MessaggioAperto extends MessaggioPosta {
  testo: string;
  cc: Indirizzo[];
  elencoAllegati: { idx: number; nome: string; dimensione: number; apribile: boolean }[];
}

export interface EsitoRicerca { messaggi: MessaggioPosta[]; errori: { casella: string; messaggio: string }[] }

/** Unisce i messaggi delle caselle: più recenti in alto, senza doppioni (stesso Message-ID nella stessa casella). */
export function unisciMessaggi(xs: MessaggioPosta[], limite = 100): MessaggioPosta[] {
  const visti = new Set<string>();
  return [...xs]
    .sort((a, b) => b.data.localeCompare(a.data))
    .filter(m => {
      const k = m.messageId ? m.casella + m.messageId : m.id;
      if (visti.has(k))
        return false;
      visti.add(k);
      return true;
    })
    .slice(0, limite);
}

/** Spiegazione in italiano di un errore di collegamento. */
export function erroreLeggibile(e: unknown, tipo: Casella['tipo']): string {
  const err = e as { authenticationFailed?: boolean; code?: string; message?: string; responseText?: string };
  const t = `${err?.responseText || ''} ${err?.message || ''}`;
  if (err?.authenticationFailed || /AUTHENTICATIONFAILED|Invalid credentials|LOGIN failed|authentication failed/i.test(t))
    return tipo === 'gmail'
      ? 'Accesso rifiutato da Gmail: serve una «password per le app» (non la password normale), con la verifica in due passaggi attiva sull\'account Google.'
      : 'Accesso rifiutato: controllare indirizzo e password della casella.';
  if (err?.code === 'ENOTFOUND' || err?.code === 'EAI_AGAIN')
    return 'Server non raggiungibile: controllare la connessione a internet e il nome del server.';
  if (err?.code === 'ETIMEDOUT' || /timeout/i.test(t))
    return 'Il server non risponde (tempo scaduto). Riprovare più tardi.';
  if (err?.code === 'ECONNREFUSED')
    return 'Collegamento rifiutato dal server: controllare server e porta.';
  return `Errore di collegamento: ${(err?.responseText || err?.message || String(e)).slice(0, 200)}`;
}
