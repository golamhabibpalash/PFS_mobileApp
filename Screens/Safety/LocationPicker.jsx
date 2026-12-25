// Emergency page: choose where you are on a map (OpenStreetMap in a web view,
// no API key) and give the place a name. Search uses OpenStreetMap's free
// Nominatim service: one search per press, never as-you-type (its usage rules).
import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {WebView} from 'react-native-webview';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import DynamicIcon from '../../Components/DynamicIcon';
import appConfig from '../../app.json';
import {SafetyButton, safetyColors, safetyStyles} from './SafetyComponents';
import {hasCoordinates} from '../../Services/SafetyServices/SafetyLocation';

// Dhaka, when the phone has no position yet
const DEFAULT_CENTER = {latitude: 23.7925, longitude: 90.4078};
const SEARCH_URL = 'https://nominatim.openstreetmap.org/search';

/** "Tiger's Den, Gulshan Avenue, Dhaka, ..." -> "Tiger's Den, Gulshan Avenue" */
export const shortPlaceName = result => {
  const parts = String(result?.display_name || '')
    .split(',')
    .map(p => p.trim())
    .filter(Boolean);
  const name = String(result?.name || '').trim();
  if (name) {
    const rest = parts.filter(p => p !== name);
    return rest.length ? `${name}, ${rest[0]}` : name;
  }
  return parts.slice(0, 2).join(', ');
};

/** The search address; `near` makes places around the map come first. */
export const searchUrl = (query, near) => {
  const params = [
    'format=jsonv2',
    'limit=6',
    'accept-language=en',
    `q=${encodeURIComponent(query)}`,
  ];
  if (hasCoordinates(near)) {
    // prefer places around the map, without excluding the rest
    const d = 0.3;
    params.push(
      `viewbox=${near.longitude - d},${near.latitude + d},${
        near.longitude + d
      },${near.latitude - d}`,
    );
  }
  return `${SEARCH_URL}?${params.join('&')}`;
};

/** Search answers -> places to list, skipping any without a position. */
export const placesFrom = list =>
  (Array.isArray(list) ? list : [])
    .map(r => ({
      id: String(r.place_id),
      latitude: Number(r.lat),
      longitude: Number(r.lon),
      title: shortPlaceName(r),
      detail: r.display_name || '',
    }))
    .filter(r => hasCoordinates(r));

const mapHtml = (center, zoom) => `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
html,body,#map{margin:0;padding:0;height:100%;width:100%;background:#E9E6DF}
.pin{position:absolute;left:50%;top:50%;width:30px;height:30px;margin:-36px 0 0 -15px;
 background:${safetyColors.red};border:3px solid #fff;border-radius:50% 50% 50% 0;
 transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,.35);z-index:1000;pointer-events:none}
.pin:after{content:'';position:absolute;left:8px;top:8px;width:8px;height:8px;border-radius:4px;background:#fff}
.leaflet-touch .leaflet-bar a{width:44px;height:44px;line-height:44px;font-size:24px}
</style></head>
<body><div id="map"></div><div class="pin"></div>
<script>
function post(m){window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(m));}
function start(){
 if(!window.L){post({type:'error'});return;}
 var map=L.map('map',{zoomControl:true}).setView([${center.latitude},${center.longitude}],${zoom});
 map.zoomControl.setPosition('bottomright');
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,
  attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
 function center(){var c=map.getCenter();post({type:'center',latitude:c.lat,longitude:c.lng});}
 map.on('moveend',center);
 window.moveTo=function(lat,lng,z){map.setView([lat,lng],z||Math.max(map.getZoom(),17));};
 window.findPlaces=function(url,id){
  fetch(url,{headers:{Accept:'application/json'}})
   .then(function(r){if(!r.ok)throw new Error(String(r.status));return r.json();})
   .then(function(list){post({type:'places',id:id,list:list});})
   .catch(function(){post({type:'placesError',id:id});});
 };
 center();post({type:'ready'});
}
</script>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" onload="start()" onerror="post({type:'error'})"></script>
</body></html>`;

/**
 * Full-screen picker. `start` is where the map opens (the detected position,
 * if any), `name` the place name typed so far. `onDone({latitude, longitude,
 * name})` gets the point under the pin and the name in the field.
 */
