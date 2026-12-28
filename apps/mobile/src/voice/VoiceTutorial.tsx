import type { S } from '@recreo/core';
import { THEME } from '@recreo/core';
import Storage from 'expo-sqlite/kv-store';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Link, Small, T, Title } from '../ui/kit.tsx';

const SEEN = 'voice.tutorial';
export const tutorialSeen = () => Storage.getItemSync(SEEN) === '1';
export const markTutorialSeen = () => Storage.setItemSync(SEEN, '1');

const Say = ({ text, becomes }: { text: string; becomes?: string }) => (
  <View style={{ backgroundColor: THEME.waterSoft, borderRadius: 14, padding: 14, gap: 2 }}>
    <T w="600">«{text}»</T>
    {!!becomes && <Small>{becomes}</Small>}
  </View>
);

/** Three steps, one idea each. `names` are students of the course in view. */
export function VoiceTutorial({ names, onTry, onSkip }: { names: S[]; onTry(): void; onSkip(): void }) {
  const [step, set] = useState(0);
  const [a = 'Benítez', b = 'Sofía', c = 'Bruno'] = names.map(s => s.first || s.last);
  return (
    <View style={{ gap: 14 }}>
      <Title>Cómo se usa</Title>
      <Small accessibilityLiveRegion="polite">Paso {step + 1} de 3</Small>
      {step === 0 && (
        <>
          <T size={19} w="700">
            Tocá y hablá como le contarías a un colega
          </T>
          <Say text={`${a} ocho, ${b} siete y medio, ${c} no trajo la carpeta`} />
        </>
      )}
      {step === 1 && (
        <>
          <T size={19} w="700">
            Podés decir cosas así
          </T>
          <Say text={`${a} ocho, perdón, nueve`} becomes="Una nota, corregida" />
          <Say text="Los demás siete" becomes="Nota para quienes no tienen" />
          <Say text="Hoy vimos fracciones" becomes="El tema de la clase" />
          <Say text={`${c} no trajo la carpeta`} becomes="Una observación" />
          <Say text="Recordame corregir el viernes" becomes="Un aviso" />
        </>
      )}
      {step === 2 && (
        <>
          <T size={19} w="700">
            Revisás y guardás. Si algo no se entiende, te pregunta.
          </T>
          <T>
            Nada se guarda solo. El reconocedor de tu teléfono pasa la voz a texto. Recreo no guarda el audio. Según el teléfono, el
            reconocimiento puede usar internet.
          </T>
        </>
      )}
      <Btn kind="pri" big text={step === 2 ? 'Probar ahora' : 'Siguiente'} onPress={() => (step === 2 ? onTry() : set(step + 1))} />
      <View style={{ alignItems: 'center' }}>
        <Link text="Saltear" onPress={onSkip} />
      </View>
    </View>
  );
}
