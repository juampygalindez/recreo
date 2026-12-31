import type { C, S, Store, VoiceItem } from '@recreo/core';
import {
  assessments,
  bestHeard,
  casualName,
  courses,
  EVENTS,
  fullName,
  groupName,
  noteKind,
  parseVoice,
  plural,
  saveVoice,
  shortDate,
  students,
  voiceHints,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { Btn, Chips, CourseTile, Icon, IconBtn, Input, Labeled, Link, Select, Small, T, Title, Tools } from '../ui/kit.tsx';
import { KindMark } from '../ui/kinds.tsx';
import { Face } from '../ui/Maps.tsx';
import { Press, useCalm } from '../ui/motion.tsx';
import { THEME } from '../ui/theme.ts';
import { useSpeech } from './useSpeech.ts';
import { markTutorialSeen, Say, tutorialSeen, VoiceTutorial } from './VoiceTutorial.tsx';

const MIC = 88;
/** What was said and not saved, by the course the sheet was opened on: closing it by mistake loses nothing. */
const unsaved = new WeakMap<Store, Map<string, { text: string; chosen: string | null }>>();
const keptIn = (db: Store) => {
  const m = unsaved.get(db) ?? new Map<string, { text: string; chosen: string | null }>();
  unsaved.set(db, m);
  return m;
};
/** Position and words, so that taking one away never hides a different one after an edit. */
const same = (x: VoiceItem) => `${x.key}|${x.kind}|${x.said}`;

/** The sign of the day or the state of a content, drawn like the mark of an event. */
function SignMark({ sign }: { sign: VoiceItem['sign'] }) {
  const icon = ({ plus: 'plus', minus: 'minus', done: 'check', todo: 'flag', none: 'pencil' } as const)[
    sign as 'plus' | 'minus' | 'done' | 'todo' | 'none'
  ];
  return (
    <View style={s.sign}>
      {icon ? (
        <Icon name={icon} size={18} color={THEME.green} />
      ) : (
        <T size={16} w="700" color={THEME.green}>
          P
        </T>
      )}
    </View>
  );
}

/** One line of what will be written, with its value large enough to check at a glance. */
function Item({
  item,
  course,
  onRemove,
  onPick,
}: {
  item: VoiceItem;
  course: C | null;
  onRemove(): void;
  onPick(key: string, value: string): void;
}) {
  const { kind, student, problem, choices, choiceKey, date } = item,
    note = kind === 'note' ? noteKind(item.detail) : undefined,
    signed = kind === 'work' || kind === 'content',
    // Marks, the roll, the daily record and contents come as "who: what"
    cut = signed || kind === 'mark' || kind === 'absent' || kind === 'late' ? item.title.lastIndexOf(': ') : -1;
  let who = item.title,
    value = item.detail,
    more = '';
  if (cut >= 0) {
    const v = item.title.slice(cut + 2);
    [who, value, more] = [item.title.slice(0, cut), v[0]!.toUpperCase() + v.slice(1), item.detail];
  } else if (kind === 'note') more = note ? EVENTS[note].name : 'Observación';
  else if (kind !== 'topic') [who, value] = [item.detail, item.title];
  const figure = kind === 'mark' && value.length <= 4;
  return (
    <>
      <View style={s.line}>
        {student ? (
          <Face id={student.id} size={48} />
        ) : item.options || kind === 'reminder' || !course ? (
          <View style={s.mark}>
            <Icon name={item.options ? 'help' : kind === 'reminder' ? 'calendar' : 'alert'} color={THEME.ink2} />
          </View>
        ) : (
          <CourseTile name={groupName(course)} color={course.color} />
        )}
        <View style={s.words}>
          <T size={14} w="600" color={THEME.ink2}>
            {who}
          </T>
          <View style={s.value}>
            {kind === 'note' && <KindMark kind={note} size={30} />}
            {signed && <SignMark sign={item.sign} />}
            <T size={figure ? 30 : 20} w="700" wide={figure} style={{ flexShrink: 1 }}>
              {value}
            </T>
          </View>
          {!!more && <Small color={problem ? THEME.green : THEME.ink2}>{more}</Small>}
          {!!date && course && (
            <Small color={THEME.green}>
              {groupName(course)} {course.subject}, {shortDate(date)}
            </Small>
          )}
          {!!problem && <Small color={THEME.green}>{problem}</Small>}
        </View>
        <IconBtn icon="close" label={`Quitar ${item.title}`} onPress={onRemove} />
      </View>
      {!student && item.options && (
        <View style={s.options}>
          {item.options.map(o => (
            <Choice key={o.id} text={casualName(o)} onPress={() => onPick(item.key, o.id)} />
          ))}
        </View>
      )}
      {problem && choices && choiceKey && (
        <View style={s.options}>
          {choices.map(([id, name]) => (
            <Choice key={id} text={name} onPress={() => onPick(choiceKey, id)} />
          ))}
        </View>
      )}
    </>
  );
}

const Choice = ({ text, onPress }: { text: string; onPress(): void }) => (
  <Press accessibilityLabel={text} onPress={onPress} style={s.option} down={{ backgroundColor: THEME.greenSoft }}>
    <T w="700" center>
      {text}
    </T>
  </Press>
);

/** What was not understood: one touch says what it is, and nothing has to be said again. */
function Loose({
  text,
  list,
  topic,
  onPick,
  onDrop,
}: {
  text: string;
  list: S[];
  topic: boolean;
  onPick(what: string): void;
  onDrop(): void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <View style={s.line}>
        <View style={s.words}>
          <Small color={THEME.green}>¿Qué es esto?</Small>
          <T size={20} w="700">
            {text}
          </T>
        </View>
        <IconBtn icon="close" label={`Descartar ${text}`} onPress={onDrop} />
      </View>
      <View style={s.options}>
        {topic && <Choice text="Tema de hoy" onPress={() => onPick('topic')} />}
        <Choice text="Recordatorio" onPress={() => onPick('reminder')} />
      </View>
      {list.length > 0 && (
        <Select
          label="De un estudiante"
          value=""
          options={[['', 'De un estudiante…'] as const, ...list.map(x => [x.id, fullName(x)] as const)]}
          onPick={v => v && onPick(String(v))}
        />
      )}
    </View>
  );
}

/** Round. Red and breathing while it listens; stopped, it is still, in the green of the rest, and offers to talk. */
function Mic({ listening, level, onPress }: { listening: boolean; level: Animated.Value; onPress(): void }) {
  const calm = useCalm(),
    breath = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    breath.setValue(0);
    if (!listening || calm) return;
    const half = (toValue: number) =>
        Animated.timing(breath, { toValue, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      loop = Animated.loop(Animated.sequence([half(1), half(0)]));
    loop.start();
    return () => loop.stop();
  }, [listening, calm, breath]);
  return (
    <View style={{ alignItems: 'center', gap: 4 }}>
      <View style={s.stage}>
        {listening && (
          <Animated.View style={[s.ring, { transform: [{ scale: level.interpolate({ inputRange: [0, 1], outputRange: [1.1, 1.5] }) }] }]} />
        )}
        <Animated.View style={{ transform: [{ scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.09] }) }] }}>
          <Press
            accessibilityLabel={listening ? 'Dejar de escuchar' : 'Hablar'}
            onPress={onPress}
            give={0.92}
            style={[s.mic, listening && { backgroundColor: THEME.red }]}
            down={{ backgroundColor: listening ? THEME.redDown : THEME.greenDown }}
          >
            <Icon name={listening ? 'stop' : 'mic'} size={38} color={THEME.paper} />
          </Press>
        </Animated.View>
      </View>
      <T w="700" color={listening ? THEME.red : THEME.ink2} accessibilityLiveRegion="polite">
        {listening ? 'Te escucho' : 'Tocá para hablar'}
      </T>
      {listening && <Small>Tocá para terminar</Small>}
    </View>
  );
}

