/**
 * @format
 */
import 'react-native-gesture-handler';

import {AppRegistry, LogBox} from 'react-native';
import App from './App';
import {name as appName} from './app.json';
import {setPushBackgroundHandler} from './Services/SafetyServices/SafetyPush';

LogBox.ignoreLogs(['ViewPropTypes will be removed from React Native']);

setPushBackgroundHandler();

AppRegistry.registerComponent(appName, () => App);
