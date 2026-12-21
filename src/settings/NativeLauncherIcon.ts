import { TurboModuleRegistry, type TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  setIcon(themeId: string): Promise<void>;
}

// Older Android builds can still load the development bundle.
export default TurboModuleRegistry.get<Spec>('NativeLauncherIcon');
