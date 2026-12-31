import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

interface CurlProps extends ViewProps {
  /** 1 rolls the leaf away over the wire, -1 unrolls it back, 0 leaves it flat. */
  way: number;
  duration: number;
  /** The colour of its back. */
  paper: string;
  onTurned?: () => void;
}
/** A leaf that bends like paper (`modules/page-curl`). Only from Android 13 on: elsewhere it is null and the leaf turns stiff. */
export const Curl: ComponentType<CurlProps> | null = requireOptionalNativeModule<{ available: boolean }>('PageCurl')?.available
  ? requireNativeView<CurlProps>('PageCurl')
  : null;
