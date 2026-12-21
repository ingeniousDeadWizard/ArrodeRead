import { TurboModuleRegistry, type TurboModule } from 'react-native';

export interface Spec extends TurboModule {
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
