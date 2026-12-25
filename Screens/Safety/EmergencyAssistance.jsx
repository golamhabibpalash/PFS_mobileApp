// Design page 6: the SOS / Emergency button.
import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useSelector} from 'react-redux';
import DynamicIcon from '../../Components/DynamicIcon';
import {
  Card,
  SafetyButton,
  SafetyHeader,
  callNumber,
  safetyColors,
  safetyStyles,
} from './SafetyComponents';
import NoInternetSheet from './NoInternetSheet';
import VoiceRecorder from './VoiceRecorder';
import LocationPicker from './LocationPicker';
import {
  buildSosSms,
  hasQuickMessage,
  runSafely,
  toggleQuickMessage,
} from './safetyActions';
import {
  errorMessage,
  getCachedSafetyConfig,
  getSafetyConfig,
  isNetworkError,
  sendEmergency,
} from '../../Services/SafetyServices/SafetyApis';
import {
  describeCoordinates,
  getCurrentLocation,
  hasCoordinates,
} from '../../Services/SafetyServices/SafetyLocation';

/** Ready-made phrases (set by the admin): a tap adds one to the message, a second tap removes it. */
const QuickMessages = ({phrases, message, onChange}) =>
  phrases.length ? (
    <View style={styles.chips}>
      {phrases.map(phrase => {
        const on = hasQuickMessage(message, phrase);
        return (
          <TouchableOpacity
            key={phrase}
            onPress={() => onChange(toggleQuickMessage(message, phrase))}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityRole="button"
            accessibilityState={{selected: on}}
            accessibilityLabel={on ? `Remove: ${phrase}` : `Add: ${phrase}`}>
            <Text style={[styles.chipText, on && styles.chipTextOn]}>
              {on ? '✓ ' : '+ '}
              {phrase}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  ) : null;

// What the employee sees, and the button that fixes it, when no position was found
const LOCATION_PROBLEMS = {
  permission: {
    caption: 'Location permission is off · type where you are',
    action: 'Allow location and try again',
  },
  blocked: {
    caption: 'Location is blocked for PFS · type where you are',
    action: 'Open settings to allow location',
  },
  off: {
    caption: 'Location is turned off on this phone · type where you are',
    action: 'Turn on location',
  },
  unavailable: {
    caption: 'Your location · type where you are',
    action: 'Try detecting my location again',
  },
};

const openLocationSettings = problem => {
  if (problem === 'off' && Platform.OS === 'android') {
    Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() =>
      Linking.openSettings(),
    );
  } else {
    Linking.openSettings();
  }
};

const EmergencyAssistance = ({navigation}) => {
  const employee = useSelector(s => s.UserProfileLoad?.employeeData);
  // keeps the pinned buttons above the iPhone home indicator / Android navigation bar
  const insets = useSafeAreaInsets();
  const [config, setConfig] = useState(getCachedSafetyConfig);
  const [location, setLocation] = useState(null);
  // the phone's own position, for the picker's "my location" button
  const [gpsFix, setGpsFix] = useState(null);
  const [locating, setLocating] = useState(true);
  const [locationError, setLocationError] = useState(null);
  const [picking, setPicking] = useState(false);
  // the employee put the pin on the map: a later GPS answer must not move it
  const [pickedOnMap, setPickedOnMap] = useState(false);
  const pickedRef = useRef(false);
  const [placeText, setPlaceText] = useState('');
  const [message, setMessage] = useState('');
  const [voice, setVoice] = useState(null);
  const voiceRef = useRef(null);
  const [sending, setSending] = useState(false);
  const [offlineSms, setOfflineSms] = useState(null);

  const locateUnsafe = async () => {
    setLocating(true);
    setLocationError(null);
    const fix = await getCurrentLocation();
    setLocating(false);
    if (fix.error) {
      setLocationError(fix.error);
    } else {
      setGpsFix(fix);
      if (!pickedRef.current) {
        setLocation(fix);
      }
    }
  };

  // OK in the map picker: the point under the pin (none without the map) and the name
  const onPicked = ({latitude, longitude, name}) => {
    setPicking(false);
    setPlaceText(name);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      pickedRef.current = true;
      setPickedOnMap(true);
      setLocation({
        latitude,
        longitude,
        accuracy: null,
        capturedOn: Date.now(),
      });
    }
  };

  useEffect(() => {
    getSafetyConfig().then(setConfig);
    locate();
    // run once when the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from phone Settings, opened with the button below: try again. Only
  // then: Android's own location dialog also sends the app to the background,
  // and retrying after the employee says "No thanks" would show it again.
  const sentToSettings = useRef(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && sentToSettings.current) {
        sentToSettings.current = false;
        locate();
      }
    });
    return () => sub.remove();
    // locate is recreated each render and only reads state setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendUnsafe = async () => {
    // a recording still running when Send is pressed is stopped and kept
    const recorded = voiceRef.current ? await voiceRef.current.finish() : voice;
    const outgoing = {...(location || {}), text: placeText.trim()};
    if (!hasCoordinates(outgoing) && !outgoing.text) {
      Alert.alert(
        'Where are you?',
        'Your location could not be detected. Choose it on the map or type where you are (building, floor, room), then press Send again.',
        [{text: 'Choose location', onPress: () => setPicking(true)}],
      );
      return;
    }
    setSending(true);
    try {
      const result = await sendEmergency(outgoing, message.trim());
      navigation.replace('EmergencyRequestSent', {
        requestId: result.requestId,
        caseNumber: result.caseNumber,
        sentAt: Date.now(),
        message: message.trim(),
        location: outgoing,
        // uploaded by the next screen, so it never delays the request
        voice: recorded || null,
      });
    } catch (error) {
      if (isNetworkError(error)) {
        setOfflineSms(
          buildSosSms({
            employee,
            location: outgoing,
            locationText: outgoing.text,
            message,
          }),
        );
      } else {
        Alert.alert(
          'Not sent',
          errorMessage(
            error,
            'Your message could not be sent. Please call Security.',
          ),
        );
      }
    } finally {
      setSending(false);
    }
  };

  const locate = () => runSafely(locateUnsafe, () => setLocating(false));
  const send = () => runSafely(sendUnsafe, () => setSending(false));

  const locationTitle = placeText.trim()
    ? placeText.trim()
    : hasCoordinates(location)
    ? describeCoordinates(location)
    : locating
    ? 'Finding your location…'
    : 'Location not available';

  const locationCaption = pickedOnMap
    ? 'Your location · chosen on the map'
    : locating
    ? 'Your location · detecting'
    : hasCoordinates(location)
    ? `Your location · auto-detected${
        location.accuracy ? ` ±${Math.round(location.accuracy)} m` : ''
      }`
    : (LOCATION_PROBLEMS[locationError] || LOCATION_PROBLEMS.unavailable)
        .caption;

  // blocked or switched off: only the phone's settings can fix it
  const needsSettings = locationError === 'blocked' || locationError === 'off';
  const fixLocation = () => {
    if (needsSettings) {
      sentToSettings.current = true;
      openLocationSettings(locationError);
    } else {
      locate();
    }
  };

  const emergencyNumber = config?.emergencyNumber || '999';

  return (
    <View style={safetyStyles.page}>
      <SafetyHeader title="Emergency Assistance" icon="close" />
      <KeyboardAvoidingView
        style={{flex: 1}}
        // Android too: from Android 15 the app is drawn full-screen and the
        // window no longer shrinks for the keyboard (where it still does, the
        // keyboard no longer overlaps and this adds nothing)
        behavior="padding">
        <ScrollView
          style={{flex: 1}}
          contentContainerStyle={{paddingBottom: 16}}
          keyboardShouldPersistTaps="handled">
          <View style={{padding: 16}}>
            <Card style={styles.locCard}>
              <View style={{flex: 1}}>
                <Text style={safetyStyles.label}>{locationCaption}</Text>
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  {locating && !pickedOnMap ? (
                    <ActivityIndicator
                      size="small"
                      color={safetyColors.red}
                      style={{marginRight: 8}}
                    />
                  ) : null}
                  <Text style={styles.locText}>{locationTitle}</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setPicking(true)}
                style={styles.pickButton}
                accessibilityRole="button"
                accessibilityLabel="Choose your location on the map">
                <DynamicIcon
                  iconName="location"
                  iconType="Ionicons"
                  iconSize={26}
                  iconColor="#fff"
                />
              </TouchableOpacity>
            </Card>
            {!locating && !hasCoordinates(location) ? (
              <TouchableOpacity
                onPress={fixLocation}
                style={{alignSelf: 'flex-start', marginBottom: 10}}>
                <Text style={styles.edit}>
                  {
                    (
                      LOCATION_PROBLEMS[locationError] ||
                      LOCATION_PROBLEMS.unavailable
                    ).action
                  }
                </Text>
              </TouchableOpacity>
            ) : null}

            <Card>
              <Text style={safetyStyles.label}>
                What is happening? (optional)
              </Text>
              <VoiceRecorder ref={voiceRef} voice={voice} onChange={setVoice} />
              <TextInput
                value={message}
                onChangeText={setMessage}
                placeholder="Type what is happening"
                placeholderTextColor={safetyColors.faint}
                multiline
                maxLength={2000}
                style={styles.message}
              />
              <QuickMessages
                phrases={
                  (config || getCachedSafetyConfig()).quickMessages || []
                }
                message={message}
                onChange={text => setMessage(text.slice(0, 2000))}
              />
            </Card>

            <Text
              style={[safetyStyles.label, safetyStyles.center, {marginTop: 4}]}>
              Your location is shared only when you press Send. If there is no
              internet, the app will offer to send it by SMS.
            </Text>
          </View>
        </ScrollView>
        {/* pinned: Send and the Call buttons never scroll away or hide under the keyboard */}
        <View
          style={[
            styles.footer,
            {paddingBottom: Math.max(insets.bottom, 8) + 4},
          ]}>
          <SafetyButton
            title="Send Message to Security"
            icon="paper-plane-outline"
            loading={sending}
            onPress={send}
          />
          <View style={styles.row}>
            <SafetyButton
              title={`Call ${emergencyNumber}`}
              subtitle="Police · Fire · Ambulance"
              kind="dark"
              onPress={() => callNumber(emergencyNumber)}
              style={styles.half}
            />
            <SafetyButton
              title={
                config?.controlRoomNumber
                  ? `Call ${config.controlRoomNumber}`
                  : 'Call Security'
              }
              subtitle="Banglalink Security"
              kind="outline"
              onPress={() => callNumber(config?.controlRoomNumber)}
              style={styles.half}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
      <LocationPicker
        visible={picking}
        start={location}
        current={gpsFix}
        name={placeText}
        onCancel={() => setPicking(false)}
        onDone={onPicked}
      />
      <NoInternetSheet
        visible={!!offlineSms}
        config={config}
        smsBody={offlineSms || ''}
        onClose={() => setOfflineSms(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
    marginHorizontal: -4,
  },
  chip: {
    borderWidth: 1,
    borderColor: safetyColors.redTint,
    backgroundColor: safetyColors.card,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
    margin: 4,
  },
  chipOn: {backgroundColor: safetyColors.red, borderColor: safetyColors.red},
  chipText: {fontSize: 14, color: safetyColors.redDark, fontWeight: '600'},
  chipTextOn: {color: '#fff'},
  locCard: {flexDirection: 'row', alignItems: 'center'},
  locText: {
    fontSize: 17,
    fontWeight: '700',
    color: safetyColors.ink,
    marginTop: 2,
    flexShrink: 1,
  },
  pickButton: {
    marginLeft: 12,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: safetyColors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  edit: {color: safetyColors.redDark, fontSize: 15, fontWeight: '600'},
  message: {
    minHeight: 80,
    fontSize: 16,
    color: safetyColors.ink,
    textAlignVertical: 'top',
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#E2DED7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  row: {flexDirection: 'row', marginTop: 8, marginHorizontal: -4},
  footer: {
    backgroundColor: safetyColors.page,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D9D4CC',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: {width: 0, height: -2},
  },
  half: {flex: 1, marginHorizontal: 4},
});

export default EmergencyAssistance;
