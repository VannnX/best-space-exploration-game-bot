// PETA BINTANG v2 — audio.js
// One job: every sound the game makes, synthesized with WebAudio — no audio
// files, no network. The context is created lazily on the first user
// gesture and every call is safe when audio is unavailable or muted.

/**
 * Make the sound engine. Call `unlock()` from a user gesture (keydown or
 * click) before sounds can play; every method no-ops until then.
 */
export function makeAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let thrustNodes = null;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      // Audio is decoration; a failure here must never break the game.
    }
  }

  return {
    /** Create (or resume) the context from a user gesture. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** A soft click for menus. */
    click() {
      tone(660, 0.07, 'sine', 0.12);
    },
    /** The discovery chime: three rising notes. */
    discovery() {
      tone(523, 0.16, 'sine', 0.16);
      tone(659, 0.16, 'sine', 0.16, 0.09);
      tone(784, 0.3, 'sine', 0.18, 0.18);
    },
    /** The upgrade sting: a bright two-note lift after the chime. */
    upgrade() {
      tone(880, 0.14, 'triangle', 0.14, 0.22);
      tone(1175, 0.28, 'triangle', 0.14, 0.32);
    },
    /** The shield breaking: a dull thud that falls away. */
    shieldBreak() {
      tone(180, 0.35, 'sawtooth', 0.14, 0, 70);
      tone(90, 0.5, 'triangle', 0.12, 0.1, 45);
    },
    /** A scan tick (called while the scan ring fills). */
    scanTick() {
      tone(1180, 0.05, 'sine', 0.05);
    },
    /** The storm alarm: two low pulses. */
    alarm() {
      tone(196, 0.22, 'sawtooth', 0.1, 0, 147);
      tone(196, 0.22, 'sawtooth', 0.1, 0.28, 147);
    },
    /** The win fanfare. */
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'sine', 0.16, i * 0.12));
    },
    /** The lose sting. */
    lose() {
      tone(330, 0.4, 'sawtooth', 0.1, 0, 165);
      tone(220, 0.6, 'sawtooth', 0.09, 0.3, 110);
    },
    /** Start the thrust hum; call every frame while thrusting. */
    thrust(on) {
      if (!ctx || muted) {
        if (thrustNodes) {
          try { thrustNodes.osc.stop(); } catch { /* already stopped */ }
          thrustNodes = null;
        }
        return;
      }
      if (on && !thrustNodes) {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          osc.type = 'sawtooth';
          osc.frequency.value = 62;
          filter.type = 'lowpass';
          filter.frequency.value = 320;
          gain.gain.value = 0.045;
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(master);
          osc.start();
          thrustNodes = { osc, gain };
        } catch {
          thrustNodes = null;
        }
      } else if (!on && thrustNodes) {
        try { thrustNodes.osc.stop(); } catch { /* already stopped */ }
        thrustNodes = null;
      }
    },
  };
}
