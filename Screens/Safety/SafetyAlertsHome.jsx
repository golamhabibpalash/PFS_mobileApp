// "Security Alerts" quick link: alerts waiting for a reply, recent alerts and
// the employee's own emergency requests.
import React, {useCallback, useState} from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import DynamicIcon from '../../Components/DynamicIcon';
import {
  Card,
  SafetyHeader,
  formatTime,
  safetyColors,
  safetyStyles,
} from './SafetyComponents';
import SosBanner from './SosBanner';
import AlertResponder from './AlertResponder';
import {levelStyle} from './SafetyAlertModal';
import {
  EmergencyStatus,
  getAlertHistory,
  getMyRequests,
} from '../../Services/SafetyServices/SafetyApis';
import {
  refreshOpenAlerts,
  useSafetyAlerts,
} from '../../Services/SafetyServices/SafetyAlertStore';

const when = date =>
  date
    ? `${date.toLocaleDateString([], {
        day: 'numeric',
        month: 'short',
      })}, ${formatTime(date)}`
    : '';

const responseColor = response =>
  response === 'Safe'
    ? safetyColors.green
    : response === 'Need help'
    ? safetyColors.red
    : response === 'Called 999'
    ? safetyColors.ink
    : safetyColors.muted;

const SafetyAlertsHome = ({navigation}) => {
  const {openAlerts} = useSafetyAlerts();
  const [history, setHistory] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [h, r] = await Promise.all([
        getAlertHistory(),
        getMyRequests(),
        refreshOpenAlerts(),
      ]);
      setHistory(h);
      setRequests(r);
    } catch (e) {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const waiting = openAlerts.filter(a => a.replyNeeded);
  const waitingIds = waiting.map(a => a.alertId);
  const past = history.filter(a => !waitingIds.includes(a.alertId));

  const alertRow = (alert, needsReply) => {
    const look = levelStyle(alert.levelId);
    return (
      <TouchableOpacity
        key={alert.alertId}
        activeOpacity={0.8}
        onPress={() => alert.isActive && setSelected(alert)}>
        <Card
          style={[
            styles.row,
            needsReply && {borderColor: look.bg, borderWidth: 2},
          ]}>
          <View style={[styles.levelBar, {backgroundColor: look.bg}]} />
          <View style={{flex: 1}}>
            <Text style={[styles.kicker, {color: look.text}]}>
              {[alert.isDrill ? 'DRILL' : null, alert.level.toUpperCase()]
                .filter(Boolean)
                .join(' · ')}
              {alert.isActive ? '' : ' · CLOSED'}
            </Text>
            <Text style={safetyStyles.h2}>{alert.title}</Text>
            <Text style={safetyStyles.label} numberOfLines={2}>
              {alert.message}
            </Text>
            <Text
              style={[
                styles.meta,
                {color: needsReply ? look.text : responseColor(alert.response)},
              ]}>
              {needsReply
                ? 'Tap to reply'
                : alert.replyNeeded
                ? `Your reply: ${alert.response}${
                    alert.respondedOn ? ` · ${when(alert.respondedOn)}` : ''
                  }`
                : 'For information'}
              <Text style={{color: safetyColors.muted}}>
                {' '}
                · {when(alert.sentOn)}
              </Text>
            </Text>
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <View style={safetyStyles.page}>
      <SafetyHeader title="Security Alerts" variant="dark" />
      <ScrollView
        contentContainerStyle={safetyStyles.content}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }>
        <SosBanner style={{marginBottom: 20}} />

        {waiting.length > 0 ? (
          <>
            <Text style={styles.section}>Needs your reply</Text>
            {waiting.map(a => alertRow(a, true))}
          </>
        ) : null}

        <Text style={styles.section}>Recent alerts</Text>
        {failed ? (
          <TouchableOpacity onPress={load}>
            <Text style={styles.empty}>
              Could not load alerts. Tap to retry.
            </Text>
          </TouchableOpacity>
        ) : past.length === 0 && !loading ? (
          <Text style={styles.empty}>No safety alerts sent to you yet.</Text>
        ) : (
          past.map(a => alertRow(a, false))
        )}

        {requests.length > 0 ? (
          <>
            <Text style={styles.section}>My emergency requests</Text>
            {requests.map(r => (
              <TouchableOpacity
                key={r.id}
                activeOpacity={0.8}
                onPress={() =>
                  navigation.navigate('EmergencyRequestSent', {
                    requestId: r.id,
                    caseNumber: r.caseNumber,
                    sentAt: r.createdOn ? r.createdOn.getTime() : null,
                  })
                }>
                <Card style={styles.row}>
                  <DynamicIcon
                    iconName="shield-outline"
                    iconType="Ionicons"
                    iconSize={26}
                    iconColor={
                      r.statusId === EmergencyStatus.Closed
                        ? safetyColors.muted
                        : safetyColors.red
                    }
                    iconStyles={{marginRight: 12}}
                  />
                  <View style={{flex: 1}}>
                    <Text style={safetyStyles.h2}>{r.caseNumber}</Text>
                    <Text style={safetyStyles.label}>
                      {r.status} · {when(r.createdOn)}
                      {r.assignedToName ? ` · ${r.assignedToName}` : ''}
                    </Text>
                  </View>
                  <DynamicIcon
                    iconName="chevron-forward"
                    iconType="Ionicons"
                    iconSize={20}
                    iconColor={safetyColors.muted}
                  />
                </Card>
              </TouchableOpacity>
            ))}
          </>
        ) : null}
      </ScrollView>
      {selected ? (
        <AlertResponder
          key={selected.alertId}
          alert={selected}
          onClose={() => {
            setSelected(null);
            load();
          }}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    fontSize: 18,
    fontWeight: '700',
    color: safetyColors.ink,
    marginBottom: 10,
    marginTop: 6,
  },
  row: {flexDirection: 'row', alignItems: 'center', overflow: 'hidden'},
  levelBar: {width: 4, alignSelf: 'stretch', borderRadius: 2, marginRight: 12},
  kicker: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  meta: {fontSize: 13, fontWeight: '600', marginTop: 6},
  empty: {color: safetyColors.muted, fontSize: 15, marginBottom: 16},
});

export default SafetyAlertsHome;
