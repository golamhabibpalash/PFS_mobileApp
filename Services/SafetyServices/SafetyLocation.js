import {PermissionsAndroid, Platform} from 'react-native';
import Geolocation from 'react-native-geolocation-service';

// Errors returned as {error}:
//   'permission' - the employee said no this time (asking again may work)
//   'blocked'    - said "Don't ask again" / denied on iOS: only phone Settings can fix it
//   'off'        - location (GPS) is switched off on the phone
//   'unavailable'- no position could be found in time
const {RESULTS, PERMISSIONS} = PermissionsAndroid;

/** 'granted' | 'permission' | 'blocked' | 'off' */
const requestPermission = async () => {
  if (Platform.OS === 'ios') {
    const status = await Geolocation.requestAuthorization('whenInUse');
    if (status === 'granted') {
      return 'granted';
    }
    return status === 'disabled' ? 'off' : 'blocked';
  }
  if (Platform.Version < 23) {
    return 'granted';
  }
  // Android 12+ ignores a request for precise location made on its own, and
  // lets the employee pick "Approximate": ask for both, accept either.
  const result = await PermissionsAndroid.requestMultiple([
    PERMISSIONS.ACCESS_FINE_LOCATION,
    PERMISSIONS.ACCESS_COARSE_LOCATION,
  ]);
  const answers = [
    result[PERMISSIONS.ACCESS_FINE_LOCATION],
    result[PERMISSIONS.ACCESS_COARSE_LOCATION],
  ];
  if (answers.includes(RESULTS.GRANTED)) {
    return 'granted';
  }
  return answers.includes(RESULTS.NEVER_ASK_AGAIN) ? 'blocked' : 'permission';
};

const position = options =>
  new Promise((resolve, reject) =>
    Geolocation.getCurrentPosition(resolve, reject, options),
  );

// PositionError codes from react-native-geolocation-service
const PERMISSION_DENIED = 1;
// Android: location is switched off on the phone (the library checks this
// before reporting it). iOS uses it for "no fix yet", which is worth retrying.
const POSITION_UNAVAILABLE = 2;

/**
 * The phone's current position, or {error} when it cannot be had. Tries a
 * precise fix first, then accepts a coarse or recent one rather than nothing:
 * in an emergency an approximate location beats none.
 */
export const getCurrentLocation = async () => {
  try {
    return await locate();
  } catch (e) {
    return {error: 'unavailable'};
  }
};

const toLocation = p => ({
  latitude: p.coords.latitude,
  longitude: p.coords.longitude,
  accuracy: p.coords.accuracy,
  capturedOn: p.timestamp || Date.now(),
});

// Tried in order until one gives a position. The first may show Android's
// "turn on location / improve accuracy" dialog; if the employee says no, the
// rest use whatever the phone allows rather than asking again. The last skips
// Google Play services and asks Android directly: on some phones the fused
// location never answers.
const ATTEMPTS = [
  {
    enableHighAccuracy: true,
    timeout: 12000,
    maximumAge: 10000,
    showLocationDialog: true,
  },
  {
    enableHighAccuracy: false,
    timeout: 10000,
    maximumAge: 5 * 60 * 1000,
    showLocationDialog: false,
    forceRequestLocation: true,
  },
  {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 5 * 60 * 1000,
    forceLocationManager: true,
  },
];

const locate = async () => {
  let permission;
  try {
    permission = await requestPermission();
  } catch (e) {
    permission = 'permission';
  }
  if (permission !== 'granted') {
    return {error: permission};
  }

  for (const options of ATTEMPTS) {
    try {
      return toLocation(await position(options));
    } catch (e) {
      if (e?.code === PERMISSION_DENIED) {
        return {error: Platform.OS === 'ios' ? 'blocked' : 'permission'};
      }
      if (e?.code === POSITION_UNAVAILABLE && Platform.OS === 'android') {
        return {error: 'off'};
      }
    }
  }
  return {error: 'unavailable'};
};

const num = value =>
  value === null || value === undefined || value === '' ? NaN : Number(value);

export const hasCoordinates = location =>
  Number.isFinite(num(location?.latitude)) &&
  Number.isFinite(num(location?.longitude));

export const mapLink = location =>
  hasCoordinates(location)
    ? `https://maps.google.com/?q=${num(location.latitude).toFixed(6)},${num(
        location.longitude,
      ).toFixed(6)}`
    : '';

export const describeCoordinates = location =>
  hasCoordinates(location)
    ? `${num(location.latitude).toFixed(5)}, ${num(location.longitude).toFixed(
        5,
      )}`
    : '';
