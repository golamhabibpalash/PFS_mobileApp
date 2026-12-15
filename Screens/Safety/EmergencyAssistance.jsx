// Design page 6: the SOS / Emergency button.
import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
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
import {buildSosSms, runSafely} from './safetyActions';
import {
  errorMessage,
  getSafetyConfig,
  isNetworkError,
  sendEmergency,
} from '../../Services/SafetyServices/SafetyApis';
import {
  describeCoordinates,
  getCurrentLocation,
  hasCoordinates,
} from '../../Services/SafetyServices/SafetyLocation';

/** A drawn street-map backdrop with the "you are here" dot. */
const MapBackdrop = () => (
  <View style={styles.map}>
    <View
      style={[
        styles.road,
        {
          top: 70,
          left: -20,
          right: -20,
          height: 22,
          transform: [{rotate: '-7deg'}],
        },
      ]}
    />
    <View
      style={[
        styles.road,
        {
          top: 150,
          left: -20,
          right: -20,
          height: 20,
          transform: [{rotate: '-4deg'}],
        },
      ]}
    />
    <View
      style={[
        styles.road,
        {
          top: -20,
          bottom: -20,
          left: 70,
          width: 20,
          transform: [{rotate: '-5deg'}],
        },
      ]}
    />
    <View
      style={[
        styles.road,
        {
          top: -20,
          bottom: -20,
          right: 90,
          width: 18,
          transform: [{rotate: '3deg'}],
        },
      ]}
    />
    <View
      style={[
        styles.block,
        {top: 95, left: 20, width: 90, height: 55, backgroundColor: '#D6E8CF'},
      ]}
    />
    <View style={[styles.block, {top: 85, right: 20, width: 80, height: 70}]} />
    <View style={styles.pulse} />
    <View style={styles.dotRing}>
      <View style={styles.dot} />
    </View>
  </View>
);

const EmergencyAssistance = ({navigation}) => {
  const employee = useSelector(s => s.UserProfileLoad?.employeeData);
  const [config, setConfig] = useState(null);
  const [location, setLocation] = useState(null);
  const [locating, setLocating] = useState(true);
  const [locationError, setLocationError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [placeText, setPlaceText] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [offlineSms, setOfflineSms] = useState(null);

  const locateUnsafe = async () => {
    setLocating(true);
    setLocationError(null);
    const fix = await getCurrentLocation();
    setLocating(false);
    if (fix.error) {
      setLocationError(fix.error);
      setEditing(true);
    } else {
      setLocation(fix);
    }
  };

  useEffect(() => {
    getSafetyConfig().then(setConfig);
    locate();
    // run once when the screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sendUnsafe = async () => {
    const outgoing = {...(location || {}), text: placeText.trim()};
    if (!hasCoordinates(outgoing) && !outgoing.text) {
      setEditing(true);
      Alert.alert(
        'Where are you?',
        'Your location could not be detected. Type where you are (building, floor, room) and press Send again.',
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

  const locationCaption = locating
    ? 'Your location · detecting'
    : hasCoordinates(location)
    ? `Your location · auto-detected${
        location.accuracy ? ` ±${Math.round(location.accuracy)} m` : ''
      }`
    : locationError === 'permission'
    ? 'Location permission is off · type where you are'
    : 'Your location · type where you are';

  const emergencyNumber = config?.emergencyNumber || '999';

  return (
    <View style={safetyStyles.page}>
      <SafetyHeader title="Emergency Safety Assistance" icon="close" />
      <ScrollView
        contentContainerStyle={{paddingBottom: 40}}
        keyboardShouldPersistTaps="handled">
        <MapBackdrop />
        <View style={{padding: 16}}>
          <Card style={styles.locCard}>
            <DynamicIcon
              iconName="location-outline"
              iconType="Ionicons"
              iconSize={28}
              iconColor={safetyColors.red}
              iconStyles={{marginRight: 12}}
            />
            <View style={{flex: 1}}>
              <Text style={safetyStyles.label}>{locationCaption}</Text>
              {editing ? (
                <TextInput
                  value={placeText}
                  onChangeText={setPlaceText}
                  placeholder="e.g. Tiger's Den, Level 6, pantry"
                  placeholderTextColor={safetyColors.faint}
                  style={styles.placeInput}
                  maxLength={500}
                  autoFocus={!locating && !hasCoordinates(location)}
                />
              ) : (
                <View style={{flexDirection: 'row', alignItems: 'center'}}>
                  {locating ? (
                    <ActivityIndicator
                      size="small"
                      color={safetyColors.red}
                      style={{marginRight: 8}}
                    />
                  ) : null}
                  <Text style={styles.locText}>{locationTitle}</Text>
                </View>
              )}
            </View>
            <TouchableOpacity
              onPress={() => setEditing(e => !e)}
              style={{padding: 6}}>
              <Text style={styles.edit}>{editing ? 'Done' : 'Edit'}</Text>
            </TouchableOpacity>
          </Card>
          {!locating && !hasCoordinates(location) ? (
            <TouchableOpacity
              onPress={locate}
              style={{alignSelf: 'flex-start', marginBottom: 10}}>
              <Text style={styles.edit}>Try detecting my location again</Text>
            </TouchableOpacity>
          ) : null}

          <Card>
            <Text style={safetyStyles.label}>
              What is happening? (optional)
            </Text>
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="Type what is happening"
              placeholderTextColor={safetyColors.faint}
              multiline
              maxLength={2000}
              style={styles.message}
            />
          </Card>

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
          <Text
            style={[safetyStyles.label, safetyStyles.center, {marginTop: 14}]}>
            Your location is shared only when you press Send. If there is no
            internet, the app will offer to send it by SMS.
          </Text>
        </View>
      </ScrollView>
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
  map: {height: 230, backgroundColor: '#E9E6DF', overflow: 'hidden'},
  road: {position: 'absolute', backgroundColor: '#FFFFFF'},
  block: {position: 'absolute', backgroundColor: '#D5D1C8', borderRadius: 6},
  pulse: {
    position: 'absolute',
    top: 115 - 60,
    left: '50%',
    marginLeft: -60,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(200,64,47,0.2)',
  },
  dotRing: {
    position: 'absolute',
    top: 115 - 13,
    left: '50%',
    marginLeft: -13,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: safetyColors.red,
  },
  locCard: {flexDirection: 'row', alignItems: 'center'},
  locText: {
    fontSize: 17,
    fontWeight: '700',
    color: safetyColors.ink,
    marginTop: 2,
    flexShrink: 1,
  },
  placeInput: {
    fontSize: 16,
    color: safetyColors.ink,
    borderBottomWidth: 1,
    borderBottomColor: safetyColors.faint,
    paddingVertical: 4,
    marginTop: 2,
  },
  edit: {color: safetyColors.redDark, fontSize: 15, fontWeight: '600'},
  message: {
    minHeight: 80,
    fontSize: 16,
    color: safetyColors.ink,
    textAlignVertical: 'top',
    marginTop: 6,
  },
  row: {flexDirection: 'row', marginTop: 14, marginHorizontal: -4},
  half: {flex: 1, marginHorizontal: 4},
});

export default EmergencyAssistance;
