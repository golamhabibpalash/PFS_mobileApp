// Design page 1: "Emergency? Seek help now" banner on the home screen.
import React, {useEffect} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import DynamicIcon from '../../Components/DynamicIcon';
import {safetyColors} from './SafetyComponents';
import {getSafetyConfig} from '../../Services/SafetyServices/SafetyApis';

const SosBanner = ({style}) => {
  const navigation = useNavigation();
  // keep the Security numbers on the phone while it is online, so the Call
  // buttons work if the internet is gone when the employee needs them
  useEffect(() => {
    getSafetyConfig();
  }, []);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Emergency. Seek help now"
      activeOpacity={0.85}
      onPress={() => navigation.navigate('EmergencyAssistance')}
      style={[styles.banner, style]}>
      <View style={styles.sos}>
        <Text style={styles.sosText}>SOS</Text>
      </View>
      <View style={{flex: 1}}>
        <Text style={styles.title}>Emergency? Seek help now</Text>
        <Text style={styles.sub}>Send location to Security or call 999</Text>
      </View>
      <DynamicIcon
        iconName="chevron-forward"
        iconType="Ionicons"
        iconSize={22}
        iconColor="#fff"
      />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: safetyColors.red,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  sos: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  sosText: {color: safetyColors.red, fontWeight: '800', fontSize: 16},
  title: {color: '#fff', fontSize: 18, fontWeight: '700'},
  sub: {color: '#FFE3DE', fontSize: 13, marginTop: 2},
});

export default SosBanner;
