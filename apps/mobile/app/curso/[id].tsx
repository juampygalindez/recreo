import { Redirect, useLocalSearchParams } from 'expo-router';
import { useDb } from '../../src/lib/app.tsx';
import { Course, type Query } from '../../src/pages/Course.tsx';
import { Lost } from '../../src/pages/Lost.tsx';

export default function CourseScreen() {
  const { id, ...q } = useLocalSearchParams<{ id: string } & Record<keyof Query, string>>(),
    course = useDb().get('course', id);
  if (!course) return <Lost />;
  // The summary of a course lives with the other statistics
  if (q.tab === 'resumen') return <Redirect href={{ pathname: '/estadisticas', params: { curso: id } }} />;
  return <Course course={course} q={q} />;
}
