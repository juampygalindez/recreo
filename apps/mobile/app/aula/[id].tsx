import { Redirect, useLocalSearchParams } from 'expo-router';
import { toRoom } from '../../src/lib/app.tsx';

/** The class used to have its own screen: old links still arrive. */
export default function OldRoom() {
  const { id, ver, clase } = useLocalSearchParams<{ id: string; ver?: string; clase?: string }>();
  return <Redirect href={toRoom(id, ver, clase)} />;
}
