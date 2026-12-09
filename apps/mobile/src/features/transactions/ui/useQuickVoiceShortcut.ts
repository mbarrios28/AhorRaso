import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { requireOptionalNativeModule, type NativeModule } from 'expo';

type ShortcutEvents = { shortcutRequested: () => void };
declare class QuickVoiceModule extends NativeModule<ShortcutEvents> {
  consumeShortcut(): boolean;
  registerShortcut(): Promise<boolean>;
  closeShortcut(): Promise<boolean>;
}

const nativeShortcut = Platform.OS === 'android' && Number(Platform.Version) >= 33
  ? requireOptionalNativeModule<QuickVoiceModule>('AhorRasoQuickVoice')
  : null;

export const supportsQuickVoiceShortcut = nativeShortcut !== null;

export function useQuickVoiceShortcut(setRestrictedInteraction: (active: boolean) => void) {
  const [open, setOpen] = useState(false);
  const closing = useRef(false);
  const onShortcut = useEffectEvent(() => {
    if (!nativeShortcut?.consumeShortcut() || closing.current) return;
    setRestrictedInteraction(true);
    setOpen(true);
  });
  const onBackground = useEffectEvent(() => {
    if (!closing.current) return;
    closing.current = false;
    setRestrictedInteraction(false);
    setOpen(false);
  });

  useEffect(() => {
    if (!nativeShortcut) return;
    const shortcut = nativeShortcut.addListener('shortcutRequested', () => onShortcut());
    const lifecycle = AppState.addEventListener('change', (state) => {
      if (state === 'background') onBackground();
      if (state === 'active') onShortcut();
    });
    // Read the cold-start action after registering the listener for warm starts.
    queueMicrotask(() => onShortcut());
    void nativeShortcut.registerShortcut().catch(() => {});
    return () => {
      shortcut.remove();
      lifecycle.remove();
    };
  }, []);

  const close = async () => {
    if (!nativeShortcut || closing.current) return;
    closing.current = true;
    const moved = await nativeShortcut.closeShortcut().catch(() => false);
    if (!moved) closing.current = false;
  };

  return { open, close };
}
