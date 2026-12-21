import type { HostComponent, ViewProps, CodegenTypes } from 'react-native';
import { codegenNativeComponent } from 'react-native';

interface NativeProps extends ViewProps {
  paths: string;
  tool: string;
  shade: string;
  weight: CodegenTypes.Int32;
  onStroke?: CodegenTypes.DirectEventHandler<Readonly<{ stroke: string }>>;
}

export default codegenNativeComponent<NativeProps>(
  'ArrodeInk',
) as HostComponent<NativeProps>;
