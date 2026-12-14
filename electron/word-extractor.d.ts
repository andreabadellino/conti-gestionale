declare module 'word-extractor' {
  interface Documento { getBody(): string }
  export default class WordExtractor {
    extract(sorgente: string | Buffer): Promise<Documento>;
  }
}
