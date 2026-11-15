/** @type {import('@capacitor/cli').CapacitorConfig} */
const config = {
  appId: 'com.nebula.ai',
  appName: 'NEBULA',
  webDir: 'www',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

module.exports = config;
