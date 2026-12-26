import { useLocalSearchParams } from 'expo-router';
import { Reports } from '../../src/pages/Reports.tsx';

export default () => <Reports q={useLocalSearchParams<{ curso?: string; estudiante?: string; sobre?: string }>()} />;
