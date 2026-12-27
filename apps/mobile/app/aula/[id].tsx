import { useLocalSearchParams } from 'expo-router';
import { useDb } from '../../src/lib/app.tsx';
import { Lost } from '../../src/pages/Lost.tsx';
import { Room } from '../../src/pages/Today.tsx';

export default function RoomScreen() {
  const { id, ver, clase } = useLocalSearchParams<{ id: string; ver?: string; clase?: string }>(),
    course = useDb().get('course', id);
  return course ? <Room course={course} ver={ver || undefined} clase={clase} /> : <Lost />;
}
