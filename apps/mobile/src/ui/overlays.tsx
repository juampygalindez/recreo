import { THEME } from '@recreo/core';
import { useEffect, useRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Scroller, SheetClose, T } from './kit.tsx';

export interface Notice {
  n: number;
  text: string;
  label?: string;
  run?: () => void;
}
/** Everything that opens over a page comes from below, near the thumb. Android's back button closes it. */
export function Sheet({ onClose, toast, children }: { onClose(): void; toast: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, s.shade]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" />
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1, paddingTop: insets.top + 44 }}>
        <View style={s.under} pointerEvents="box-none">
          <SheetClose value={onClose}>
            <Scroller style={s.sheet} contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 22 }]}>
              {children}
            </Scroller>
          </SheetClose>
          {toast}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
/** Height of the bar a page keeps at the bottom, so that messages never cover its keys. */
export const footer = { height: 0 };
export function Toast({ notice, onDone }: { notice: Notice | null; onDone(): void }) {
  const done = useRef(onDone),
    insets = useSafeAreaInsets();
  done.current = onDone;
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => done.current(), notice.label ? 7000 : 4500);
    return () => clearTimeout(t);
  }, [notice]);
  if (!notice) return null;
  return (
    <View pointerEvents="box-none" style={[s.dock, { bottom: Math.max(insets.bottom + 78, footer.height + 12) }]}>
      <View style={s.toast} accessibilityLiveRegion="polite">
        <T color="#fff" size={16} style={{ flexShrink: 1 }}>
          {notice.text}
        </T>
        {notice.label && (
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => {
              const run = notice.run;
              onDone();
              run?.();
            }}
          >
            <T color="#fff" w="700" size={16} style={{ textDecorationLine: 'underline' }}>
              {notice.label}
            </T>
          </Pressable>
        )}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  shade: { backgroundColor: THEME.ink, opacity: 0.6 },
  under: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    flexGrow: 0,
    flexShrink: 1,
    backgroundColor: '#fff',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    elevation: 24,
    shadowColor: '#15233b',
    shadowOpacity: 0.3,
    shadowRadius: 20,
  },
  body: { padding: 18, paddingTop: 14, gap: 14 },
  dock: { position: 'absolute', left: 14, right: 14, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: THEME.ink,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 48,
    elevation: 8,
  },
});
