// Push notifications for safety alerts (Firebase Cloud Messaging).
//
// Push stays off, quietly, until the Firebase config files are in place:
// android/app/google-services.json and ios/BLPfs/GoogleService-Info.plist.
// Without them alerts still appear whenever the app is opened (SafetyAlertWatcher).
//
// Nothing here throws: a push problem must never stop sign-in or sign-out.
import {PermissionsAndroid, Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {getApps} from '@react-native-firebase/app';
import {
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  requestPermission,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import {registerPushDevice, unregisterPushDevice} from './SafetyApis';
import {resolvePush} from './pushRoutes';

const TOKEN_KEY = 'safetyPushToken';
const noop = () => {};
// messaging AuthorizationStatus values (iOS): AUTHORIZED, PROVISIONAL
const ALLOWED = [1, 2];

/** True when the native Firebase app was set up from the config file. */
export const pushAvailable = () => {
  try {
    return getApps().length > 0;
  } catch (e) {
    return false;
  }
};

// Ids of pushes already handled: the push that started the app is returned
// again after every sign-in, and must not open its screen twice.
const handled = new Set();

/**
 * Turns a Firebase message into {action, title, body, id}, or null when it is
 * not a push the app knows (see pushRoutes.js).
 */
export const readPush = remoteMessage => {
  const action = resolvePush(remoteMessage?.data);
  if (!action) {
    return null;
  }
  return {
    action,
    id: remoteMessage.messageId || null,
    title: remoteMessage.notification?.title || remoteMessage.data?.title || '',
    body: remoteMessage.notification?.body || remoteMessage.data?.body || '',
  };
};

const once = push => {
  if (!push) {
    return null;
  }
  if (push.id) {
    if (handled.has(push.id)) {
      return null;
    }
    handled.add(push.id);
  }
  return push;
};

const askPermission = async () => {
  if (Platform.OS === 'android') {
    // Android 13+ asks; older versions allow notifications by default
    if (Platform.Version < 33) {
      return true;
    }
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  return ALLOWED.includes(await requestPermission(getMessaging()));
};

const sendToken = async token => {
  if (!token) {
    return;
  }
  if (__DEV__) {
    // for "Send test message" in Firebase Console → Messaging
    console.log('FCM token:', token);
  }
  await registerPushDevice(token, Platform.OS);
  await AsyncStorage.setItem(TOKEN_KEY, token);
};

/**
 * After sign-in: asks for permission once, then gives the server this phone's
 * token, again whenever Firebase replaces it. Returns a function that stops
 * listening for new tokens.
 */
export const registerForPush = async () => {
  if (!pushAvailable()) {
    return noop;
  }
  try {
    if (!(await askPermission())) {
      return noop;
    }
    const fcm = getMessaging();
    await sendToken(await getToken(fcm));
    return onTokenRefresh(fcm, token =>
      sendToken(token).catch(e =>
        console.log('Push token refresh failed', e?.message),
      ),
    );
  } catch (e) {
    console.log('Push registration failed', e?.message);
    return noop;
  }
};

/** Before sign-out, while the session still works: this phone stops getting the employee's alerts. */
export const unregisterPush = async () => {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    await AsyncStorage.removeItem(TOKEN_KEY);
    if (token) {
      await unregisterPushDevice(token);
    }
    if (pushAvailable()) {
      await deleteToken(getMessaging());
    }
  } catch (e) {
    console.log('Push sign-out failed', e?.message);
  }
};

/**
 * While signed in: onReceive(push) when a push arrives with the app open (the
 * phone shows nothing itself then), onOpen(push) when the employee taps one.
 * push = {action: {refreshAlerts, screen, params}, title, body, id}.
 * Returns a function that stops listening.
 */
export const listenForPushes = ({onReceive, onOpen}) => {
  if (!pushAvailable()) {
    return noop;
  }
  try {
    const fcm = getMessaging();
    const unsubscribers = [
      onMessage(fcm, m => {
        const push = once(readPush(m));
        push && onReceive(push);
      }),
      onNotificationOpenedApp(fcm, m => {
        const push = once(readPush(m));
        push && onOpen(push);
      }),
    ];
    // the app was closed and started by tapping the notification
    getInitialNotification(fcm)
      .then(m => {
        const push = once(readPush(m));
        push && onOpen(push);
      })
      .catch(noop);
    return () => unsubscribers.forEach(stop => stop());
  } catch (e) {
    console.log('Push listener failed', e?.message);
    return noop;
  }
};

/**
 * Called once from index.js. With the app in the background or closed the
 * phone shows the notification itself; there is nothing more to do then, but
 * Firebase wants a handler registered.
 */
export const setPushBackgroundHandler = () => {
  if (!pushAvailable()) {
    return;
  }
  try {
    setBackgroundMessageHandler(getMessaging(), async () => {});
  } catch (e) {
    console.log('Push background handler failed', e?.message);
  }
};
