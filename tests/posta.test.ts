import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  allegatoApribile, criteriImap, erroreLeggibile, indirizziValidi, mittenteReale, nomeFileSicuro, normalizzaCaselle,
  oggettoPulito, ricercaGmail, tipoPec, unisciMessaggi,
} from '../src/posta';
import type { MessaggioPosta } from '../src/posta';

// safeStorage di Electron: nei test una cifratura finta (reversibile) basta a verificare che la password non resti in chiaro
vi.mock('electron', () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptStringAsync: async (s: string) => Buffer.from('enc:' + Buffer.from(s).toString('hex')),
    decryptStringAsync: async (b: Buffer) => ({ result: Buffer.from(b.toString().slice(4), 'hex').toString() }),
  },
}));

describe('posta: funzioni senza rete', () => {
  it('caselle predefinite Gmail e PEC Aruba', () => {
    const c = normalizzaCaselle([{ id: 'pec', indirizzo: ' agenzia@pec.it ', attiva: true, porta: 'x' }, { id: 'altro' }]);
    expect(c.map(x => x.id)).toEqual(['gmail', 'pec']);
    expect(c[0]).toMatchObject({ host: 'imap.gmail.com', porta: 993, attiva: false });
    expect(c[1]).toMatchObject({ host: 'imaps.pec.aruba.it', porta: 993, indirizzo: 'agenzia@pec.it', attiva: true });
  });
  it('indirizzi validi e ricerche', () => {
    expect(indirizziValidi(['Mario@Rossi.it', 'mario@rossi.it', 'non valido', '', 'a@b'])).toEqual(['mario@rossi.it']);
    expect(ricercaGmail(['a@b.it'])).toBe('from:a@b.it OR to:a@b.it OR cc:a@b.it');
    expect(criteriImap(['a@b.it'])).toHaveLength(4);
  });
  it('PEC: mittente vero, oggetto e ricevute', () => {
    expect(mittenteReale([{ nome: 'Per conto di: notaio@pec.it', indirizzo: 'posta-certificata@pec.aruba.it' }], [{ nome: '', indirizzo: 'notaio@pec.it' }])?.indirizzo).toBe('notaio@pec.it');
    expect(mittenteReale([{ nome: 'Per conto di: notaio@pec.it', indirizzo: 'posta-certificata@pec.aruba.it' }], [])?.indirizzo).toBe('notaio@pec.it');
    expect(mittenteReale([{ nome: 'Mario', indirizzo: 'm@x.it' }], [])?.nome).toBe('Mario');
    expect(tipoPec('POSTA CERTIFICATA: Rogito')).toBe('pec');
    expect(tipoPec('ACCETTAZIONE: Rogito')).toBe('ricevuta');
    expect(tipoPec('CONSEGNA: Rogito')).toBe('ricevuta');
    expect(tipoPec('Consegna chiavi')).toBe('');
    expect(tipoPec('CONSEGNA CHIAVI')).toBe('');
    expect(oggettoPulito('POSTA CERTIFICATA: Rogito')).toBe('Rogito');
  });
  it('allegati: tipi pericolosi e nomi sicuri', () => {
    expect(allegatoApribile('APE.pdf')).toBe(true);
    expect(allegatoApribile('fattura.pdf.exe')).toBe(false);
    expect(allegatoApribile('x.JS')).toBe(false);
    expect(nomeFileSicuro('..\\..\\a/b:c?.pdf')).toBe('_.._a_b_c_.pdf');
    expect(nomeFileSicuro('')).toBe('allegato');
  });
  it('unisce e ordina i messaggi', () => {
    const m = (id: string, data: string, messageId = ''): MessaggioPosta => ({ id, casella: 'gmail', nomeCasella: 'Gmail', cartella: 'x', uid: 1, data, oggetto: '', da: null, a: [], inviata: false, allegati: false, pec: false, messageId });
    expect(unisciMessaggi([m('a', '2026-01-01'), m('b', '2026-03-01', '<1>'), m('c', '2026-02-01', '<1>')]).map(x => x.id)).toEqual(['b', 'a']);
  });
  it('errori in italiano', () => {
    expect(erroreLeggibile({ authenticationFailed: true }, 'gmail')).toMatch(/password per le app/);
    expect(erroreLeggibile({ code: 'ENOTFOUND' }, 'pec')).toMatch(/non raggiungibile/);
  });
});

