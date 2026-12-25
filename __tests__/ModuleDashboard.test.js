jest.mock('react-native-vector-icons/FontAwesome', () => 'Icon');

const {moduleTiles} = require('../Screens/ModuleGroup/ModuleDashboard');

describe('Security menu', () => {
  const parking = {RootUrl: 'ParkingHome', RootPFS: 'F', RootTitle: 'Parking'};

  test('always has Security Alerts, first', () => {
    const tiles = moduleTiles([parking], 'S');
    expect(tiles[0]).toMatchObject({
      RootTitle: 'Security Alerts',
      RootUrl: 'SafetyAlertsHome',
    });
    expect(moduleTiles([], 'S')).toHaveLength(1);
    expect(moduleTiles(undefined, 'S')).toHaveLength(1);
  });

  test('a server entry for the page replaces the built-in tile', () => {
    const server = {RootUrl: 'SafetyAlertsHome', RootPFS: 'S', RootTitle: 'X'};
    expect(moduleTiles([server], 'S')).toEqual([server]);
  });

  test('other groups are unchanged', () => {
    expect(moduleTiles([parking], 'F')).toEqual([parking]);
  });
});
