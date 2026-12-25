// Design page 4: after "Need Assistance" on an alert.
import React, {useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, View} from 'react-native';
import DynamicIcon from '../../Components/DynamicIcon';
import {
  Card,
  SafetyButton,
  SafetyHeader,
  NoteStep,
  StatusStep,
  TextLink,
  callNumber,
  formatTime,
  safetyColors,
  safetyStyles,
} from './SafetyComponents';
import {runSafely, sendAlertReply} from './safetyActions';
import useRequestStatus from './useRequestStatus';
import {
  EmergencyStatus,
  SafetyResponse,
  getCachedSafetyConfig,
  getSafetyConfig,
  updateRequestLocation,
} from '../../Services/SafetyServices/SafetyApis';
import {
  describeCoordinates,
  getCurrentLocation,
  hasCoordinates,
} from '../../Services/SafetyServices/SafetyLocation';

export const requestSteps = (request, sentAt) => {
  const acknowledged = !!request?.acknowledgedByName;
  const assigned = !!request?.assignedToName;
  const closed = request?.statusId === EmergencyStatus.Closed;
  return {
    sent: {state: 'done', detail: formatTime(sentAt)},
    ack: acknowledged
      ? {state: 'done', detail: `Acknowledged by ${request.acknowledgedByName}`}
      : {state: 'current', detail: 'You will get a notification'},
    onWay: closed
      ? {state: 'done', detail: 'Request closed'}
      : assigned
      ? {state: 'done', detail: `${request.assignedToName} is on the way`}
      : acknowledged
      ? {state: 'current', detail: 'Security may call you on your mobile'}
      : {state: 'pending', detail: null},
  };
};

export const LocationShared = ({location, onShare, sharing}) => (
  <Card style={styles.locCard}>
    <DynamicIcon
      iconName="location-outline"
      iconType="Ionicons"
      iconSize={28}
      iconColor={safetyColors.red}
      iconStyles={{marginRight: 14}}
    />
    <View style={{flex: 1}}>
      <Text style={safetyStyles.label}>
        {hasCoordinates(location) || location?.text
          ? 'Location shared'
          : 'Location not shared'}
      </Text>
      <Text style={styles.locText}>
        {location?.text ||
          (hasCoordinates(location)
            ? `${describeCoordinates(location)}${
                location.accuracy
                  ? ` · ±${Math.round(location.accuracy)} m`
                  : ''
              }`
            : 'Security will call you to find you')}
      </Text>
    </View>
    {onShare && !hasCoordinates(location) ? (
      <TextLink
        title={sharing ? 'Sharing…' : 'Share'}
        color={safetyColors.redDark}
        underline={false}
        onPress={sharing ? undefined : onShare}
      />
    ) : null}
  </Card>
);

const SafetyHelpOnTheWay = ({navigation, route}) => {
  const p = route.params || {};
  const sentAt = new Date(p.sentAt || Date.now());
  const [config, setConfig] = useState(getCachedSafetyConfig);
  const [location, setLocation] = useState(p.location || null);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const {request} = useRequestStatus(p.requestId);
  const steps = requestSteps(request, sentAt);

  useEffect(() => {
    getSafetyConfig().then(setConfig);
  }, []);

  const shareLocationUnsafe = async () => {
    setSharing(true);
    const fix = await getCurrentLocation();
    setSharing(false);
    if (fix.error) {
      Alert.alert(
        'Location unavailable',
        'Turn on location for PFS in Settings, or call Security and tell them where you are.',
      );
      return;
    }
    setLocation(fix);
    if (p.requestId) {
      updateRequestLocation(p.requestId, fix);
    }
  };

  const imSafeUnsafe = async () => {
    setBusy(true);
    const result = await sendAlertReply(
      {alertId: p.alertId, title: p.alertTitle},
      SafetyResponse.Safe,
    );
    setBusy(false);
    if (result.ok) {
      navigation.replace('SafetyMarkedSafe', {
        ...p,
        sentAt: result.sentAt.getTime(),
      });
    } else {
      Alert.alert(
        'Reply not sent',
        result.offline
          ? 'No internet connection. Please call Security to tell them you are safe.'
          : result.message,
      );
    }
  };

  const shareLocation = () =>
    runSafely(shareLocationUnsafe, () => setSharing(false));
  const imSafe = () => runSafely(imSafeUnsafe, () => setBusy(false));

  return (
    <View style={safetyStyles.page}>
      <SafetyHeader title="Security Support" />
      <ScrollView contentContainerStyle={safetyStyles.content}>
        <Card>
          <Text style={[safetyStyles.h2, {fontSize: 20, marginBottom: 6}]}>
            Your request reached Security
          </Text>
          <Text style={safetyStyles.body}>
            Your location was sent to the Security Control Room and an alarm is
            sounding on their screen. Stay where you are if it is safe.
          </Text>
        </Card>

        <Card>
          <Text style={safetyStyles.eyebrow}>STATUS</Text>
          <StatusStep
            state={steps.sent.state}
            title={
              hasCoordinates(location)
                ? 'Request sent with location'
                : 'Request sent'
            }
            detail={steps.sent.detail}
          />
          <StatusStep
            state={steps.ack.state}
            title={
              steps.ack.state === 'done'
                ? 'Security acknowledged'
                : 'Waiting for Security to acknowledge'
            }
            detail={steps.ack.detail}
          />
          {/* notes Security chose to show the employee, oldest first */}
          {(request?.notes || []).map((n, i) => (
            <NoteStep key={`note-${i}`} note={n} />
          ))}
          {request?.assignedToName &&
          request?.statusId !== EmergencyStatus.Closed ? (
            <StatusStep
              state="done"
              title="Assigned to"
              detail={request.assignedToName}
            />
          ) : null}
          {request?.caseNumber ? (
            <Text style={safetyStyles.label}>Case {request.caseNumber}</Text>
          ) : null}
        </Card>

        <LocationShared
          location={location}
          onShare={shareLocation}
          sharing={sharing}
        />

        <SafetyButton
          title="Call Security Control Room"
          icon="call-outline"
          onPress={() => callNumber(config?.controlRoomNumber)}
          style={{marginTop: 4}}
        />
        {config?.controlRoomNumber ? (
          <Text
            style={[safetyStyles.label, safetyStyles.center, {marginTop: 8}]}>
            {config.controlRoomNumber}
          </Text>
        ) : null}
        <SafetyButton
          title={`Call ${config?.emergencyNumber || '999'}`}
          kind="outline"
          onPress={() => callNumber(config?.emergencyNumber || '999')}
          style={{marginTop: 14}}
        />
        <TextLink
          title={busy ? 'Sending…' : 'I am safe now'}
          color={safetyColors.green}
          underline={false}
          onPress={busy ? undefined : imSafe}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  locCard: {flexDirection: 'row', alignItems: 'center'},
  locText: {
    fontSize: 16,
    fontWeight: '600',
    color: safetyColors.ink,
    marginTop: 2,
  },
});

export default SafetyHelpOnTheWay;
