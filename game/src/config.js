// PETA BINTANG — config.js
// One job: every tunable number of the game in one place. No logic here.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 3600, height: 2600 };
export const STEP = 1 / 60;

// Ship: a survey skiff. Thrust burns fuel; drift is real (light damping).
export const SHIP = {
  radius: 14,
  thrust: 300, // acceleration units/s^2
  maxSpeed: 340,
  drag: 0.1, // velocity kept per second: v *= (1 - drag*dt)
  fuelMax: 100,
  fuelBurn: 5.5, // per second while thrusting
  fuelLowWarn: 25,
  scanRange: 130, // must be this close to a planet to scan it
  scanTime: 2.6, // seconds of holding scan to chart a planet
  scoopRange: 150, // distance to the gas giant that refuels the ship
  scoopRate: 30, // fuel per second while scooping
  dockRange: 110, // distance to the home station that refuels the ship
  dockRate: 45, // fuel per second while docked
};

// The storm front: a wall of charged dust sweeping left to right.
export const STORM = {
  startX: -500,
  speed: 8.5, // units per second once it starts moving
  graceSeconds: 25, // it waits this long before it starts sweeping
  catchMargin: 26, // ship this far behind the front is caught
};

// Economy: what each discovery pays, in credits.
export const ECONOMY = {
  planetBase: 60, // every charted planet pays at least this
  timeBonusPerSecond: 2, // win bonus: faster survey pays more
  ruinDriveSaving: 0.3, // the Purnama ruin cuts fuel burn by 30%
};

// Palette: deep-space indigo, warm amber UI, teal nebulae.
export const PALETTE = {
  spaceTop: '#070a1d',
  spaceBottom: '#0d1233',
  nebulaTeal: 'rgba(45, 190, 180, 0.10)',
  nebulaViolet: 'rgba(140, 90, 220, 0.10)',
  nebulaAmber: 'rgba(255, 170, 80, 0.08)',
  hudPanel: 'rgba(8, 12, 30, 0.78)',
  hudBorder: 'rgba(255, 190, 90, 0.55)',
  hudText: '#ffe9b0',
  hudDim: '#9fb2d8',
  hudGood: '#7fe0a8',
  hudWarn: '#ffb347',
  hudBad: '#ff6b6b',
  shipHull: '#e8ecf4',
  shipAccent: '#ffb347',
  scanRing: '#7fe0e0',
  stormEdge: '#ff5e7a',
  stormFill: 'rgba(160, 40, 90, 0.20)',
};

// The six planets of the sector, in survey order. Positions get a seeded
// jitter at world build; values are the discovery payout on top of the base.
export const PLANETS = [
  { key: 'senja', name: 'Senja', color: '#e8a34c', ring: true, size: 74, x: 950, y: 520, value: 90, find: 'Kota terapung di atas awan ambar' },
  { key: 'kala', name: 'Kala', color: '#4cc2c2', ring: false, size: 62, x: 1560, y: 1850, value: 110, find: 'Laut bawah es yang masih hangat' },
  { key: 'bara', name: 'Bara', color: '#e06a4c', ring: false, size: 88, x: 2150, y: 720, value: 70, find: 'Badai helium yang bisa disedot bahan bakar', gasGiant: true },
  { key: 'purnama', name: 'Purnama', color: '#d8d4c8', ring: false, size: 54, x: 2720, y: 1520, value: 150, find: 'Menara sinyal kuno — penggerak jadi hemat bahan bakar', ruin: true },
  { key: 'embun', name: 'Embun', color: '#9a7fe0', ring: true, size: 66, x: 3120, y: 2180, value: 180, find: 'Hutan kristal yang bernyanyi' },
  { key: 'rimba', name: 'Rimba', color: '#6fc27a', ring: false, size: 58, x: 1180, y: 2260, value: 130, find: 'Rawa bercahaya di bawah kanopi' },
];

export const STATION = { name: 'Pelabuhan Cakra', x: 320, y: 1300, size: 46 };

// Two anomaly beacons; scanning one reveals a slip lane between them.
export const ANOMALIES = [
  { key: 'anom-a', name: 'Anomali A', x: 1850, y: 1150 },
  { key: 'anom-b', name: 'Anomali B', x: 2950, y: 900 },
];
export const SLIP_LANE_SPEED = 520; // max speed while riding a revealed lane
export const ANOMALY_VALUE = 80;

// HUD copy.
export const COPY = {
  title: 'PETA BINTANG',
  subtitle: 'Kartografer Antariksa — SKV Cakra',
  pressStart: 'Tekan ENTER untuk berangkat',
  controls: 'WASD / panah: dorong   •   SPASI: pindai planet   •   Klik: tuju otomatis   •   P: jeda   •   M: suara',
  winTitle: 'SEKTOR TERPETAKAN',
  loseFuelTitle: 'BAHAN BAKAR HABIS',
  loseStormTitle: 'TERTELAN BADAI',
  restart: 'Tekan R untuk terbang lagi',
};
