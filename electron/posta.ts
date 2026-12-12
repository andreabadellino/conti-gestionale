// Posta in sola lettura (IMAP): cerca nelle caselle dell'agenzia le mail scambiate con una persona e le apre.
// Non invia, non cancella, non sposta e non segna come lette: le cartelle si aprono in sola lettura (EXAMINE).
// Le password restano su questo computer, cifrate con le funzioni di sistema (DPAPI su Windows);
// delle mail non si salva nulla sul disco, salvo gli allegati che l'utente apre o salva.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { safeStorage } from 'electron';
import { ImapFlow } from 'imapflow';
import type { FetchMessageObject, MessageAddressObject, MessageStructureObject, SearchObject } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { AddressObject, Attachment, ParsedMail } from 'mailparser';
import {
  allegatoApribile, criteriImap, erroreLeggibile, indirizziValidi, mittenteReale, nomeFileSicuro, normalizzaCaselle,
  oggettoPulito, ricercaGmail, tipoPec, unisciMessaggi,
} from '../src/posta';
import type { Casella, EsitoRicerca, Indirizzo, MessaggioAperto, MessaggioPosta } from '../src/posta';

/** Messaggi più recenti letti per casella in una ricerca. */
const PER_CASELLA = 60;

interface ConfigPosta { caselle: Casella[]; password: Record<string, string> }
export interface StatoPosta { caselle: (Casella & { password: boolean })[]; cifratura: boolean }

const indirizzi = (xs: MessageAddressObject[] | undefined): Indirizzo[] =>
  (xs || []).map(a => ({ nome: a.name || '', indirizzo: (a.address || '').toLowerCase() }));
const daParsed = (x: AddressObject | AddressObject[] | undefined): Indirizzo[] =>
  (Array.isArray(x) ? x : x ? [x] : []).flatMap(o => o.value).map(a => ({ nome: a.name || '', indirizzo: (a.address || '').toLowerCase() }));

/** Vero se la struttura del messaggio contiene allegati. */
function haAllegati(s: MessageStructureObject | undefined): boolean {
  if (!s)
    return false;
  if (s.disposition === 'attachment' || (s.dispositionParameters?.filename && s.disposition !== 'inline'))
    return true;
  return (s.childNodes || []).some(haAllegati);
}

