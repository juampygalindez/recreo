import type { C, IconName, NoteKind } from '@recreo/core';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { courseUrl, useApp } from '../lib/app.tsx';
import { Icon, Peel, RADIUS, STICKER, T } from '../ui/kit.tsx';
import { Press } from '../ui/motion.tsx';
import { THEME } from '../ui/theme.ts';
import { LogSheet } from './LogSheet.tsx';

/**
 * What a teacher notes ten times a day, each under the thumb and always in the same place.
 * Only one key changes: in the diary it goes to the marks, which a course already has as a part of its own.
 */
export function Pad({ course: c, pick = false, marks = false }: { course: C; pick?: boolean; marks?: boolean }) {
  const { show, act } = useApp(),
    log = (kind: NoteKind) => show(<LogSheet course={c.id} kind={kind} pick={pick} />, true),
    key = (text: string, label: string, icon: IconName, tilt: number, onPress: () => void, red = false) => (
      <Press
        accessibilityLabel={label}
        onPress={onPress}
        give={0.94}
        tilt={tilt}
        style={[s.key, red && { backgroundColor: THEME.redSoft }]}
        down={{ backgroundColor: red ? THEME.redSoftDown : THEME.greenSoftDown }}
      >
        <Icon name={icon} color={red ? THEME.red : THEME.green} />
        <T narrow size={14} w="600" numberOfLines={2} maxFontSizeMultiplier={1}>
          {text}
        </T>
      </Press>
    );
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Press
        accessibilityLabel="Anotar quién participó o ganó un punto extra"
        onPress={() => log('good')}
        give={0.95}
        tilt={-1.2}
        style={s.hand}
        down={{ backgroundColor: THEME.greenSoftDown }}
      >
        <Icon name="hand" size={40} color={THEME.green} />
        <View>
          <T size={20} w="700" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
            Participó
          </T>
          <T size={14} maxFontSizeMultiplier={1.15}>
            o punto extra
          </T>
        </View>
        <Peel />
      </Press>
      <View style={{ flex: 2.1, gap: 10 }}>
        <View style={s.keys}>
          {key('No entregó', 'Anotar quién no entregó', 'noFile', 1.2, () => log('missing'))}
          {key('Conducta', 'Anotar un llamado de atención', 'alert', -1, () => log('conduct'), true)}
        </View>
        <View style={s.keys}>
          {marks
            ? key('Nota', 'Poner una nota', 'pencil', -0.8, () => router.navigate(courseUrl(c.id, 'notas')))
            : key('Le cuesta', 'Anotar a quién le cuesta el tema', 'help', -0.8, () => log('help'))}
          {key('Dictar', 'Dictar o escribir otra cosa', 'mic', 1, () => act({ do: 'voice', ...(pick ? {} : { course: c.id }) }))}
        </View>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  hand: {
    ...STICKER,
    flex: 1,
    borderRadius: RADIUS,
    backgroundColor: THEME.greenSoft,
    padding: 12,
    justifyContent: 'space-between',
    gap: 8,
  },
  keys: { flexDirection: 'row', gap: 10 },
  key: {
    ...STICKER,
    flex: 1,
    minHeight: 76,
    borderRadius: RADIUS,
    backgroundColor: THEME.greenSoft,
    paddingHorizontal: 5,
    paddingVertical: 10,
    justifyContent: 'space-between',
    gap: 4,
  },
});
