import { useLocalSearchParams } from 'expo-router';
import { Statistics } from '../../src/pages/Statistics.tsx';

export default () => <Statistics q={useLocalSearchParams<{ curso?: string }>()} />;