// ---------- Prova con un server IMAP di prova (hoodiecrow) ----------

const crlf = (s: string) => s.replace(/\r?\n/g, '\r\n');
const MAIL_ROSSI = crlf(`From: Mario Rossi <mario.rossi@example.com>
To: Agenzia <agenzia@gmail.com>
Subject: Documenti per il rogito
Date: Tue, 01 Dec 2026 10:00:00 +0100
Message-ID: <r1@example.com>
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="b1"

--b1
Content-Type: text/plain; charset=utf-8

Buongiorno, allego l'APE.
--b1
Content-Type: application/pdf; name="APE.pdf"
Content-Disposition: attachment; filename="APE.pdf"
Content-Transfer-Encoding: base64

JVBERi0xLjQK
--b1--
`);
const MAIL_RISPOSTA = crlf(`From: Agenzia <agenzia@gmail.com>
To: mario.rossi@example.com
Subject: Re: Documenti per il rogito
Date: Wed, 02 Dec 2026 09:00:00 +0100
Message-ID: <r2@example.com>
Content-Type: text/plain; charset=utf-8

Grazie, ricevuto.
`);
const MAIL_ALTRO = crlf(`From: Bianchi <bianchi@example.com>
To: agenzia@gmail.com
Subject: Altro
Date: Wed, 02 Dec 2026 11:00:00 +0100
Message-ID: <x1@example.com>
Content-Type: text/plain

Non c'entra.
`);
const INTERNA = crlf(`From: notaio@pec.example.it
To: agenzia@pec.example.it
Subject: Convocazione rogito
Date: Thu, 03 Dec 2026 08:00:00 +0100
Message-ID: <n1@pec.example.it>
Content-Type: text/plain; charset=utf-8
Content-Transfer-Encoding: quoted-printable

Il rogito =C3=A8 fissato per il 20 dicembre.
`);
const PEC = crlf(`From: "Per conto di: notaio@pec.example.it" <posta-certificata@pec.aruba.it>
Reply-To: notaio@pec.example.it
To: agenzia@pec.example.it
Subject: POSTA CERTIFICATA: Convocazione rogito
Date: Thu, 03 Dec 2026 08:00:05 +0100
Message-ID: <opec1@pec.aruba.it>
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="p1"

--p1
Content-Type: text/plain; charset=utf-8

Messaggio di posta certificata.
--p1
Content-Type: application/xml; name="daticert.xml"
Content-Disposition: attachment; filename="daticert.xml"

<postacert/>
--p1
Content-Type: message/rfc822; name="postacert.eml"
Content-Disposition: attachment; filename="postacert.eml"

${INTERNA}
--p1--
`);
const RICEVUTA = crlf(`From: posta-certificata@pec.aruba.it
To: agenzia@pec.example.it
Reply-To: notaio@pec.example.it
Subject: CONSEGNA: Convocazione rogito
Date: Thu, 03 Dec 2026 08:01:00 +0100
Content-Type: text/plain

Ricevuta.
`);

