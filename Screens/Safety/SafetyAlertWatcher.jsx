// App-wide: while signed in, checks for unanswered safety alerts when the app
// starts or comes back to the foreground, and pops the newest one up.
// The backend asks for exactly this pattern (no short polling timer).
import React, {useEffect, useRef} from 'react';
import {AppState} from 'react-native';
import {useAuthState} from '../../Navigation/AuthContext';
import AlertResponder from './AlertResponder';
import {
  clearSnoozes,
  nextAlertToShow,
  refreshOpenAlerts,
  resetSafetyAlerts,
  snoozeAlert,
  useSafetyAlerts,
} from '../../Services/SafetyServices/SafetyAlertStore';

const SafetyAlertWatcher = () => {
  const {IsAuthenticated} = useAuthState();
  const alerts = useSafetyAlerts();
  const appState = useRef(AppState.currentState);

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
