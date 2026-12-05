// PETA BINTANG v2 — effects.js
// One job: the feel — engine exhaust, discovery bursts, scan pulses, the
// screen shake, the discovery banner and the flash. The world owns one
// effects object and steps it every frame; render draws it. All motion
// here is visual: it never changes the rules, so a scene staged for a
// screenshot shows the same state every time.

/** A fresh effects state: no particles, no shake, no banner, no flash. */
export function makeEffects() {
  return {
    particles: [], // {x, y, vx, vy, life, maxLife, size, color, kind}
    shakeTime: 0, // seconds of shake left
    shakeMag: 0, // shake size in pixels while it lasts
    banner: null, // {title, sub, left, total} while a discovery lands
    flash: 0, // 0..1 white-amber overlay, decays to 0
    pulseAt: 0, // last time a scan pulse ring was spawned
  };
}

/** Spawn one particle. `kind` is 'dot' (fading spark) or 'ring'. */
export function spawnParticle(effects, x, y, vx, vy, life, size, color, kind) {
  effects.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, kind: kind || 'dot' });
}

/** Engine exhaust: a few amber sparks behind the ship, drifting back. */
export function exhaustBurst(effects, x, y, angle, count) {
  for (let i = 0; i < count; i += 1) {
    const spread = (Math.random() - 0.5) * 0.9;
    const speed = 60 + Math.random() * 90;
    const a = angle + Math.PI + spread;
    spawnParticle(
      effects, x, y,
      Math.cos(a) * speed, Math.sin(a) * speed,
      0.35 + Math.random() * 0.25, 2 + Math.random() * 2.5,
      Math.random() < 0.6 ? '#ffb347' : '#ff7a3c', 'dot',
    );
  }
}

/** A discovery burst: coloured sparks flying out of the charted planet. */
export function discoveryBurst(effects, x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const speed = 90 + Math.random() * 160;
    spawnParticle(
      effects, x, y,
      Math.cos(a) * speed, Math.sin(a) * speed,
      0.6 + Math.random() * 0.5, 2.5 + Math.random() * 3,
      i % 3 === 0 ? '#ffffff' : color, 'dot',
    );
  }
}

/** A scan pulse: an expanding ring that leaves the ship toward the target. */
export function scanPulse(effects, x, y) {
  spawnParticle(effects, x, y, 0, 0, 0.7, 6, '#7fe0e0', 'ring');
}

/** Kick the screen shake: `mag` pixels, lasting `seconds`. */
export function shake(effects, mag, seconds) {
  effects.shakeMag = Math.max(effects.shakeMag, mag);
  effects.shakeTime = Math.max(effects.shakeTime, seconds);
}

/** Show the discovery banner: big title + sub line, on screen `seconds`. */
export function showBanner(effects, title, sub, seconds) {
  effects.banner = { title, sub, left: seconds, total: seconds };
}

/** A brief full-screen flash (0..1), used when a discovery lands. */
export function flash(effects, amount) {
  effects.flash = Math.max(effects.flash, amount);
}

/** Advance every effect one step. `time` is the world clock (seconds). */
export function stepEffects(effects, dt, time) {
  for (const p of effects.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'ring') p.size += 260 * dt;
    else { p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 2.2 * dt; }
  }
  effects.particles = effects.particles.filter((p) => p.life > 0);
  if (effects.shakeTime > 0) {
    effects.shakeTime -= dt;
    if (effects.shakeTime <= 0) effects.shakeMag = 0;
  }
  if (effects.banner) {
    effects.banner.left -= dt;
    if (effects.banner.left <= 0) effects.banner = null;
  }
  if (effects.flash > 0) effects.flash = Math.max(0, effects.flash - dt * 1.4);
  // A scan pulse every 0.45 s is spawned by the world, not here; this
  // only keeps the clock the world reads.
  effects.pulseAt = time;
}

/**
 * The shake offset for this frame, in screen pixels. Deterministic in
 * `time` (sine-based, no Math.random), so a staged screenshot renders
 * the same frame every time.
 */
export function shakeOffset(effects, time) {
  if (effects.shakeTime <= 0 || effects.shakeMag <= 0) return { x: 0, y: 0 };
  const k = effects.shakeMag * (effects.shakeTime / 0.6);
  return {
    x: Math.sin(time * 47.3) * k,
    y: Math.cos(time * 39.7) * k,
  };
}
