import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.lovable.3a909bf9d8074563bac2a316e07d7dd9',
  appName: 'towbook-next',
  webDir: 'dist',
  server: {
    url: 'https://3a909bf9-d807-4563-bac2-a316e07d7dd9.lovableproject.com?forceHideBadge=true',
    cleartext: true
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0
    }
  }
};

export default config;
