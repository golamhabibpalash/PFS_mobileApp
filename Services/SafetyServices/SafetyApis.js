// Employee Safety & Emergency Alert — mobile endpoints (pfs/api/SafetyApi/*).
// The backend answers with a mix of camelCase (success, alerts) and PascalCase
// (AlertId, Title, ...) property names, so every response is read through
// `pick`, which accepts either spelling.
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import appConfig from '../../app.json';

const baseUrl = appConfig.apiBaseURL;
const api = action => `${baseUrl}pfs/api/SafetyApi/${action}`;

// Replies accepted by SafetyApi/Reply (SafetyResponse enum on the server).
export const SafetyResponse = {
  Safe: 1,
  NeedAssistance: 2,
  Called999: 3,
};

// SafetyEmergencyStatus on the server.
export const EmergencyStatus = {
  New: 1,
  InProgress: 2,
  Closed: 3,
};

// Quick-message buttons on the Emergency page when the server cannot be reached
// or does not send its own (the admin sets them in Safety > Settings).
export const DEFAULT_QUICK_MESSAGES = [
  'I am injured',
  'Medical emergency',
  'Fire or smoke',
  'I feel unsafe',
  'Someone is threatening me',
  'I am trapped',
  'Please call me',
];

// Built-in numbers (app.json `safety`) for a phone that has never reached the
// server: the Call Security button must work without internet.
const builtIn = appConfig.safety || {};
const builtInNumbers = (builtIn.controlRoomNumbers || []).filter(Boolean);
const DEFAULT_CONFIG = {
  emergencyNumber: builtIn.emergencyNumber || '999',
  controlRoomNumber: builtInNumbers[0] || '',
  controlRoomNumbers: builtInNumbers,
  smsFallbackNumber: builtInNumbers[0] || '',
  quickMessages: DEFAULT_QUICK_MESSAGES,
};

// a list from the server is used as it is, even empty (the admin removed them all)
const quickMessagesFrom = value =>
  Array.isArray(value)
    ? value.filter(m => typeof m === 'string' && m.trim()).map(m => m.trim())
    : DEFAULT_QUICK_MESSAGES;

export const pick = (obj, name) => {
  if (!obj) {
    return undefined;
  }
  if (obj[name] !== undefined) {
    return obj[name];
  }
  const pascal = name.charAt(0).toUpperCase() + name.slice(1);
  if (obj[pascal] !== undefined) {
    return obj[pascal];
  }
  const camel = name.charAt(0).toLowerCase() + name.slice(1);
  return obj[camel];
};

// Server times are UTC but serialized without a zone marker.
const utcDate = value => {
  if (!value) {
    return null;
  }
  const text = String(value);
  const hasZone = /([zZ]|[+-]\d\d:?\d\d)$/.test(text);
  const date = new Date(hasZone ? text : `${text}Z`);
  return isNaN(date.getTime()) ? null : date;
};

const normalizeAlert = a => ({
  alertId: pick(a, 'alertId'),
  title: pick(a, 'title') || 'Safety alert',
  message: pick(a, 'message') || '',
  level: pick(a, 'level') || 'Information',
  levelId: pick(a, 'levelId') || 1,
  isDrill: !!pick(a, 'isDrill'),
  replyNeeded: pick(a, 'replyNeeded') !== false,
  isActive: !!pick(a, 'isActive'),
  sentOn: utcDate(pick(a, 'sentOnUtc')),
  sentBy: pick(a, 'sentBy') || 'Security Control Room',
  responseId: pick(a, 'responseId') || 0,
  response: pick(a, 'response') || 'No reply',
  respondedOn: utcDate(pick(a, 'respondedOnUtc')),
});

