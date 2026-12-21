import { useCallback, useEffect, useState } from 'react';
import { Animated } from 'react-native';

export type UndoAction = {
  hint: string;
  perform: () => void | Promise<void>;
};

export type Notice = {
  message: string;
  undo?: UndoAction;
  opacity: Animated.Value;
  dismiss: () => void;
};

export function useNotice() {
  const [notice, setNotice] = useState<Notice>();
  const notify = useCallback((message: string, undo?: UndoAction) => {
    if (!message) {
      setNotice(undefined);
      return;
    }

    const opacity = new Animated.Value(1);
    const next: Notice = {
      message,
      undo,
      opacity,
      dismiss() {
        Animated.timing(opacity, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }).start(({ finished }) => {
          // A different message may have arrived during the fade.
          if (finished)
            setNotice(current => (current === next ? undefined : current));
        });
      },
    };
    setNotice(next);
  }, []);

  // The confirmation and its optional Undo action expire together.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), 4500);
    return () => {
      clearTimeout(timer);
      notice.opacity.stopAnimation();
    };
  }, [notice]);

  return { notice, notify };
}
