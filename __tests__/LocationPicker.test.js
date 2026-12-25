jest.mock('react-native-webview', () => ({WebView: () => null}));
jest.mock('react-native-geolocation-service', () => ({
  getCurrentPosition: jest.fn(),
}));
jest.mock('axios', () => ({get: jest.fn(), post: jest.fn()}));

const {
  placesFrom,
  searchUrl,
  shortPlaceName,
} = require('../Screens/Safety/LocationPicker');

describe('map picker search', () => {
  test('short names keep the place and the next part', () => {
    expect(
      shortPlaceName({
        name: "Tiger's Den",
        display_name: "Tiger's Den, Gulshan Avenue, Gulshan, Dhaka, Bangladesh",
      }),
    ).toBe("Tiger's Den, Gulshan Avenue");
    expect(
      shortPlaceName({name: '', display_name: 'Road 11, Banani, Dhaka'}),
    ).toBe('Road 11, Banani');
  });

  test('searches near the map, and lists places with a position only', () => {
    const url = searchUrl("tiger's den", {latitude: 23.8, longitude: 90.4});
    expect(url).toContain('nominatim.openstreetmap.org/search');
    expect(url).toContain("q=tiger's%20den");
    expect(url).toContain('viewbox=');
    expect(searchUrl('x')).not.toContain('viewbox=');
    expect(
      placesFrom([
        {
          place_id: 1,
          lat: '23.79',
          lon: '90.41',
          name: 'A',
          display_name: 'A, B',
        },
        {place_id: 2, lat: 'x', lon: '90', name: 'Bad', display_name: 'Bad'},
      ]),
    ).toEqual([
      {
        id: '1',
        latitude: 23.79,
        longitude: 90.41,
        title: 'A, B',
        detail: 'A, B',
      },
    ]);
    expect(placesFrom(null)).toEqual([]);
  });
});
