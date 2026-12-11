// Assistente AI (Claude, Anthropic): conversazione, strumenti sull'archivio e proposte da confermare.
// La chiave API resta nel processo principale, cifrata con le funzioni di sistema (DPAPI su Windows).
import fs from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { safeStorage } from 'electron';
import type { BetaMessageParam, BetaToolResultBlockParam, BetaToolUseBlock } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { PROPOSTE, STRUMENTI, inputValido, leggi, promptSistema, verificaProposta } from '../src/assistente';
import type { Proposta, TipoProposta } from '../src/assistente';
import type { AppData } from '../src/types';
/** Eventi inviati all'interfaccia durante una risposta. */
export type EventoAi =
  | { tipo: 'testo'; testo: string }
  | { tipo: 'strumento'; nome: string }
  | { tipo: 'proposta'; proposta: Proposta }
  | { tipo: 'errore'; messaggio: string }
  | { tipo: 'fine'; token: { ingresso: number; uscita: number } };
/** Configurazione salvata sul computer: chiave API cifrata (base64) e modello. */
interface ConfigAi { chiave: string | null; modello: string }
export const MODELLI = [
  { id: 'claude-opus-5-5', nome: 'Claude Opus 5.5 — il più capace' },
  { id: 'claude-sonnet-5-5', nome: 'Claude Sonnet 5.5 — più veloce ed economico' },
];
export class Assistente {
  file: string;
  storia: BetaMessageParam[] = [];
  ctrl: AbortController | null = null;
  constructor(file: string) {
    this.file = file;
  }
  leggiConfig(): ConfigAi {
    try {
      const j = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return { chiave: typeof j.chiave === 'string' ? j.chiave : null, modello: MODELLI.some(m => m.id === j.modello) ? j.modello : MODELLI[0].id };
    }
    catch {
      return { chiave: null, modello: MODELLI[0].id };
    }
  }
  scriviConfig(c: ConfigAi) { fs.writeFileSync(this.file, JSON.stringify(c)); }
  stato() {
    const c = this.leggiConfig();
    return { chiave: !!c.chiave || !!process.env.ANTHROPIC_API_KEY, modello: c.modello, modelli: MODELLI, cifratura: safeStorage.isEncryptionAvailable(), inCorso: !!this.ctrl };
  }
  async impostaChiave(k: string | null) {
    const c = this.leggiConfig();
    if (k && !safeStorage.isEncryptionAvailable())
      throw new Error('La cifratura del sistema non è disponibile: impossibile salvare la chiave in modo sicuro.');
    this.scriviConfig({ ...c, chiave: k ? (await safeStorage.encryptStringAsync(k.trim())).toString('base64') : null });
    return this.stato();
  }
  impostaModello(m: string) {
    if (MODELLI.some(x => x.id === m))
      this.scriviConfig({ ...this.leggiConfig(), modello: m });
    return this.stato();
  }
  async chiave(): Promise<string | null> {
    const c = this.leggiConfig();
    // in alternativa alla chiave salvata, la variabile d'ambiente standard
    if (!c.chiave)
      return process.env.ANTHROPIC_API_KEY || null;
    return (await safeStorage.decryptStringAsync(Buffer.from(c.chiave, 'base64'))).result;
  }
  nuova() { this.interrompi(); this.storia = []; }
  interrompi() { this.ctrl?.abort(); this.ctrl = null; }
  /** Invia un messaggio dell'utente e prosegue finché l'assistente ha finito (strumenti compresi). */
  async invia(testo: string, dati: AppData, today: string, emetti: (ev: EventoAi) => void) {
    const apiKey = await this.chiave();
    if (!apiKey)
      return emetti({ tipo: 'errore', messaggio: 'Chiave API non impostata: inserirla in Impostazioni › Assistente AI.' });
    const { modello } = this.leggiConfig();
    const client = new Anthropic({ apiKey, baseURL: process.env.CONTI_AI_BASE_URL || undefined });
    const ctrl = new AbortController();
    this.ctrl = ctrl;
    const token = { ingresso: 0, uscita: 0 };
    let scritto = false;
    this.storia.push({ role: 'user', content: testo });
    try {
      for (let giro = 0; giro < 15; giro++) {
        const stream = client.beta.messages.stream({
          model: modello,
          max_tokens: 16000,
          // se un filtro di sicurezza rifiuta la richiesta, la API la ripete sul modello consigliato
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          output_config: { effort: 'medium' },
          system: [{ type: 'text', text: promptSistema(dati, today), cache_control: { type: 'ephemeral' } }],
          tools: STRUMENTI.map((t) => ({ name: t.name, description: t.description, input_schema: { ...t.input_schema }, eager_input_streaming: true })),
          messages: this.storia,
        }, { signal: ctrl.signal });
        // un nuovo blocco di testo (anche dopo una lettura dei dati) va a capo rispetto al precedente
        stream.on('streamEvent', ev => { if (ev.type === 'content_block_start' && ev.content_block.type === 'text' && scritto) emetti({ tipo: 'testo', testo: '\n\n' }); });
        stream.on('text', t => { scritto = true; emetti({ tipo: 'testo', testo: t }); });
        const msg = await stream.finalMessage();
        token.ingresso += (msg.usage.input_tokens || 0) + (msg.usage.cache_read_input_tokens || 0) + (msg.usage.cache_creation_input_tokens || 0);
        token.uscita += msg.usage.output_tokens || 0;
        // la risposta completa (compresi i blocchi di ragionamento) torna nella storia così com'è
        this.storia.push({ role: 'assistant', content: msg.content });
        if (msg.stop_reason === 'refusal') {
          emetti({ tipo: 'errore', messaggio: 'L\'assistente non può rispondere a questa richiesta.' });
          break;
        }
        if (msg.stop_reason === 'pause_turn')
          continue;
        const usi = msg.content.filter((b): b is BetaToolUseBlock => b.type === 'tool_use');
        if (!usi.length)
          break;
        if (msg.stop_reason === 'max_tokens') {
          emetti({ tipo: 'errore', messaggio: 'Risposta troppo lunga, interrotta: riprovare con una richiesta più specifica.' });
          break;
        }
        const risultati: BetaToolResultBlockParam[] = usi.map(u => {
          const err = inputValido(u.name, u.input);
          if (err)
            return { type: 'tool_result', tool_use_id: u.id, is_error: true, content: err };
          const input = u.input as Record<string, unknown>;
          try {
            if ((PROPOSTE as readonly string[]).includes(u.name)) {
              const p: Proposta = { id: u.id, tipo: u.name as TipoProposta, dati: input };
              const no = verificaProposta(p, dati);
              if (no)
                return { type: 'tool_result', tool_use_id: u.id, is_error: true, content: no };
              emetti({ tipo: 'proposta', proposta: p });
              return { type: 'tool_result', tool_use_id: u.id, content: 'Proposta mostrata all\'utente: verrà applicata solo se la conferma.' };
            }
            emetti({ tipo: 'strumento', nome: u.name });
            return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(leggi(u.name, input, dati, today)) };
          }
          catch (e) {
            return { type: 'tool_result', tool_use_id: u.id, is_error: true, content: e instanceof Error ? e.message : String(e) };
          }
        });
        this.storia.push({ role: 'user', content: risultati });
      }
      emetti({ tipo: 'fine', token });
    }
    catch (e) {
      emetti({ tipo: 'errore', messaggio: messaggioErrore(e, ctrl.signal.aborted) });
    }
    finally {
      if (this.ctrl === ctrl)
        this.ctrl = null;
    }
  }
}
function messaggioErrore(e: unknown, interrotto: boolean) {
  if (interrotto || e instanceof Anthropic.APIUserAbortError)
    return 'Risposta interrotta.';
  if (e instanceof Anthropic.AuthenticationError)
    return 'Chiave API non valida o revocata: controllarla in Impostazioni › Assistente AI.';
  if (e instanceof Anthropic.PermissionDeniedError)
    return 'La chiave API non ha accesso a questo modello.';
  if (e instanceof Anthropic.RateLimitError)
    return 'Troppe richieste o credito esaurito: riprovare tra poco o controllare il credito sulla console Anthropic.';
  if (e instanceof Anthropic.BadRequestError)
    return `Richiesta non accettata: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError)
    return 'Impossibile collegarsi al servizio: controllare la connessione a internet.';
  if (e instanceof Anthropic.APIError)
    return `Errore del servizio (${e.status ?? '—'}): ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}
