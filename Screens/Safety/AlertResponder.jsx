// Shows the alert pop-up for one alert and carries out the employee's reply.
// Used by the app-wide watcher and by the Safety Alerts screen.
import React, {useEffect, useState} from 'react';
import {Alert} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {useSelector} from 'react-redux';
import SafetyAlertModal from './SafetyAlertModal';
import NoInternetSheet from './NoInternetSheet';
import {callNumber} from './SafetyComponents';
import {buildSosSms, runSafely, sendAlertReply} from './safetyActions';
import {
  SafetyResponse,
  getCachedSafetyConfig,
  getSafetyConfig,
  markAlertOpened,
  replyToAlert,
} from '../../Services/SafetyServices/SafetyApis';
import {
  dismissInfoAlert,
  markAlertAnswered,
  snoozeAlert,
} from '../../Services/SafetyServices/SafetyAlertStore';

/** Plain, serializable alert fields for navigation params. */
export const alertParams = alert => ({
  alertId: alert.alertId,
  alertTitle: alert.title,
  alertMessage: alert.message,
  alertActive: alert.isActive,
});

const AlertResponder = ({alert, onClose}) => {
  const navigation = useNavigation();
  const employee = useSelector(s => s.UserProfileLoad?.employeeData);
  const [config, setConfig] = useState(getCachedSafetyConfig);
  const [busy, setBusy] = useState(null);
  const [offline, setOffline] = useState(null);

  useEffect(() => {
    getSafetyConfig().then(setConfig);
  }, []);

  useEffect(() => {
    if (alert?.alertId) {
      markAlertOpened(alert.alertId);
    }
  }, [alert?.alertId]);

  const replyUnsafe = async (response, kind) => {
    setBusy(kind);
    const result = await sendAlertReply(alert, response);
    setBusy(null);
    if (result.ok) {
      onClose?.();
      if (response === SafetyResponse.NeedAssistance) {
        navigation.navigate('SafetyHelpOnTheWay', {
          ...alertParams(alert),
          requestId: result.requestId,
          sentAt: result.sentAt.getTime(),
          location: result.location,
        });
      } else {
        navigation.navigate('SafetyMarkedSafe', {
          ...alertParams(alert),
          sentAt: result.sentAt.getTime(),
        });
      }
      return;
    }
    if (result.offline) {
      setOffline(
        buildSosSms({
          employee,
          location: result.location,
          alertTitle: alert.title,
          message:
            response === SafetyResponse.Safe
              ? 'I am safe.'
              : 'I need assistance.',
        }),
      );
      return;
    }
    Alert.alert('Reply not sent', result.message);
  };

  const reply = (response, kind) =>
    runSafely(
      () => replyUnsafe(response, kind),
      () => setBusy(null),
    );

  const call999 = () => {
    callNumber(config?.emergencyNumber || '999');
    // record the reply without holding up the call
    replyToAlert(alert.alertId, SafetyResponse.Called999)
      .then(() => markAlertAnswered(alert.alertId))
      .catch(() => {});
    onClose?.();
  };

  if (!alert) {
    return null;
  }

  return (
    <>
      {!offline ? (
        <SafetyAlertModal
          alert={alert}
          config={config}
          busy={busy}
          onSafe={() => reply(SafetyResponse.Safe, 'safe')}
          onNeedHelp={() => reply(SafetyResponse.NeedAssistance, 'help')}
          onCall999={call999}
          onLater={() => {
            snoozeAlert(alert.alertId);
            onClose?.();
          }}
          onDismiss={() => {
            dismissInfoAlert(alert.alertId);
            onClose?.();
          }}
        />
      ) : null}
      <NoInternetSheet
        visible={!!offline}
        config={config}
        smsBody={offline || ''}
        onClose={() => setOffline(null)}
      />
    </>
  );
};

export default AlertResponder;