const normalizeRequest = r => ({
  id: pick(r, 'id'),
  caseNumber: pick(r, 'caseNumber'),
  statusId: pick(r, 'statusId'),
  status: pick(r, 'status'),
  createdOn: utcDate(pick(r, 'createdOnUtc')),
  acknowledgedByName: pick(r, 'acknowledgedByName') || null,
  assignedToName: pick(r, 'assignedToName') || null,
  message: pick(r, 'message') || '',
  // follow-up texts the employee sent from the Request sent page; null from a
  // server that does not send them yet
  messages: Array.isArray(pick(r, 'messages'))
    ? pick(r, 'messages').map(m => ({
        text: pick(m, 'text') || '',
        sentOn: utcDate(pick(m, 'createdOnUtc')),
      }))
    : null,
  // notes Security chose to show the employee; none from an older server
  notes: (Array.isArray(pick(r, 'notes')) ? pick(r, 'notes') : [])
    .map(n => ({
      text: pick(n, 'text') || '',
      byName: pick(n, 'byName') || null,
      sentOn: utcDate(pick(n, 'createdOnUtc')),
    }))
    .filter(n => n.text),
});

// The server's own message when it sent one, otherwise a plain fallback.
export const errorMessage = (error, fallback) =>
  pick(error?.response?.data, 'message') || fallback;

// True when the request never reached the server (no internet, DNS, timeout).
export const isNetworkError = error =>
  !!error &&
  !error.response &&
  (!!error.request || error.code === 'ERR_NETWORK');

// the last numbers the server sent, kept on the phone for when it is offline
export const SAFETY_CONFIG_KEY = 'safety_config';

let cachedConfig = null; // loaded from the server this launch
let storedConfig = null; // read back from the phone

const configFrom = data => {
  const numbers = (pick(data, 'controlRoomNumbers') || []).filter(Boolean);
  const controlRoomNumber = pick(data, 'controlRoomNumber') || numbers[0] || '';
  // a server with no number set still leaves Call Security working
  return {
    emergencyNumber:
      pick(data, 'emergencyNumber') || DEFAULT_CONFIG.emergencyNumber,
    controlRoomNumber: controlRoomNumber || DEFAULT_CONFIG.controlRoomNumber,
    controlRoomNumbers: numbers.length
      ? numbers
      : controlRoomNumber
      ? [controlRoomNumber]
      : DEFAULT_CONFIG.controlRoomNumbers,
    smsFallbackNumber:
      pick(data, 'smsFallbackNumber') ||
      controlRoomNumber ||
      DEFAULT_CONFIG.smsFallbackNumber,
    quickMessages: quickMessagesFrom(pick(data, 'quickMessages')),
  };
};

const readStoredConfig = async () => {
  try {
    const raw = await AsyncStorage.getItem(SAFETY_CONFIG_KEY);
    if (raw) {
      storedConfig = configFrom(JSON.parse(raw));
    }
  } catch (e) {
    // nothing kept, or unreadable: the built-in numbers are used
  }
  return storedConfig;
};

/** The numbers already known (this launch, or kept on the phone), otherwise the built-in ones. */
export const getCachedSafetyConfig = () =>
  cachedConfig || storedConfig || DEFAULT_CONFIG;

/**
 * Phone numbers for the Call buttons and the SMS fallback. Loaded once per
 * launch and kept on the phone; offline, the last kept numbers are used.
 */
export const getSafetyConfig = async () => {
  if (cachedConfig) {
    return cachedConfig;
  }
  try {
    const {data} = await axios.get(api('Config'), {timeout: 15000});
    cachedConfig = configFrom(data);
    AsyncStorage.setItem(SAFETY_CONFIG_KEY, JSON.stringify(cachedConfig)).catch(
      () => {},
    );
    return cachedConfig;
  } catch (e) {
    return (await readStoredConfig()) || DEFAULT_CONFIG;
  }
};

/** Active alerts this employee has not answered yet. */
export const getMyAlerts = async () => {
  const {data} = await axios.get(api('MyAlerts'), {timeout: 20000});
  return (pick(data, 'alerts') || []).map(normalizeAlert);
};

/** Recent alerts with the employee's reply. */
export const getAlertHistory = async () => {
  const {data} = await axios.get(api('AlertHistory'), {timeout: 20000});
  return (pick(data, 'alerts') || []).map(normalizeAlert);
};

/** Tells the server the employee opened the alert. Best effort. */
export const markAlertOpened = async alertId => {
  try {
    await axios.post(api('OpenAlert'), {AlertId: alertId}, {timeout: 15000});
  } catch (e) {}
};

