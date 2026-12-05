// PETA BINTANG v2 — world.js
// One job: the world state — one fixed step of everything (ship, scanning,
// paid refuel, free scoop, storm, discoveries and upgrades) and the win /
// lose conditions. Fuel is a decision here: the station sells fuel for
// credits, the gas giant gives it free but slowly, and every charted
// planet pays an upgrade that changes the next move.

import { ANOMALY_VALUE, ECONOMY, SHIP, STORM } from './config.js';
import { discoveryBurst, flash, scanPulse, shake, showBanner, stepEffects, makeEffects, exhaustBurst } from './effects.js';
import { buildSector, nearestAnomaly, nearestPlanet } from './sector.js';
import { caughtByStorm, makeShip, stepShip, steerToward } from './ship.js';
import { UPGRADES, applyUpgrade, scanReach, scoopSpeed } from './upgrades.js';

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
    effects: makeEffects(),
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
    refuelNote: '', // HUD hint while docked or scooping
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

/** The payout for charting `planet`: base plus its distance value. */
export function planetPayout(planet) {
  return ECONOMY.planetBase + planet.value;
}

/**
 * Buy fuel at the station: `want` units cost credits; the tank fills by
 * as much as the credits cover. Returns the units actually bought.
 */
export function buyFuel(world, want) {
  const ship = world.ship;
  const room = ship.fuelMax - ship.fuel;
  const affordable = Math.floor(world.credits / SHIP.refuelPrice);
  const bought = Math.max(0, Math.min(want, room, affordable));
  if (bought > 0) {
    ship.fuel += bought;
    // Credits are a float under the hood (a step buys a fraction of a
    // unit); the HUD rounds them for display, so the price is exact.
    world.credits -= bought * SHIP.refuelPrice;
  }
  return bought;
}

