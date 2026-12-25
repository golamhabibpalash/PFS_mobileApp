/* eslint-env jest */
const {
  resolvePush,
  PUSH_ROUTES,
  OPENABLE_SCREENS,
} = require('../Services/SafetyServices/pushRoutes');

describe('push routes', () => {
  it('refreshes alerts and lists them for a safety alert', () => {
    expect(resolvePush({type: 'safety_alert', alertId: '7'})).toEqual({
      type: 'safety_alert',
      refreshAlerts: true,
      screen: 'SafetyAlertsHome',
      params: undefined,
    });
  });

  it('opens the request with its id as a number', () => {
    expect(
      resolvePush({
        type: 'safety_request',
        requestId: '42',
        caseNumber: 'SOS-00042',
      }),
    ).toMatchObject({
      screen: 'EmergencyRequestSent',
      params: {requestId: 42, caseNumber: 'SOS-00042'},
    });
    expect(
      resolvePush({type: 'safety_request', requestId: 'x'}).params.requestId,
    ).toBeUndefined();
  });

  it('lets the server choose an allowed screen with JSON params', () => {
    expect(
      resolvePush({
        type: 'anything_new',
        screen: 'SafetyHelpOnTheWay',
        params: '{"requestId":5}',
      }),
    ).toMatchObject({screen: 'SafetyHelpOnTheWay', params: {requestId: 5}});
    expect(
      resolvePush({screen: 'EmergencyAssistance', params: 'not json'}).params,
    ).toEqual({});
  });

  it('ignores unknown types and screens outside the list', () => {
    expect(resolvePush({type: 'marketing'})).toBeNull();
    expect(resolvePush({type: 'x', screen: 'AppSettings'})).toBeNull();
    expect(resolvePush({type: 'constructor'})).toBeNull();
    expect(resolvePush(null)).toBeNull();
    expect(resolvePush(undefined)).toBeNull();
  });

  it('a test push shows only its message', () => {
    expect(resolvePush({type: 'safety_test'})).toMatchObject({
      refreshAlerts: false,
      screen: null,
    });
  });

  it('every route screen is one the app registers', () => {
    Object.values(PUSH_ROUTES)
      .filter(r => r.screen)
      .forEach(r => expect(OPENABLE_SCREENS).toContain(r.screen));
  });
});
