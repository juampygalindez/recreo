import type { ExpoConfig } from 'expo/config';
import { AndroidConfig, withAndroidStyles } from 'expo/config-plugins';

const cut = (file: string, weight: number) => ({ path: `./assets/fonts/${file}-${weight}.ttf`, weight }),
  upright = [400, 500, 600, 700, 800].map(w => cut('Archivo', w)),
  wide = [cut('ArchivoExpanded', 800)],
  narrow = [cut('ArchivoCondensed', 600)];

const microphone = 'Para anotar notas, temas y avisos hablando.';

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
      value: '#2342a6',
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
    adaptiveIcon: { foregroundImage: './assets/icon-front.png', backgroundColor: '#2342a6' },
    // Students' names and marks stay out of the phone's cloud copy: the account is the backup
    allowBackup: false,
    // The gallery and camera are only opened through the system pickers. The microphone is for dictating notes.
    blockedPermissions: ['android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'],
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
            { fontFamily: 'Archivo', fontDefinitions: upright },
            { fontFamily: 'Archivo Expanded', fontDefinitions: wide },
              { fontFamily: 'Archivo Condensed', fontDefinitions: narrow },
          ],
        },
        ios: { fonts: [...upright, ...wide, ...narrow].map(f => f.path) },
      },
    ],
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 200, backgroundColor: '#2342a6' }],
    ['expo-notifications', { icon: './assets/notice.png', color: '#2342a6' }],
    // `microphonePermission: false` here would block the microphone that dictating needs
    ['expo-image-picker', { cameraPermission: 'Para sacarle una foto a la lista de estudiantes.', microphonePermission: microphone }],
    [
      'expo-speech-recognition',
      {
        microphonePermission: microphone,
        speechRecognitionPermission: 'Para pasar a texto lo que dictás. Recreo no guarda el audio.',
        androidSpeechServicePackages: ['com.google.android.googlequicksearchbox', 'com.google.android.tts', 'com.google.android.as'],
      },
    ],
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
