import {Alert} from 'react-native';
import {
  SafetyResponse,
  errorMessage,
  isNetworkError,
  replyToAlert,
} from '../../Services/SafetyServices/SafetyApis';
import {
  getCurrentLocation,
  mapLink,
  describeCoordinates,
} from '../../Services/SafetyServices/SafetyLocation';
import {markAlertAnswered} from '../../Services/SafetyServices/SafetyAlertStore';

/** Text for the no-internet SMS to the Control Room (design page 8). */
export const buildSosSms = ({
  employee,
  location,
  locationText,
  message,
  alertTitle,
}) => {
  const who = employee?.EmployeeName || 'an employee';
  const id = employee?.EmployeeId ? ` (ID ${employee.EmployeeId})` : '';
  const parts = [`SOS from ${who}${id}.`];
  if (alertTitle) {
    parts.push(`Re: ${alertTitle}.`);
  }
  const where = locationText?.trim() || describeCoordinates(location);
  if (where) {
    parts.push(`${where}.`);
  }
  if (message?.trim()) {
    parts.push(message.trim().replace(/\.?$/, '.'));
  }
  const link = mapLink(location);
  if (link) {
    parts.push(`Map: ${link}`);
  }
  return parts.join(' ');
};

/**
 * Runs a button's async action so that no error can escape into the app:
 * the employee gets a message pointing them to the call buttons, and
 * `always` (e.g. clearing a spinner) runs whatever happens.
 */
export const runSafely = async (task, always) => {
  try {
    await task();
  } catch (error) {
    console.warn('Safety action failed:', error);
    Alert.alert(
      'Something went wrong',
      'Please try again. If you need help now, call Security or 999.',
    );
  } finally {
    try {
      always?.();
    } catch (e) {}
  }
};

/**
 * Sends a reply to an alert. Need Assistance first takes a location fix (the
 * server opens an emergency request with it). Returns
 * {ok, sentAt, requestId, caseNumber, location} or
 * {ok: false, offline, message, location}.
 */
export const sendAlertReply = async (alert, response) => {
  let location = null;
  if (response === SafetyResponse.NeedAssistance) {
    try {
      const fix = await getCurrentLocation();
      location = fix?.error ? null : fix;
    } catch (e) {
      location = null; // still send the reply; Security will call
    }
  }
  try {
    const result = await replyToAlert(alert.alertId, response, location);
    markAlertAnswered(alert.alertId);
    return {
      ok: true,
      sentAt: new Date(),
      requestId: result.emergencyRequestId,
      caseNumber: result.caseNumber,
      location,
    };
  } catch (error) {
    return {
      ok: false,
      offline: isNetworkError(error),
      message: errorMessage(
        error,
        'Your reply could not be sent. Please try again.',
      ),
      location,
    };
  }
};

// Quick-message buttons on the Emergency page: a tap adds the phrase to the
// message ("Fire or smoke. I am trapped"), a second tap takes it out again.
// Whatever the employee typed themselves is kept.
const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const phrasePattern = phrase =>
  new RegExp(
    `(^|[.!?]\\s*)${escapeRegExp(phrase.trim())}(?=\\s*[.!?]|\\s*$)`,
    'i',
  );

/** True when the message already holds this phrase as one of its sentences. */
export const hasQuickMessage = (message, phrase) =>
  !!phrase?.trim() && phrasePattern(phrase).test(message || '');

export const toggleQuickMessage = (message, phrase) => {
  const text = message || '';
  const clean = phrase.trim();
  if (hasQuickMessage(text, clean)) {
    return text
      .replace(phrasePattern(clean), '$1')
      .replace(/([.!?])\s*[.!?]+/g, '$1') // the full stop left behind
      .replace(/^\s*[.!?]\s*/, '')
      .replace(/\s+$/, '')
      .replace(/[.!?]$/, '');
  }
  const base = text.replace(/[\s.]+$/, '');
  return base ? `${base}. ${clean}` : clean;
};