describe('posta: ricerca e lettura su un server IMAP di prova', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let server: any;
  let porta = 0;
  let dir = '';
  beforeAll(async () => {
    const hoodiecrow = (await import('hoodiecrow-imap')).default;
    server = hoodiecrow({
      plugins: ['SPECIAL-USE', 'X-GM-EXT-1', 'ID', 'UIDPLUS'],
      users: { 'agenzia@gmail.com': { password: 'testpass' }, 'agenzia@pec.example.it': { password: 'testpass' } },
      storage: {
        INBOX: { messages: [{ raw: MAIL_ROSSI }, { raw: MAIL_ALTRO }, { raw: PEC }, { raw: RICEVUTA }] },
        '': {
          separator: '/',
          folders: {
            '[Gmail]': { flags: ['\\Noselect'], folders: { 'Tutti i messaggi': { 'special-use': '\\All', messages: [{ raw: MAIL_ROSSI }, { raw: MAIL_RISPOSTA }, { raw: MAIL_ALTRO }] } } },
            Inviata: { 'special-use': '\\Sent', messages: [] },
          },
        },
      },
    });
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    porta = (server.server.address() as AddressInfo).port;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'posta-test-'));
  });
  afterAll(() => server?.close());

  const nuova = async () => {
    const { Posta } = await import('../electron/posta');
    const p = new Posta(path.join(dir, `posta-${Math.random()}.json`), { secure: false });
    return p;
  };

  it('salva la password cifrata e prova il collegamento', async () => {
    const p = await nuova();
    await p.salva('gmail', { indirizzo: 'agenzia@gmail.com', host: '127.0.0.1', porta }, 'test pass');
    expect(fs.readFileSync(p.file, 'utf8')).not.toContain('testpass');
    expect(p.stato().caselle[0].password).toBe(true);
    // la password per le app si incolla con gli spazi: vengono tolti
    expect(await p.prova('gmail')).toBe('');
    expect(await p.prova('pec')).toMatch(/Indicare/);
  });

  it('Gmail: cerca in «Tutti i messaggi», ricevute e inviate, con allegati', async () => {
    const p = await nuova();
    await p.salva('gmail', { indirizzo: 'agenzia@gmail.com', host: '127.0.0.1', porta, attiva: true }, 'testpass');
    const r = await p.cerca(['Mario.Rossi@example.com']);
    expect(r.errori).toEqual([]);
    expect(r.messaggi.map(m => m.oggetto)).toEqual(['Re: Documenti per il rogito', 'Documenti per il rogito']);
    expect(r.messaggi[0].inviata).toBe(true);
    expect(r.messaggi[1]).toMatchObject({ inviata: false, allegati: true, cartella: '[Gmail]/Tutti i messaggi' });
    const m = await p.apri('gmail', r.messaggi[1].cartella, r.messaggi[1].uid);
    expect(m.testo).toContain('allego l\'APE');
    expect(m.elencoAllegati).toEqual([{ idx: 0, nome: 'APE.pdf', dimensione: expect.any(Number), apribile: true }]);
    const a = await p.allegato('gmail', r.messaggi[1].cartella, r.messaggi[1].uid, 0);
    expect(a.dati.toString()).toBe('%PDF-1.4\n');
  });

  it('PEC: trova la mail dal mittente vero, nasconde le ricevute e apre il messaggio originale', async () => {
    const p = await nuova();
    await p.salva('pec', { indirizzo: 'agenzia@pec.example.it', host: '127.0.0.1', porta, attiva: true }, 'testpass');
    const r = await p.cerca(['notaio@pec.example.it']);
    expect(r.errori).toEqual([]);
    expect(r.messaggi).toHaveLength(1);
    expect(r.messaggi[0]).toMatchObject({ oggetto: 'Convocazione rogito', pec: true, inviata: false, da: { indirizzo: 'notaio@pec.example.it' } });
    const m = await p.apri('pec', r.messaggi[0].cartella, r.messaggi[0].uid);
    expect(m.testo).toContain('rogito è fissato per il 20 dicembre');
    expect(m.pec).toBe(true);
    expect(m.elencoAllegati).toEqual([]);
  });

  it('password sbagliata: errore leggibile, la ricerca non si blocca', async () => {
    const p = await nuova();
    await p.salva('gmail', { indirizzo: 'agenzia@gmail.com', host: '127.0.0.1', porta, attiva: true }, 'sbagliata');
    const r = await p.cerca(['mario.rossi@example.com']);
    expect(r.messaggi).toEqual([]);
    expect(r.errori[0].messaggio).toMatch(/password per le app/);
  });
});
