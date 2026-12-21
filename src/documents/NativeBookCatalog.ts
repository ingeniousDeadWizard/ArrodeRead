import { TurboModuleRegistry, type TurboModule } from 'react-native';

export type CatalogBook = {
  id: string;
  uri: string;
  title: string;
  format: string;
  inLibrary: boolean;
  available: boolean;
};

export interface Spec extends TurboModule {
  access(): Promise<string>;
  openAccessSettings(): Promise<void>;
  documents(scan: boolean): Promise<Array<CatalogBook>>;
  scanFormats(formats: string[]): Promise<void>;
  addFile(
    uri: string,
    bookmark: string,
    title: string,
    format: string,
  ): Promise<void>;
  setInLibrary(id: string, selected: boolean): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('NativeBookCatalog');
