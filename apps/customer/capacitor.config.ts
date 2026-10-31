import type { CapacitorConfig } from '@capacitor/cli';

// Origin selection is driven ONLY by CAPACITOR_ENV. NODE_ENV is deliberately
// ignored: `cap sync` writes one shared capacitor.config.json, and NODE_ENV leaks
// in from unrelated tooling. scripts/build-apk.mjs re-syncs per Gradle variant.
const isProduction = process.env.CAPACITOR_ENV === 'production';

// Always www: the apex 307-redirects to www and that hop drops Authorization.
const productionUrl = 'https://www.urbanassist.co.uk';
// 10.0.2.2 is the Android emulator's alias for the host loopback; the customer
// dev server runs on port 3000 (`next dev -p 3000`).
const localDevUrl = process.env.CAPACITOR_DEV_URL || 'http://10.0.2.2:3000';

// Customer palette (packages/ui/src/globals.css): Ink #092634, Ember #FF6E42,
// bg #F9F9F9. No gold in the customer surface.
const INK = '#092634';
const BG = '#F9F9F9';

const config: CapacitorConfig = {
  appId: 'uk.co.urbanassist.customer',
  appName: 'Urban Assist',
  // Tiny folder holding only offline.html. Never point this at public/ (the
  // provider build bundled 45 MB that way into a remote-loading APK).
  webDir: 'native-shell',
  server: {
    // Hosted shell: the WebView loads the live Next.js origin.
    url: isProduction ? productionUrl : localDevUrl,
    cleartext: !isProduction,
    allowNavigation: [
      'www.urbanassist.co.uk',
      '*.supabase.co',
      '*.stripe.com',
      'hooks.stripe.com',
      'js.stripe.com',
    ],
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    // Keeps lib/device.ts isMobileUA() matching (the WebView UA already carries
    // "Android" and "Mobile"); the suffix lets the server tell the shell apart.
    appendUserAgent: 'UrbanAssistApp/1',
    webContentsDebuggingEnabled: !isProduction,
    backgroundColor: BG,
  },
  plugins: {
    SplashScreen: {
      // Nothing in the web app calls SplashScreen.hide(), so auto-hide is required
      // or the splash would never dismiss.
      launchShowDuration: 1500,
      launchAutoHide: true,
      launchFadeOutDuration: 200,
      backgroundColor: INK,
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: true,
    },
    StatusBar: {
      // Matches the web themeColor (#F9F9F9); LIGHT = dark icons on a light bar.
      backgroundColor: BG,
      style: 'LIGHT',
      overlaysWebView: false,
    },
  },
};

export default config;
