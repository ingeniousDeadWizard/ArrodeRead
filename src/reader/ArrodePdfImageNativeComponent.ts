import { codegenNativeComponent } from 'react-native';
import type { HostComponent, ViewProps, CodegenTypes } from 'react-native';

interface NativeProps extends ViewProps {
  pageToken: string;
  onPageMissing?: CodegenTypes.DirectEventHandler<Readonly<{ token: string }>>;
}

export default codegenNativeComponent<NativeProps>(
  'ArrodePdfImage',
) as HostComponent<NativeProps>;
