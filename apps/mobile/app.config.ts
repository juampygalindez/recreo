import type { ExpoConfig } from 'expo/config';
import { AndroidConfig, withAndroidStyles } from 'expo/config-plugins';

const fonts = '../../node_modules/@expo-google-fonts/asap',
  weights = [
    [400, '400Regular'],
    [500, '500Medium'],
    [600, '600SemiBold'],
    [700, '700Bold'],
    [800, '800ExtraBold'],
  ] as const;
const upright = weights.map(([weight, name]) => ({ path: `${fonts}/${name}/Asap_${name}.ttf`, weight }));
const narrow = (
  [
    [500, '500Medium'],
    [600, '600SemiBold'],
  ] as const
).map(([weight, name]) => ({ path: `${fonts}-condensed/${name}/AsapCondensed_${name}.ttf`, weight }));
const italic = { path: `${fonts}/800ExtraBold_Italic/Asap_800ExtraBold_Italic.ttf`, weight: 800, style: 'italic' as const };

/** Recreo is light even on a phone in dark mode, and so are the calendar and the clock it opens. */
const light = (config: ExpoConfig) =>
  withAndroidStyles(config, c => {
    const app = c.modResults.resources.style?.find(x => x.$.name === 'AppTheme');
    if (!app) throw new Error('AppTheme is missing from styles.xml');
    app.$.parent = 'Theme.AppCompat.Light.NoActionBar';
    c.modResults = AndroidConfig.Styles.assignStylesValue(c.modResults, {
      add: true,
      parent: { name: 'AppTheme', parent: app.$.parent },
      name: 'colorAccent',
      value: '#0d5270',
    });
    return c;
  });

const config = {
  name: 'Recreo',
  slug: 'recreo',
  scheme: 'recreo',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  ios: {
    bundleIdentifier: 'app.recreo.docente',
    supportsTablet: true,
    infoPlist: { CFBundleLocalizations: ['es'], CFBundleDevelopmentRegion: 'es' },
  },
  android: {
    package: 'app.recreo.docente',
    adaptiveIcon: { foregroundImage: './assets/icon-front.png', backgroundColor: '#a6dbea' },
    // Students' names and marks stay out of the phone's cloud copy: the account is the backup
    allowBackup: false,
    // The gallery and camera are only opened through the system pickers
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    'expo-secure-store',
    [
      'expo-font',
      {
        android: {
          fonts: [
            { fontFamily: 'Asap', fontDefinitions: [...upright, italic] },
            { fontFamily: 'Asap Condensed', fontDefinitions: narrow },
          ],
        },
        ios: { fonts: [...upright, italic, ...narrow].map(f => f.path) },
      },
    ],
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 200, backgroundColor: '#a6dbea' }],
    ['expo-notifications', { icon: './assets/notice.png', color: '#0d5270' }],
    ['expo-image-picker', { cameraPermission: 'Para sacarle una foto a la lista de estudiantes.', microphonePermission: false }],
    [
      'expo-build-properties',
      {
        android: {
          // Only to try a release build against a server on this computer
          usesCleartextTraffic: process.env.RECREO_LOCAL === '1',
        },
      },
    ],
  ],
  experiments: { typedRoutes: false, reactCompiler: false },
} satisfies ExpoConfig;
export default light(config);
