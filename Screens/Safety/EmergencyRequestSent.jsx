// Design page 7: status of an emergency request sent from the SOS screen.
import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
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
import useRequestStatus from './useRequestStatus';
import {requestSteps} from './SafetyHelpOnTheWay';
import {
  EmergencyStatus,
  cancelEmergencyRequest,
  errorMessage,
  getCachedSafetyConfig,
  getSafetyConfig,
  isNetworkError,
  sendEmergencyMessage,
  uploadEmergencyVoice,
} from '../../Services/SafetyServices/SafetyApis';
import {
  formatSeconds,
  startPlaying,
  stopPlaying,
} from '../../Services/SafetyServices/SafetyVoice';
import {runSafely} from './safetyActions';
import {hasCoordinates} from '../../Services/SafetyServices/SafetyLocation';

const EmergencyRequestSent = ({navigation, route}) => {
  const p = route.params || {};
  const [config, setConfig] = useState(getCachedSafetyConfig);
  const [cancelling, setCancelling] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const {request, reload} = useRequestStatus(p.requestId);
  const sentAt = request?.createdOn || new Date(p.sentAt || Date.now());
  const steps = requestSteps(
    cancelled ? {...request, statusId: EmergencyStatus.Closed} : request,
    sentAt,
  );
  const closed = cancelled || request?.statusId === EmergencyStatus.Closed;
  // the voice message recorded on the Emergency page: 'sending' | 'sent' | 'failed'
  const [voiceState, setVoiceState] = useState(p.voice ? 'sending' : null);
  const [voiceError, setVoiceError] = useState('');
  // follow-up texts: what the employee typed now, and what was sent
  const [draft, setDraft] = useState('');
  const [sendingText, setSendingText] = useState(false);
  const [sentHere, setSentHere] = useState([]);
  const scrollRef = useRef(null);
  // the server's list once it has caught up with what was sent from here
  // typed on the Emergency page; from the server when reopened from the list
  const firstMessage = p.message || request?.message || '';
  const messages =
    request?.messages && request.messages.length >= sentHere.length
      ? request.messages
      : sentHere;
  // older servers send no message list: hide the box rather than fail on Send
  const canMessage =
    !closed && !!p.requestId && Array.isArray(request?.messages);

  const sendTextUnsafe = async () => {
    const text = draft.trim();
    if (!text || sendingText) {
      return;
    }
    setSendingText(true);
    try {
      await sendEmergencyMessage(p.requestId, text);
      setSentHere(list => [...list, {text, sentOn: new Date()}]);
      setDraft('');
      reload();
    } catch (error) {
      Alert.alert(
        'Not sent',
        isNetworkError(error)
          ? 'No internet connection. Call Security instead.'
          : error?.response?.status === 404
          ? 'Sending messages is not available yet. Call Security instead.'
          : errorMessage(
              error,
              'Your message could not be sent. Call Security instead.',
            ),
      );
    } finally {
      setSendingText(false);
    }
  };
  const sendText = () => runSafely(sendTextUnsafe, () => setSendingText(false));

  // the employee can listen to what they sent (the recording still on the phone)
  const [playing, setPlaying] = useState(false);

  useEffect(() => () => stopPlaying(), []);

  const togglePlay = async () => {
    if (playing) {
      await stopPlaying();
      setPlaying(false);
      return;
    }
    try {
      setPlaying(true);
      await startPlaying(p.voice.uri, () => setPlaying(false));
    } catch (e) {
      setPlaying(false);
      Alert.alert(
        'Could not play',
        'The voice message is no longer on this phone.',
      );
    }
  };

  useEffect(() => {
    getSafetyConfig().then(setConfig);
  }, []);

  const sendVoice = async () => {
    setVoiceState('sending');
    try {
      await uploadEmergencyVoice(p.requestId, p.voice);
      setVoiceState('sent');
    } catch (error) {
      setVoiceError(
        isNetworkError(error)
          ? 'No internet connection.'
          : errorMessage(error, 'It could not be sent.'),
      );
      setVoiceState('failed');
    }
  };

  useEffect(() => {
    if (p.voice && p.requestId) {
      runSafely(sendVoice);
    }
    // once, for the recording this screen was opened with
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      await cancelEmergencyRequest(p.requestId);
      setCancelled(true);
      reload();
    } catch (error) {
      if (isNetworkError(error)) {
        callInstead(
          'No internet connection. Call Security and ask them to cancel your request.',
        );
      } else if (error?.response?.status === 404) {
        // server without the CancelRequest endpoint yet
        callInstead(
          'Cancelling from the app is not available yet. Call Security and ask them to cancel your request.',
        );
      } else {
        callInstead(
          errorMessage(
            error,
            'Your request could not be cancelled. Call Security and ask them to cancel your request.',
          ),
        );
      }
    }
  };

  const cancel = () =>
    Alert.alert(
      'Cancel this request?',
      'Security will be told and will not come.',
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
      {/* from Android 15 the window no longer shrinks for the keyboard */}
      <KeyboardAvoidingView style={{flex: 1}} behavior="padding">
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={safetyStyles.content}
          keyboardShouldPersistTaps="handled">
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
            {/* notes Security chose to show the employee, oldest first */}
            {(request?.notes || []).map((n, i) => (
              <NoteStep key={`note-${i}`} note={n} />
            ))}
            {/* only once Security has assigned someone: nothing to wait for before */}
            {request?.assignedToName && !closed ? (
              <StatusStep
                state="done"
                title="Assigned to"
                detail={request.assignedToName}
              />
            ) : null}

            {request?.caseNumber || p.caseNumber ? (
              <Text style={safetyStyles.label}>
                Case {request?.caseNumber || p.caseNumber}
              </Text>
            ) : null}
          </Card>

          {firstMessage || messages.length || canMessage ? (
            <Card>
              <Text style={safetyStyles.label}>
                {messages.length
                  ? 'Your messages'
                  : firstMessage
                  ? 'Your message'
                  : 'Message to Security'}
              </Text>
              {firstMessage ? (
                <Text style={styles.messageText}>{firstMessage}</Text>
              ) : null}
              {messages.map((m, i) => (
                <View key={`${i}-${m.text}`} style={styles.followUp}>
                  <Text style={styles.messageText}>{m.text}</Text>
                  {m.sentOn ? (
                    <Text style={safetyStyles.label}>
                      Sent at {formatTime(m.sentOn)}
                    </Text>
                  ) : null}
                </View>
              ))}
              {canMessage ? (
                <View style={styles.composer}>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={
                      firstMessage || messages.length
                        ? 'Add more for Security'
                        : 'Type a message for Security'
                    }
                    placeholderTextColor={safetyColors.faint}
                    multiline
                    maxLength={1000}
                    style={styles.input}
                    onFocus={() =>
                      setTimeout(
                        () => scrollRef.current?.scrollToEnd({animated: true}),
                        300,
                      )
                    }
                  />
                  <TouchableOpacity
                    onPress={sendText}
                    disabled={!draft.trim() || sendingText}
                    style={[
                      styles.sendButton,
                      (!draft.trim() || sendingText) && {opacity: 0.5},
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Send message to Security">
                    {sendingText ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <DynamicIcon
                        iconName="paper-plane"
                        iconType="Ionicons"
                        iconSize={20}
                        iconColor="#fff"
                      />
                    )}
                  </TouchableOpacity>
                </View>
              ) : null}
            </Card>
          ) : null}

          {voiceState ? (
            <Card>
              <View style={styles.voiceRow}>
                {p.voice?.uri ? (
                  <TouchableOpacity
                    onPress={() => runSafely(togglePlay)}
                    style={styles.play}
                    accessibilityRole="button"
                    accessibilityLabel={
                      playing ? 'Stop playing' : 'Play your voice message'
                    }>
                    <DynamicIcon
                      iconName={playing ? 'stop' : 'play'}
                      iconType="Ionicons"
                      iconSize={20}
                      iconColor="#fff"
                    />
                  </TouchableOpacity>
                ) : (
                  <DynamicIcon
                    iconName="mic"
                    iconType="Ionicons"
                    iconSize={22}
                    iconColor={safetyColors.red}
                  />
                )}
                <View style={{flex: 1, marginLeft: 10}}>
                  <Text style={styles.voiceTitle}>
                    Voice message {formatSeconds(p.voice?.seconds)}
                  </Text>
                  <Text
                    style={[
                      safetyStyles.label,
                      voiceState === 'sent' && {color: safetyColors.green},
                      voiceState === 'failed' && {color: safetyColors.redDark},
                    ]}>
                    {voiceState === 'sending'
                      ? 'Sending to Security…'
                      : voiceState === 'sent'
                      ? 'Sent to Security'
                      : `Not sent. ${voiceError}`}
                  </Text>
                </View>
                {voiceState === 'sending' ? (
                  <ActivityIndicator color={safetyColors.red} />
                ) : null}
              </View>
              {voiceState === 'failed' && !closed ? (
                <TextLink
                  title="Try sending the voice message again"
                  onPress={() => runSafely(sendVoice)}
                />
              ) : null}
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
              Request cancelled. Security has been told.
            </Text>
          ) : !closed && p.requestId ? (
            <TextLink
              title={cancelling ? 'Cancelling…' : 'Cancel request'}
              onPress={cancelling ? undefined : cancel}
            />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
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
  voiceRow: {flexDirection: 'row', alignItems: 'center'},
  messageText: {
    fontSize: 17,
    marginTop: 4,
    color: safetyColors.ink,
    lineHeight: 23,
  },
  followUp: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D9D4CC',
  },
  composer: {flexDirection: 'row', alignItems: 'flex-end', marginTop: 12},
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: '#D9D4CC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 16,
    color: safetyColors.ink,
    backgroundColor: '#fff',
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginLeft: 8,
    backgroundColor: safetyColors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: safetyColors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTitle: {fontSize: 16, fontWeight: '600', color: safetyColors.ink},
});

export default EmergencyRequestSent;
