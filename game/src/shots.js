// PETA BINTANG — shots.js
// One job: the screenshot scenes behind ?shot=cover|launch|scan|storm.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot (thrust toward the next
// planet, brake to stop, hold scan when in range), so the frame is what a
// real game looks like and the same seed always gives the same frame.
// Fuel is topped up between legs: a staged scene poses the ship, it does
// not play a whole fuel budget.

import { SHIP, STEP } from './config.js';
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
 * resumes scanning. (The old version gated on `ship.scanning`, which is
 * only set during a step that already scans — so it never scanned at all
 * and every staged scene came out 0/6, 0 credits.)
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

/** Top the tank up between staged legs (see the header note). */
function refuel(world) {
  world.ship.fuel = SHIP.fuelMax;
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
    // Mid-scan on Kala, ring two-thirds full, log still short.
    refuel(world);
    flyTo(world, planetByKey(world, 'kala'));
    scanFor(world, planetByKey(world, 'kala'), SHIP.scanTime * 0.65);
    return SCREEN_PLAY;
  }

  if (name === 'storm') {
    // Late game: five planets charted, racing to Rimba on a low tank
    // with the storm front right behind the ship.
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

  // Cover (default): three planets charted, mid-scan on Bara — the big
  // orange gas giant reads instantly as a planet at contact-sheet size —
  // the storm front just visible at the left edge of the frame, log full
  // of finds. Charting Purnama first also lights the ruin log line.
  for (const key of ['senja', 'kala', 'purnama']) {
    refuel(world);
    flyTo(world, planetByKey(world, key));
    scanFor(world, planetByKey(world, key), SHIP.scanTime + 0.2);
    if (world.over) break;
  }
  refuel(world);
  flyTo(world, planetByKey(world, 'bara'));
  scanFor(world, planetByKey(world, 'bara'), SHIP.scanTime * 0.55);
  ship.fuel = 64;
  world.stormActive = true;
  world.stormX = ship.x - 490;
  return SCREEN_PLAY;
}
