// Design page 7: status of an emergency request sent from the SOS screen.
import React, {useEffect, useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, View} from 'react-native';
import DynamicIcon from '../../Components/DynamicIcon';
import {
  Card,
  SafetyButton,
  SafetyHeader,
  StatusStep,
  TextLink,
  callNumber,
  formatTime,
  safetyColors,
  safetyStyles,
} from './SafetyComponents';
import useRequestStatus from './useRequestStatus';
import {requestSteps} from './SafetyHelpOnTheWay';
import {
  EmergencyStatus,
  cancelEmergencyRequest,
  errorMessage,
  getSafetyConfig,
  isNetworkError,
} from '../../Services/SafetyServices/SafetyApis';
import {runSafely} from './safetyActions';
import {hasCoordinates} from '../../Services/SafetyServices/SafetyLocation';

const EmergencyRequestSent = ({navigation, route}) => {
  const p = route.params || {};
  const [config, setConfig] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const {request, reload} = useRequestStatus(p.requestId);
  const sentAt = request?.createdOn || new Date(p.sentAt || Date.now());
  const steps = requestSteps(
    cancelled ? {...request, statusId: EmergencyStatus.Closed} : request,
    sentAt,
  );
  const closed = cancelled || request?.statusId === EmergencyStatus.Closed;

  useEffect(() => {
    getSafetyConfig().then(setConfig);
  }, []);

  // When the cancel cannot reach the server, the employee must still be able
  // to stop Security coming: point them to the phone.
  const callInstead = message =>
    Alert.alert('Could not cancel', message, [
      {text: 'Close', style: 'cancel'},
      {
        text: 'Call Security',
        onPress: () => callNumber(config?.controlRoomNumber),
      },
    ]);

  const sendCancel = async () => {
    setCancelling(true);
    try {
      await cancelEmergencyRequest(p.requestId, 'It was a mistake');
      setCancelled(true);
      reload();
    } catch (error) {
      if (isNetworkError(error)) {
        callInstead(
          'No internet connection. Call Security and tell them it was a mistake.',
        );
      } else if (error?.response?.status === 404) {
        // server without the CancelRequest endpoint yet
        callInstead(
          'Cancelling from the app is not available yet. Call Security and tell them it was a mistake.',
        );
      } else {
        callInstead(
          errorMessage(
            error,
            'Your request could not be cancelled. Call Security and tell them it was a mistake.',
          ),
        );
      }
    }
  };

  const cancel = () =>
    Alert.alert(
      'Cancel this request?',
      'Security will be told it was a mistake and will not come.',
      [
        {text: 'Keep request', style: 'cancel'},
        {
          text: 'Yes, cancel it',
          style: 'destructive',
          onPress: () => runSafely(sendCancel, () => setCancelling(false)),
        },
      ],
    );

  const withLocation = hasCoordinates(p.location) || !!p.location?.text;

  return (
    <View style={safetyStyles.page}>
      <SafetyHeader
        title="Request sent"
        onBack={() =>
          navigation.canGoBack()
            ? navigation.goBack()
            : navigation.navigate('Home')
        }
      />
      <ScrollView contentContainerStyle={safetyStyles.content}>
        <View style={styles.halo}>
          <View style={styles.shield}>
            <DynamicIcon
              iconName="shield-outline"
              iconType="Ionicons"
              iconSize={38}
              iconColor="#fff"
            />
          </View>
        </View>
        <Text style={safetyStyles.h1}>
          {cancelled
            ? 'Request cancelled'
            : closed
            ? 'Request closed'
            : 'Security has your request'}
        </Text>
        <Text style={[safetyStyles.body, safetyStyles.center, styles.sub]}>
          Sent at {formatTime(sentAt)}
          {withLocation ? ' with your location' : ''}.
          {closed ? '' : '\nKeep this screen open if you can.'}
        </Text>

        <Card style={{marginTop: 20}}>
          <StatusStep
            state="done"
            title="Delivered to Security Control Room"
            detail={steps.sent.detail}
          />
          <StatusStep
            state={steps.ack.state}
            title={
              steps.ack.state === 'done'
                ? 'Acknowledged by duty officer'
                : 'Waiting for the duty officer'
            }
            detail={
              steps.ack.state === 'done'
                ? request.acknowledgedByName
                : steps.ack.detail
            }
          />
          <StatusStep
            state={steps.onWay.state}
            title="Help on the way"
            detail={steps.onWay.detail}
          />
          {request?.caseNumber || p.caseNumber ? (
            <Text style={safetyStyles.label}>
              Case {request?.caseNumber || p.caseNumber}
            </Text>
          ) : null}
        </Card>

        {p.message ? (
          <Card>
            <Text style={safetyStyles.label}>Your message</Text>
            <Text
              style={[
                safetyStyles.body,
                {fontSize: 17, marginTop: 4, color: safetyColors.ink},
              ]}>
              {p.message}
            </Text>
          </Card>
        ) : null}

        <View style={styles.row}>
          <SafetyButton
            title="Call Security"
            onPress={() => callNumber(config?.controlRoomNumber)}
            style={styles.half}
          />
          <SafetyButton
            title={`Call ${config?.emergencyNumber || '999'}`}
            kind="dark"
            onPress={() => callNumber(config?.emergencyNumber || '999')}
            style={styles.half}
          />
        </View>
        {cancelled ? (
          <Text style={[safetyStyles.body, safetyStyles.center, styles.done]}>
            Request cancelled. Security has been told it was a mistake.
          </Text>
        ) : !closed && p.requestId ? (
          <TextLink
            title={
              cancelling ? 'Cancelling…' : 'Cancel request – it was a mistake'
            }
            onPress={cancelling ? undefined : cancel}
          />
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  halo: {
    alignSelf: 'center',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: safetyColors.redTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  shield: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: safetyColors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sub: {marginTop: 10, color: safetyColors.muted},
  done: {marginTop: 16, color: safetyColors.green, fontWeight: '600'},
  row: {flexDirection: 'row', marginTop: 4, marginHorizontal: -4},
  half: {flex: 1, marginHorizontal: 4},
});

export default EmergencyRequestSent;
