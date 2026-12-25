import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {useNavigation} from '@react-navigation/native';
import DynamicIcon from '../../Components/DynamicIcon';
import {blBgColors} from '../../App/Accessibilities';

export const safetyColors = {
  red: '#C8402F',
  redDark: '#A3321F',
  redSoft: '#FBEDEB',
  redTint: '#F9DCD8',
  green: '#34754C',
  greenSoft: '#DDF5E4',
  amber: '#E8962E',
  amberSoft: '#FDF1CF',
  ink: '#121212',
  body: '#3B3B3B',
  muted: '#6B6B6B',
  faint: '#BDBDBD',
  card: '#FFFFFF',
  page: blBgColors.defaultBackground,
  infoSoft: '#ECF0FB',
  infoText: '#26408B',
};

export const formatTime = date =>
  date ? date.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}) : '';

const cleanNumber = number => String(number || '').replace(/[^\d+]/g, '');

export const callNumber = number => {
  const n = cleanNumber(number);
  if (!n) {
    Alert.alert('No number', 'The Security number is not available yet.');
    return;
  }
  Linking.openURL(`tel:${n}`).catch(() =>
    Alert.alert('Cannot call', `Please dial ${n} from your phone.`),
  );
};

export const sendSms = (number, body) => {
  const n = cleanNumber(number);
  const sep = Platform.OS === 'ios' ? '&' : '?';
  Linking.openURL(`sms:${n}${sep}body=${encodeURIComponent(body)}`).catch(() =>
    Alert.alert('Cannot open Messages', `Please send an SMS to ${n}.`),
  );
};

/** Header bar: red for emergency screens, the app's dark gradient otherwise. */
export const SafetyHeader = ({
  title,
  variant = 'red',
  icon = 'back',
  onBack,
}) => {
  const navigation = useNavigation();
  const content = (
    <View style={styles.headerRow}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={icon === 'close' ? 'Close' : 'Back'}
        onPress={onBack || (() => navigation.goBack())}
        style={styles.headerBack}>
        <DynamicIcon
          iconName={icon === 'close' ? 'close' : 'chevron-back'}
          iconType="Ionicons"
          iconSize={26}
          iconColor="#fff"
        />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
  if (variant === 'red') {
    return (
      <View style={[styles.header, {backgroundColor: safetyColors.red}]}>
        {content}
      </View>
    );
  }
  return (
    <LinearGradient
      colors={[blBgColors.primaryGradient, blBgColors.secondaryGradient]}
      start={{x: 0, y: 1}}
      end={{x: 1, y: 0}}
      style={styles.header}>
      {content}
    </LinearGradient>
  );
};

/** Big rounded button. kind: red | green | dark | outline | outlineRed */
export const SafetyButton = ({
  title,
  subtitle,
  onPress,
  kind = 'red',
  icon,
  iconType = 'Ionicons',
  loading,
  disabled,
  style,
}) => {
  const k = buttonKinds[kind] || buttonKinds.red;
  // Android only accepts a real boolean here ("disabled cannot be cast from
  // String to Boolean"), so whatever the caller passes is coerced.
  const inactive = Boolean(disabled || loading);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.8}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.button,
        {backgroundColor: k.bg, borderColor: k.border},
        inactive && {opacity: 0.6},
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={k.text} />
      ) : (
        <>
          <View style={styles.buttonRow}>
            {icon ? (
              <DynamicIcon
                iconName={icon}
                iconType={iconType}
                iconSize={22}
                iconColor={k.text}
                iconStyles={{marginRight: 10}}
              />
            ) : null}
            <Text style={[styles.buttonText, {color: k.text}]}>{title}</Text>
          </View>
          {subtitle ? (
            <Text style={[styles.buttonSub, {color: k.sub}]}>{subtitle}</Text>
          ) : null}
        </>
      )}
    </TouchableOpacity>
  );
};

const buttonKinds = {
  red: {
    bg: safetyColors.red,
    border: safetyColors.red,
    text: '#fff',
    sub: '#FFE3DE',
  },
  green: {
    bg: safetyColors.green,
    border: safetyColors.green,
    text: '#fff',
    sub: '#E4F5EA',
  },
  dark: {
    bg: safetyColors.ink,
    border: safetyColors.ink,
    text: '#fff',
    sub: '#D0D0D0',
  },
  outline: {
    bg: 'transparent',
    border: safetyColors.ink,
    text: safetyColors.ink,
    sub: safetyColors.muted,
  },
  outlineRed: {
    bg: 'transparent',
    border: safetyColors.red,
    text: safetyColors.redDark,
    sub: safetyColors.muted,
  },
};