/**
 * One fixed step of the world. `input` is {tx, ty, scan, click} where tx/ty
 * is the thrust direction, scan is whether the scan key is held, and click
 * is a world-space {x, y} nav target (or null). Returns an event string:
 * 'discovery' | 'upgrade' | 'lane' | 'shield' | 'win' | 'lose-fuel' |
 * 'lose-storm' | ''.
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

  const wasThrusting = stepShip(ship, thrust, dt);

  // Engine exhaust + a small shake while the engine burns, so thrust is
  // visible and felt rather than just a number changing.
  if (wasThrusting) {
    const backX = ship.x - Math.sin(ship.angle) * SHIP.radius;
    const backY = ship.y + Math.cos(ship.angle) * SHIP.radius;
    exhaustBurst(world.effects, backX, backY, ship.angle, 2);
    shake(world.effects, 1.6, 0.12);
  }

  // Refuel: the station SELLS fuel (credits per unit); the gas giant
  // Bara gives it free but slowly. The HUD hint says which is in reach.
  const bara = world.sector.planets.find((p) => p.gasGiant);
  const nearStation = Math.hypot(ship.x - world.sector.station.x, ship.y - world.sector.station.y) < SHIP.dockRange;
  const nearGiant = bara && Math.hypot(ship.x - bara.x, ship.y - bara.y) < bara.size + SHIP.scoopRange;
  world.refuelNote = '';
  if (nearStation && ship.fuel < ship.fuelMax) {
    const bought = buyFuel(world, SHIP.dockRate * dt);
    world.refuelNote = world.credits > 0
      ? `PELABUHAN: ISI ${SHIP.refuelPrice} KR / BBM`
      : 'PELABUHAN: KREDIT HABIS — ISI DITAHAN';
    if (bought <= 0 && world.credits <= 0) world.refuelNote = 'PELABUHAN: KREDIT HABIS — ISI DITAHAN';
  } else if (nearGiant) {
    ship.fuel = Math.min(ship.fuelMax, ship.fuel + scoopSpeed(ship) * dt);
    world.refuelNote = `BARA: SEDOT GRATIS ${scoopSpeed(ship)}/dtk`;
  }

  // Scanning: hold the key near an uncharted planet that the storm has
  // not swallowed yet; near an anomaly to reveal a slip lane.
  let event = '';
  const reach = scanReach(ship);
  const planet = nearestPlanet(world.sector, ship.x, ship.y, reach);
  const anomaly = !planet ? nearestAnomaly(world.sector, ship.x, ship.y, reach) : null;
  ship.scanning = false;
  if (input.scan && planet && !planet.charted && !planetStormed(world, planet)) {
    ship.scanning = true;
    ship.scanTarget = planet;
    ship.scanProgress += dt / SHIP.scanTime;
    world.scanBeep += dt;
    // A scan pulse answers every 0.45 s: a ring leaving the ship.
    if (world.time - (world.effects.pulseAt || 0) >= 0.45) {
      scanPulse(world.effects, ship.x, ship.y);
      world.effects.pulseAt = world.time;
    }
    if (ship.scanProgress >= 1) {
      planet.charted = true;
      planet.scanProgress = 1;
      ship.scanProgress = 0;
      world.charted += 1;
      const payout = planetPayout(planet);
      world.credits += payout;
      // The discovery: an upgrade that changes the next move.
      const upgrade = applyUpgrade(ship, planet.upgrade);
      const up = UPGRADES[planet.upgrade];
      addLog(world, `Memetakan ${planet.name}: ${planet.find} — +${payout} kredit.`);
      addLog(world, up.log);
      discoveryBurst(world.effects, planet.x, planet.y, planet.color, 26);
      showBanner(world.effects, `${planet.name} TERPETAKAN`, `+${payout} kredit — ${upgrade.name}: ${upgrade.blurb}`, 2.8);
      flash(world.effects, 0.3);
      shake(world.effects, 4, 0.3);
      event = 'upgrade';
    }
  } else if (input.scan && anomaly && !anomaly.scanned) {
    ship.scanning = true;
    ship.scanTarget = anomaly;
    ship.scanProgress += dt / (SHIP.scanTime * 0.7);
    if (world.time - (world.effects.pulseAt || 0) >= 0.45) {
      scanPulse(world.effects, ship.x, ship.y);
      world.effects.pulseAt = world.time;
    }
    if (ship.scanProgress >= 1) {
      anomaly.scanned = true;
      ship.scanProgress = 0;
      world.credits += ANOMALY_VALUE;
      addLog(world, `Anomali ${anomaly.name} terpetakan — +${ANOMALY_VALUE} kredit.`);
      if (world.sector.anomalies.every((n) => n.scanned)) {
        world.sector.slipLaneRevealed = true;
        addLog(world, 'Jalur slip terbuka di antara dua anomali — laju 3x lipat.');
        showBanner(world.effects, 'JALUR SLIP TERBUKA', 'Anomali A + B — laju 3x lipat di antara keduanya', 2.4);
        event = 'lane';
      } else {
        event = 'discovery';
      }
    }
  } else {
    ship.scanProgress = 0;
    ship.scanTarget = null;
  }

  stepEffects(world.effects, dt, world.time);

  // Win: every planet charted — checked before the storm and the fuel,
  // so a last-planet chart wins even with the storm on the ship.
  if (world.charted >= world.totalPlanets) {
    const bonus = Math.max(0, Math.round(ECONOMY.winTimeTarget - world.time) * ECONOMY.timeBonusPerSecond);
    world.credits += bonus;
    world.winTime = world.time;
    world.screen = SCREEN_WIN;
    world.over = true;
    addLog(world, `Sektor terpetakan ${formatTime(world.time)} — bonus kecepatan +${bonus} kredit.`);
    return 'win';
  }

  // The storm: the Embun shield absorbs one catch, then breaks.
  if (caughtByStorm(ship, world.stormX)) {
    if (ship.shield > 0) {
      ship.shield -= 1;
      ship.x = world.stormX + STORM.shieldPush;
      ship.vx = Math.abs(ship.vx) + 120;
      addLog(world, 'Perisai badai menahan badai — perisai hancur.');
      showBanner(world.effects, 'PERISAI BADAI HANCUR', 'Badai tertahan sekali — perisai sudah tidak ada', 2.4);
      flash(world.effects, 0.45);
      shake(world.effects, 7, 0.5);
      return 'shield';
    }
    world.screen = SCREEN_LOSE_STORM;
    world.over = true;
    addLog(world, 'Badai debu menelan SKV Cakra.');
    return 'lose-storm';
  }
  // Lose: out of fuel.
  if (ship.fuel <= 0) {
    world.screen = SCREEN_LOSE_FUEL;
    world.over = true;
    addLog(world, 'Bahan bakar habis — SKV Cakra hanyut di kehampaan.');
    return 'lose-fuel';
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
