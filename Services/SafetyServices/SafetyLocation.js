import {PermissionsAndroid, Platform} from 'react-native';
import Geolocation from 'react-native-geolocation-service';

const requestPermission = async () => {
  if (Platform.OS === 'ios') {
    const status = await Geolocation.requestAuthorization('whenInUse');
    return status === 'granted';
  }
  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    {
      title: 'Share your location',
      message:
        'Security needs your location to find you in an emergency. It is sent only when you press Send.',
      buttonNegative: 'Not now',
      buttonPositive: 'Allow',
    },
  );
  return granted === PermissionsAndroid.RESULTS.GRANTED;
};

const position = options =>
  new Promise((resolve, reject) =>
    Geolocation.getCurrentPosition(resolve, reject, options),
  );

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

const locate = async () => {
  try {
    if (!(await requestPermission())) {
      return {error: 'permission'};
    }
  } catch (e) {
    return {error: 'permission'};
  }

  const toLocation = p => ({
    latitude: p.coords.latitude,
    longitude: p.coords.longitude,
    accuracy: p.coords.accuracy,
    capturedOn: p.timestamp || Date.now(),
  });

  try {
    return toLocation(
      await position({
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 10000,
      }),
    );
  } catch (e) {
    try {
      return toLocation(
        await position({
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 5 * 60 * 1000,
        }),
      );
    } catch (e2) {
      return {error: 'unavailable'};
    }
  }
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
