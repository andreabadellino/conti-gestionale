// Lettura del testo dei PDF (pdf.js) con riconoscimento del testo (OCR, nel processo principale)
// per le scansioni e le immagini.
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api } from './api';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PaginaLetta {
  testo: string;
  ocr: boolean;
  /** Confidenza dell'OCR (0-100); null per il testo digitale. */
  confidenza: number | null;
}
export interface DocumentoLetto {
  nome: string;
  pagine: PaginaLetta[];
  testo: string;
  ocr: boolean;
  /** Confidenza media delle pagine lette con OCR. */
  confidenza: number | null;
}

const RE_IMMAGINE = /\.(png|jpe?g|tiff?|bmp|webp)$/i;
/** Documenti Word, letti nel processo principale. */
export const RE_WORD = /\.docx?$/i;

/** PNG della pagina; una scansione orizzontale (due pagine affiancate) viene divisa a metà. */
async function immaginiPng(canvas: HTMLCanvasElement): Promise<Uint8Array[]> {
  const parti: HTMLCanvasElement[] = [];
  if (canvas.width > canvas.height * 1.2) {
    const meta = Math.floor(canvas.width / 2);
    for (const x of [0, meta]) {
      const c = document.createElement('canvas');
      c.width = meta;
      c.height = canvas.height;
      c.getContext('2d')!.drawImage(canvas, x, 0, meta, canvas.height, 0, 0, meta, canvas.height);
      parti.push(c);
    }
  } else {
    parti.push(canvas);
  }
  return Promise.all(parti.map((c) => new Promise<Uint8Array>((resolve, reject) => c.toBlob((blob) => {
    if (blob) return blob.arrayBuffer().then((b) => resolve(new Uint8Array(b)), reject);
    return reject(Error('immagine'));
  }, 'image/png'))));
}

async function ocr(png: Uint8Array): Promise<PaginaLetta> {
  const r = await api.ocr(png);
  return { testo: r.testo, ocr: true, confidenza: r.confidenza };
}

/** Converte la pagina in scala di grigi (migliora l'OCR). */
function grigi(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')!;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const g = img.data[i] * 0.299 + img.data[i + 1] * 0.587 + img.data[i + 2] * 0.114;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
  }
  ctx.putImageData(img, 0, 0);
}

/**
 * Legge un PDF, un documento Word o un'immagine: il testo digitale delle pagine quando c'è, altrimenti la pagina
 * renderizzata a 300 dpi passa all'OCR. `avanzamento` riceve il messaggio di stato.
 */
export async function leggiDocumento(nome: string, dati: Uint8Array, avanzamento: (msg: string) => void): Promise<DocumentoLetto> {
  const pagine: PaginaLetta[] = [];
  if (RE_WORD.test(nome)) {
    avanzamento(`${nome}: lettura del documento Word…`);
    pagine.push({ testo: await api.testoWord(dati), ocr: false, confidenza: null });
  } else if (RE_IMMAGINE.test(nome)) {
    const bmp = await createImageBitmap(new Blob([dati as BlobPart]));
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0);
    grigi(canvas);
    const parti = await immaginiPng(canvas);
    for (let i = 0; i < parti.length; i++) {
      avanzamento(`${nome}: riconoscimento del testo ${parti.length > 1 ? `(parte ${i + 1} di ${parti.length})` : ''}…`);
      pagine.push(await ocr(parti[i]));
    }
  } else {
    const pdf = await pdfjsLib.getDocument({ data: dati.slice(), isEvalSupported: false }).promise;
    for (let n = 1; n <= pdf.numPages; n++) {
      avanzamento(`${nome}: pagina ${n} di ${pdf.numPages}…`);
      const pagina = await pdf.getPage(n);
      const contenuto = await pagina.getTextContent();
      let testo = '';
      let yPrec: number | null = null;
      for (const item of contenuto.items) {
        // a capo quando cambia la riga (coordinata y)
        const y: number | undefined = 'transform' in item ? item.transform?.[5] : undefined;
        if (yPrec != null && y != null && Math.abs(y - yPrec) > 2) testo += '\n';
        else if (testo && !testo.endsWith(' ') && !testo.endsWith('\n')) testo += ' ';
        if ('str' in item) {
          testo += item.str;
          if (item.hasEOL) testo += '\n';
        }
        yPrec = y ?? yPrec;
      }
      if (testo.replace(/\s/g, '').length > 80) {
        pagine.push({ testo, ocr: false, confidenza: null });
        continue;
      }
      // pagina senza testo digitale: scansione
      avanzamento(`${nome}: riconoscimento del testo, pagina ${n} di ${pdf.numPages}…`);
      const viewport = pagina.getViewport({ scale: 300 / 72 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await pagina.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
      grigi(canvas);
      for (const png of await immaginiPng(canvas)) pagine.push(await ocr(png));
      pagina.cleanup();
    }
    await pdf.destroy();
  }
  const conf = pagine.filter((p) => p.confidenza != null).map((p) => p.confidenza as number);
  return {
    nome,
    pagine,
    testo: pagine.map((p) => p.testo).join('\n\n'),
    ocr: pagine.some((p) => p.ocr),
    confidenza: conf.length ? Math.round(conf.reduce((acc, item) => acc + item, 0) / conf.length) : null,
  };
}
