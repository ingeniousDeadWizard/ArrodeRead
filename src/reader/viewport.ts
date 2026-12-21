import { Platform, UIManager } from 'react-native';

// A running debug app can receive new JS from Metro before the matching APK.
export const NativeViewport:
  | typeof import('./ArrodeViewportNativeComponent').default
  | undefined =
  Platform.OS === 'android' && UIManager.hasViewManagerConfig('ArrodeViewport')
    ? require('./ArrodeViewportNativeComponent').default
    : undefined;
