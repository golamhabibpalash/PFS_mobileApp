/* eslint-env jest */
jest.mock('react-native-geolocation-service', () => ({
  requestAuthorization: jest.fn(),
  getCurrentPosition: jest.fn(),
}));

const {PermissionsAndroid, Platform} = require('react-native');
const Geolocation = require('react-native-geolocation-service');
const {
  getCurrentLocation,
} = require('../Services/SafetyServices/SafetyLocation');

const {PERMISSIONS, RESULTS} = PermissionsAndroid;
const FINE = PERMISSIONS.ACCESS_FINE_LOCATION;
const COARSE = PERMISSIONS.ACCESS_COARSE_LOCATION;
const fix = {
  coords: {latitude: 23.78, longitude: 90.4, accuracy: 30},
  timestamp: 5,
};

const answer = (fine, coarse) =>
  jest
    .spyOn(PermissionsAndroid, 'requestMultiple')
    .mockResolvedValue({[FINE]: fine, [COARSE]: coarse});

// each call to getCurrentPosition takes the next outcome: a position, or an error code
const positions = (...outcomes) => {
  outcomes.forEach(o =>
    Geolocation.getCurrentPosition.mockImplementationOnce((ok, fail) =>
      typeof o === 'number' ? fail({code: o}) : ok(o),
    ),
  );
};

beforeEach(() => {
  jest.restoreAllMocks();
  Geolocation.getCurrentPosition.mockReset();
  Geolocation.requestAuthorization.mockReset();
  Platform.OS = 'android';
  Object.defineProperty(Platform, 'Version', {value: 34, configurable: true});
});

describe('getCurrentLocation on Android', () => {
  test('asks for precise and approximate location together', async () => {
    const ask = answer(RESULTS.GRANTED, RESULTS.GRANTED);
    positions(fix);
    await getCurrentLocation();
    expect(ask).toHaveBeenCalledWith([FINE, COARSE]);
  });

  test('works when the employee picks "Approximate"', async () => {
    answer(RESULTS.DENIED, RESULTS.GRANTED);
    positions(fix);
    expect(await getCurrentLocation()).toEqual({
      latitude: 23.78,
      longitude: 90.4,
      accuracy: 30,
      capturedOn: 5,
    });
  });

  test('"Don\'t ask again" is reported as blocked', async () => {
    answer(RESULTS.NEVER_ASK_AGAIN, RESULTS.NEVER_ASK_AGAIN);
    expect(await getCurrentLocation()).toEqual({error: 'blocked'});
    expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
  });

  test('a plain "no" can be asked again', async () => {
    answer(RESULTS.DENIED, RESULTS.DENIED);
    expect(await getCurrentLocation()).toEqual({error: 'permission'});
  });

  test('location switched off is reported as off at once', async () => {
    answer(RESULTS.GRANTED, RESULTS.GRANTED);
    positions(2);
    expect(await getCurrentLocation()).toEqual({error: 'off'});
    expect(Geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  test('saying no to "improve accuracy" still finds a position', async () => {
    answer(RESULTS.GRANTED, RESULTS.GRANTED);
    positions(5, fix);
    expect((await getCurrentLocation()).latitude).toBe(23.78);
    expect(Geolocation.getCurrentPosition.mock.calls[1][2]).toMatchObject({
      showLocationDialog: false,
      forceRequestLocation: true,
    });
  });

  test('falls back to Android location when Google location times out', async () => {
    answer(RESULTS.GRANTED, RESULTS.GRANTED);
    positions(3, 3, fix);
    const result = await getCurrentLocation();
    expect(result.latitude).toBe(23.78);
    expect(Geolocation.getCurrentPosition.mock.calls[2][2]).toMatchObject({
      forceLocationManager: true,
    });
  });

  test('no position after every try is unavailable', async () => {
    answer(RESULTS.GRANTED, RESULTS.GRANTED);
    positions(3, 5, 3);
    expect(await getCurrentLocation()).toEqual({error: 'unavailable'});
  });
});

describe('getCurrentLocation on iOS', () => {
  beforeEach(() => {
    Platform.OS = 'ios';
  });

  test('location services off is reported as off', async () => {
    Geolocation.requestAuthorization.mockResolvedValue('disabled');
    expect(await getCurrentLocation()).toEqual({error: 'off'});
  });

  test('denied is blocked: only Settings can change it', async () => {
    Geolocation.requestAuthorization.mockResolvedValue('denied');
    expect(await getCurrentLocation()).toEqual({error: 'blocked'});
  });

  test('no fix yet is retried, not reported as off', async () => {
    Geolocation.requestAuthorization.mockResolvedValue('granted');
    positions(2, fix);
    expect((await getCurrentLocation()).latitude).toBe(23.78);
  });

  test('granted gives the position', async () => {
    Geolocation.requestAuthorization.mockResolvedValue('granted');
    positions(fix);
    expect((await getCurrentLocation()).longitude).toBe(90.4);
  });
});
