// PETA BINTANG v2 — upgrades.js
// One job: the discovery upgrades. Every planet grants one when it is
// charted, and each one changes how the ship flies, scans or survives.
// The world calls applyUpgrade(ship, key) on a chart; the HUD reads
// upgradeChips(ship) to draw what the player has collected.

import { SHIP } from './config.js';

/** The upgrade catalogue, keyed by the planet upgrade key in config.js. */
export const UPGRADES = {
  tank: {
    name: 'Tangki Cadangan',
    chip: 'TANGKI +40',
    blurb: 'tangki +40 bahan bakar',
    log: 'Tangki cadangan terpasang: kapasitas bahan bakar +40.',
  },
  scanner: {
    name: 'Pemindai Jauh',
    chip: 'PINDAI 210',
    blurb: 'pindai dari 210u',
    log: 'Pemindai jauh terpasang: jangkauan pindai 130 → 210.',
  },
  scoop: {
    name: 'Penyedot Helium',
    chip: 'SEDOT 30/dtk',
    blurb: 'sedot Bara 30/dtk',
    log: 'Penyedot helium terpasang: sedot bahan bakar di Bara 12 → 30/dtk.',
  },
  drive: {
    name: 'Penggerak Kuno',
    chip: 'HEMAT 30%',
    blurb: 'bahan bakar 30% lebih hemat',
    log: 'Penggerak kuno aktif: bahan bakar 30% lebih hemat.',
  },
  shield: {
    name: 'Perisai Badai',
    chip: 'PERISAI ×1',
    blurb: 'tahan badai sekali',
    log: 'Perisai badai terpasang: badai bisa ditahan sekali.',
  },
  thrust: {
    name: 'Mesin Dorong',
    chip: 'DORONG +25%',
    blurb: 'dorong +25%',
    log: 'Mesin dorong terpasang: daya dorong +25%.',
  },
};

/** The order upgrades are shown in the HUD chip row. */
export const UPGRADE_ORDER = ['tank', 'scanner', 'scoop', 'drive', 'shield', 'thrust'];

/**
 * Grant the upgrade `key` to `ship` (idempotent: charting twice is
 * impossible, but a second call must not stack the bonus). Returns the
 * catalogue entry so the caller can announce it.
 */
export function applyUpgrade(ship, key) {
  const entry = UPGRADES[key];
  if (!entry || ship.upgrades[key]) return entry;
  ship.upgrades[key] = true;
  if (key === 'tank') ship.fuelMax += SHIP.tankBonus;
  else if (key === 'shield') ship.shield = 1;
  return entry;
}

/** The ship's collected upgrades as chip labels, in display order. */
export function upgradeChips(ship) {
  const chips = [];
  for (const key of UPGRADE_ORDER) {
    if (ship.upgrades[key]) chips.push(UPGRADES[key].chip);
  }
  return chips;
}

/** Current fuel capacity for `ship` (base, or base + tank upgrade). */
export function fuelCapacity(ship) {
  return ship.upgrades.tank ? SHIP.fuelMax + SHIP.tankBonus : SHIP.fuelMax;
}

/** Current scan range for `ship` (base, or base + scanner upgrade). */
export function scanReach(ship) {
  return ship.upgrades.scanner ? SHIP.scanRange + SHIP.scannerBonus : SHIP.scanRange;
}

/** Current thrust for `ship` (base, or base + thrust upgrade). */
export function thrustPower(ship) {
  return ship.upgrades.thrust ? SHIP.thrustUpgraded : SHIP.thrust;
}

/** Current scoop rate for `ship` (base, or upgraded at the gas giant). */
export function scoopSpeed(ship) {
  return ship.upgrades.scoop ? SHIP.scoopUpgraded : SHIP.scoopRate;
}

/** Fuel burn per second while thrusting (less with the efficient drive). */
export function burnRate(ship) {
  return SHIP.fuelBurn * (ship.upgrades.drive ? 1 - SHIP.driveSaving : 1);
}
