// Employee Safety & Emergency Alert — mobile endpoints (pfs/api/SafetyApi/*).
// The backend answers with a mix of camelCase (success, alerts) and PascalCase
// (AlertId, Title, ...) property names, so every response is read through
// `pick`, which accepts either spelling.
import axios from 'axios';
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

const DEFAULT_CONFIG = {
  emergencyNumber: '999',
  controlRoomNumber: '',
  controlRoomNumbers: [],
  smsFallbackNumber: '',
};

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
});

// The server's own message when it sent one, otherwise a plain fallback.
export const errorMessage = (error, fallback) =>
  pick(error?.response?.data, 'message') || fallback;

// True when the request never reached the server (no internet, DNS, timeout).
export const isNetworkError = error =>
  !!error &&
  !error.response &&
  (!!error.request || error.code === 'ERR_NETWORK');

let cachedConfig = null;

/** The numbers if already loaded this launch, otherwise the defaults. */
export const getCachedSafetyConfig = () => cachedConfig || DEFAULT_CONFIG;

/** Phone numbers for the Call buttons and the SMS fallback. Cached per launch. */
export const getSafetyConfig = async () => {
  if (cachedConfig) {
    return cachedConfig;
  }
  try {
    const {data} = await axios.get(api('Config'), {timeout: 15000});
    const numbers = pick(data, 'controlRoomNumbers') || [];
    cachedConfig = {
      emergencyNumber: pick(data, 'emergencyNumber') || '999',
      controlRoomNumber: pick(data, 'controlRoomNumber') || numbers[0] || '',
      controlRoomNumbers: numbers,
      smsFallbackNumber:
        pick(data, 'smsFallbackNumber') ||
        pick(data, 'controlRoomNumber') ||
        '',
    };
    return cachedConfig;
  } catch (e) {
    return DEFAULT_CONFIG;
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
 * "Cancel request – it was a mistake": closes the employee's own open request.
 * Throws on failure (callers tell the employee to call Security instead).
 */
export const cancelEmergencyRequest = async (requestId, reason) => {
  await axios.post(
    api('CancelRequest'),
    {RequestId: requestId, Reason: reason || null},
    {timeout: 20000},
  );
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
