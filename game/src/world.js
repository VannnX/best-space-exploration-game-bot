// PETA BINTANG — world.js
// One job: the world state — one fixed step of everything (ship, scanning,
// refuel, storm, discoveries) and the win / lose conditions.

import { ANOMALY_VALUE, ECONOMY, SHIP, STORM } from './config.js';
import { buildSector, nearestAnomaly, nearestPlanet } from './sector.js';
import { caughtByStorm, makeShip, stepShip, steerToward } from './ship.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE_FUEL = 'lose-fuel';
export const SCREEN_LOSE_STORM = 'lose-storm';

/** A fresh world for `seed`. */
export function makeWorld(seed) {
  const sector = buildSector(seed);
  return {
    seed,
    sector,
    ship: makeShip(sector.station.x, sector.station.y + 90),
    time: 0,
    stormX: STORM.startX,
    stormActive: false,
    credits: 0,
    charted: 0,
    totalPlanets: sector.planets.length,
    log: [{ t: 0, text: 'Berangkat dari Pelabuhan Cakra. Petakan 6 planet sebelum badai tiba.' }],
    screen: SCREEN_TITLE,
    paused: false,
    over: false,
    winTime: 0,
    scanBeep: 0, // counts up while scanning, for the audio tick
  };
}

/** Reset the world to a fresh state with the same seed. */
export function resetWorld(world) {
  const fresh = makeWorld(world.seed);
  Object.keys(fresh).forEach((key) => { world[key] = fresh[key]; });
}

/** Add a line to the discovery log (newest last, capped at 8). */
export function addLog(world, text) {
  world.log.push({ t: world.time, text });
  if (world.log.length > 8) world.log.shift();
}

/** Format mission time as M:SS. */
export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Survey progress as a fraction 0..1. */
export function surveyFraction(world) {
  return world.charted / world.totalPlanets;
}

/** Is the planet behind the storm front (unscannable)? */
export function planetStormed(world, planet) {
  return planet.x < world.stormX;
}

/**
 * One fixed step of the world. `input` is {tx, ty, scan, click} where tx/ty
 * is the thrust direction, scan is whether the scan key is held, and click
 * is a world-space {x, y} nav target (or null). Returns an event string:
 * 'discovery' | 'ruin' | 'lane' | 'win' | 'lose-fuel' | 'lose-storm' | ''.
 */
export function stepWorld(world, input, dt) {
  if (world.screen !== SCREEN_PLAY || world.paused || world.over) return '';
  world.time += dt;

  // The storm waits out its grace, then sweeps in from the left.
  if (!world.stormActive && world.time > STORM.graceSeconds) world.stormActive = true;
  if (world.stormActive) world.stormX += STORM.speed * dt;

  const ship = world.ship;

  // Mouse nav target: steer toward it until arrived or the keys take over.
  let thrust = { tx: input.tx, ty: input.ty };
  if (input.click) ship.target = input.click;
  if (ship.target && input.tx === 0 && input.ty === 0) {
    const steer = steerToward(ship, ship.target.x, ship.target.y);
    thrust = { tx: steer.x, ty: steer.y };
    if (steer.arrived) ship.target = null;
  } else if (input.tx !== 0 || input.ty !== 0) {
    ship.target = null;
  }

  // Slip lane: between the two anomalies once both are scanned.
  const a = world.sector.anomalies[0];
  const b = world.sector.anomalies[1];
  ship.inLane = world.sector.slipLaneRevealed && nearLane(ship, a, b, 70);

  stepShip(ship, thrust, dt);

  // Refuel at the home station or by scooping the gas giant.
  const bara = world.sector.planets.find((p) => p.gasGiant);
  const nearStation = Math.hypot(ship.x - world.sector.station.x, ship.y - world.sector.station.y) < SHIP.dockRange;
  const nearGiant = bara && Math.hypot(ship.x - bara.x, ship.y - bara.y) < bara.size + SHIP.scoopRange;
  if (nearStation) ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.dockRate * dt);
  else if (nearGiant) ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.scoopRate * dt);

  // Scanning: hold the key near an uncharted planet that the storm has
  // not swallowed yet; near an anomaly to reveal a slip lane.
  let event = '';
  const planet = nearestPlanet(world.sector, ship.x, ship.y, SHIP.scanRange);
  const anomaly = !planet ? nearestAnomaly(world.sector, ship.x, ship.y, SHIP.scanRange) : null;
  ship.scanning = false;
  if (input.scan && planet && !planet.charted && !planetStormed(world, planet)) {
    ship.scanning = true;
    ship.scanTarget = planet;
    ship.scanProgress += dt / SHIP.scanTime;
    world.scanBeep += dt;
    if (ship.scanProgress >= 1) {
      planet.charted = true;
      planet.scanProgress = 1;
      ship.scanProgress = 0;
      world.charted += 1;
      const payout = ECONOMY.planetBase + planet.value;
      world.credits += payout;
      addLog(world, `Memetakan ${planet.name}: ${planet.find} — +${payout} kredit.`);
      if (planet.ruin) {
        ship.driveEfficient = true;
        addLog(world, 'Penggerak kuno aktif: bahan bakar 30% lebih hemat.');
        event = 'ruin';
      } else {
        event = 'discovery';
      }
    }
  } else if (input.scan && anomaly && !anomaly.scanned) {
    ship.scanning = true;
    ship.scanTarget = anomaly;
    ship.scanProgress += dt / (SHIP.scanTime * 0.7);
    if (ship.scanProgress >= 1) {
      anomaly.scanned = true;
      ship.scanProgress = 0;
      world.credits += ANOMALY_VALUE;
      addLog(world, `Anomali ${anomaly.name} terpetakan — +${ANOMALY_VALUE} kredit.`);
      if (world.sector.anomalies.every((n) => n.scanned)) {
        world.sector.slipLaneRevealed = true;
        addLog(world, 'Jalur slip terbuka di antara dua anomali — laju 3x lipat.');
        event = 'lane';
      } else {
        event = 'discovery';
      }
    }
  } else {
    ship.scanProgress = 0;
    ship.scanTarget = null;
  }

  // Win: every planet charted.
  if (world.charted >= world.totalPlanets) {
    const bonus = Math.max(0, Math.round(360 - world.time) * ECONOMY.timeBonusPerSecond);
    world.credits += bonus;
    world.winTime = world.time;
    world.screen = SCREEN_WIN;
    world.over = true;
    addLog(world, `Sektor terpetakan ${formatTime(world.time)} — bonus kecepatan +${bonus} kredit.`);
    return 'win';
  }
  // Lose: out of fuel, or the storm catches the ship.
  if (ship.fuel <= 0) {
    world.screen = SCREEN_LOSE_FUEL;
    world.over = true;
    addLog(world, 'Bahan bakar habis — SKV Cakra hanyut di kehampaan.');
    return 'lose-fuel';
  }
  if (caughtByStorm(ship, world.stormX)) {
    world.screen = SCREEN_LOSE_STORM;
    world.over = true;
    addLog(world, 'Badai debu menelan SKV Cakra.');
    return 'lose-storm';
  }
  return event;
}

/** True when the ship is close to the segment between anomalies a and b. */
function nearLane(ship, a, b, margin) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = ((ship.x - a.x) * dx + (ship.y - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = a.x + t * dx;
  const py = a.y + t * dy;
  return Math.hypot(ship.x - px, ship.y - py) < margin;
}
