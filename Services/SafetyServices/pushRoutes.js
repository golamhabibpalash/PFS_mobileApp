// What the app does with each kind of push notification.
//
// The server puts a `type` in the push's data; PUSH_ROUTES says what that type
// does: refresh the open alerts, open a screen, or both. To support a new kind
// of push, add one entry here; nothing else in the app needs to change.
//
// The server may also choose the screen itself: data.screen (one of
// OPENABLE_SCREENS) with data.params as a JSON object string. A screen not in
// the list is ignored, so a push can never send the app somewhere unexpected.
//
// Push data values are always strings (Firebase rule), hence the conversions.

export const OPENABLE_SCREENS = [
  'SafetyAlertsHome',
  'SafetyHelpOnTheWay',
  'EmergencyAssistance',
  'EmergencyRequestSent',
];

const toNumber = value =>
  value === undefined || value === null || value === '' || isNaN(value)
    ? undefined
    : Number(value);

export const PUSH_ROUTES = {
  // a safety alert, reminder, update or all-clear: reply-needed alerts pop up
  // from the refresh, the screen lists the rest
  safety_alert: {refreshAlerts: true, screen: 'SafetyAlertsHome'},

  // Security acknowledged, assigned or closed the employee's emergency request
  safety_request: {
    screen: 'EmergencyRequestSent',
    params: data => ({
      requestId: toNumber(data.requestId),
      caseNumber: data.caseNumber || undefined,
    }),
  },

  // "Send test push" from the web Settings page: only shows the message
  safety_test: {},
};

const parseParams = raw => {
  if (!raw) {
    return {};
  }
  try {
    const params = JSON.parse(raw);
    return params && typeof params === 'object' && !Array.isArray(params)
      ? params
      : {};
  } catch (e) {
    return {};
  }
};

/**
 * What to do with a push's data: {refreshAlerts, screen, params}, or null when
 * the push is not one the app knows (it is then left alone).
 */
export const resolvePush = data => {
  if (!data || typeof data !== 'object') {
    return null;
  }
  const route = Object.prototype.hasOwnProperty.call(PUSH_ROUTES, data.type)
    ? PUSH_ROUTES[data.type]
    : null;
  const serverScreen = OPENABLE_SCREENS.includes(data.screen)
    ? data.screen
    : null;
  if (!route && !serverScreen) {
    return null;
  }
  let params;
  if (serverScreen) {
    params = parseParams(data.params);
  } else if (route.params) {
    params = route.params(data);
  }
  return {
    type: data.type || null,
    refreshAlerts: !!route?.refreshAlerts,
    screen: serverScreen || route?.screen || null,
    params,
  };
};