/**
 * Mark Safe / Need Assistance / Called 999. Need Assistance should carry the
 * location; the server then opens an emergency request and returns its id.
 */
export const replyToAlert = async (alertId, response, location, message) => {
  const {data} = await axios.post(
    api('Reply'),
    {
      AlertId: alertId,
      Response: response,
      ...locationBody(location),
      Message: message || null,
    },
    {timeout: 20000},
  );
  return {
    emergencyRequestId: pick(data, 'emergencyRequestId') || null,
    caseNumber: pick(data, 'caseNumber') || null,
  };
};

/** The Emergency button's "Send Message to Security". */
export const sendEmergency = async (location, message) => {
  const {data} = await axios.post(
    api('Emergency'),
    {...locationBody(location), Message: message || null},
    {timeout: 20000},
  );
  return {
    requestId: pick(data, 'requestId'),
    caseNumber: pick(data, 'caseNumber'),
    duplicate: !!pick(data, 'duplicate'),
  };
};

/** A newer GPS fix for an open request. Best effort. */
export const updateRequestLocation = async (requestId, location) => {
  try {
    await axios.post(
      api('UpdateLocation'),
      {RequestId: requestId, ...locationBody(location)},
      {timeout: 15000},
    );
  } catch (e) {}
};

/**
 * "Cancel request": closes the employee's own open request (reason optional).
 * Throws on failure (callers tell the employee to call Security instead).
 */
/** The multipart file part for a recording (AAC: .m4a on iOS, .mp4 on Android). */
export const voiceFilePart = uri => {
  const ext = /\.(m4a|mp4|aac)$/i.exec(uri || '')?.[1]?.toLowerCase() || 'm4a';
  return {uri, name: `voice.${ext}`, type: 'audio/mp4'};
};

/**
 * Uploads the voice message recorded on the Emergency page to the request just
 * created. voice = {uri, seconds}. Sent after the request so it never delays it.
 */
export const uploadEmergencyVoice = async (requestId, voice) => {
  const form = new FormData();
  form.append('requestId', String(requestId));
  if (voice.seconds > 0) {
    form.append('seconds', String(Math.round(voice.seconds)));
  }
  form.append('audio', voiceFilePart(voice.uri));
  await axios.post(api('EmergencyVoice'), form, {
    headers: {'Content-Type': 'multipart/form-data'},
    timeout: 60000,
  });
};

export const cancelEmergencyRequest = async (requestId, reason) => {
  await axios.post(
    api('CancelRequest'),
    {RequestId: requestId, Reason: reason || null},
    {timeout: 20000},
  );
};

/** A follow-up text about an open request; Security sees it on the case page. */
export const sendEmergencyMessage = async (requestId, text) => {
  await axios.post(
    api('EmployeeMessage'),
    {RequestId: requestId, Text: text},
    {timeout: 20000},
  );
};

/** Tells the server this phone's push token, so alerts reach it when the app is closed. */
export const registerPushDevice = async (token, platform) => {
  await axios.post(
    api('RegisterDevice'),
    {Token: token, Platform: platform},
    {timeout: 20000},
  );
};

/** Stops pushes to this phone for the signed-in employee (call before signing out). */
export const unregisterPushDevice = async token => {
  await axios.post(api('UnregisterDevice'), {Token: token}, {timeout: 10000});
};

/** The employee's own recent emergency requests, newest first. */
export const getMyRequests = async () => {
  const {data} = await axios.get(api('MyRequests'), {timeout: 20000});
  return (pick(data, 'requests') || []).map(normalizeRequest);
};

const round = (value, digits) =>
  value == null ? null : Number(Number(value).toFixed(digits));

const locationBody = location => ({
  Latitude: round(location?.latitude, 7),
  Longitude: round(location?.longitude, 7),
  AccuracyMeters: round(location?.accuracy, 1),
  LocationText: location?.text?.trim() || null,
  CapturedOnUtc: location?.capturedOn
    ? new Date(location.capturedOn).toISOString()
    : null,
});
