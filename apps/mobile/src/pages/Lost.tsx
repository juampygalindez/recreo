import { router } from 'expo-router';
import { Big, Screen } from '../ui/Frame.tsx';
import { Btn } from '../ui/kit.tsx';

export const Lost = () => (
  <Screen back field={<Big sub="Puede que ese curso se haya eliminado, o que el enlace esté mal escrito.">Acá no hay nada</Big>}>
    <Btn kind="pri" big text="Volver a la agenda" onPress={() => router.dismissTo('/')} />
  </Screen>
);
