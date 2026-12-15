// Design page 3: confirmation after "Mark Safe".
import React, {useState} from 'react';
import {Alert, ScrollView, StyleSheet, Text, View} from 'react-native';
import DynamicIcon from '../../Components/DynamicIcon';
import {
  Card,
  SafetyButton,
  SafetyHeader,
  formatTime,
  safetyColors,
  safetyStyles,
} from './SafetyComponents';
import {runSafely, sendAlertReply} from './safetyActions';
import {SafetyResponse} from '../../Services/SafetyServices/SafetyApis';

const SafetyMarkedSafe = ({navigation, route}) => {
  const p = route.params || {};
  const [busy, setBusy] = useState(false);

  const needHelpUnsafe = async () => {
    setBusy(true);
    const alert = {alertId: p.alertId, title: p.alertTitle};
    const result = await sendAlertReply(alert, SafetyResponse.NeedAssistance);
    setBusy(false);
    if (result.ok) {
      navigation.replace('SafetyHelpOnTheWay', {
        ...p,
        requestId: result.requestId,
        sentAt: result.sentAt.getTime(),
        location: result.location,
      });
    } else if (result.offline) {
      // the full SMS / call options live on the Emergency screen
      navigation.navigate('EmergencyAssistance');
    } else {
      Alert.alert('Reply not sent', result.message);
    }
  };

  const needHelp = () => runSafely(needHelpUnsafe, () => setBusy(false));

  return (
    <View style={safetyStyles.page}>
      <SafetyHeader title="Safety Alert" variant="dark" />
      <ScrollView contentContainerStyle={safetyStyles.content}>
        <View style={styles.tick}>
          <DynamicIcon
            iconName="checkmark"
            iconType="Ionicons"
            iconSize={64}
            iconColor={safetyColors.green}
          />
        </View>
        <Text style={safetyStyles.h1}>You are marked safe</Text>
        <Text style={[safetyStyles.body, safetyStyles.center, styles.sub]}>
          Security Control Room has your reply.{'\n'}Sent at{' '}
          {formatTime(new Date(p.sentAt || Date.now()))}
        </Text>

        <Card style={{marginTop: 24}}>
          <Text style={styles.eyebrow}>ALERT YOU REPLIED TO</Text>
          <Text style={safetyStyles.h2}>{p.alertTitle}</Text>
          {p.alertMessage ? (
            <Text style={[safetyStyles.body, {marginTop: 6}]}>
              {p.alertMessage}
            </Text>
          ) : null}
          <Text style={[safetyStyles.label, {marginTop: 10}]}>
            Status: {p.alertActive === false ? 'Closed' : 'Active'} · Updates
            will appear here
          </Text>
        </Card>

        <Text style={[safetyStyles.body, safetyStyles.center, {marginTop: 12}]}>
          Situation changed?
        </Text>
        <SafetyButton
          title="I need assistance"
          kind="outlineRed"
          loading={busy}
          onPress={needHelp}
          style={{marginTop: 10}}
        />
        <SafetyButton
          title="Back to Home"
          kind="dark"
          onPress={() => navigation.navigate('Home')}
          style={{marginTop: 14}}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  tick: {
    alignSelf: 'center',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: safetyColors.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 24,
  },
  sub: {marginTop: 10, color: safetyColors.muted},
  eyebrow: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: safetyColors.redDark,
    marginBottom: 8,
  },
});

export default SafetyMarkedSafe;
