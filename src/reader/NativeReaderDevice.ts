import {
  TurboModuleRegistry,
  type TurboModule,
  type CodegenTypes,
} from 'react-native';

export type SelectionAction = {
  bookId: string;
  index: number;
  start: number;
  text: string;
  action: string;
  anchor: number;
};
export interface Spec extends TurboModule {
  readonly onSelection: CodegenTypes.EventEmitter<SelectionAction>;
  dismissSelection(): void;
  bindSelection(
    tag: number,
    bookId: string,
    index: number,
    start: number,
  ): void;
  translate(text: string): Promise<void>;
  display(
    active: boolean,
    immersive: boolean,
    keepAwake: boolean,
    brightness: number,
    orientation: string,
  ): Promise<void>;
  battery(): Promise<number>;
  copy(text: string): Promise<void>;
  lookup(text: string): Promise<void>;
  font(uri: string): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('NativeReaderDevice');
