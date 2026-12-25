/* eslint-env jest */
jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
  interceptors: {response: {use: jest.fn()}},
}));
jest.mock('react-native-geolocation-service', () => ({}));

const axios = require('axios');
const AsyncStorage = require('@react-native-async-storage/async-storage');
const {getApps} = require('@react-native-firebase/app');
const fcm = require('@react-native-firebase/messaging');
const {Platform} = require('react-native');
const push = require('../Services/SafetyServices/SafetyPush');

beforeEach(async () => {
  axios.post.mockReset().mockResolvedValue({data: {success: true}});
  jest.clearAllMocks();
  getApps.mockReturnValue([{name: '[DEFAULT]'}]);
  Platform.OS = 'ios';
  fcm.requestPermission.mockResolvedValue(1);
  fcm.getToken.mockResolvedValue('tok-1');
  fcm.deleteToken.mockResolvedValue();
  await AsyncStorage.clear();
});

describe('safety push', () => {
  it('does nothing until the Firebase config file is added', async () => {
    getApps.mockReturnValue([]);
    const stop = await push.registerForPush();
    expect(typeof stop).toBe('function');
    expect(fcm.getToken).not.toHaveBeenCalled();
    expect(axios.post).not.toHaveBeenCalled();
    push.setPushBackgroundHandler();
    expect(fcm.setBackgroundMessageHandler).not.toHaveBeenCalled();
  });

  it('registers the token with the server after permission', async () => {
    await push.registerForPush();
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('SafetyApi/RegisterDevice'),
      {Token: 'tok-1', Platform: 'ios'},
      expect.anything(),
    );
    expect(await AsyncStorage.getItem('safetyPushToken')).toBe('tok-1');
    expect(fcm.onTokenRefresh).toHaveBeenCalled();
  });

  it('skips registration when notifications are refused', async () => {
    fcm.requestPermission.mockResolvedValue(0);
    await push.registerForPush();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it('never throws when the server is unreachable', async () => {
    axios.post.mockRejectedValue(new Error('Network Error'));
    await expect(push.registerForPush()).resolves.toEqual(expect.any(Function));
    await expect(push.unregisterPush()).resolves.toBeUndefined();
  });

  it('unregisters the saved token at sign-out', async () => {
    await AsyncStorage.setItem('safetyPushToken', 'tok-9');
    await push.unregisterPush();
    expect(axios.post).toHaveBeenCalledWith(
      expect.stringContaining('SafetyApi/UnregisterDevice'),
      {Token: 'tok-9'},
      expect.anything(),
    );
    expect(fcm.deleteToken).toHaveBeenCalled();
    expect(await AsyncStorage.getItem('safetyPushToken')).toBeNull();
  });

  it('only reacts to pushes the app knows', () => {
    const onReceive = jest.fn();
    const onOpen = jest.fn();
    push.listenForPushes({onReceive, onOpen});
    const onMessage = fcm.onMessage.mock.calls[0][1];
    onMessage({messageId: 'm1', data: {type: 'other'}});
    expect(onReceive).not.toHaveBeenCalled();
    onMessage({
      messageId: 'm2',
      notification: {title: 'Fire alarm', body: 'Leave now.'},
      data: {type: 'safety_alert', alertId: '7'},
    });
    expect(onReceive).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Fire alarm',
        body: 'Leave now.',
        action: expect.objectContaining({
          refreshAlerts: true,
          screen: 'SafetyAlertsHome',
        }),
      }),
    );
    fcm.onNotificationOpenedApp.mock.calls[0][1]({
      messageId: 'm3',
      data: {type: 'safety_alert'},
    });
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('opens the push that started the app only once', async () => {
    const started = {messageId: 'start-1', data: {type: 'safety_test'}};
    fcm.getInitialNotification.mockResolvedValue(started);
    const onOpen = jest.fn();
    push.listenForPushes({onReceive: jest.fn(), onOpen});
    push.listenForPushes({onReceive: jest.fn(), onOpen}); // signed in again
    await new Promise(resolve => setImmediate(resolve));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
