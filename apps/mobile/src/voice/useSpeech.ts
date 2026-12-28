/**
 * The phone's own recognizer, kept listening until the teacher stops. Android ends a session after a silence:
 * what was heard is handed over and a new session starts. Only text comes out; no audio is kept.
 */
import { ExpoSpeechRecognitionModule as Speech, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState } from 'react-native';

export interface Trouble {
  text: string;
  /** The way out is in the phone's settings. */
  settings?: boolean;
}
const SPANISH = ['es-AR', 'es-US', 'es-ES'];
const TROUBLE = {
  denied: { text: 'No tengo permiso para usar el micrófono. Activalo en los ajustes, o escribí abajo.', settings: true },
  none: {
    text: 'Tu teléfono no tiene reconocimiento de voz. Activá «Speech Recognition & Synthesis» de Google en Play Store, o escribí abajo.',
  },
  offline: { text: 'Sin internet no te puedo escuchar. Probá cuando tengas señal, o escribí abajo.' },
  nothing: { text: 'No escuché nada. Acercá el teléfono y tocá el micrófono de nuevo.' },
  busy: { text: 'El micrófono está ocupado. Cerrá la otra app que lo usa y tocá de nuevo.' },
  language: { text: 'Tu teléfono no reconoce español. Agregalo en los ajustes de voz de Google, o escribí abajo.' },
  other: { text: 'Se cortó la escucha. Tocá el micrófono para seguir, o escribí abajo.' },
} satisfies Record<string, Trouble>;

/** The Spanish model installed in the phone, if there is one: then nothing leaves it. */
async function onDevice(): Promise<string | null> {
  try {
    if (!Speech.supportsOnDeviceRecognition()) return null;
    const { installedLocales } = await Speech.getSupportedLocales({});
    const has = installedLocales.map(l => l.replace('_', '-'));
    return SPANISH.find(l => has.includes(l)) ?? has.find(l => l.startsWith('es-')) ?? null;
  } catch {
    return null;
  }
}

