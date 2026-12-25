import {
  Text,
  View,
  SafeAreaView,
  StyleSheet,
  StatusBar,
  ScrollView,
  TouchableOpacity,
  Platform,
} from 'react-native';
import React, {useEffect} from 'react';
import {useNavigation} from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import {useAuthState} from '../../Navigation/AuthContext';
import {useDispatch, useSelector} from 'react-redux';
import {loadSubMenus} from '../../Services/CommonServices/ModuleHomeMenuProcessSlice';
import {blBgColors, blFontSize, blFonts} from '../../App/Accessibilities';
import DynamicIcon from '../../Components/DynamicIcon';
import HomeCarousel from './HomeComponent/HomeCarousel';
import {setProfileHeaderShow} from '../../Services/UserProfileServices/UserProfileSlice';
import CustomHeaderComponent from '../../Components/CustomHeaderComponent';
import {useLiveData} from '../../hooks/useLiveData';
import {ActivityIndicator} from 'react-native-paper';
import LinearGradient from 'react-native-linear-gradient';
import SosBanner from '../Safety/SosBanner';
import {safetyColors} from '../Safety/SafetyComponents';
import {
  unansweredCount,
  useSafetyAlerts,
} from '../../Services/SafetyServices/SafetyAlertStore';

// Fixed quick link for Safety & Emergency (every employee can receive alerts),
// shown 4th as in the design unless the server menu already has it.
const SAFETY_LINK_URL = 'SafetyAlertsHome';
const SAFETY_LINK_POSITION = 3;

