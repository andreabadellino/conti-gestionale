"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Assistente = exports.MODELLI = void 0;
// Assistente AI (Claude, Anthropic): conversazione, strumenti sull'archivio e proposte da confermare.
// La chiave API resta nel processo principale, cifrata con le funzioni di sistema (DPAPI su Windows).
const node_fs_1 = __importDefault(require("node:fs"));
const sdk_1 = __importDefault(require("@anthropic-ai/sdk"));
const electron_1 = require("electron");
const assistente_1 = require("../src/assistente");
exports.MODELLI = [
    { id: 'claude-opus-5-5', nome: 'Claude Opus 5.5 — il più capace' },
    { id: 'claude-sonnet-5-5', nome: 'Claude Sonnet 5.5 — più veloce ed economico' },
];
class Assistente {
    file;
    storia = [];
    ctrl = null;
    constructor(file) {
        this.file = file;
    }
    leggiConfig() {
        try {
            const j = JSON.parse(node_fs_1.default.readFileSync(this.file, 'utf8'));
            return { chiave: typeof j.chiave === 'string' ? j.chiave : null, modello: exports.MODELLI.some(m => m.id === j.modello) ? j.modello : exports.MODELLI[0].id };
        }
        catch {
            return { chiave: null, modello: exports.MODELLI[0].id };
        }
    }
    scriviConfig(c) { node_fs_1.default.writeFileSync(this.file, JSON.stringify(c)); }
    stato() {
        const c = this.leggiConfig();
        return { chiave: !!c.chiave || !!process.env.ANTHROPIC_API_KEY, modello: c.modello, modelli: exports.MODELLI, cifratura: electron_1.safeStorage.isEncryptionAvailable(), inCorso: !!this.ctrl };
    }
    async impostaChiave(k) {
        const c = this.leggiConfig();
        if (k && !electron_1.safeStorage.isEncryptionAvailable())
            throw new Error('La cifratura del sistema non è disponibile: impossibile salvare la chiave in modo sicuro.');
        this.scriviConfig({ ...c, chiave: k ? (await electron_1.safeStorage.encryptStringAsync(k.trim())).toString('base64') : null });
        return this.stato();
    }
    impostaModello(m) {
        if (exports.MODELLI.some(x => x.id === m))
            this.scriviConfig({ ...this.leggiConfig(), modello: m });
        return this.stato();
    }
    async chiave() {
        const c = this.leggiConfig();
        // in alternativa alla chiave salvata, la variabile d'ambiente standard
        if (!c.chiave)
            return process.env.ANTHROPIC_API_KEY || null;
        return (await electron_1.safeStorage.decryptStringAsync(Buffer.from(c.chiave, 'base64'))).result;
    }
    nuova() { this.interrompi(); this.storia = []; }
    interrompi() { this.ctrl?.abort(); this.ctrl = null; }
    /** Invia un messaggio dell'utente e prosegue finché l'assistente ha finito (strumenti compresi). */
    async invia(testo, dati, today, emetti) {
        const apiKey = await this.chiave();
        if (!apiKey)
            return emetti({ tipo: 'errore', messaggio: 'Chiave API non impostata: inserirla in Impostazioni › Assistente AI.' });
        const { modello } = this.leggiConfig();
        const client = new sdk_1.default({ apiKey, baseURL: process.env.CONTI_AI_BASE_URL || undefined });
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
                    system: [{ type: 'text', text: (0, assistente_1.promptSistema)(dati, today), cache_control: { type: 'ephemeral' } }],
                    tools: assistente_1.STRUMENTI.map((t) => ({ name: t.name, description: t.description, input_schema: { ...t.input_schema }, eager_input_streaming: true })),
                    messages: this.storia,
                }, { signal: ctrl.signal });
                // un nuovo blocco di testo (anche dopo una lettura dei dati) va a capo rispetto al precedente
                stream.on('streamEvent', ev => { if (ev.type === 'content_block_start' && ev.content_block.type === 'text' && scritto)
                    emetti({ tipo: 'testo', testo: '\n\n' }); });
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
                const usi = msg.content.filter((b) => b.type === 'tool_use');
                if (!usi.length)
                    break;
                if (msg.stop_reason === 'max_tokens') {
                    emetti({ tipo: 'errore', messaggio: 'Risposta troppo lunga, interrotta: riprovare con una richiesta più specifica.' });
                    break;
                }
                const risultati = usi.map(u => {
                    const err = (0, assistente_1.inputValido)(u.name, u.input);
                    if (err)
                        return { type: 'tool_result', tool_use_id: u.id, is_error: true, content: err };
                    const input = u.input;
                    try {
                        if (assistente_1.PROPOSTE.includes(u.name)) {
                            const p = { id: u.id, tipo: u.name, dati: input };
                            const no = (0, assistente_1.verificaProposta)(p, dati);
                            if (no)
                                return { type: 'tool_result', tool_use_id: u.id, is_error: true, content: no };
                            emetti({ tipo: 'proposta', proposta: p });
                            return { type: 'tool_result', tool_use_id: u.id, content: 'Proposta mostrata all\'utente: verrà applicata solo se la conferma.' };
                        }
                        emetti({ tipo: 'strumento', nome: u.name });
                        return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify((0, assistente_1.leggi)(u.name, input, dati, today)) };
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
exports.Assistente = Assistente;
function messaggioErrore(e, interrotto) {
    if (interrotto || e instanceof sdk_1.default.APIUserAbortError)
        return 'Risposta interrotta.';
    if (e instanceof sdk_1.default.AuthenticationError)
        return 'Chiave API non valida o revocata: controllarla in Impostazioni › Assistente AI.';
    if (e instanceof sdk_1.default.PermissionDeniedError)
        return 'La chiave API non ha accesso a questo modello.';
    if (e instanceof sdk_1.default.RateLimitError)
        return 'Troppe richieste o credito esaurito: riprovare tra poco o controllare il credito sulla console Anthropic.';
    if (e instanceof sdk_1.default.BadRequestError)
        return `Richiesta non accettata: ${e.message}`;
    if (e instanceof sdk_1.default.APIConnectionError)
        return 'Impossibile collegarsi al servizio: controllare la connessione a internet.';
    if (e instanceof sdk_1.default.APIError)
        return `Errore del servizio (${e.status ?? '—'}): ${e.message}`;
    return e instanceof Error ? e.message : String(e);
}
