/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-geolocation-service', () => ({
  requestAuthorization: jest.fn(),
  getCurrentPosition: jest.fn(),
}));
jest.mock('axios', () => ({
  get: jest.fn(),
  post: jest.fn(),
  interceptors: {response: {use: jest.fn()}},
}));

const axios = require('axios');
const {
  getMyAlerts,
  getMyRequests,
  getSafetyConfig,
  isNetworkError,
  errorMessage,
  sendEmergency,
  cancelEmergencyRequest,
  sendEmergencyMessage,
} = require('../Services/SafetyServices/SafetyApis');
const {buildSosSms} = require('../Screens/Safety/safetyActions');
const {requestSteps} = require('../Screens/Safety/SafetyHelpOnTheWay');

beforeEach(() => {
  axios.get.mockReset();
  axios.post.mockReset();
});

describe('SafetyApis', () => {
  it('reads alerts sent with PascalCase properties and UTC times without a zone', async () => {
    axios.get.mockResolvedValue({
      data: {
        success: true,
        alerts: [
          {
            AlertId: 7,
            Title: "Fire alarm – Tiger's Den",
            Message: 'Leave the building.',
            Level: 'Critical',
            LevelId: 3,
            IsDrill: false,
            ReplyNeeded: true,
            IsActive: true,
            SentOnUtc: '2026-12-14T04:42:00',
            ResponseId: 0,
            Response: 'No reply',
            RespondedOnUtc: null,
          },
          {AlertId: 8, Title: 'Drill', SentBy: 'Control Room Desk 2'},
        ],
      },
    });
    const [alert, second] = await getMyAlerts();
    expect(second.sentBy).toBe('Control Room Desk 2');
    expect(alert).toMatchObject({
      alertId: 7,
      title: "Fire alarm – Tiger's Den",
      levelId: 3,
      replyNeeded: true,
      isActive: true,
    });
    expect(alert.sentOn.toISOString()).toBe('2026-12-14T04:42:00.000Z');
    expect(alert.respondedOn).toBeNull();
    // no SentBy from an older server: keep the design's default sender
    expect(alert.sentBy).toBe('Security Control Room');
  });

  it('reads camelCase request fields too', async () => {
    axios.get.mockResolvedValue({
      data: {
        requests: [
          {
            id: 12,
            caseNumber: 'ER-00012',
            statusId: 2,
            status: 'In progress',
            createdOnUtc: '2026-12-14T04:44:00Z',
            acknowledgedByName: 'Duty Officer',
            assignedToName: null,
          },
        ],
      },
    });
    const [request] = await getMyRequests();
    expect(request).toMatchObject({
      id: 12,
      caseNumber: 'ER-00012',
      acknowledgedByName: 'Duty Officer',
      assignedToName: null,
    });
  });

  it('falls back to 999 when the config call fails', async () => {
    axios.get.mockRejectedValue(new Error('offline'));
    const config = await getSafetyConfig();
    expect(config.emergencyNumber).toBe('999');
  });

  it('sends the emergency with rounded coordinates and a UTC capture time', async () => {
    axios.post.mockResolvedValue({
      data: {
        success: true,
        requestId: 5,
        caseNumber: 'ER-00005',
        duplicate: false,
      },
    });
    const result = await sendEmergency(
      {
        latitude: 23.780887654321,
        longitude: 90.40744123456,
        accuracy: 12.345,
        capturedOn: Date.UTC(2026, 11, 14, 4, 44),
        text: '  Level 6  ',
      },
      'Smoke in pantry',
    );
    expect(result).toEqual({
      requestId: 5,
      caseNumber: 'ER-00005',
      duplicate: false,
    });
    const [url, body] = axios.post.mock.calls[0];
    expect(url).toMatch(/pfs\/api\/SafetyApi\/Emergency$/);
    expect(body).toEqual({
      Latitude: 23.7808877,
      Longitude: 90.4074412,
      AccuracyMeters: 12.3,
      LocationText: 'Level 6',
      CapturedOnUtc: '2026-12-14T04:44:00.000Z',
      Message: 'Smoke in pantry',
    });
  });

  it('tells a network failure from a server error', () => {
    expect(isNetworkError({request: {}, response: undefined})).toBe(true);
    expect(isNetworkError({code: 'ERR_NETWORK'})).toBe(true);
    expect(isNetworkError({request: {}, response: {status: 400}})).toBe(false);
    expect(
      errorMessage({response: {data: {message: 'This alert is closed.'}}}, 'x'),
    ).toBe('This alert is closed.');
    expect(errorMessage({}, 'fallback')).toBe('fallback');
  });
});

describe('cancelEmergencyRequest', () => {
  it('posts the request id and reason', async () => {
    axios.post.mockResolvedValue({data: {success: true}});
    await cancelEmergencyRequest(12, 'It was a mistake');
    const [url, body] = axios.post.mock.calls[0];
    expect(url).toMatch(/pfs\/api\/SafetyApi\/CancelRequest$/);
    expect(body).toEqual({RequestId: 12, Reason: 'It was a mistake'});
  });

  it('throws so the screen can offer a call instead', async () => {
    axios.post.mockRejectedValue({response: {status: 404}});
    await expect(cancelEmergencyRequest(12)).rejects.toEqual({
      response: {status: 404},
    });
  });
});

