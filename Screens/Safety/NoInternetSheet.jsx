// Design page 8: the request could not reach Security, offer SMS and calls.
import React from 'react';
import {Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import DynamicIcon from '../../Components/DynamicIcon';
import {
  SafetyButton,
  callNumber,
  safetyColors,
  safetyStyles,
  sendSms,
} from './SafetyComponents';

const NoInternetSheet = ({visible, onClose, config, smsBody}) => {
  const smsNumber = config?.smsFallbackNumber || config?.controlRoomNumber;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={styles.titleRow}>
          <View style={styles.iconBubble}>
            <DynamicIcon
              iconName="cloud-offline-outline"
              iconType="Ionicons"
              iconSize={24}
              iconColor="#B5531B"
            />
          </View>
          <Text style={[safetyStyles.h2, {fontSize: 20}]}>
            No internet connection
          </Text>
        </View>
        <Text style={[safetyStyles.body, {marginBottom: 14}]}>
          Your message could not reach Security. Send it as an SMS instead,
          using normal mobile network.
        </Text>
        <View style={styles.smsBox}>
          <Text style={safetyStyles.label}>
            SMS to Security Control Room{smsNumber ? ` · ${smsNumber}` : ''}
          </Text>
          <Text style={[safetyStyles.body, {marginTop: 4}]}>{smsBody}</Text>
        </View>
        <SafetyButton
          title="Send by SMS"
          icon="chatbox-outline"
          onPress={() => sendSms(smsNumber, smsBody)}
          style={{marginBottom: 12}}
        />
        <View style={styles.row}>
          <SafetyButton
            title={`Call ${config?.emergencyNumber || '999'}`}
            kind="dark"
            onPress={() => callNumber(config?.emergencyNumber || '999')}
            style={styles.half}
          />
          <SafetyButton
            title="Call Security"
            kind="outline"
            onPress={() => callNumber(config?.controlRoomNumber)}
            style={styles.half}
          />
        </View>
        <Text
          style={[safetyStyles.label, safetyStyles.center, {marginTop: 12}]}>
          Calls work without internet.
        </Text>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {flex: 1, backgroundColor: 'rgba(0,0,0,0.5)'},
  sheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D0D0D0',
    marginBottom: 16,
  },
  titleRow: {flexDirection: 'row', alignItems: 'center', marginBottom: 12},
  iconBubble: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: safetyColors.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  smsBox: {
    backgroundColor: '#F4EFF6',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  row: {flexDirection: 'row', justifyContent: 'space-between'},
  half: {flex: 1, marginHorizontal: 4},
});

export default NoInternetSheet;
