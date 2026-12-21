import { TurboModuleRegistry, type TurboModule } from 'react-native';

export type CatalogBook = {
  id: string;
  uri: string;
  title: string;
  fileTitle?: string;
  folder?: string;
  fileSize?: number;
  fileAddedAt?: number;
  author?: string;
  coverUri?: string;
  needsMetadata?: boolean;
  format: string;
  inLibrary: boolean;
  available: boolean;
  favorite?: boolean;
  readingStatus?: string;
  addedAt?: number;
  openedAt?: number;
  readSeconds?: number;
  progress?: number;
  position?: string;
};

export type BookChange = {
  id: string;
  inLibrary: boolean;
  favorite: boolean;
  readingStatus: string;
};

export type CustomShelf = {
  id: number;
  name: string;
  bookIds: Array<string>;
};

export type BookSpan = {
  start: number;
  end: number;
  kind: string;
  value?: string;
  aspectRatio?: number;
};

export type BookSection = {
  spans?: Array<BookSpan>;
  annotation?: string;
  count: number;
  size?: number;
  description?: string;
  text?: string;
  imageUri?: string;
  aspectRatio?: number;
  headings?: Array<string>;
};

export type BookMetadata = {
  title?: string;
  author?: string;
  coverUri?: string;
};

export interface Spec extends TurboModule {
  access(): Promise<string>;
  openAccessSettings(): Promise<void>;
  documents(scan: boolean): Promise<Array<CatalogBook>>;
  readMetadata(id: string): Promise<BookMetadata>;
  scanFormats(formats: string[]): Promise<void>;
  addFile(
    uri: string,
    bookmark: string,
    title: string,
    format: string,
  ): Promise<void>;
  setInLibrary(id: string, selected: boolean): Promise<void>;
  updateBooks(changes: Array<BookChange>): Promise<void>;
  shelves(): Promise<Array<CustomShelf>>;
  saveShelf(id: number, name: string, bookIds: Array<string>): Promise<number>;
  deleteShelf(id: number): Promise<void>;
  readPdfDetail(id: string, index: number): Promise<string>;
  selectPdf(
    id: string,
    index: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): Promise<string>;
  readText(id: string, index: number): Promise<string>;
  readSection(id: string, index: number): Promise<BookSection>;
  saveReading(
    id: string,
    position: string,
    progress: number,
    seconds: number,
  ): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('NativeBookCatalog');
