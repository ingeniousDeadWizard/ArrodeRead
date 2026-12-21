import { useState } from 'react';
import { Pressable, type PressableProps } from 'react-native';

// Keep Pressable's cancellation, accessibility and long-press behavior.
// Its pressed state can outlive a fast tap, so end only the tint on lift.
export function QuickPress({
  children,
  style,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  ...props
}: PressableProps) {
  const [down, setDown] = useState(false);
  return (
    <Pressable
      {...props}
      onTouchStart={event => {
        setDown(true);
        onTouchStart?.(event);
      }}
      onTouchEnd={event => {
        setDown(false);
        onTouchEnd?.(event);
      }}
      onTouchCancel={event => {
        setDown(false);
        onTouchCancel?.(event);
      }}
      style={
        typeof style === 'function'
          ? state => style({ ...state, pressed: state.pressed && down })
          : style
      }
    >
      {typeof children === 'function'
        ? state => children({ ...state, pressed: state.pressed && down })
        : children}
    </Pressable>
  );
}
