import { router } from 'expo-router';
import { Screen } from '../ui/Frame.tsx';
import { Btn, Head } from '../ui/kit.tsx';

export const Lost = () => (
  <Screen back>
    <Head title="Acá no hay nada" sub="Puede que ese curso se haya eliminado, o que el enlace esté mal escrito." />
    <Btn kind="pri" text="Volver a Hoy" onPress={() => router.dismissTo('/')} />
  </Screen>
);
