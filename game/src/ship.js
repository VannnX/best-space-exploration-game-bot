// PETA BINTANG v2 — ship.js
// One job: the survey skiff — thrust and drift, fuel, scanning and the
// autopilot that steers it toward a target (used by mouse navigation and
// by the screenshot scenes). Upgrades live in upgrades.js; this file only
// applies their numbers while the ship flies.

import { SHIP, SLIP_LANE_SPEED, STORM } from './config.js';
import { burnRate, fuelCapacity, thrustPower } from './upgrades.js';

/** A fresh ship, parked at the home station with a full tank. */
export function makeShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2, // nose points up the screen
    fuel: SHIP.fuelMax,
    fuelMax: SHIP.fuelMax,
    thrusting: false,
    scanning: false,
    scanTarget: null, // the planet being scanned, or null
    scanProgress: 0,
    target: null, // {x, y} nav target from a mouse click, or null
    upgrades: {}, // upgrade key -> true, granted by charting planets
    shield: 0, // Embun upgrade: storm catches absorbed, one each
    trail: [], // engine trail points {x, y, life} (short, for the wake)
  };
}

/** Steer toward `tx, ty`: returns the thrust direction {x, y} (unit, or 0). */
export function steerToward(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 24) return { x: 0, y: 0, arrived: true };
  // Brake when the stopping distance is most of the way there.
  const speed = Math.hypot(ship.vx, ship.vy);
  const stopDist = (speed * speed) / (2 * thrustPower(ship) * 0.8) + 30;
  if (dist < stopDist) {
    // Thrust against the velocity to slow down.
    if (speed < 12) return { x: 0, y: 0, arrived: false };
    return { x: -ship.vx / speed, y: -ship.vy / speed, arrived: false };
  }
  return { x: dx / dist, y: dy / dist, arrived: false };
}

/**
 * Step the ship one fixed step. `input` is {tx, ty} thrust direction
 * (-1..1 each) from keys or the autopilot; `dt` is the step in seconds.
 * Returns true while the engine is burning.
 */
export function stepShip(ship, input, dt) {
  const burning = (input.tx !== 0 || input.ty !== 0) && ship.fuel > 0;
  if (burning) {
    const len = Math.hypot(input.tx, input.ty) || 1;
    const power = thrustPower(ship);
    ship.vx += (input.tx / len) * power * dt;
    ship.vy += (input.ty / len) * power * dt;
    ship.fuel = Math.max(0, ship.fuel - burnRate(ship) * dt);
    // Nose follows the thrust direction.
    ship.angle = Math.atan2(input.ty, input.tx) + Math.PI / 2;
    // Engine trail: wake points behind the engine bell.
    const backX = ship.x - Math.sin(ship.angle) * SHIP.radius;
    const backY = ship.y + Math.cos(ship.angle) * SHIP.radius;
    ship.trail.push({ x: backX, y: backY, life: 0.45 });
  } else if (Math.hypot(ship.vx, ship.vy) > 4) {
    // Nose follows the drift when coasting.
    ship.angle = Math.atan2(ship.vy, ship.vx) + Math.PI / 2;
  }
  // Drag: light, so drift is visible but the ship stays controllable.
  const damp = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  // Speed cap (higher inside a revealed slip lane).
  const cap = ship.inLane ? SLIP_LANE_SPEED : SHIP.maxSpeed;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > cap) {
    ship.vx = (ship.vx / speed) * cap;
    ship.vy = (ship.vy / speed) * cap;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Keep the tank capacity in step with the tank upgrade.
  ship.fuelMax = fuelCapacity(ship);
  // World bounds: a soft bounce, never a hard stop.
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > 3560) { ship.x = 3560; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > 2560) { ship.y = 2560; ship.vy = -Math.abs(ship.vy) * 0.5; }
  for (const p of ship.trail) p.life -= dt;
  ship.trail = ship.trail.filter((p) => p.life > 0);
  ship.thrusting = burning;
  return burning;
}

/** True when the ship is behind the storm front (caught). */
export function caughtByStorm(ship, stormX) {
  return ship.x < stormX - STORM.catchMargin;
}
