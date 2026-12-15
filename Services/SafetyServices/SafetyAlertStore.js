// Shared state for unanswered safety alerts: the home badge, the Safety
// Alerts screen and the pop-up all read the same list, so a reply sent from
// one place updates the others at once.
import {useSyncExternalStore} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {getMyAlerts} from './SafetyApis';

// Alerts that need no reply stay "open" on the server until they are closed,
// so the ids the employee already dismissed are kept to avoid re-showing them.
const DISMISSED_KEY = 'safetyDismissedInfoAlerts';

let state = {openAlerts: [], loaded: false, snoozedIds: [], dismissedIds: []};
const listeners = new Set();

const setState = patch => {
  state = {...state, ...patch};
  listeners.forEach(l => l());
};

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useSafetyAlerts = () =>
  useSyncExternalStore(subscribe, () => state);

let inFlight = null;

let dismissedLoaded = false;
const loadDismissed = async () => {
  if (dismissedLoaded) {
    return;
  }
  dismissedLoaded = true;
  try {
    const ids = JSON.parse((await AsyncStorage.getItem(DISMISSED_KEY)) || '[]');
    setState({dismissedIds: Array.isArray(ids) ? ids : []});
  } catch (e) {}
};

/** Reloads unanswered alerts. Concurrent calls share one request. */
export const refreshOpenAlerts = () => {
  if (!inFlight) {
    inFlight = loadDismissed()
      .then(getMyAlerts)
      .then(alerts => {
        setState({openAlerts: alerts, loaded: true});
        return alerts;
      })
      .catch(() => state.openAlerts)
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
};

/** Removes an alert from the list once the employee has replied to it. */
export const markAlertAnswered = alertId =>
  setState({
    openAlerts: state.openAlerts.filter(a => a.alertId !== alertId),
  });

/** "Remind me later": hide from the pop-up until the app next comes back. */
export const snoozeAlert = alertId =>
  setState({snoozedIds: [...state.snoozedIds, alertId]});

export const clearSnoozes = () => setState({snoozedIds: []});

/** "OK" on an alert that needs no reply: do not pop it up again. */
export const dismissInfoAlert = alertId => {
  const openIds = state.openAlerts.map(a => a.alertId);
  // keep only ids still open on the server so the list cannot grow forever
  const ids = [...state.dismissedIds, alertId].filter(
    (id, i, all) => all.indexOf(id) === i && openIds.includes(id),
  );
  setState({dismissedIds: ids});
  AsyncStorage.setItem(DISMISSED_KEY, JSON.stringify(ids)).catch(() => {});
};

/** The alert the pop-up should show now, if any. */
export const nextAlertToShow = s =>
  s.openAlerts.find(
    a =>
      !s.snoozedIds.includes(a.alertId) &&
      (a.replyNeeded || !s.dismissedIds.includes(a.alertId)),
  ) || null;

/** Alerts still waiting for this employee's reply (the home badge). */
export const unansweredCount = s =>
  s.openAlerts.filter(a => a.replyNeeded).length;

export const resetSafetyAlerts = () =>
  setState({openAlerts: [], loaded: false, snoozedIds: []});