const LocationPicker = ({visible, start, current, name, onCancel, onDone}) => {
  const insets = useSafeAreaInsets();
  const webRef = useRef(null);
  const [text, setText] = useState(name || '');
  const [center, setCenter] = useState(null);
  const [mapState, setMapState] = useState('loading'); // loading | ready | error
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  // the page is built once per opening: later moves go through moveTo
  const [html, setHtml] = useState('');
  // the search waiting for its answer from the map page
  const pendingSearch = useRef(null);

  useEffect(() => {
    if (visible) {
      const at = hasCoordinates(start) ? start : DEFAULT_CENTER;
      setHtml(mapHtml(at, hasCoordinates(start) ? 17 : 12));
      setText(name || '');
      setCenter(hasCoordinates(start) ? start : null);
      setMapState('loading');
      setResults(null);
      setSearchError('');
    }
    // only when it opens: typing must not rebuild the map
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // no answer from the map page (no internet, blocked): say so
  useEffect(() => {
    if (!visible || mapState !== 'loading') {
      return undefined;
    }
    const t = setTimeout(
      () => setMapState(s => (s === 'loading' ? 'error' : s)),
      15000,
    );
    return () => clearTimeout(t);
  }, [visible, mapState, html]);

  const moveTo = (latitude, longitude) => {
    setCenter({latitude, longitude});
    webRef.current?.injectJavaScript(
      `window.moveTo&&window.moveTo(${latitude},${longitude});true;`,
    );
  };

  const onMessage = event => {
    try {
      const m = JSON.parse(event.nativeEvent.data);
      if (m.type === 'ready') {
        setMapState('ready');
      } else if (m.type === 'error') {
        setMapState('error');
      } else if (m.type === 'center') {
        setCenter({latitude: m.latitude, longitude: m.longitude});
      } else if (
        (m.type === 'places' || m.type === 'placesError') &&
        pendingSearch.current?.id === m.id
      ) {
        const {resolve, reject} = pendingSearch.current;
        pendingSearch.current = null;
        m.type === 'places' ? resolve(placesFrom(m.list)) : reject();
      }
    } catch (e) {}
  };

  // Run by the map page: OpenStreetMap's search refuses requests from the
  // app's own network library (Android's okhttp), but accepts a browser's.
  const findPlaces = query =>
    new Promise((resolve, reject) => {
      const id = Date.now();
      pendingSearch.current = {id, resolve, reject};
      webRef.current?.injectJavaScript(
        `window.findPlaces&&window.findPlaces(${JSON.stringify(
          searchUrl(query, center || start),
        )},${id});true;`,
      );
      setTimeout(() => {
        if (pendingSearch.current?.id === id) {
          pendingSearch.current = null;
          reject(new Error('search timed out'));
        }
      }, 15000);
    });

  const search = async () => {
    const q = text.trim();
    if (!q || searching) {
      return;
    }
    if (mapState !== 'ready') {
      setSearchError(
        'Search needs the map. Type where you are (building, floor, room) and press OK.',
      );
      return;
    }
    Keyboard.dismiss();
    setSearching(true);
    setSearchError('');
    try {
      const found = await findPlaces(q);
      setResults(found);
      if (!found.length) {
        setSearchError(
          'No place found. Move the map to where you are instead.',
        );
      }
    } catch (e) {
      setResults(null);
      setSearchError(
        'Search is not available now. Move the map to where you are.',
      );
    } finally {
      setSearching(false);
    }
  };

  const choose = place => {
    setText(place.title);
    setResults(null);
    setSearchError('');
    moveTo(place.latitude, place.longitude);
  };

  const done = () => {
    Keyboard.dismiss();
    const point =
      mapState === 'ready' && hasCoordinates(center) ? center : null;
    onDone({
      latitude: point ? point.latitude : null,
      longitude: point ? point.longitude : null,
      name: text.trim(),
    });
  };

  const canFinish =
    !!text.trim() || (mapState === 'ready' && hasCoordinates(center));

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onCancel}
      statusBarTranslucent>
      <View
        style={[
          styles.page,
          {paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 8)},
        ]}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onCancel}
            style={styles.headerButton}
            accessibilityRole="button"
            accessibilityLabel="Close">
            <DynamicIcon
              iconName="close"
              iconType="Ionicons"
              iconSize={26}
              iconColor={safetyColors.ink}
            />
          </TouchableOpacity>
          <Text style={styles.title}>Choose your location</Text>
        </View>

        <View style={styles.searchRow}>
          <TextInput
            value={text}
            onChangeText={value => {
              setText(value);
              setSearchError('');
            }}
            onSubmitEditing={search}
            returnKeyType="search"
            placeholder="Search or type the place, e.g. Tiger's Den, Level 6"
            placeholderTextColor={safetyColors.faint}
            style={styles.input}
            maxLength={500}
            accessibilityLabel="Place name"
          />
          <TouchableOpacity
            onPress={search}
            disabled={!text.trim() || searching}
            style={[styles.searchButton, !text.trim() && {opacity: 0.5}]}
            accessibilityRole="button"
            accessibilityLabel="Search">
            {searching ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <DynamicIcon
                iconName="search"
                iconType="Ionicons"
                iconSize={22}
                iconColor="#fff"
              />
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.mapArea}>
          {html ? (
            <WebView
              ref={webRef}
              originWhitelist={['*']}
              source={{html, baseUrl: appConfig.apiBaseURL}}
              onMessage={onMessage}
              onError={() => setMapState('error')}
              javaScriptEnabled
              domStorageEnabled
              setSupportMultipleWindows={false}
              style={styles.web}
            />
          ) : null}
          {mapState !== 'ready' ? (
            <View style={styles.mapCover} pointerEvents="none">
              {mapState === 'loading' ? (
                <ActivityIndicator color={safetyColors.red} size="large" />
              ) : (
                <Text style={[safetyStyles.body, safetyStyles.center]}>
                  The map needs internet. Type where you are (building, floor,
                  room) and press OK.
                </Text>
              )}
            </View>
          ) : null}
          {results && results.length ? (
            <View style={styles.results}>
              <FlatList
                data={results}
                keyExtractor={r => r.id}
                keyboardShouldPersistTaps="handled"
                renderItem={({item}) => (
                  <TouchableOpacity
                    onPress={() => choose(item)}
                    style={styles.result}
                    accessibilityRole="button">
                    <Text style={styles.resultTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={safetyStyles.label} numberOfLines={2}>
                      {item.detail}
                    </Text>
                  </TouchableOpacity>
                )}
              />
            </View>
          ) : null}
          {searchError ? (
            <View style={styles.notice}>
              <Text style={styles.noticeText}>{searchError}</Text>
            </View>
          ) : null}
          {mapState === 'ready' && hasCoordinates(current) ? (
            <TouchableOpacity
              onPress={() => moveTo(current.latitude, current.longitude)}
              style={styles.myLocation}
              accessibilityRole="button"
              accessibilityLabel="Go to my detected location">
              <DynamicIcon
                iconName="locate"
                iconType="Ionicons"
                iconSize={24}
                iconColor={safetyColors.redDark}
              />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.footer}>
          <Text style={[safetyStyles.label, {marginBottom: 8}]}>
            {mapState === 'ready'
              ? 'Move the map so the pin is where you are.'
              : 'Without the map, Security gets the place name you type.'}
          </Text>
          <SafetyButton
            title="OK"
            icon="checkmark"
            onPress={done}
            disabled={!canFinish}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  page: {flex: 1, backgroundColor: safetyColors.page},
  header: {flexDirection: 'row', alignItems: 'center', padding: 8},
  headerButton: {padding: 8},
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: safetyColors.ink,
    marginLeft: 4,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  input: {
    flex: 1,
    backgroundColor: safetyColors.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9D4CC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: safetyColors.ink,
  },
  searchButton: {
    marginLeft: 8,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: safetyColors.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapArea: {flex: 1, backgroundColor: '#E9E6DF'},
  web: {flex: 1, backgroundColor: '#E9E6DF'},
  mapCover: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#E9E6DF',
  },
  results: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    maxHeight: '60%',
    backgroundColor: safetyColors.card,
    borderRadius: 10,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: {width: 0, height: 2},
  },
  result: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2DED7',
  },
  resultTitle: {fontSize: 16, fontWeight: '600', color: safetyColors.ink},
  notice: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    backgroundColor: safetyColors.amberSoft,
    borderRadius: 10,
    padding: 12,
  },
  noticeText: {fontSize: 14, color: safetyColors.body},
  myLocation: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: safetyColors.card,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: {width: 0, height: 1},
  },
  footer: {paddingHorizontal: 16, paddingTop: 10},
});

export default LocationPicker;
