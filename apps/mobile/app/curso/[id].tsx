import { useLocalSearchParams } from 'expo-router';
import { useDb } from '../../src/lib/app.tsx';
import { Course } from '../../src/pages/Course.tsx';
import { Lost } from '../../src/pages/Lost.tsx';

export default function CourseScreen() {
  const { id, ...q } = useLocalSearchParams<{ id: string; tab?: string; periodo?: string; nota?: string; de?: string; clase?: string }>(),
    course = useDb().get('course', id);
  return course ? <Course course={course} q={q} /> : <Lost />;
}
