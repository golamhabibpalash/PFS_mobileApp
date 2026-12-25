import {
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import React from 'react';
import DynamicIcon from '../../Components/DynamicIcon';
import {blBgColors} from '../../App/Accessibilities';
import {useSelector, useDispatch} from 'react-redux';
import {useAuthState} from '../../Navigation/AuthContext';
import {loadSubMenus} from '../../Services/CommonServices/ModuleHomeMenuProcessSlice';
import {useNavigation} from '@react-navigation/native';
import {safetyColors} from '../Safety/SafetyComponents';

// Security group: every employee can open Security Alerts (alerts to answer and
// Emergency Assistance), so the tile is built in rather than taken from the
// server menu, which only lists items behind a permission. A server menu entry
// for the same page replaces it, so it never shows twice.
const SAFETY_URL = 'SafetyAlertsHome';
const SAFETY_TILE = {
  RootTitle: 'Security Alerts',
  RootUrl: SAFETY_URL,
  // same icon and colour as the Security Alerts quick link on the home screen
  RootIcon: 'shield-checkmark-outline',
  RootIconType: 'Ionicons',
  RootIconColor: safetyColors.red,
  RootPFS: 'S',
  builtIn: true,
};

/** The menu entries to render (other groups' entries render as empty spacers, as before). */
export const moduleTiles = (dynamicMenu, pfs) => {
  const menu = dynamicMenu || [];
  const hasSafety = menu.some(
    n => n.RootUrl === SAFETY_URL && n.RootPFS === 'S',
  );
  return pfs === 'S' && !hasSafety ? [SAFETY_TILE, ...menu] : menu;
};

const isTile = (rootNode, pfs) =>
  !!rootNode.RootUrl && rootNode.RootPFS === pfs;

const ModuleDashboard = () => {
  const dispatch = useDispatch();
  const navigation = useNavigation();
  const {menus, pfs} = useSelector(state => state.menuLoad);
  const authState = useAuthState();
  const RenderModuleGroup = () => {
    return (
      <>
        {moduleTiles(authState.DynamicMenu, pfs).map((rootNode, index) =>
          isTile(rootNode, pfs) ? (
            <TouchableOpacity
              style={styles.moduleBlock}
              key={index}
              onPress={() => {
                if (rootNode.builtIn) {
                  navigation.navigate(rootNode.RootUrl);
                  return;
                }
                dispatch(
                  loadSubMenus({
                    dynamicMenu: authState.DynamicMenu,
                    url: rootNode.RootUrl,
                  }),
                ),
                  navigation.navigate(rootNode.RootUrl, {
                    title: rootNode.RootTitle,
                  });
              }}>
              <View style={styles.moduleIconWrapper}>
                <DynamicIcon
                  iconName={rootNode.RootIcon}
                  iconType={rootNode.RootIconType}
                  iconSize={35}
                  iconColor={rootNode.RootIconColor || '#000'}
                />
              </View>
              <View style={styles.moduleTitleTextArea}>
                <Text style={styles.menuItemText}>{rootNode.RootTitle}</Text>
              </View>
            </TouchableOpacity>
          ) : (
            <View key={index} />
          ),
        )}
      </>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <RenderModuleGroup />
    </SafeAreaView>
  );
};

export default ModuleDashboard;

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: blBgColors.defaultBackground,
    flex: 1,
    justifyContent: 'space-evenly',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  moduleBlock: {
    width: '30%',
    padding: 10,
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: 10,
  },
  moduleIconWrapper: {
    padding: 10,
    backgroundColor: '#fff',
    alignItems: 'center',
    borderRadius: 8,
    elevation: 5,
    minWidth: 80,
  },
  moduleTitleTextArea: {
    padding: 5,
  },
  menuItemText: {
    color: '#000',
    textAlign: 'center',
    fontSize: 12,
  },
});