export const Card = ({children, style}) => (
  <View style={[styles.card, style]}>{children}</View>
);

/** One line of a status timeline: done (green tick), current (amber ring) or pending. */
export const StatusStep = ({state, title, detail}) => (
  <View style={styles.step}>
    <View
      style={[
        styles.stepDot,
        state === 'done' && styles.stepDone,
        state === 'current' && styles.stepCurrent,
      ]}>
      {state === 'done' ? (
        <DynamicIcon
          iconName="checkmark"
          iconType="Ionicons"
          iconSize={15}
          iconColor="#fff"
        />
      ) : null}
    </View>
    <View style={{flex: 1}}>
      <Text
        style={[
          styles.stepTitle,
          state === 'pending' && {color: safetyColors.muted},
        ]}>
        {title}
      </Text>
      {detail ? <Text style={styles.stepDetail}>{detail}</Text> : null}
    </View>
  </View>
);

/** A note from Security in the status timeline. */
export const NoteStep = ({note}) => (
  <View
    style={styles.noteStep}
    accessible
    accessibilityLabel={`Note from Security: ${note.text}`}>
    <View style={styles.noteDot}>
      <DynamicIcon
        iconName="chatbubble-ellipses"
        iconType="Ionicons"
        iconSize={13}
        iconColor="#fff"
      />
    </View>
    <View style={styles.noteBody}>
      <Text style={styles.noteTitle}>Note from Security</Text>
      <Text style={styles.noteText}>{note.text}</Text>
      {note.byName || note.sentOn ? (
        <Text style={styles.noteMeta}>
          {[note.byName, note.sentOn ? formatTime(note.sentOn) : null]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}
    </View>
  </View>
);

export const TextLink = ({
  title,
  onPress,
  color = safetyColors.body,
  underline = true,
}) => (
  <TouchableOpacity
    accessibilityRole="button"
    onPress={onPress}
    style={styles.textLink}>
    <Text
      style={[
        styles.textLinkText,
        {color},
        underline && {textDecorationLine: 'underline'},
      ]}>
      {title}
    </Text>
  </TouchableOpacity>
);

export const safetyStyles = StyleSheet.create({
  page: {flex: 1, backgroundColor: safetyColors.page},
  content: {padding: 16, paddingBottom: 40},
  label: {fontSize: 13, color: safetyColors.muted},
  eyebrow: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: safetyColors.muted,
    marginBottom: 12,
  },
  h1: {
    fontSize: 24,
    fontWeight: '700',
    color: safetyColors.ink,
    textAlign: 'center',
  },
  h2: {fontSize: 18, fontWeight: '700', color: safetyColors.ink},
  body: {fontSize: 15, color: safetyColors.body, lineHeight: 21},
  center: {textAlign: 'center'},
});

const styles = StyleSheet.create({
  header: {paddingTop: Platform.OS === 'ios' ? 50 : 36, paddingBottom: 14},
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  headerBack: {padding: 6, marginRight: 8},
  headerTitle: {color: '#fff', fontSize: 20, fontWeight: '700', flex: 1},
  button: {
    borderRadius: 12,
    borderWidth: 2,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 54,
  },
  buttonRow: {flexDirection: 'row', alignItems: 'center'},
  buttonText: {fontSize: 17, fontWeight: '700'},
  buttonSub: {fontSize: 12, marginTop: 2},
  card: {
    backgroundColor: safetyColors.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  step: {flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14},
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: safetyColors.faint,
    marginRight: 14,
    marginTop: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDone: {
    backgroundColor: safetyColors.green,
    borderColor: safetyColors.green,
  },
  stepCurrent: {borderColor: safetyColors.amber},
  stepTitle: {fontSize: 16, fontWeight: '600', color: safetyColors.ink},
  stepDetail: {fontSize: 13, color: safetyColors.muted, marginTop: 2},
  noteStep: {flexDirection: 'row', alignItems: 'flex-start', marginBottom: 14},
  noteDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    marginRight: 14,
    marginTop: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: safetyColors.infoText,
  },
  noteBody: {
    flex: 1,
    backgroundColor: safetyColors.infoSoft,
    borderRadius: 10,
    padding: 10,
  },
  noteTitle: {fontSize: 13, fontWeight: '700', color: safetyColors.infoText},
  noteText: {
    fontSize: 16,
    color: safetyColors.ink,
    marginTop: 3,
    lineHeight: 22,
  },
  noteMeta: {fontSize: 12, color: safetyColors.muted, marginTop: 4},
  textLink: {alignSelf: 'center', padding: 12},
  textLinkText: {fontSize: 15},
});
