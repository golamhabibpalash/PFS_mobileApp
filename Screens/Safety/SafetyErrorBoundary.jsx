// Catches any render error inside a Safety screen so the app never closes on
// the employee during an emergency: they get the call buttons instead.
import React from 'react';
import {Linking, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {getCachedSafetyConfig} from '../../Services/SafetyServices/SafetyApis';

const RED = '#C8402F';

class SafetyErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = {error: null};
  }

  static getDerivedStateFromError(error) {
    return {error};
  }

  componentDidCatch(error, info) {
    console.error('Safety screen error:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) {
      return this.props.children;
    }
    // The pop-up watcher renders over every screen: when it fails, hide it
    // rather than covering the app with an error page.
    if (this.props.silent) {
      return null;
    }
    const call = n => Linking.openURL(`tel:${n}`).catch(() => {});
    const {controlRoomNumber, emergencyNumber} = getCachedSafetyConfig();
    return (
      <View style={styles.page}>
        <Text style={styles.title}>Something went wrong on this screen</Text>
        <Text style={styles.body}>
          If you need help now, call Security or 999 directly. Calls work
          without the app.
        </Text>
        {controlRoomNumber ? (
          <TouchableOpacity
            style={[styles.button, {backgroundColor: RED}]}
            onPress={() => call(controlRoomNumber)}>
            <Text style={styles.buttonText}>
              Call Security{controlRoomNumber ? ` (${controlRoomNumber})` : ''}
            </Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.button, {backgroundColor: '#121212'}]}
          onPress={() => call(emergencyNumber || '999')}>
          <Text style={styles.buttonText}>Call {emergencyNumber || '999'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.link}
          onPress={() => {
            this.setState({error: null});
            this.props.onReset?.();
          }}>
          <Text style={styles.linkText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

/** Wraps a Safety screen component in the boundary ("Go back" leaves it). */
export const withSafetyBoundary = Screen => {
  const Wrapped = props => (
    <SafetyErrorBoundary
      onReset={() =>
        props.navigation?.canGoBack()
          ? props.navigation.goBack()
          : props.navigation?.navigate('Home')
      }>
      <Screen {...props} />
    </SafetyErrorBoundary>
  );
  Wrapped.displayName = `Safety(${
    Screen.displayName || Screen.name || 'Screen'
  })`;
  return Wrapped;
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#F9F4FA',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#121212',
    marginBottom: 10,
    textAlign: 'center',
  },
  body: {fontSize: 15, color: '#3B3B3B', textAlign: 'center', marginBottom: 24},
  button: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  buttonText: {color: '#fff', fontSize: 17, fontWeight: '700'},
  link: {alignSelf: 'center', padding: 12},
  linkText: {fontSize: 15, color: '#3B3B3B', textDecorationLine: 'underline'},
});

export default SafetyErrorBoundary;
