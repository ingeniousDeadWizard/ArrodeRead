import {
  codegenNativeComponent,
  type CodegenTypes,
  type HostComponent,
  type ViewProps,
} from 'react-native';

interface NativeProps extends ViewProps {
  gesturesEnabled: boolean;
  zoomCommand: string;
  onViewportChange?: CodegenTypes.DirectEventHandler<
    Readonly<{
      scale: CodegenTypes.Double;
      offset: CodegenTypes.Double;
      active: boolean;
    }>
  >;
}

export default codegenNativeComponent<NativeProps>(
  'ArrodeViewport',
) as HostComponent<NativeProps>;
