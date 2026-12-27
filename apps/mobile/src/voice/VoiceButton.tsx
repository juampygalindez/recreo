import { useApp } from '../lib/app.tsx';
import { Btn } from '../ui/kit.tsx';

/** Opens the voice sheet from any screen. */
export function VoiceButton({ course, label, big }: { course?: string; label: string; big?: boolean }) {
  const { act } = useApp();
  return <Btn icon="mic" text={label} onPress={() => act({ do: 'voice', ...(course ? { course } : {}) })} {...(big ? { big } : {})} />;
}
