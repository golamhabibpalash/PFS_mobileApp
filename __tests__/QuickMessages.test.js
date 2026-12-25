/* eslint-env jest */
jest.mock('react-native-geolocation-service', () => ({
  requestAuthorization: jest.fn(),
  getCurrentPosition: jest.fn(),
}));
jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
  interceptors: {response: {use: jest.fn()}},
}));

const {
  hasQuickMessage,
  toggleQuickMessage,
} = require('../Screens/Safety/safetyActions');

describe('quick-message buttons', () => {
  test('a tap adds the phrase after what was typed', () => {
    expect(toggleQuickMessage('', 'Fire or smoke')).toBe('Fire or smoke');
    expect(toggleQuickMessage('Fire or smoke', 'I am trapped')).toBe(
      'Fire or smoke. I am trapped',
    );
    expect(toggleQuickMessage('Near the lift.  ', 'I am injured')).toBe(
      'Near the lift. I am injured',
    );
  });

  test('a second tap takes it out again, keeping the rest', () => {
    const msg = 'Near the lift. Fire or smoke. I am trapped';
    expect(toggleQuickMessage(msg, 'Fire or smoke')).toBe(
      'Near the lift. I am trapped',
    );
    expect(toggleQuickMessage(msg, 'I am trapped')).toBe(
      'Near the lift. Fire or smoke',
    );
    expect(toggleQuickMessage('Fire or smoke', 'Fire or smoke')).toBe('');
    expect(toggleQuickMessage('Fire or smoke. Help', 'Fire or smoke')).toBe(
      'Help',
    );
  });

  test('a button is "on" only for the whole phrase as a sentence', () => {
    expect(
      hasQuickMessage('Near the lift. fire or smoke', 'Fire or smoke'),
    ).toBe(true);
    expect(hasQuickMessage('No fire or smoke here', 'Fire or smoke')).toBe(
      false,
    );
    expect(hasQuickMessage('I am trapped inside', 'I am trapped')).toBe(false);
    expect(hasQuickMessage('', 'I am trapped')).toBe(false);
  });

  test('phrases with symbols are matched literally', () => {
    const msg = toggleQuickMessage('', 'Need help (urgent)?');
    expect(hasQuickMessage(msg, 'Need help (urgent)?')).toBe(true);
  });
});

describe('quick messages from Safety > Settings', () => {
  const load = () => {
    let api;
    jest.isolateModules(() => {
      api = require('../Services/SafetyServices/SafetyApis');
    });
    return api;
  };
  const axios = require('axios');

  test("the admin's list is used, even when empty", async () => {
    axios.get.mockResolvedValueOnce({
      data: {success: true, quickMessages: [' Gas leak ', '', 'I am trapped']},
    });
    expect((await load().getSafetyConfig()).quickMessages).toEqual([
      'Gas leak',
      'I am trapped',
    ]);
    axios.get.mockResolvedValueOnce({data: {success: true, quickMessages: []}});
    expect((await load().getSafetyConfig()).quickMessages).toEqual([]);
  });

  test('defaults when the server has no list or cannot be reached', async () => {
    axios.get.mockResolvedValueOnce({data: {success: true}});
    const api = load();
    expect((await api.getSafetyConfig()).quickMessages).toEqual(
      api.DEFAULT_QUICK_MESSAGES,
    );
    axios.get.mockRejectedValueOnce(new Error('offline'));
    const offline = load();
    expect((await offline.getSafetyConfig()).quickMessages).toEqual(
      offline.DEFAULT_QUICK_MESSAGES,
    );
  });
});

describe('Security numbers without internet', () => {
  const AsyncStorage = require('@react-native-async-storage/async-storage');
  const axios = require('axios');
  const load = () => {
    let api;
    jest.isolateModules(() => {
      api = require('../Services/SafetyServices/SafetyApis');
    });
    return api;
  };

  beforeEach(() => AsyncStorage.clear());

  test('a phone that was never online uses the built-in numbers', async () => {
    axios.get.mockRejectedValueOnce(new Error('offline'));
    const api = load();
    expect(api.getCachedSafetyConfig().controlRoomNumber).toBe('01915000999');
    const config = await api.getSafetyConfig();
    expect(config.controlRoomNumber).toBe('01915000999');
    expect(config.smsFallbackNumber).toBe('01915000999');
    expect(config.emergencyNumber).toBe('999');
  });

  test('offline, the last numbers from the server are used', async () => {
    axios.get.mockResolvedValueOnce({
      data: {success: true, controlRoomNumbers: ['01711000000']},
    });
    expect((await load().getSafetyConfig()).controlRoomNumber).toBe(
      '01711000000',
    );
    await new Promise(r => setImmediate(r));

    axios.get.mockRejectedValueOnce(new Error('offline'));
    const offline = load();
    const config = await offline.getSafetyConfig();
    expect(config.controlRoomNumber).toBe('01711000000');
    expect(offline.getCachedSafetyConfig().controlRoomNumber).toBe(
      '01711000000',
    );
  });

  test('a server with no number set still leaves a number to call', async () => {
    axios.get.mockResolvedValueOnce({data: {success: true}});
    expect((await load().getSafetyConfig()).controlRoomNumber).toBe(
      '01915000999',
    );
  });
});
