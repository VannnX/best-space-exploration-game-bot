// PETA BINTANG v2 — shots.js
// One job: the screenshot scenes behind ?shot=cover|launch|scan|storm.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot (thrust toward the next
// planet, brake to stop, hold scan when in range), so the frame is what a
// real game looks like and the same seed always gives the same frame.
// Fuel is bought at the station between legs in a staged scene (a staged
// scene poses the ship; it does not play a whole fuel budget), and the
// cover keeps its discovery banner up by staging it at the end.

import { SHIP, STEP } from './config.js';
import { showBanner, flash } from './effects.js';
import { steerToward } from './ship.js';
import { SCREEN_PLAY, SCREEN_TITLE, makeWorld, resetWorld, stepWorld } from './world.js';

const MAX_STEPS = 60 * 240; // a scene never simulates more than 4 minutes

/** Fly the ship to within scan range of `planet`, then stop. */
function flyTo(world, planet) {
  let steps = 0;
  while (steps < MAX_STEPS) {
    const ship = world.ship;
    const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y) - planet.size;
    if (dist < SHIP.scanRange * 0.7) break;
    const steer = steerToward(ship, planet.x, planet.y);
    stepWorld(world, { tx: steer.x, ty: steer.y, scan: false, click: null }, STEP);
    steps += 1;
    if (world.over) break;
  }
}

/**
 * Hold the scan key for `seconds` on `planet`. The ship holds station
 * while scanning: any drift away from the planet is cancelled with a
 * gentle counter-thrust (thrust and scan happen in the same step), and
 * if the ship has drifted out of range it steers back in first, then
 * resumes scanning.
 */
function scanFor(world, planet, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const ship = world.ship;
    const dx = ship.x - planet.x;
    const dy = ship.y - planet.y;
    const centerDist = Math.hypot(dx, dy) || 1;
    const surfaceDist = centerDist - planet.size;
    // Radial drift away from the planet, in world units per second.
    const outward = (dx * ship.vx + dy * ship.vy) / centerDist;
    let tx = 0;
    let ty = 0;
    let scan = true;
    if (surfaceDist > SHIP.scanRange * 0.9) {
      // Drifted out of range: steer back in, scan pauses.
      const steer = steerToward(ship, planet.x, planet.y);
      tx = steer.x;
      ty = steer.y;
      scan = false;
    } else if (outward > 5) {
      // Hold station: cancel the outward drift while scanning.
      tx = -dx / centerDist;
      ty = -dy / centerDist;
    }
    stepWorld(world, { tx, ty, scan, click: null }, STEP);
    if (world.over) break;
    if (planet.charted) break;
  }
}

/**
 * Buy fuel at the station between staged legs: the ship flies home, the
 * station sells it a full tank, and the scene continues. A staged scene
 * poses the ship; it does not play a whole fuel budget.
 */
function refuel(world) {
  const station = world.sector.station;
  world.ship.x = station.x;
  world.ship.y = station.y;
  world.ship.vx = 0;
  world.ship.vy = 0;
  world.credits += 400; // the scene's purse: fuel is bought, not gifted
  const steps = Math.round(2.2 / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, { tx: 0, ty: 0, scan: false, click: null }, STEP);
    if (world.ship.fuel >= world.ship.fuelMax) break;
    if (world.over) break;
  }
}

function planetByKey(world, key) {
  return world.sector.planets.find((p) => p.key === key);
}

/**
 * Set `world` to the named scene (cover, launch, scan or storm; any other
 * name is cover) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  resetWorld(world);
  world.screen = SCREEN_PLAY;
  const ship = world.ship;

  if (name === 'launch') {
    // Title screen over the parked ship at the home station.
    world.screen = SCREEN_TITLE;
    return SCREEN_TITLE;
  }

  if (name === 'scan') {
    // Mid-scan on Kala, ring two-thirds full, log still short. Kala is
    // the scanner upgrade planet: charting it widens the scan ring.
    refuel(world);
    flyTo(world, planetByKey(world, 'kala'));
    scanFor(world, planetByKey(world, 'kala'), SHIP.scanTime * 0.65);
    return SCREEN_PLAY;
  }

  if (name === 'storm') {
    // Late game: five planets charted (Embun's storm shield among them),
    // racing to Rimba on a low tank with the storm front right behind
    // the ship. The shield ring is visible around the ship.
    for (const key of ['senja', 'kala', 'bara', 'purnama', 'embun']) {
      refuel(world);
      flyTo(world, planetByKey(world, key));
      scanFor(world, planetByKey(world, key), SHIP.scanTime + 0.2);
      if (world.over) break;
    }
    refuel(world);
    flyTo(world, planetByKey(world, 'rimba'));
    scanFor(world, planetByKey(world, 'rimba'), SHIP.scanTime * 0.4);
    ship.fuel = 22;
    world.stormActive = true;
    world.stormX = ship.x - 320;
    return SCREEN_PLAY;
  }

  // Cover (default): four planets charted, mid-scan on Embun — the far,
  // violet ringed planet, worth the most — with the Rimba discovery
  // banner still up, the storm front just visible at the left edge, the
  // log full of finds and four upgrade chips in the HUD. The banner is
  // restaged at the end so the frame catches it mid-flight.
  for (const key of ['senja', 'kala', 'purnama', 'rimba']) {
    refuel(world);
    flyTo(world, planetByKey(world, key));
    scanFor(world, planetByKey(world, key), SHIP.scanTime + 0.2);
    if (world.over) break;
  }
  refuel(world);
  flyTo(world, planetByKey(world, 'embun'));
  scanFor(world, planetByKey(world, 'embun'), SHIP.scanTime * 0.55);
  ship.fuel = 68;
  world.stormActive = true;
  world.stormX = ship.x - 700;
  showBanner(world.effects, 'RIMBA TERPETAKAN', '+210 kredit — Mesin Dorong: dorong +25%', 2.8);
  flash(world.effects, 0.25);
  return SCREEN_PLAY;
}
