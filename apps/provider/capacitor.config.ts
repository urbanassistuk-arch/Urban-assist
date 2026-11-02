import type { CapacitorConfig } from '@capacitor/cli';

// Origin is chosen only by CAPACITOR_ENV; NODE_ENV leaks in from unrelated tooling.
const isProduction = process.env.CAPACITOR_ENV === 'production';
const localDevUrl = process.env.CAPACITOR_DEV_URL || 'http://10.0.2.2:3001';
const productionUrl = 'https://provider.urbanassist.co.uk';

const config: CapacitorConfig = {
  appId: 'uk.co.urbanassist.provider',
  appName: 'Urban Assist Pro',
  webDir: 'public',
  bundledWebRuntime: false,
  server: {
    // Hosted shell: load from remote production origin or local Android emulator bridge
    url: isProduction ? productionUrl : localDevUrl,
    cleartext: !isProduction,
    allowNavigation: [
      'provider.urbanassist.co.uk',
      '*.urbanassist.co.uk',
      '*.supabase.co',
      '*.firebaseapp.com',
      '*.googleapis.com',
      '*.stripe.com',
    ],
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: !isProduction,
    backgroundColor: '#F9F9F9',
    // Required by @capacitor-community/background-geolocation: with the modern
    // bridge, location callbacks stop ~5 min after the app is backgrounded
    // (e.g. while the provider navigates in Google Maps). See plugin README +
    // capacitor-community/background-geolocation#89.
    useLegacyBridge: true,
    buildOptions: {
      keystorePath: process.env.KEYSTORE_PATH,
      keystorePassword: process.env.KEYSTORE_PASSWORD,
      keystoreAlias: process.env.KEY_ALIAS,
      keystoreAliasPassword: process.env.KEY_PASSWORD,
      releaseType: 'APK',
    },
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2500,
      launchAutoHide: true, // nothing calls SplashScreen.hide(); false would pin the splash forever
      backgroundColor: '#092634',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    Keyboard: {
      resize: 'native',
      style: 'light',
      resizeOnFullScreen: true,
    },
    StatusBar: {
      backgroundColor: '#092634',
      style: 'DARK',
    },
  },
};

export default config;
