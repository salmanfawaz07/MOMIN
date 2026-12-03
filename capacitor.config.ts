import type { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize } from '@capacitor/keyboard';

const config: CapacitorConfig = {
  appId: 'io.github.salmanfawaz07.momin',
  appName: 'MOMIN',
  webDir: 'www',
  server: {
    url: 'https://mominnoor.vercel.app',
    cleartext: false,
    errorPath: 'index.html',
  },
  plugins: {
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#201B19',
      overlaysWebView: false,
    },
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#201B19',
      showSpinner: false,
      androidScaleType: 'CENTER_INSIDE',
    },
    Keyboard: {
      resize: KeyboardResize.Body,
      resizeOnFullScreen: true,
    },
  },
};

export default config;
