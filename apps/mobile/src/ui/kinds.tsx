import type { IconName, NoteKind } from '@recreo/core';
import { View } from 'react-native';
import { Icon } from './kit.tsx';
import { THEME } from './theme.ts';

const PEN = { bg: THEME.greenSoft, fg: THEME.green };
/** How each kind of event looks. The drawing tells them apart; red is only for a warning. */
export const KIND: Record<NoteKind, { icon: IconName; bg: string; fg: string; short: string }> = {
  good: { icon: 'hand', ...PEN, short: 'Participó' },
  extra: { icon: 'plus', ...PEN, short: 'Extra' },
  missing: { icon: 'noFile', ...PEN, short: 'No entregó' },
  conduct: { icon: 'alert', bg: THEME.redSoft, fg: THEME.red, short: 'Conducta' },
  help: { icon: 'help', ...PEN, short: 'Le cuesta' },
};
/** The mark of an event, in a round token. Without a kind it is a plain observation. */
export function KindMark({ kind, size = 32 }: { kind: NoteKind | undefined; size?: number }) {
  const k = kind ? KIND[kind] : { icon: 'pencil' as const, bg: THEME.ground2, fg: THEME.ink2 };
  return (
    <View style={{ width: size, height: size, borderRadius: size, backgroundColor: k.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={k.icon} size={size * 0.6} color={k.fg} />
    </View>
  );
}
