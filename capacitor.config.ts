import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.renewflow.app',
  appName: 'Renewflow',
  webDir: 'native-dist',
  backgroundColor: '#f3f6f5',
  server: { hostname: 'localhost', androidScheme: 'https', iosScheme: 'capacitor', cleartext: false },
  ios: { contentInset: 'never', backgroundColor: '#f3f6f5' },
  android: { allowMixedContent: false, backgroundColor: '#f3f6f5' }
};
export default config;
