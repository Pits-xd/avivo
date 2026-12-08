export interface BibleData {
  id: string;
  abbr: string;
  name: string;
  lang: 'pt' | 'es' | 'en' | string;
  license: string;
  source?: string;
  /** books[libro 0..65][capítulo][versículo] = texto */
  books: string[][][];
}
export interface BibleRef { book: number; chapter: number; from?: number; to?: number }
