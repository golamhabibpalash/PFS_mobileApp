// Design page 2: the in-app pop-up for an active safety alert.
import React from 'react';
import {Modal, ScrollView, StyleSheet, Text, View} from 'react-native';
import DynamicIcon from '../../Components/DynamicIcon';
import {
  SafetyButton,
  TextLink,
  formatTime,
  safetyColors,
  safetyStyles,
} from './SafetyComponents';

export const levelStyle = levelId =>
  levelId === 3
    ? {
        bg: safetyColors.red,
        soft: safetyColors.redSoft,
        text: safetyColors.redDark,
      }
    : levelId === 2
    ? {bg: '#C46A1A', soft: '#FCEFDF', text: '#8A4A10'}
    : {bg: '#2F5BB7', soft: safetyColors.infoSoft, text: safetyColors.infoText};

const SafetyAlertModal = ({
  alert,
  config,
  busy,
  onSafe,
  onNeedHelp,
  onCall999,
  onLater,
  onDismiss,
}) => {
  if (!alert) {
    return null;
  }
  const look = levelStyle(alert.levelId);
  const emergencyNumber = config?.emergencyNumber || '999';
  const kicker = [
    alert.isDrill ? 'DRILL' : null,
    (alert.level || '').toUpperCase(),
    'SAFETY ALERT',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onLater}>
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <View style={[styles.head, {backgroundColor: look.bg}]}>
            <DynamicIcon
              iconName="warning-outline"
              iconType="Ionicons"
              iconSize={34}
              iconColor="#fff"
              iconStyles={{marginRight: 14}}
            />
            <View style={{flex: 1}}>
              <Text style={styles.kicker}>{kicker}</Text>
              <Text style={styles.title}>{alert.title}</Text>
            </View>
          </View>
          <ScrollView
            style={{maxHeight: 520}}
            contentContainerStyle={styles.body}>
            <Text style={[safetyStyles.body, {fontSize: 16, lineHeight: 23}]}>
              {alert.message}
            </Text>
            <Text style={[safetyStyles.label, {marginTop: 14}]}>
              Sent by: {alert.sentBy || 'Security Control Room'}
              {'    '}
              {formatTime(alert.sentOn)}
            </Text>

            {alert.replyNeeded ? (
              <>
                <View style={[styles.note, {backgroundColor: look.soft}]}>
                  <Text style={[styles.noteText, {color: look.text}]}>
                    Please reply so Security knows you are safe.
                  </Text>
                </View>
                <SafetyButton
                  title="Mark Safe"
                  kind="green"
                  icon="checkmark"
                  disabled={Boolean(busy)}
                  loading={busy === 'safe'}
                  onPress={onSafe}
                  style={styles.gap}
                />
                <SafetyButton
                  title="Need Assistance"
                  kind="red"
                  icon="location-outline"
                  disabled={Boolean(busy)}
                  loading={busy === 'help'}
                  onPress={onNeedHelp}
                  style={styles.gap}
                />
                <SafetyButton
                  title={`Call ${emergencyNumber}`}
                  kind="outline"
                  icon="call-outline"
                  disabled={Boolean(busy)}
                  onPress={onCall999}
                  style={styles.gap}
                />
                <TextLink title="Remind me later" onPress={onLater} />
              </>
            ) : (
              <SafetyButton
                title="OK, got it"
                kind="dark"
                onPress={onDismiss}
                style={{marginTop: 18}}
              />
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 14,
  },
  dialog: {backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden'},
  head: {flexDirection: 'row', alignItems: 'center', padding: 18},
  kicker: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  title: {color: '#fff', fontSize: 22, fontWeight: '700'},
  body: {padding: 18},
  note: {borderRadius: 10, padding: 12, marginTop: 14, marginBottom: 6},
  noteText: {fontSize: 14, fontWeight: '600'},
  gap: {marginTop: 12},
});

export default SafetyAlertModal;
