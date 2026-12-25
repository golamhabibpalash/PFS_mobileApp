// Voice message for the Emergency page: record, play back, and the file to upload.
// One recorder/player for the whole app (the native module is a singleton).
import {PermissionsAndroid, Platform} from 'react-native';
import AudioRecorderPlayer, {
  AVEncoderAudioQualityIOSType,
  AudioEncoderAndroidType,
  AudioSourceAndroidType,
  OutputFormatAndroidType,
} from 'react-native-audio-recorder-player';

export const MAX_VOICE_SECONDS = 60;

const player = new AudioRecorderPlayer();

// AAC, mono, 32 kbit/s: clear speech at about 240 KB a minute, so it uploads
// quickly on a weak connection. Android writes .mp4, iOS .m4a (both AAC).
const AUDIO_SET = {
  AudioSourceAndroid: AudioSourceAndroidType.MIC,
  OutputFormatAndroid: OutputFormatAndroidType.MPEG_4,
  AudioEncoderAndroid: AudioEncoderAndroidType.AAC,
  AudioSamplingRateAndroid: 22050,
  AudioEncodingBitRateAndroid: 32000,
  AudioChannelsAndroid: 1,
  AVFormatIDKeyIOS: 'aac',
  AVSampleRateKeyIOS: 22050,
  AVNumberOfChannelsKeyIOS: 1,
  AVEncoderBitRateKeyIOS: 32000,
  AVEncoderAudioQualityKeyIOS: AVEncoderAudioQualityIOSType.medium,
};

/** 'granted' | 'denied' | 'blocked' (Android "Don't ask again": only Settings can fix it) */
export const askMicrophone = async () => {
  if (Platform.OS !== 'android') {
    return 'granted'; // iOS asks by itself the first time recording starts
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    {
      title: 'Record a voice message',
      message:
        'PFS needs the microphone to record a voice message for Security.',
      buttonNegative: 'Not now',
      buttonPositive: 'Allow',
    },
  );
  if (result === PermissionsAndroid.RESULTS.GRANTED) {
    return 'granted';
  }
  return result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN
    ? 'blocked'
    : 'denied';
};

/**
 * The file path as a URI the upload can read; null for anything that is not a
 * path (the recorder answers "Already stopped" when nothing was recording).
 */
export const fileUri = path => {
  if (typeof path !== 'string' || !path.includes('/')) {
    return null;
  }
  return /^(file|content):\/\//.test(path) ? path : `file://${path}`;
};

/** "0:07" */
export const formatSeconds = seconds => {
  const s = Math.max(0, Math.round(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Starts recording; onTick(seconds) about twice a second. */
export const startRecording = async onTick => {
  await player.setSubscriptionDuration(0.5);
  player.addRecordBackListener(e => onTick(e.currentPosition / 1000));
  await player.startRecorder(undefined, AUDIO_SET);
};

/** Stops recording and returns the file URI (null if nothing was recorded). */
export const stopRecording = async () => {
  try {
    return fileUri(await player.stopRecorder());
  } catch (e) {
    return null;
  } finally {
    player.removeRecordBackListener();
  }
};

/** Plays the recording; onEnd() when it finishes. */
export const startPlaying = async (uri, onEnd) => {
  player.addPlayBackListener(e => {
    if (e.duration > 0 && e.currentPosition >= e.duration) {
      stopPlaying();
      onEnd();
    }
  });
  await player.startPlayer(uri);
};

export const stopPlaying = async () => {
  try {
    await player.stopPlayer();
  } catch (e) {
    // already stopped
  } finally {
    player.removePlayBackListener();
  }
};
