/* eslint-env jest */
jest.mock('axios', () => ({
  post: jest.fn(),
  get: jest.fn(),
  interceptors: {response: {use: jest.fn()}},
}));

// the app runs with React Native's FormData (file parts as {uri, name, type})
global.FormData = require('react-native/Libraries/Network/FormData');

const {PermissionsAndroid, Platform} = require('react-native');
const axios = require('axios');
const recorder = require('react-native-audio-recorder-player').__instance;
const {
  askMicrophone,
  fileUri,
  formatSeconds,
  startRecording,
  stopRecording,
} = require('../Services/SafetyServices/SafetyVoice');
const {
  uploadEmergencyVoice,
  voiceFilePart,
} = require('../Services/SafetyServices/SafetyApis');

beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'android';
});

describe('recording', () => {
  test('records small mono AAC and reports seconds', async () => {
    const ticks = [];
    await startRecording(s => ticks.push(s));
    const [path, set] = recorder.startRecorder.mock.calls[0];
    expect(path).toBeUndefined(); // the library's own cache file
    expect(set).toMatchObject({
      AudioEncoderAndroid: 3,
      AudioChannelsAndroid: 1,
      AudioEncodingBitRateAndroid: 32000,
      AVFormatIDKeyIOS: 'aac',
      AVNumberOfChannelsKeyIOS: 1,
    });
    recorder.addRecordBackListener.mock.calls[0][0]({currentPosition: 2500});
    expect(ticks).toEqual([2.5]);
  });

  test('stopping gives a file URI, or null when nothing was recording', async () => {
    expect(await stopRecording()).toBe('file:///cache/sound.mp4');
    recorder.stopRecorder.mockResolvedValueOnce('Already stopped');
    expect(await stopRecording()).toBeNull();
    recorder.stopRecorder.mockRejectedValueOnce(new Error('boom'));
    expect(await stopRecording()).toBeNull();
    expect(recorder.removeRecordBackListener).toHaveBeenCalledTimes(3);
  });

  test('paths become file URIs', () => {
    expect(fileUri('/data/user/0/com.blpfs/cache/sound.mp4')).toBe(
      'file:///data/user/0/com.blpfs/cache/sound.mp4',
    );
    expect(fileUri('file:///x/sound.m4a')).toBe('file:///x/sound.m4a');
    expect(fileUri(null)).toBeNull();
  });

  test('lengths read as minutes and seconds', () => {
    expect(formatSeconds(7.4)).toBe('0:07');
    expect(formatSeconds(60)).toBe('1:00');
    expect(formatSeconds(undefined)).toBe('0:00');
  });
});

describe('microphone permission', () => {
  test('Android: allowed, refused, or blocked for good', async () => {
    const ask = jest.spyOn(PermissionsAndroid, 'request');
    ask.mockResolvedValueOnce(PermissionsAndroid.RESULTS.GRANTED);
    expect(await askMicrophone()).toBe('granted');
    ask.mockResolvedValueOnce(PermissionsAndroid.RESULTS.DENIED);
    expect(await askMicrophone()).toBe('denied');
    ask.mockResolvedValueOnce(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
    expect(await askMicrophone()).toBe('blocked');
    ask.mockRestore();
  });

  test('iOS asks by itself when recording starts', async () => {
    Platform.OS = 'ios';
    expect(await askMicrophone()).toBe('granted');
  });
});

describe('upload', () => {
  test('sends request id, length and the audio as multipart', async () => {
    axios.post.mockResolvedValue({data: {success: true}});
    await uploadEmergencyVoice(42, {uri: 'file:///c/sound.mp4', seconds: 12.6});
    const [url, form, options] = axios.post.mock.calls[0];
    expect(url).toMatch(/pfs\/api\/SafetyApi\/EmergencyVoice$/);
    expect(options.headers['Content-Type']).toBe('multipart/form-data');
    const parts = Object.fromEntries(
      form.getParts().map(p => [p.fieldName, p]),
    );
    expect(parts.requestId.string).toBe('42');
    expect(parts.seconds.string).toBe('13');
    expect(parts.audio).toMatchObject({
      uri: 'file:///c/sound.mp4',
      name: 'voice.mp4',
      type: 'audio/mp4',
    });
  });

  test('file names follow the recording', () => {
    expect(voiceFilePart('file:///c/sound.m4a').name).toBe('voice.m4a');
    expect(voiceFilePart('file:///c/sound').name).toBe('voice.m4a');
  });
});
