/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Firebase native modules do not exist under Jest: default to "push not set up".
// Tests set getApps / the messaging functions they need.
jest.mock('@react-native-firebase/app', () => ({getApps: jest.fn(() => [])}));
jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: jest.fn(() => ({})),
  getToken: jest.fn(),
  onTokenRefresh: jest.fn(() => () => {}),
  requestPermission: jest.fn(),
  deleteToken: jest.fn(),
  onMessage: jest.fn(() => () => {}),
  onNotificationOpenedApp: jest.fn(() => () => {}),
  getInitialNotification: jest.fn(() => Promise.resolve(null)),
  setBackgroundMessageHandler: jest.fn(),
}));

// Voice messages: the native recorder is not linked in Jest. One shared fake
// instance, so tests can see what the app asked it to do.
jest.mock('react-native-audio-recorder-player', () => {
  const instance = {
    setSubscriptionDuration: jest.fn(() => Promise.resolve()),
    addRecordBackListener: jest.fn(),
    removeRecordBackListener: jest.fn(),
    addPlayBackListener: jest.fn(),
    removePlayBackListener: jest.fn(),
    startRecorder: jest.fn(() => Promise.resolve('file:///cache/sound.mp4')),
    stopRecorder: jest.fn(() => Promise.resolve('file:///cache/sound.mp4')),
    startPlayer: jest.fn(() => Promise.resolve()),
    stopPlayer: jest.fn(() => Promise.resolve()),
  };
  return {
    __esModule: true,
    default: jest.fn(() => instance),
    __instance: instance,
    AudioSourceAndroidType: {MIC: 1},
    OutputFormatAndroidType: {MPEG_4: 2},
    AudioEncoderAndroidType: {AAC: 3},
    AVEncoderAudioQualityIOSType: {medium: 64},
  };
});
