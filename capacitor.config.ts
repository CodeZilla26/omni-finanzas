import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.omniwallet.app',
  appName: 'OmniWallet',
  webDir: 'dist/finanzas-dashboard/browser',
  backgroundColor: '#10100f',
  android: {
    backgroundColor: '#10100f',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#10100f',
    },
  },
};

export default config;
