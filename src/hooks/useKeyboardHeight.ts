import { useEffect, useState } from 'react';
import { Keyboard, Platform, type KeyboardEvent } from 'react-native';

/**
 * Tracks the live soft-keyboard height across Android (14/15 edge-to-edge,
 * Samsung OneUI, HyperOS, FuntouchOS, Pixel) and iOS so bottom sheets and
 * mascot chat drawers always sit cleanly above the keyboard.
 */
export function useKeyboardHeight(): { keyboardHeight: number; keyboardVisible: boolean } {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (e: KeyboardEvent) => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
    };
    const onHide = () => {
      setKeyboardHeight(0);
    };

    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return {
    keyboardHeight,
    keyboardVisible: keyboardHeight > 0,
  };
}
