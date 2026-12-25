// Optional voice message on the Emergency page: record (up to a minute),
// listen back, delete. The parent gets {uri, seconds} through onChange and can
// call ref.finish() on Send to stop a recording still running and keep it.
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import DynamicIcon from '../../Components/DynamicIcon';
import {safetyColors, safetyStyles} from './SafetyComponents';
import {
  MAX_VOICE_SECONDS,
  askMicrophone,
  formatSeconds,
  startPlaying,
  startRecording,
  stopPlaying,
  stopRecording,
} from '../../Services/SafetyServices/SafetyVoice';

const Icon = ({name, color = safetyColors.red, size = 22}) => (
  <DynamicIcon
    iconName={name}
    iconType="Ionicons"
    iconSize={size}
    iconColor={color}
  />
);

const VoiceRecorder = forwardRef(({voice, onChange}, ref) => {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const recordingRef = useRef(false);
  const secondsRef = useRef(0);

  const finishRecording = async () => {
    if (!recordingRef.current) {
      return voice;
    }
    recordingRef.current = false;
    setRecording(false);
    const uri = await stopRecording();
    const kept =
      uri && secondsRef.current >= 1
        ? {uri, seconds: secondsRef.current}
        : null;
    onChange(kept);
    return kept;
  };

  useImperativeHandle(ref, () => ({finish: finishRecording}));

  // leaving the page: never keep the microphone or speaker running
  useEffect(
    () => () => {
      if (recordingRef.current) {
        recordingRef.current = false;
        stopRecording();
      }
      stopPlaying();
    },
    [],
  );

  const onTick = value => {
    secondsRef.current = value;
    setSeconds(value);
    if (value >= MAX_VOICE_SECONDS && recordingRef.current) {
      finishRecording();
    }
  };

  const start = async () => {
    const permission = await askMicrophone();
    if (permission !== 'granted') {
      Alert.alert(
        'Microphone is off',
        'Allow PFS to use the microphone to record a voice message. You can still type what is happening.',
        permission === 'blocked'
          ? [
              {text: 'Not now', style: 'cancel'},
              {text: 'Open settings', onPress: () => Linking.openSettings()},
            ]
          : [{text: 'OK'}],
      );
      return;
    }
    await stopPlaying();
    setPlaying(false);
    secondsRef.current = 0;
    setSeconds(0);
    try {
      recordingRef.current = true;
      setRecording(true);
      await startRecording(onTick);
    } catch (e) {
      recordingRef.current = false;
      setRecording(false);
      Alert.alert(
        'Could not record',
        'The microphone could not be used. Type what is happening instead.',
      );
    }
  };

  const togglePlay = async () => {
    if (playing) {
      await stopPlaying();
      setPlaying(false);
      return;
    }
    try {
      setPlaying(true);
      await startPlaying(voice.uri, () => setPlaying(false));
    } catch (e) {
      setPlaying(false);
    }
  };

  const remove = async () => {
    await stopPlaying();
    setPlaying(false);
    onChange(null);
  };

  if (recording) {
    return (
      <View style={[styles.box, styles.recordingBox]}>
        <View style={styles.dot} />
        <Text style={[styles.text, {color: safetyColors.redDark}]}>
          Recording {formatSeconds(seconds)} /{' '}
          {formatSeconds(MAX_VOICE_SECONDS)}
        </Text>
        <TouchableOpacity
          onPress={finishRecording}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel="Stop recording">
          <Icon name="stop-circle" size={30} />
          <Text style={styles.actionText}>Stop</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (voice) {
    return (
      <View style={styles.box}>
        <TouchableOpacity
          onPress={togglePlay}
          style={styles.play}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Stop playing' : 'Play voice message'}>
          <Icon name={playing ? 'stop' : 'play'} color="#fff" size={20} />
        </TouchableOpacity>
        <Text style={styles.text}>
          Voice message {formatSeconds(voice.seconds)}
        </Text>
        <TouchableOpacity
          onPress={remove}
          style={styles.action}
          accessibilityRole="button"
          accessibilityLabel="Delete voice message">
          <Icon name="trash-outline" color={safetyColors.muted} />
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <TouchableOpacity
      onPress={start}
      style={[styles.box, styles.recordButton]}
      accessibilityRole="button"
      accessibilityLabel="Record a voice message">
      <View style={styles.play}>
        <Icon name="mic" color="#fff" />
      </View>
      <Text style={[styles.text, styles.recordText]}>
        Record a voice message
      </Text>
      <Text style={safetyStyles.label}>
        up to {formatSeconds(MAX_VOICE_SECONDS)}
      </Text>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 56,
    marginTop: 12,
    backgroundColor: safetyColors.redSoft,
  },
  // highlighted: the quickest way to tell Security what is happening
  recordButton: {
    borderWidth: 1.5,
    borderColor: safetyColors.red,
    backgroundColor: safetyColors.redSoft,
    minHeight: 60,
  },
  recordText: {color: safetyColors.redDark, fontWeight: '700'},
  recordingBox: {borderWidth: 1, borderColor: safetyColors.red},
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: safetyColors.red,
    marginRight: 10,
  },
  text: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    fontWeight: '600',
    color: safetyColors.ink,
  },
  play: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: safetyColors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {flexDirection: 'row', alignItems: 'center', padding: 6},
  actionText: {
    marginLeft: 4,
    color: safetyColors.redDark,
    fontWeight: '600',
    fontSize: 15,
  },
});

export default VoiceRecorder;