describe('employee follow-up messages', () => {
  it('posts the text for the request', async () => {
    axios.post.mockResolvedValue({data: {success: true}});
    await sendEmergencyMessage(12, 'Still in the lift');
    const [url, body] = axios.post.mock.calls[0];
    expect(url).toMatch(/pfs\/api\/SafetyApi\/EmployeeMessage$/);
    expect(body).toEqual({RequestId: 12, Text: 'Still in the lift'});
  });

  it('reads the sent messages and the assigned officer from the request', async () => {
    axios.get.mockResolvedValue({
      data: {
        requests: [
          {
            id: 12,
            assignedToName: 'Rahim',
            messages: [
              {text: 'Still in the lift', createdOnUtc: '2026-12-22T04:44:00'},
            ],
          },
        ],
      },
    });
    const [request] = await getMyRequests();
    expect(request.assignedToName).toBe('Rahim');
    expect(request.messages).toHaveLength(1);
    expect(request.messages[0].text).toBe('Still in the lift');
    expect(request.messages[0].sentOn.toISOString()).toBe(
      '2026-12-22T04:44:00.000Z',
    );
  });

  it('has no message list from a server that does not send one', async () => {
    axios.get.mockResolvedValue({data: {requests: [{id: 12}]}});
    const [request] = await getMyRequests();
    expect(request.messages).toBeNull();
    expect(request.notes).toEqual([]);
  });

  it('reads the notes Security sent to the employee', async () => {
    axios.get.mockResolvedValue({
      data: {
        requests: [
          {
            id: 12,
            notes: [
              {
                text: 'Guard is coming to level 6',
                byName: 'Karim',
                createdOnUtc: '2026-12-24T05:10:00',
              },
              {text: '', byName: 'Karim'},
            ],
          },
        ],
      },
    });
    const [request] = await getMyRequests();
    expect(request.notes).toHaveLength(1);
    expect(request.notes[0].text).toBe('Guard is coming to level 6');
    expect(request.notes[0].byName).toBe('Karim');
    expect(request.notes[0].sentOn.toISOString()).toBe(
      '2026-12-24T05:10:00.000Z',
    );
  });
});

describe('buildSosSms', () => {
  it('names the employee, place, message and a map link', () => {
    const sms = buildSosSms({
      employee: {EmployeeName: 'Test Employee', EmployeeId: 'E123'},
      location: {latitude: 23.7808877, longitude: 90.4074412},
      locationText: "Tiger's Den, Level 6",
      message: 'Smoke in pantry, two people inside',
    });
    expect(sms).toBe(
      "SOS from Test Employee (ID E123). Tiger's Den, Level 6. Smoke in pantry, two people inside. Map: https://maps.google.com/?q=23.780888,90.407441",
    );
  });

  it('still makes sense with no profile, place or message', () => {
    expect(buildSosSms({})).toBe('SOS from an employee.');
  });
});

describe('requestSteps', () => {
  const sentAt = new Date();

  it('waits for acknowledgement first', () => {
    const steps = requestSteps(null, sentAt);
    expect(steps.ack.state).toBe('current');
    expect(steps.onWay.state).toBe('pending');
  });

  it('moves on as Security acknowledges, assigns and closes', () => {
    expect(
      requestSteps({acknowledgedByName: 'A', statusId: 2}, sentAt).onWay.state,
    ).toBe('current');
    const assigned = requestSteps(
      {acknowledgedByName: 'A', assignedToName: 'Guard B', statusId: 2},
      sentAt,
    );
    expect(assigned.ack.state).toBe('done');
    expect(assigned.onWay).toEqual({
      state: 'done',
      detail: 'Guard B is on the way',
    });
    expect(requestSteps({statusId: 3}, sentAt).onWay.detail).toBe(
      'Request closed',
    );
  });
});

describe('SafetyAlertStore', () => {
  const store = require('../Services/SafetyServices/SafetyAlertStore');
  const alerts = [
    {alertId: 1, replyNeeded: true},
    {alertId: 2, replyNeeded: false},
  ];

  it('pops up reply-needed alerts until snoozed, info alerts until dismissed', () => {
    const s = {openAlerts: alerts, snoozedIds: [], dismissedIds: []};
    expect(store.nextAlertToShow(s).alertId).toBe(1);
    expect(store.nextAlertToShow({...s, snoozedIds: [1]}).alertId).toBe(2);
    expect(
      store.nextAlertToShow({...s, snoozedIds: [1], dismissedIds: [2]}),
    ).toBeNull();
    // a dismissed id never hides an alert that needs a reply
    expect(store.nextAlertToShow({...s, dismissedIds: [1]}).alertId).toBe(1);
  });

  it('badges only alerts waiting for a reply', () => {
    expect(store.unansweredCount({openAlerts: alerts})).toBe(1);
  });
});
