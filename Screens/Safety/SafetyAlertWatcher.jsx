// App-wide: while signed in, checks for unanswered safety alerts when the app
// starts or comes back to the foreground, or when a safety push arrives, and
// pops the newest one up. The backend asks for exactly this pattern (no short
// polling timer). What each push does (refresh, which screen it opens) is set
// in Services/SafetyServices/pushRoutes.js.
import React, {useEffect, useRef} from 'react';
import {AppState} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import {useAuthState} from '../../Navigation/AuthContext';
import {
  listenForPushes,
  registerForPush,
} from '../../Services/SafetyServices/SafetyPush';
import AlertResponder from './AlertResponder';
import {
  clearSnoozes,
  nextAlertToShow,
  refreshOpenAlerts,
  resetSafetyAlerts,
  snoozeAlert,
  useSafetyAlerts,
} from '../../Services/SafetyServices/SafetyAlertStore';

/** Refreshes and opens what a push asks for; never throws. */
export const actOnPush = (push, navigation, {open}) => {
  const {action} = push;
  if (action.refreshAlerts) {
    clearSnoozes();
    refreshOpenAlerts();
  }
  const go = () => {
    if (!action.screen) {
      return;
    }
    try {
      navigation.navigate(action.screen, action.params);
    } catch (e) {
      // a pop-up from the refresh still shows the alert
    }
  };
  if (open) {
    go();
    return;
  }
  // With the app open the phone shows no notification. A safety alert pops up
  // from the refresh; anything else gets a banner the employee can tap.
  if (!action.refreshAlerts && (push.title || push.body)) {
    Toast.show({
      type: 'info',
      text1: push.title || 'PFS',
      text2: push.body,
      visibilityTime: 6000,
      onPress: () => {
        Toast.hide();
        go();
      },
    });
  }
};

const SafetyAlertWatcher = () => {
  const {IsAuthenticated} = useAuthState();
  const alerts = useSafetyAlerts();
  const appState = useRef(AppState.currentState);
  const navigation = useNavigation();

  useEffect(() => {
    if (!IsAuthenticated) {
      resetSafetyAlerts();
      return;
    }
    refreshOpenAlerts();
    const sub = AppState.addEventListener('change', next => {
      if (appState.current.match(/inactive|background/) && next === 'active') {
        clearSnoozes();
        refreshOpenAlerts();
      }
      appState.current = next;
    });
    return () => sub.remove();
  }, [IsAuthenticated]);

  useEffect(() => {
    if (!IsAuthenticated) {
      return;
    }
    let stopTokenUpdates = () => {};
    let active = true;
    registerForPush().then(stop => {
      if (active) {
        stopTokenUpdates = stop;
      } else {
        stop();
      }
    });
    const stopListening = listenForPushes({
      onReceive: push => actOnPush(push, navigation, {open: false}),
      onOpen: push => actOnPush(push, navigation, {open: true}),
    });
    return () => {
      active = false;
      stopTokenUpdates();
      stopListening();
    };
  }, [IsAuthenticated, navigation]);

  const alert = IsAuthenticated ? nextAlertToShow(alerts) : null;
  if (!alert) {
    return null;
  }
  // Closing without a reply (e.g. after Call 999) hides it until next time.
  return (
    <AlertResponder
      key={alert.alertId}
      alert={alert}
      onClose={() => snoozeAlert(alert.alertId)}
    />
  );
};

export default SafetyAlertWatcher;