const MainDashboard = () => {
  const authState = useAuthState();
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const {employeeData} = useSelector(state => state.UserProfileLoad);

  const {hasData, isLoading, isError, retry} = useLiveData();
  const safetyBadge = unansweredCount(useSafetyAlerts());

  useEffect(() => {
    dispatch(setProfileHeaderShow(true));
  }, []);

  const renderCarousel = () => {
    if (hasData) {
      return <HomeCarousel />;
    }
    if (isLoading) {
      return <ActivityIndicator />;
    }
    // Neither loading nor holding data: say so instead of spinning forever.
    return (
      <TouchableOpacity style={styles.carouselFallback} onPress={retry}>
        <Text style={styles.carouselFallbackText}>
          {isError
            ? 'Could not load live status. Tap to retry.'
            : 'No live status available right now. Tap to refresh.'}
        </Text>
      </TouchableOpacity>
    );
  };

  const cardItem = (RootTitle, RootIcon, RootUrl, RootIconType) => {
    if (!RootUrl || !RootTitle.trim()) {
      return null;
    }

    return (
      <TouchableOpacity
        style={styles.cardContainer}
        onPress={() => {
          if (RootUrl) {
            dispatch(
              loadSubMenus({
                dynamicMenu: authState.DynamicMenu,
                url: RootUrl,
              }),
            );
            navigation.navigate(RootUrl, {title: RootTitle});
          } else {
            Toast.show({
              type: 'warning',
              text1: 'Not Found',
              text2:
                RootTitle +
                ' is not available in app, you may go https://pfs.banglalink.net/',
            });
          }
        }}>
        {
          <View style={styles.card}>
            <View style={styles.cardIcon}>
              <DynamicIcon
                iconStyles={{padding: 5}}
                iconName={RootIcon}
                iconSize={40}
                iconType={RootIconType}
              />
            </View>
            <Text style={styles.cardText}>{RootTitle}</Text>
          </View>
        }
      </TouchableOpacity>
    );
  };

  const getChildNodesWithQuickLink = menu => {
    return menu
      .map((item, index) => ({
        ...item,
        ChildNodes: item.ChildNodes.filter(child => child.ChildQuickLink),
      }))
      .filter(item => item.ChildNodes.length > 0);
  };

  const filteredMenu = getChildNodesWithQuickLink(authState.DynamicMenu);

  const quickLinks = filteredMenu.flatMap(item => item.ChildNodes);
  if (!quickLinks.some(link => link.ChildUrl === SAFETY_LINK_URL)) {
    quickLinks.splice(Math.min(SAFETY_LINK_POSITION, quickLinks.length), 0, {
      ChildTitle: 'Security Alerts',
      ChildUrl: SAFETY_LINK_URL,
      ChildIcon: 'shield-checkmark-outline',
      ChildIconType: 'Ionicons',
      isSafety: true,
    });
  }

  const safetyCard = () => (
    <TouchableOpacity
      style={styles.cardContainer}
      accessibilityLabel={
        safetyBadge > 0
          ? `Security Alerts, ${safetyBadge} waiting for your reply`
          : 'Security Alerts'
      }
      onPress={() => navigation.navigate(SAFETY_LINK_URL)}>
      <View style={styles.card}>
        <View
          style={[styles.cardIcon, safetyBadge > 0 && styles.safetyIconAlert]}>
          <DynamicIcon
            iconStyles={{padding: 5}}
            iconName="shield-checkmark-outline"
            iconSize={40}
            iconType="Ionicons"
            iconColor={safetyColors.red}
          />
          {safetyBadge > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {safetyBadge > 9 ? '9+' : safetyBadge}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[
            styles.cardText,
            safetyBadge > 0 && {color: safetyColors.red, fontWeight: '600'},
          ]}>
          Security Alerts
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar hidden={false} barStyle="light-content" />
      {/* <View
        style={{
          backgroundColor:'#000',
          height:100,
          width:2000,
          position:'absolute',
          top:0,left:0,
        }}

      /> */}

      <LinearGradient
        colors={[blBgColors.primaryGradient, blBgColors.secondaryGradient]}
        start={{x: 0, y: 1}}
        end={{x: 1, y: 0}}
        style={{
          backgroundColor: '#000',
          height: 47,
          width: '100%',
          position: 'absolute',
          top: 0,
          left: 0,
        }}
      />
      <ScrollView>
        <View>
          <CustomHeaderComponent
            byteArray={employeeData?.ThumbnailPhoto}
            employeeName={employeeData?.EmployeeName}
          />
        </View>
        <SosBanner style={styles.sosBanner} />
        <View style={styles.carouselWrapper}>{renderCarousel()}</View>
        <View style={styles.quckLinkWrapper}>
          <Text style={styles.quickLinkText}>Quick Links</Text>
          <View style={styles.flatListContainer}>
            {quickLinks.map(childItem =>
              childItem.isSafety ? (
                <View style={styles.qListWrapper} key={childItem.ChildUrl}>
                  {safetyCard()}
                </View>
              ) : (
                <View style={styles.qListWrapper} key={childItem.ChildUrl}>
                  {cardItem(
                    childItem.ChildTitle == 'Dashboard'
                      ? 'Parking Dashboard'
                      : childItem.ChildTitle == 'Registration'
                      ? 'Parking Registration'
                      : childItem.ChildTitle == 'Register'
                      ? 'Cafeteria Registration'
                      : childItem.ChildTitle,

                    childItem.ChildTitle == 'Registration' &&
                      Platform.OS == 'ios'
                      ? 'edit'
                      : childItem.ChildIcon,

                    childItem.ChildUrl,

                    childItem.ChildTitle == 'Registration' &&
                      Platform.OS == 'ios'
                      ? 'FontAwesome5'
                      : childItem.ChildIconType,
                  )}
                </View>
              ),
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: blBgColors.defaultBackground,
    flex: 1,
  },
  sosBanner: {
    marginHorizontal: 12,
    marginTop: 14,
  },
  safetyIconAlert: {
    borderWidth: 2,
    borderColor: safetyColors.red,
    padding: 13,
  },
  badge: {
    position: 'absolute',
    top: -8,
    right: -8,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 5,
    backgroundColor: safetyColors.red,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  carouselWrapper: {
    height: 250,
    justifyContent: 'center',
  },
  carouselFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  carouselFallbackText: {
    textAlign: 'center',
    fontSize: blFontSize.body,
    color: '#666',
  },
  quckLinkWrapper: {
    padding: 10,
  },
  quickLinkText: {
    fontSize: blFontSize.subTitle,
    fontWeight: 'bold',
    padding: 10,
  },
  flatListContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  qListWrapper: {},
  title: {
    width: '100%',
    height: 100,
    backgroundColor: '#F58220',
  },
  titleText: {
    color: '#fff',
    fontSize: 30,
    fontWeight: 'bold',
  },
  cardContainer: {
    margin: 3,
  },
  card: {
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 10,
    width: 90,
  },
  cardIcon: {
    color: '#000',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 20,
    marginBottom: 10,
  },
  cardText: {
    textAlign: 'center',
    color: '#000',
    fontSize: blFontSize.body,
    fontFamily: blFonts.regular,
    flexWrap: 'wrap',
  },
});

export default MainDashboard;
