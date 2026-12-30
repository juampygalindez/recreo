import type { C } from '@recreo/core';
import { courseName } from '@recreo/core';
import { Big, Screen } from '../ui/Frame.tsx';

export const Contents = ({ course: c }: { course: C }) => (
  <Screen back field={<Big sub={courseName(c)}>Contenidos</Big>}>
    {null}
  </Screen>
);
