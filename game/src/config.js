// Every tuning number, colour and place in one place. The survey region is a fixed
// 3400x2400 star map; the renderer shows a 1280x720 window of it that follows the ship,
// so no rule below depends on the screen size. All twelve survey sites are hand-placed:
// a route that visits them in order crosses the whole map, and no two sit so close that
// their scan rings overlap.

export const WORLD = { width: 3400, height: 2400 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds of mission time before the expedition is called in. */
export const TIME_LIMIT = 300;

export const SHIP = {
  radius: 14,
  accel: 460,
  maxSpeed: 380,
  /** Exponential drag, per second, so the ship drifts to a stop instead of sliding forever. */
  drag: 0.45,
  /** Fuel burned per second at full thrust. */
  fuelDrain: 2.6,
  /** Fuel burned per second while a scan is running. */
  scanDrain: 1.0,
};

export const FUEL = {
  max: 100,
  refillRate: 30,
  refillRange: 170,
  lowWarn: 30,
};

export const SCAN = {
  /** Extra reach past a site's edge inside which a scan can run. */
  range: 120,
  /** The ship must be slower than this to hold a scan lock. */
  maxSpeed: 130,
  /** Seconds of lock to survey a site. */
  seconds: 3,
};

export const STATIONS = [
  { name: 'Meridian Station', x: 320, y: 300, radius: 46 },
  { name: 'Wayfarer Depot', x: 3080, y: 2100, radius: 46 },
];

/**
 * The twelve survey sites: name, kind, colour, size, what it is worth and what it yields.
 * `value` is the credits a completed survey pays; the log names the resource found.
 */
export const SITES = [
  { name: 'Aurelia', kind: 'Terran world', color: '#5db87a', radius: 74, value: 90, resource: 'river valleys and old farmland', x: 900, y: 620 },
  { name: 'Kestrel\u2019s Rest', kind: 'Desert world', color: '#d9a45b', radius: 62, value: 70, resource: 'buried riverbeds', x: 1560, y: 420 },
  { name: 'Vermilion Deep', kind: 'Volcanic world', color: '#e05b3a', radius: 58, value: 80, resource: 'obsidian flows rich in rare earths', x: 2250, y: 700 },
  { name: 'Icemere', kind: 'Ice world', color: '#a8d8e8', radius: 66, value: 75, resource: 'a warm ocean under the ice', x: 2900, y: 420 },
  { name: 'Tarn Hollow', kind: 'Ocean world', color: '#3f8fd2', radius: 70, value: 85, resource: 'shallow reefs and tide pools', x: 2620, y: 1350 },
  { name: 'Solace', kind: 'Garden moon', color: '#8fc96b', radius: 44, value: 65, resource: 'pollen meadows in low gravity', x: 1980, y: 1560 },
  { name: 'Emberfall', kind: 'Ash world', color: '#8a6f5c', radius: 52, value: 60, resource: 'cooling lava tubes', x: 1250, y: 1180 },
  { name: 'Nadir Reef', kind: 'Ringed giant', color: '#c9a86a', radius: 88, value: 110, resource: 'helium-3 in the ring ice', x: 700, y: 1750 },
  { name: 'Halcyon', kind: 'Gas giant', color: '#d8b28c', radius: 96, value: 120, resource: 'storm bands worth a weather station', x: 1750, y: 2050 },
  { name: 'Whisper Signal', kind: 'Anomaly', color: '#b78ae0', radius: 34, value: 150, resource: 'a repeating signal, not natural', x: 3050, y: 1050 },
  { name: 'Derelict Ark', kind: 'Anomaly', color: '#9aa5b1', radius: 30, value: 140, resource: 'a silent generation ship', x: 480, y: 1150 },
  { name: 'Crystal Bloom', kind: 'Anomaly', color: '#7be0d2', radius: 36, value: 130, resource: 'crystals growing in vacuum', x: 2450, y: 1900 },
];

export const PALETTE = {
  backdrop: '#05070f',
  space: '#0a0e1e',
  nebulaA: '#1c2a5e',
  nebulaB: '#3d1c4e',
  star: '#dfe8ff',
  text: '#e8eefc',
  muted: '#8b96b3',
  dim: '#5a6480',
  panel: '#10182e',
  panelEdge: '#2a3a5e',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  danger: '#e5534b',
  ok: '#6fce7d',
  ship: '#e8eefc',
  flame: '#ffb347',
  waypoint: '#f2c94c',
  scanRing: '#7be0d2',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best expedition score is kept between visits (this browser only). */
export const BEST_KEY = 'starlight-expedition.best';
