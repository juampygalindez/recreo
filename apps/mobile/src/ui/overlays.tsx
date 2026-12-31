import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Scroller, SHADE, SheetClose, SIDE, STICKER, T } from './kit.tsx';
import { go, isCalm } from './motion.tsx';
import { THEME } from './theme.ts';

export interface Notice {
  n: number;
  text: string;
  label?: string;
  run?: () => void;
}
/** Everything that opens over a page comes from below, near the thumb. Android's back button, the shade and a pull down close it. */
export function Sheet({
  closing,
  bare,
  onClose,
  onGone,
  toast,
  children,
}: {
  /** It was asked to leave: `onGone` is called when it is out of sight. */
  closing: boolean;
  /** The content scrolls by itself and reaches the edges. */
  bare: boolean;
  onClose(): void;
  onGone(): void;
  toast: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets(),
    { height } = useWindowDimensions(),
    at = useRef(new Animated.Value(0)).current,
    pulled = useRef(new Animated.Value(0)).current,
    fn = useRef({ onClose, onGone });
  fn.current = { onClose, onGone };
  useEffect(() => {
    const a = go(at, closing ? 0 : 1, closing ? 190 : 320);
    a.start(({ finished }) => finished && closing && fn.current.onGone());
    return () => a.stop();
  }, [at, closing]);
  const pull = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
        onPanResponderMove: (_, g) => pulled.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => (g.dy > 90 || g.vy > 0.8 ? fn.current.onClose() : go(pulled, 0, 220).start()),
        onPanResponderTerminate: () => go(pulled, 0, 220).start(),
      }),
    [pulled],
  );
  const rise = at.interpolate({ inputRange: [0, 1], outputRange: [isCalm() ? 0 : height * 0.7, 0] });
  return (
    <Modal transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View
        style={[StyleSheet.absoluteFill, s.shade, { opacity: at.interpolate({ inputRange: [0, 1], outputRange: [0, SHADE] }) }]}
      >
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" pointerEvents="box-none" style={{ flex: 1, paddingTop: insets.top + 36 }}>
        <View style={s.under} pointerEvents={closing ? 'none' : 'box-none'}>
          <SheetClose value={onClose}>
            <Animated.View style={[s.sheet, { opacity: isCalm() ? at : 1, transform: [{ translateY: Animated.add(rise, pulled) }] }]}>
              <View {...pull.panHandlers} style={s.grab}>
                <View style={s.grip} />
                <View style={s.holes}>
                  {Array.from({ length: 11 }, (_, i) => (
                    <View key={i} style={s.hole} />
                  ))}
                </View>
              </View>
              {bare ? (
                children
              ) : (
                <Scroller style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 22 }]}>
                  {children}
                </Scroller>
              )}
            </Animated.View>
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
    insets = useSafeAreaInsets(),
    [shown, setShown] = useState(notice),
    v = useRef(new Animated.Value(0)).current;
  done.current = onDone;
  useEffect(() => {
    if (!notice) {
      const a = go(v, 0, 160);
      a.start(({ finished }) => finished && setShown(null));
      return () => a.stop();
    }
    setShown(notice);
    v.setValue(0);
    go(v, 1, 260).start();
    const t = setTimeout(() => done.current(), notice.label ? 7000 : 4500);
    return () => clearTimeout(t);
  }, [notice, v]);
  if (!shown) return null;
  return (
    <View pointerEvents={notice ? 'box-none' : 'none'} style={[s.dock, { bottom: Math.max(insets.bottom + 88, footer.height + 12) }]}>
      <Animated.View
        style={[
          s.toast,
          { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [isCalm() ? 0 : 24, 0] }) }] },
        ]}
        accessibilityLiveRegion="polite"
      >
        <T color={THEME.paper} style={{ flexShrink: 1 }}>
          {shown.text}
        </T>
        {shown.label && (
          <Pressable
            accessibilityRole="button"
            hitSlop={14}
            onPress={() => {
              const run = shown.run;
              onDone();
              run?.();
            }}
          >
            <T color={THEME.greenSoftDown} w="700">
              {shown.label}
            </T>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  shade: { backgroundColor: THEME.ink },
  under: { flex: 1, justifyContent: 'flex-end' },
  /** A leaf of a block, bound by its top. The page behind is of the same paper: the card of the binding parts them. */
  sheet: { flexShrink: 1, backgroundColor: THEME.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  grab: { height: 44, alignItems: 'center', paddingTop: 8, gap: 10, marginBottom: 12, backgroundColor: THEME.ground2 },
  holes: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20 },
  hole: { width: 9, height: 9, borderRadius: 9, backgroundColor: THEME.ink },
  grip: { width: 40, height: 5, borderRadius: 3, backgroundColor: THEME.ink2 },
  body: { paddingHorizontal: SIDE, gap: 20 },
  dock: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    ...STICKER,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: THEME.ink,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minHeight: 50,
  },
});
