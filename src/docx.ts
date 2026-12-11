// Esportazione in Word (.docx): documenti della stampa unione e testi dell'assistente.
import { AlignmentType, Document, Packer, Paragraph, TabStopType, TextRun } from 'docx';

/** Documento generato da un modello (contratto di locazione, incarico, proposta…). */
export interface DocContratto {
  titolo: string;
  intro: string;
  sezioni: { label: string; testo: string }[];
  /** Nomi della prima parte (locatori, venditori…) e della seconda (conduttori, acquirenti…). */
  locatori: string[];
  conduttori: string[];
  /** Etichette delle firme: prima parte singolare e plurale, seconda parte singolare e plurale. */
  ruoli?: [string, string, string, string];
}

const font = 'Garamond';

interface OpzioniTesto {
  center?: boolean;
  bold?: boolean;
  size?: number;
  before?: number;
  after?: number;
}

/** Un paragrafo per riga; lo spazio prima/dopo vale solo per la prima/ultima riga. */
const paragrafi = (testo: string, o: OpzioniTesto = {}) => testo.split('\n').map((riga, i, righe) => new Paragraph({
  alignment: o.center ? AlignmentType.CENTER : AlignmentType.JUSTIFIED,
  spacing: { after: i === righe.length - 1 ? o.after ?? 160 : 0, before: i === 0 ? o.before ?? 0 : 0, line: 300 },
  children: [new TextRun({ text: riga, bold: o.bold, size: o.size ?? 23, font })],
}));

/** Etichette delle due colonne delle firme, al singolare o al plurale secondo il numero delle parti. */
export function ruoliFirme(doc: DocContratto): [string, string] {
  const [primaUno, primaPiu, secondaUno, secondaPiu] = doc.ruoli || ['Il Locatore', 'I Locatori', 'Il Conduttore', 'I Conduttori'];
  return [doc.locatori.length > 1 ? primaPiu : primaUno, doc.conduttori.length > 1 ? secondaPiu : secondaUno];
}

const margini = { page: { margin: { top: 1300, bottom: 1300, left: 1300, right: 1300 } } };
const tabFirme = [{ type: TabStopType.LEFT, position: 5400 }];

/** Documento Word del contratto: titolo, premessa, articoli e firme delle parti su due colonne. */
export async function docxContratto(doc: DocContratto): Promise<ArrayBuffer> {
  const children: Paragraph[] = [
    ...paragrafi(doc.titolo.toUpperCase(), { bold: true, size: 28, center: true, after: 360 }),
    ...(doc.intro.trim() ? paragrafi(doc.intro, { after: 240 }) : []),
  ];
  doc.sezioni.forEach((s, i) => {
    children.push(...paragrafi(`Art. ${i + 1} — ${s.label}`, { bold: true, before: 160, after: 80 }));
    children.push(...paragrafi(s.testo));
  });
  children.push(...paragrafi('Luogo e data ______________________________', { before: 480, after: 480 }));
  const [ruolo1, ruolo2] = ruoliFirme(doc);
  children.push(new Paragraph({
    tabStops: tabFirme,
    children: [new TextRun({ text: ruolo1, font, size: 23 }), new TextRun({ text: `\t${ruolo2}`, font, size: 23 })],
  }));
  const righe = Math.max(1, doc.locatori.length, doc.conduttori.length);
  for (let i = 0; i < righe; i++) {
    const firma1 = i < Math.max(1, doc.locatori.length);
    const firma2 = i < Math.max(1, doc.conduttori.length);
    children.push(new Paragraph({
      tabStops: tabFirme,
      spacing: { before: i ? 360 : 0, after: 600 },
      children: [
        new TextRun({ text: doc.locatori[i] || '', font, size: 21, italics: true }),
        new TextRun({ text: `\t${doc.conduttori[i] || ''}`, font, size: 21, italics: true }),
      ],
    }));
    children.push(new Paragraph({
      tabStops: tabFirme,
      children: [
        new TextRun({ text: firma1 ? '______________________' : '', font }),
        new TextRun({ text: firma2 ? '\t______________________' : '', font }),
      ],
    }));
  }
  const documento = new Document({
    creator: 'CONTI Gestionale',
    title: doc.titolo,
    sections: [{ properties: margini, children }],
  });
  return Packer.toArrayBuffer(documento);
}

/** Documento Word da un testo in Markdown semplice (risposte dell'assistente): grassetti, codice, titoli, elenchi e tabelle diventano testo piano. */
export async function docxTesto(testo: string): Promise<ArrayBuffer> {
  const documento = new Document({
    creator: 'CONTI Gestionale',
    sections: [{
      properties: margini,
      children: testo
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .split('\n')
        .filter(r => !/^\s*\|[\s:|-]+\|\s*$/.test(r))
        .map(r => r
          .replace(/^#{1,4}\s*/, '')
          .replace(/^\s*[-*•]\s+/, '• ')
          .replace(/^\s*\|(.*)\|\s*$/, (_m, celle: string) => celle.split('|').map(c => c.trim()).join('    ')))
        .map(r => new Paragraph({
          spacing: { after: r.trim() ? 120 : 0, line: 300 },
          children: [new TextRun({ text: r, font, size: 23 })],
        })),
    }],
  });
  return Packer.toArrayBuffer(documento);
}
