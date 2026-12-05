// PETA BINTANG — sector.js
// One job: build the sector — the planets, the station, the anomalies and the
// starfield — from a seed, so the same seed always builds the same map.

import { ANOMALIES, PLANETS, STATION, WORLD } from './config.js';
import { makeRandom } from './random.js';

/**
 * Build a fresh sector for `seed`. Planet positions get a small seeded jitter
 * so the map feels placed, not gridded, while staying deterministic.
 */
export function buildSector(seed) {
  const rng = makeRandom(seed);
  const planets = PLANETS.map((def) => ({
    ...def,
    x: def.x + rng.range(-70, 70),
    y: def.y + rng.range(-70, 70),
    charted: false,
    scanProgress: 0,
    // A few craters / surface marks, placed by the same seed.
    marks: Array.from({ length: 7 }, () => ({
      angle: rng.range(0, Math.PI * 2),
      dist: rng.range(0.15, 0.8),
      size: rng.range(2, 6),
    })),
  }));
  const anomalies = ANOMALIES.map((def) => ({
    ...def,
    scanned: false,
    pulse: rng.range(0, Math.PI * 2),
  }));
  // The starfield: three parallax layers of stars across the whole world.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [260, 170, 90][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: rng.range(0, WORLD.width),
        y: rng.range(0, WORLD.height),
        layer,
        size: rng.range(0.6, 1.6 + layer * 0.5),
        twinkle: rng.range(0, Math.PI * 2),
      });
    }
  }
  // A few soft nebula blobs, fixed by the seed.
  const nebulae = [
    { x: 700, y: 900, r: 620, color: 'teal' },
    { x: 2600, y: 600, r: 540, color: 'violet' },
    { x: 1800, y: 2100, r: 700, color: 'amber' },
    { x: 3200, y: 1700, r: 480, color: 'teal' },
  ].map((n) => ({ ...n, x: n.x + rng.range(-80, 80), y: n.y + rng.range(-80, 80) }));

  return {
    seed,
    station: { ...STATION },
    planets,
    anomalies,
    stars,
    nebulae,
    slipLaneRevealed: false,
  };
}

/** The planet nearest `x, y` within `range`, or null. */
export function nearestPlanet(sector, x, y, range) {
  let best = null;
  let bestDist = range;
  for (const planet of sector.planets) {
    const dist = Math.hypot(planet.x - x, planet.y - y) - planet.size;
    if (dist < bestDist) {
      bestDist = dist;
      best = planet;
    }
  }
  return best;
}

/** The anomaly nearest `x, y` within `range`, or null. */
export function nearestAnomaly(sector, x, y, range) {
  for (const anomaly of sector.anomalies) {
    if (Math.hypot(anomaly.x - x, anomaly.y - y) < range) return anomaly;
  }
  return null;
}