/** `onHeard` gets the ways the same words may have sounded, the likeliest first. */
export function useSpeech(hints: string[], onHeard: (heard: string[]) => void) {
  const [listening, setListening] = useState(false),
    [live, setLive] = useState(''),
    [trouble, setTrouble] = useState<Trouble | null>(null);
  const level = useRef(new Animated.Value(0)).current;
  const s = useRef({
    /** The teacher wants to be heard. */
    wanted: false,
    /** A session of the recognizer is open. */
    open: false,
    /** The next "end" belongs to a session that was thrown away. */
    stale: false,
    /** Not yet final. */
    interim: '',
    others: [] as string[],
    heard: false,
    heardNow: false,
    silent: 0,
    retries: 0,
    local: null as string | null,
    lang: 0,
    still: false,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    out: undefined as ReturnType<typeof setTimeout> | undefined,
  }).current;
  const latest = useRef({ hints, onHeard });
  latest.current = { hints, onHeard };

  /** Hands over what was heard and is still not final, once. */
  const flush = useCallback(() => {
    const text = s.interim.trim();
    const heard = [text, ...s.others.map(o => o.trim())].filter(Boolean);
    s.interim = '';
    s.others = [];
    setLive('');
    if (text) latest.current.onHeard(heard);
  }, [s]);
  const rest = useCallback(() => {
    s.wanted = false;
    clearTimeout(s.timer);
    setListening(false);
    level.setValue(0);
  }, [s, level]);
  const fail = useCallback(
    (t: Trouble) => {
      flush();
      rest();
      setTrouble(t);
    },
    [flush, rest],
  );
  const abort = useCallback(() => {
    clearTimeout(s.out);
    if (!s.open) return;
    s.open = false;
    s.stale = true;
    Speech.abort();
  }, [s]);
  const begin = useCallback(() => {
    if (!s.wanted) return;
    s.open = true;
    s.heardNow = false;
    try {
      Speech.start({
        lang: s.local ?? SPANISH[s.lang]!,
        interimResults: true,
        continuous: true,
        maxAlternatives: 5,
        contextualStrings: latest.current.hints,
        requiresOnDeviceRecognition: !!s.local,
        volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
      });
    } catch {
      fail(TROUBLE.other);
    }
  }, [s, fail]);
  const again = useCallback(
    (wait: number) => {
      clearTimeout(s.timer);
      s.timer = setTimeout(begin, wait);
    },
    [s, begin],
  );

  const start = useCallback(async () => {
    if (s.wanted) return;
    s.wanted = true;
    setTrouble(null);
    setListening(true);
    try {
      if (!Speech.isRecognitionAvailable() && !Speech.supportsOnDeviceRecognition()) return fail(TROUBLE.none);
      const permission = await Speech.requestPermissionsAsync();
      if (!permission.granted) return fail(TROUBLE.denied);
      s.local = await onDevice();
    } catch {
      return fail(TROUBLE.other);
    }
    Object.assign(s, { heard: false, silent: 0, retries: 0, lang: 0 });
    begin();
  }, [s, begin, fail]);
  /** Keeps what was said: the recognizer still sends its last words. */
  const stop = useCallback(() => {
    if (!s.wanted) return;
    rest();
    if (!s.open) return flush();
    Speech.stop();
    // Some recognizers never answer a stop
    clearTimeout(s.out);
    s.out = setTimeout(() => {
      flush();
      abort();
    }, 2000);
  }, [s, rest, flush, abort]);
  /** Drops the session: what is on screen was already taken by the text field. */
  const discard = useCallback(() => {
    s.interim = '';
    s.others = [];
    setLive('');
    rest();
    abort();
  }, [s, rest, abort]);

  useSpeechRecognitionEvent('result', e => {
    if (!s.open) return;
    const text = e.results[0]?.transcript ?? '';
    if (text.trim()) {
      s.heard = s.heardNow = true;
      s.silent = s.retries = 0;
    }
    s.interim = text;
    s.others = e.results.slice(1).map(r => r.transcript);
    if (e.isFinal) flush();
    else setLive(text.trim());
  });
  useSpeechRecognitionEvent('volumechange', e => {
    if (!s.wanted || s.still) return;
    // -2 to 10, and nothing audible below 0
    Animated.timing(level, { toValue: Math.min(1, Math.max(0, e.value / 8)), duration: 100, useNativeDriver: true }).start();
  });
  useSpeechRecognitionEvent('error', e => {
    if (e.error === 'aborted' || !s.wanted) return;
    switch (e.error) {
      case 'no-speech':
      case 'speech-timeout':
        return;
      case 'language-not-supported':
        // The installed model was refused: the network one, then the next Spanish
        if (s.local) s.local = null;
        else if (s.lang < SPANISH.length - 1) s.lang++;
        else return fail(TROUBLE.language);
        // That session does not count as silence
        s.silent = -1;
        return;
      case 'network':
        return fail(TROUBLE.offline);
      case 'not-allowed':
        return fail(TROUBLE.denied);
      case 'service-not-allowed':
        return fail(TROUBLE.none);
      case 'busy':
      case 'client':
      case 'too-many-requests':
        if (++s.retries > 2) return fail(TROUBLE.busy);
        s.silent = -1;
        return;
      case 'audio-capture':
        return fail(TROUBLE.busy);
      default:
        return fail(TROUBLE.other);
    }
  });
  useSpeechRecognitionEvent('end', () => {
    if (s.stale) {
      s.stale = false;
      return;
    }
    if (!s.open) return;
    s.open = false;
    clearTimeout(s.out);
    flush();
    if (!s.wanted) return;
    s.silent = s.heardNow ? 0 : s.silent + 1;
    // It does not listen forever to an empty corridor
    if (s.silent < (s.heard ? 3 : 2)) return again(s.retries ? 700 : 150);
    if (s.heard) rest();
    else fail(TROUBLE.nothing);
  });

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(v => (s.still = v));
    const away = AppState.addEventListener('change', state => {
      if (state !== 'background' || !s.wanted) return;
      flush();
      rest();
      abort();
    });
    return () => {
      away.remove();
      s.wanted = false;
      clearTimeout(s.timer);
      clearTimeout(s.out);
      if (s.open) Speech.abort();
    };
  }, [s, flush, rest, abort]);

  return { listening, live, trouble, level, start, stop, discard };
}