export function VoiceSheet({ course }: { course: string | null }) {
  const db = useDb(),
    { now, close, toast } = useApp();
  const [from] = useState(() => parseVoice(db, '', course, now).course?.id ?? ''),
    [before] = useState(() => keptIn(db).get(from)),
    saved = useRef(false);
  const [tutorial, setTutorial] = useState(() => !tutorialSeen()),
    [text, setText] = useState(before?.text ?? ''),
    [chosen, setChosen] = useState(before ? before.chosen : course),
    [of, setOf] = useState<string | null>(null),
    [picks, setPicks] = useState<Record<string, string>>({}),
    [removed, setRemoved] = useState<string[]>([]);

  const view = parseVoice(db, '', chosen, now).course;
  const speech = useSpeech(voiceHints(db, view), heard =>
    setText(t => {
      const said = bestHeard(db, t, heard, chosen, now);
      return t ? `${t} ${said}` : said;
    }),
  );
  const shown = [text, speech.live].filter(Boolean).join(' ');
  const rev = db.rev;
  const draft = useMemo(() => parseVoice(db, shown, chosen, now, of, picks), [db, rev, shown, chosen, now, of, picks]);
  const c = draft.course,
    items = draft.items.filter(x => !removed.includes(same(x))),
    ready = items.filter(x => x.write),
    pending = items.length - ready.length;
  const all = courses(db),
    subjects = new Set(all.map(x => x.subject)).size > 1;

  useEffect(() => {
    if (shown && !saved.current) keptIn(db).set(from, { text: shown, chosen });
    else keptIn(db).delete(from);
  }, [db, from, shown, chosen]);

  // Listens by itself once the permission is there; asking for it is left to a touch
  useEffect(() => {
    if (tutorial) return;
    let gone = false;
    void ExpoSpeechRecognitionModule.getPermissionsAsync()
      .then(p => {
        if (p.granted && !gone) void speech.start();
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
    // Only when the sheet opens
  }, []);

  if (tutorial) {
    const done = () => {
      markTutorialSeen();
      setTutorial(false);
    };
    return (
      <VoiceTutorial
        names={c ? students(db, c) : []}
        onSkip={done}
        onTry={() => {
          done();
          void speech.start();
        }}
      />
    );
  }

  const save = () => {
    saved.current = true;
    keptIn(db).delete(from);
    speech.discard();
    const n = saveVoice(db, ready);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
    toast(plural(n, 'cosa guardada.', 'cosas guardadas.'), true);
  };

  const erase = () => {
      speech.discard();
      setText('');
      setPicks({});
      setRemoved([]);
    },
    listen = () => {
      Keyboard.dismiss();
      void speech.start();
    };
  // Three moments: nothing said yet, the words as they are spoken, and what was understood
  const hearing = !!shown && speech.listening,
    understood = !!shown && !speech.listening,
    loose = draft.loose.filter(x => !removed.includes(x.key)),
    doubts = items.filter(x => !x.write),
    open = doubts.length + loose.length,
    summary = items.length
      ? `Entendí ${plural(items.length, 'cosa', 'cosas')}${pending ? `, ${pending} sin resolver` : ''}.`
      : loose.length
        ? 'Decime qué es y lo guardo.'
        : 'Todavía no entendí nada para guardar.';
  const [a = 'Sofía', b = 'Bruno'] = c ? students(db, c).map(x => x.first || x.last) : [];
  const line = (x: VoiceItem) => (
    <Item
      item={x}
      course={c}
      onRemove={() => setRemoved(r => [...r, same(x)])}
      onPick={(key, value) => setPicks(p => ({ ...p, [key]: value }))}
    />
  );

  return (
    <View style={{ gap: 16 }}>
      <Title>Anotar</Title>
      {all.length > 1 && c && (
        <Chips
          label="Curso"
          value={c.id}
          items={all.map(x => ({ id: x.id, text: subjects ? `${groupName(x)} ${x.subject}` : groupName(x), color: x.color }))}
          onPick={id => {
            setChosen(id);
            setOf(null);
            setRemoved([]);
            setPicks({ course: id });
          }}
        />
      )}

      {!shown && (
        <View>
          <Small style={{ paddingBottom: 8 }}>Podés decir, por ejemplo</Small>
          <Say text={`${a} ocho, ${b} siete y medio`} />
          <Say text={`${a} trabajó, ${b} no trabajó`} />
          <Say text="Hoy vimos el capítulo 3" />
        </View>
      )}
      {hearing && (
        <Pressable accessibilityRole="button" accessibilityHint="Deja de escuchar para corregir" onPress={speech.stop} style={s.live}>
          <T size={shown.length < 90 ? 30 : 20} w="700">
            {shown}
          </T>
          <Small accessibilityLiveRegion="polite">{summary}</Small>
        </Pressable>
      )}
      {(!shown || speech.listening) && (
        <Mic listening={speech.listening} level={speech.level} onPress={() => (speech.listening ? speech.stop() : listen())} />
      )}

      {speech.trouble && (
        <View style={s.trouble} accessibilityLiveRegion="assertive">
          <T color={THEME.red}>{speech.trouble.text}</T>
          {speech.trouble.settings && <Btn text="Abrir ajustes" onPress={() => void Linking.openSettings()} />}
        </View>
      )}

      {!hearing && (
        <Input
          accessibilityLabel="Lo que dijiste. Se puede corregir o escribir"
          placeholder="O escribilo acá"
          multiline
          value={shown}
          onFocus={speech.stop}
          onChangeText={v => {
            speech.discard();
            setText(v);
          }}
          style={{ textAlignVertical: 'top' }}
        />
      )}

      {understood && (
        <>
          <View style={s.between}>
            <Small accessibilityLiveRegion="polite" style={{ flexShrink: 1 }}>
              {summary}
            </Small>
            <Link text="Borrar y empezar de nuevo" icon="close" onPress={erase} />
          </View>
          {c && draft.items.some(x => x.kind === 'mark') && assessments(db, c.id).length > 0 && (
            <Labeled label="Las notas van a">
              <Select
                label="Las notas van a"
                value={draft.of?.id ?? ''}
                options={assessments(db, c.id).map(x => [x.id, x.name] as const)}
                onPick={v => setOf(String(v))}
              />
            </Labeled>
          )}
          {open > 0 && (
            <View style={s.doubts}>
              {doubts.map((x, i) => (
                <View key={same(x)} style={[s.row, i > 0 && s.ruled]}>
                  {line(x)}
                </View>
              ))}
              {loose.map((x, i) => (
                <View key={x.key} style={[s.row, i + doubts.length > 0 && s.ruled]}>
                  <Loose
                    text={x.text}
                    list={c ? students(db, c) : []}
                    topic={!!c}
                    onPick={what => setPicks(p => ({ ...p, [x.key]: what }))}
                    onDrop={() => setRemoved(r => [...r, x.key])}
                  />
                </View>
              ))}
            </View>
          )}
          {ready.length > 0 && (
            <View>
              {ready.map(x => (
                <View key={same(x)} style={[s.row, s.ruled]}>
                  {line(x)}
                </View>
              ))}
            </View>
          )}
          <Tools>
            <Btn
              kind="pri"
              big
              text={ready.length ? `Guardar ${plural(ready.length, 'cosa', 'cosas')}` : 'Guardar'}
              disabled={!ready.length}
              onPress={save}
              style={{ flexGrow: 1 }}
            />
            <Btn big icon="mic" text="Seguir dictando" onPress={listen} style={{ flexGrow: 1 }} />
          </Tools>
        </>
      )}

      {!hearing && (
        <View style={{ alignItems: 'center' }}>
          <Link
            text="Cómo se usa"
            icon="help"
            onPress={() => {
              speech.stop();
              setTutorial(true);
            }}
          />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  stage: { width: MIC * 1.5, height: MIC * 1.5, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: MIC, height: MIC, borderRadius: MIC / 2, backgroundColor: THEME.redSoft },
  mic: { width: MIC, height: MIC, borderRadius: MIC / 2, backgroundColor: THEME.green, alignItems: 'center', justifyContent: 'center' },
  live: { minHeight: 120, justifyContent: 'flex-end', gap: 8 },
  trouble: { backgroundColor: THEME.redSoft, borderRadius: 14, padding: 16, gap: 12 },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  doubts: { backgroundColor: THEME.greenSoft, borderRadius: 14, paddingHorizontal: 12 },
  row: { paddingVertical: 12, gap: 12 },
  ruled: { borderTopWidth: 1, borderColor: THEME.ground2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1, gap: 2 },
  value: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sign: { width: 30, height: 30, borderRadius: 30, backgroundColor: THEME.greenSoft, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 48, height: 48, borderRadius: 24, backgroundColor: THEME.ground2, alignItems: 'center', justifyContent: 'center' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    flexGrow: 1,
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: THEME.green,
    backgroundColor: THEME.paper,
  },
});
