import { useLocalSearchParams } from 'expo-router';
import { useDb } from '../../src/lib/app.tsx';
import { Contents } from '../../src/pages/Contents.tsx';
import { Lost } from '../../src/pages/Lost.tsx';

export default function ContentsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    course = useDb().get('course', id);
  return course ? <Contents course={course} /> : <Lost />;
}