export class Posta {
  file: string;
  /** Solo per i test: collegamento senza TLS o con certificato di prova. */
  prove: { secure?: boolean; tls?: { rejectUnauthorized: boolean } };
  constructor(file: string, prove: Posta['prove'] = {}) {
    this.file = file;
    this.prove = prove;
  }
  leggiConfig(): ConfigPosta {
    try {
      const j = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      const pw = j && typeof j.password === 'object' && j.password ? j.password as Record<string, unknown> : {};
      return { caselle: normalizzaCaselle(j?.caselle), password: Object.fromEntries(Object.entries(pw).filter(([, v]) => typeof v === 'string')) as Record<string, string> };
    }
    catch {
      return { caselle: normalizzaCaselle(null), password: {} };
    }
  }
  scriviConfig(c: ConfigPosta) { fs.writeFileSync(this.file, JSON.stringify(c, null, 2)); }
  stato(): StatoPosta {
    const c = this.leggiConfig();
    return { caselle: c.caselle.map(x => ({ ...x, password: !!c.password[x.id] })), cifratura: safeStorage.isEncryptionAvailable() };
  }
  /** Salva i dati di una casella; `password` stringa = nuova, null = rimossa, undefined = invariata. */
  async salva(id: string, patch: Partial<Casella>, password?: string | null): Promise<StatoPosta> {
    const c = this.leggiConfig();
    const i = c.caselle.findIndex(x => x.id === id);
    if (i < 0)
      throw new Error('Casella sconosciuta.');
    const { indirizzo, host, porta, attiva } = patch;
    c.caselle = normalizzaCaselle(c.caselle.map((x, j) => j === i ? { ...x, ...(indirizzo !== undefined && { indirizzo }), ...(host !== undefined && { host }), ...(porta !== undefined && { porta }), ...(attiva !== undefined && { attiva }) } : x));
    if (password === null)
      delete c.password[id];
    else if (typeof password === 'string' && password) {
      if (!safeStorage.isEncryptionAvailable())
        throw new Error('La cifratura del sistema non è disponibile: impossibile salvare la password in modo sicuro.');
      // le password per le app di Google si copiano con gli spazi («abcd efgh …»): si tolgono
      const pulita = c.caselle[i].tipo === 'gmail' ? password.replace(/\s+/g, '') : password;
      c.password[id] = (await safeStorage.encryptStringAsync(pulita)).toString('base64');
    }
    this.scriviConfig(c);
    return this.stato();
  }
  private async client(id: string): Promise<{ client: ImapFlow; casella: Casella }> {
    const c = this.leggiConfig();
    const casella = c.caselle.find(x => x.id === id);
    if (!casella)
      throw new Error('Casella sconosciuta.');
    if (!casella.indirizzo || !c.password[id])
      throw new Error('Indicare indirizzo e password della casella.');
    const pass = (await safeStorage.decryptStringAsync(Buffer.from(c.password[id], 'base64'))).result;
    const client = new ImapFlow({
      host: casella.host, port: casella.porta, secure: this.prove.secure ?? true, ...(this.prove.tls && { tls: this.prove.tls }),
      auth: { user: casella.indirizzo, pass },
      logger: false, disableAutoIdle: true,
      connectionTimeout: 20_000, greetingTimeout: 15_000, socketTimeout: 60_000,
    });
    client.on('error', () => { /* gestito dalle singole operazioni */ });
    await client.connect();
    return { client, casella };
  }
  /** Prova il collegamento: '' se riuscito, altrimenti il motivo. */
  async prova(id: string): Promise<string> {
    const casella = this.leggiConfig().caselle.find(x => x.id === id);
    try {
      const { client } = await this.client(id);
      await client.logout();
      return '';
    }
    catch (e) {
      return e instanceof Error && /^Indicare/.test(e.message) ? e.message : erroreLeggibile(e, casella?.tipo || 'imap');
    }
  }
  /** Cartelle in cui cercare: per Gmail «Tutti i messaggi», altrimenti Posta in arrivo, Inviata e Archivio. */
  private async cartelle(client: ImapFlow, casella: Casella): Promise<string[]> {
    const lista = await client.list();
    if (casella.tipo === 'gmail') {
      const tutti = lista.find(m => m.specialUse === '\\All');
      if (tutti)
        return [tutti.path];
    }
    const out = lista.filter(m => ['\\Inbox', '\\Sent', '\\Archive'].includes(m.specialUse || '') && !m.flags.has('\\Noselect')).map(m => m.path);
    return out.length ? out : ['INBOX'];
  }
  /** Mail scambiate con gli indirizzi indicati, da tutte le caselle attive. */
  async cerca(elenco: string[]): Promise<EsitoRicerca> {
    const target = indirizziValidi(elenco);
    const esito: EsitoRicerca = { messaggi: [], errori: [] };
    if (!target.length)
      return esito;
    const attive = this.leggiConfig().caselle.filter(c => c.attiva);
    await Promise.all(attive.map(async cas => {
      let client: ImapFlow | null = null;
      try {
        ({ client } = await this.client(cas.id));
        const proprio = cas.indirizzo.toLowerCase();
        for (const cartella of await this.cartelle(client, cas)) {
          const lock = await client.getMailboxLock(cartella, { readOnly: true });
          try {
            const query: SearchObject = cas.tipo === 'gmail' ? { gmraw: ricercaGmail(target) } : { or: criteriImap(target) as SearchObject[] };
            const uids = (await client.search(query, { uid: true })) || [];
            const ultimi = uids.sort((a, b) => a - b).slice(-PER_CASELLA);
            if (!ultimi.length)
              continue;
            const msgs: FetchMessageObject[] = await client.fetchAll(ultimi, { uid: true, envelope: true, bodyStructure: true, internalDate: true }, { uid: true });
            for (const m of msgs) {
              const env = m.envelope || {};
              const oggetto = env.subject || '';
              const pec = tipoPec(oggetto);
              if (pec === 'ricevuta')
                continue;
              const da = mittenteReale(indirizzi(env.from), indirizzi(env.replyTo));
              const data = new Date(env.date || m.internalDate || 0);
              esito.messaggi.push({
                id: `${cas.id}|${cartella}|${m.uid}`, casella: cas.id, nomeCasella: cas.nome, cartella, uid: m.uid,
                data: isNaN(data.getTime()) ? '' : data.toISOString(), oggetto: oggettoPulito(oggetto) || '(senza oggetto)',
                da, a: indirizzi(env.to), inviata: !!da && da.indirizzo === proprio,
                allegati: haAllegati(m.bodyStructure), pec: pec === 'pec', messageId: env.messageId || '',
              });
            }
          }
          finally {
            lock.release();
          }
        }
      }
      catch (e) {
        esito.errori.push({ casella: cas.nome, messaggio: e instanceof Error && /^Indicare/.test(e.message) ? e.message : erroreLeggibile(e, cas.tipo) });
      }
      finally {
        await client?.logout().catch(() => client?.close());
      }
    }));
    esito.messaggi = unisciMessaggi(esito.messaggi);
    return esito;
  }
  /** Scarica e interpreta un messaggio; per la PEC il contenuto vero è nell'allegato postacert.eml. */
  private async scarica(id: string, cartella: string, uid: number): Promise<{ casella: Casella; mail: ParsedMail; pec: boolean }> {
    const { client, casella } = await this.client(id);
    try {
      const lock = await client.getMailboxLock(cartella, { readOnly: true });
      try {
        const m = await client.fetchOne(String(uid), { uid: true, source: true }, { uid: true });
        if (!m || !m.source)
          throw new Error('Messaggio non trovato: forse è stato spostato o eliminato.');
        let mail = await simpleParser(m.source);
        const busta = mail.attachments.find(a => /^postacert\.eml$/i.test(a.filename || ''));
        const pec = !!busta || tipoPec(mail.subject || '') === 'pec';
        if (busta)
          mail = await simpleParser(busta.content);
        return { casella, mail, pec };
      }
      finally {
        lock.release();
      }
    }
    finally {
      await client.logout().catch(() => client.close());
    }
  }
  private allegati(mail: ParsedMail): Attachment[] {
    // si escludono le immagini incorporate nel testo e i file tecnici della PEC
    return mail.attachments.filter(a => !(a.related && a.contentDisposition === 'inline') && !/^(daticert\.xml|smime\.p7s)$/i.test(a.filename || ''));
  }
  async apri(id: string, cartella: string, uid: number): Promise<MessaggioAperto> {
    const { casella, mail, pec } = await this.scarica(id, cartella, uid);
    const da = mittenteReale(daParsed(mail.from), daParsed(mail.replyTo));
    const testo = (mail.text || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return {
      id: `${id}|${cartella}|${uid}`, casella: id, nomeCasella: casella.nome, cartella, uid,
      data: mail.date ? mail.date.toISOString() : '', oggetto: oggettoPulito(mail.subject || '') || '(senza oggetto)',
      da, a: daParsed(mail.to), cc: daParsed(mail.cc), inviata: !!da && da.indirizzo === casella.indirizzo.toLowerCase(),
      allegati: this.allegati(mail).length > 0, pec, messageId: mail.messageId || '',
      testo: testo || '(nessun testo)',
      elencoAllegati: this.allegati(mail).map((a, idx) => ({ idx, nome: a.filename || `allegato-${idx + 1}`, dimensione: a.size, apribile: allegatoApribile(a.filename || '') })),
    };
  }
  /** Contenuto di un allegato (indice nell'elenco restituito da `apri`). */
  async allegato(id: string, cartella: string, uid: number, idx: number): Promise<{ nome: string; dati: Buffer }> {
    const { mail } = await this.scarica(id, cartella, uid);
    const a = this.allegati(mail)[idx];
    if (!a)
      throw new Error('Allegato non trovato.');
    return { nome: nomeFileSicuro(a.filename || `allegato-${idx + 1}`), dati: a.content };
  }
  /** Copia temporanea di un allegato da aprire con il programma predefinito. */
  async allegatoTemporaneo(id: string, cartella: string, uid: number, idx: number): Promise<string> {
    const { nome, dati } = await this.allegato(id, cartella, uid, idx);
    if (!allegatoApribile(nome))
      throw new Error('Per sicurezza questo tipo di file non si apre dal programma: salvarlo e controllarlo prima di aprirlo.');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conti-posta-'));
    const p = path.join(dir, nome);
    fs.writeFileSync(p, dati);
    return p;
  }
}

/** Indirizzo web per aprire la mail in Gmail (ricerca per Message-ID). */
export const urlGmail = (account: string, messageId: string) =>
  `https://mail.google.com/mail/u/${encodeURIComponent(account || '0')}/#search/${encodeURIComponent(`rfc822msgid:${messageId.replace(/^<|>$/g, '')}`)}`;
