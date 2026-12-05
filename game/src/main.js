// PETA BINTANG v2 — main.js
// One job: run the game — the loop, the screens, the shot scenes and the
// self-test. It wires input, world, audio and render together.

import { STEP, VIEW } from './config.js';
import { makeAudio } from './audio.js';
import { makeInput, scanHeld, thrustFromKeys } from './input.js';
import { followShip, makeCamera, render } from './render.js';
import { stageShot } from './shots.js';
import { burnRate, scanReach, scoopSpeed, thrustPower } from './upgrades.js';
import {
  SCREEN_LOSE_FUEL,
  SCREEN_LOSE_STORM,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WIN,
  makeWorld,
  planetPayout,
  resetWorld,
  stepWorld,
} from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = params.get('seed');
const seed = seedParam ? Number(seedParam) || 1 : 1;
const testMode = params.get('test') === '1';

const world = makeWorld(seed);
const camera = makeCamera();
const audio = makeAudio();

let screen = SCREEN_TITLE;
let lastTime = 0;
let accumulator = 0;
let lastEvent = '';
let lastAlarmAt = -100;

/** Convert a screen point to world coordinates through the camera. */
function toWorld(sx, sy) {
  return { x: sx + camera.x, y: sy + camera.y };
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function onAction(action) {
  audio.unlock();
  if (action === 'start') {
    if (world.screen === SCREEN_TITLE) {
      world.screen = SCREEN_PLAY;
      screen = SCREEN_PLAY;
      audio.click();
      setStatus('Bermain: petakan 6 planet sebelum badai tiba.');
    }
  } else if (action === 'restart') {
    if (world.over || world.screen !== SCREEN_TITLE) {
      resetWorld(world);
      world.screen = SCREEN_PLAY;
      screen = SCREEN_PLAY;
      audio.click();
      setStatus('Bermain: petakan 6 planet sebelum badai tiba.');
    }
  } else if (action === 'pause') {
    if (world.screen === SCREEN_PLAY) {
      world.paused = !world.paused;
      audio.click();
    }
  } else if (action === 'mute') {
    audio.toggleMute();
  }
}

const input = makeInput(canvas, toWorld, onAction);
canvas.focus();

/** One fixed step of play from the live input. */
function stepPlay(dt) {
  const thrust = thrustFromKeys(input.keys);
  const event = stepWorld(world, {
    tx: thrust.tx,
    ty: thrust.ty,
    scan: scanHeld(input.keys),
    click: input.click,
  }, dt);
  input.click = null; // consumed
  if (event === 'upgrade') { audio.discovery(); audio.upgrade(); }
  else if (event === 'discovery' || event === 'lane') audio.discovery();
  else if (event === 'shield') audio.shieldBreak();
  else if (event === 'win') audio.win();
  else if (event === 'lose-fuel' || event === 'lose-storm') audio.lose();
  if (event) lastEvent = event;
  // Scan tick while the ring fills.
  if (world.ship.scanning && world.time - (stepPlay.lastTick || 0) > 0.22) {
    stepPlay.lastTick = world.time;
    audio.scanTick();
  }
  // Storm alarm when the front gets close.
  if (world.stormActive) {
    const dist = world.ship.x - world.stormX;
    if (dist < 500 && world.time - lastAlarmAt > 4) {
      lastAlarmAt = world.time;
      audio.alarm();
    }
  }
  audio.thrust(world.ship.thrusting && world.screen === SCREEN_PLAY);
  if (world.screen !== screen) {
    screen = world.screen;
    if (screen === SCREEN_WIN) setStatus(`Sektor terpetakan: ${world.credits} kredit.`);
    else if (screen === SCREEN_LOSE_FUEL) setStatus('Bahan bakar habis.');
    else if (screen === SCREEN_LOSE_STORM) setStatus('Tertelan badai.');
  }
}

/** The frame loop: fixed steps, then one render. */
function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000 || 0);
  lastTime = now;
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    stepPlay(STEP);
    accumulator -= STEP;
    steps += 1;
  }
  if (steps === 5) accumulator = 0; // drop time rather than spiral
  followShip(camera, world.ship);
  render(ctx, world, camera, now / 1000);
  requestAnimationFrame(frame);
}

// ---- shot mode: one deterministic frame, then stop ----
// ?shot=cover|launch|scan|storm&seed=1 renders a staged scene once so a
// headless screenshot captures exactly that frame.
if (shotName) {
  const staged = stageShot(shotName, world);
  world.screen = staged;
  screen = staged;
  followShip(camera, world.ship);
  render(ctx, world, camera, 1.234);
  document.title = `SHOT:${shotName}`;
  setStatus(`Screenshot scene: ${shotName}.`);
} else if (testMode) {
  // ---- self-test mode: drive the real rules, report in the DOM ----
  // ?test=1 runs headless checks and writes TEST PASS / TEST FAIL plus a
  // detail line into #test-results and document.title.
  runSelfTest();
} else {
  setStatus('PETA BINTANG: tekan Enter untuk berangkat.');
  requestAnimationFrame((now) => {
    lastTime = now;
    requestAnimationFrame(frame);
  });
}

/**
 * Self-test: thrust moves the ship and burns fuel; scanning charts a
 * planet, pays credits and grants its upgrade; refuel at the station
 * costs credits while the Bara scoop is free; the shield absorbs one
 * storm catch; the storm advances; win and lose paths trigger. Runs the
 * real stepWorld with scripted inputs, no DOM timing involved.
 */
function runSelfTest() {
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok, detail: detail || '' });

  /** Teleport to `planet` and hold scan until it is charted. */
  function chartPlanet(w, planet) {
    w.ship.x = planet.x + planet.size + 40;
    w.ship.y = planet.y;
    w.ship.vx = 0;
    w.ship.vy = 0;
    w.ship.fuel = w.ship.fuelMax;
    for (let i = 0; i < 60 * 4; i += 1) {
      stepWorld(w, { tx: 0, ty: 0, scan: true, click: null }, STEP);
      if (planet.charted) break;
    }
    return planet.charted;
  }
  function planetByKey(w, key) {
    return w.sector.planets.find((p) => p.key === key);
  }

  // 1. Thrust moves the ship and burns fuel.
  {
    const w = makeWorld(1);
    w.screen = SCREEN_PLAY;
    const x0 = w.ship.x;
    const f0 = w.ship.fuel;
    for (let i = 0; i < 60; i += 1) stepWorld(w, { tx: 1, ty: 0, scan: false, click: null }, STEP);
    check('thrust-moves', w.ship.x > x0 + 50, `dx=${(w.ship.x - x0).toFixed(0)}`);
    check('thrust-burns-fuel', w.ship.fuel < f0, `fuel ${f0} -> ${w.ship.fuel.toFixed(1)}`);
  }
  // 2. Scanning charts a planet, pays credits and sets the banner.
  {
    const w = makeWorld(1);
    w.screen = SCREEN_PLAY;
    const planet = planetByKey(w, 'senja');
    chartPlanet(w, planet);
    check('scan-charts-planet', planet.charted === true, `charted=${planet.charted}`);
    check('scan-pays-credits', w.credits > 0, `credits=${w.credits}`);
    check('banner-on-discovery', w.effects.banner !== null, `banner=${w.effects.banner ? w.effects.banner.title : 'none'}`);
  }
  // 3. Every planet grants its own upgrade.
  {
    const w = makeWorld(1);
    w.screen = SCREEN_PLAY;
    chartPlanet(w, planetByKey(w, 'senja'));
    check('senja-grants-tank', w.ship.fuelMax === 140, `fuelMax=${w.ship.fuelMax}`);
    chartPlanet(w, planetByKey(w, 'kala'));
    check('kala-grants-scanner', scanReach(w.ship) === 210, `scanRange=${scanReach(w.ship)}`);
    chartPlanet(w, planetByKey(w, 'bara'));
    check('bara-grants-scoop', scoopSpeed(w.ship) === 30, `scoopRate=${scoopSpeed(w.ship)}`);
    chartPlanet(w, planetByKey(w, 'purnama'));
    check('purnama-grants-drive', burnRate(w.ship) < 5.5, `burn=${burnRate(w.ship).toFixed(2)}`);
    chartPlanet(w, planetByKey(w, 'embun'));
    check('embun-grants-shield', w.ship.shield === 1, `shield=${w.ship.shield}`);
    chartPlanet(w, planetByKey(w, 'rimba'));
    check('rimba-grants-thrust', thrustPower(w.ship) === 375, `thrust=${thrustPower(w.ship)}`);
  }
  // 4. Refuel at the station costs credits; the Bara scoop is free.
  {
    const w = makeWorld(1);
    w.screen = SCREEN_PLAY;
    w.ship.fuel = 10;
    w.credits = 200;
    w.ship.x = w.sector.station.x;
    w.ship.y = w.sector.station.y;
    for (let i = 0; i < 60; i += 1) stepWorld(w, { tx: 0, ty: 0, scan: false, click: null }, STEP);
    check('station-refuel-costs-credits', w.ship.fuel > 40 && w.credits < 200, `fuel=${w.ship.fuel.toFixed(1)} credits=${w.credits}`);
  }
  {
    const w = makeWorld(1);
    w.screen = SCREEN_PLAY;
    const bara = planetByKey(w, 'bara');
    w.ship.fuel = 10;
    w.credits = 100;
    w.ship.x = bara.x + bara.size + 40;
    w.ship.y = bara.y;
    for (let i = 0; i < 60; i += 1) stepWorld(w, { tx: 0, ty: 0, scan: false, click: null }, STEP);
    check('scoop-is-free', w.ship.fuel > 20 && w.credits === 100, `fuel=${w.ship.fuel.toFixed(1)} credits=${w.credits}`);
  }
  // 5. The shield absorbs one storm catch; without it the storm wins.
  {
    const w = makeWorld(1);
    w.screen = SCREEN_PLAY;
    w.ship.shield = 1;
    w.stormActive = true;
    w.stormX = w.ship.x + 100;
    const event = stepWorld(w, { tx: 0, ty: 0, scan: false, click: null }, STEP);
    check('shield-absorbs-storm', event === 'shield' && w.ship.shield === 0 && !w.over, `event=${event} shield=${w.ship.shield} over=${w.over}`);
  }
  {
    const w = makeWorld(1);
    w.screen = SCREEN_PLAY;
    for (let i = 0; i < 60 * 200; i += 1) {
      stepWorld(w, { tx: 0, ty: 0, scan: false, click: null }, STEP);
      if (w.over) break;
    }
    check('storm-catches-idle-ship', w.screen === SCREEN_LOSE_STORM, `screen=${w.screen}`);
  }
  // 6. The payout grows with distance: Embun pays more than Senja.
  {
    const w = makeWorld(1);
    check('value-ladder', planetPayout(planetByKey(w, 'embun')) > planetPayout(planetByKey(w, 'senja')), `embun=${planetPayout(planetByKey(w, 'embun'))} senja=${planetPayout(planetByKey(w, 'senja'))}`);
  }
  // 7. Charting every planet wins.
  {
    const w = makeWorld(1);
    w.screen = SCREEN_PLAY;
    for (const planet of w.sector.planets) {
      chartPlanet(w, planet);
      if (w.over) break;
    }
    check('chart-all-wins', w.screen === SCREEN_WIN, `screen=${w.screen} charted=${w.charted}`);
  }
  // 8. The staged shots are deterministic: same seed, same ship spot.
  {
    const a = makeWorld(1);
    const b = makeWorld(1);
    stageShot('cover', a);
    stageShot('cover', b);
    const same = Math.abs(a.ship.x - b.ship.x) < 0.01 && Math.abs(a.ship.y - b.ship.y) < 0.01
      && a.charted === b.charted && a.credits === b.credits;
    check('shots-deterministic', same, `ship=(${a.ship.x.toFixed(1)},${a.ship.y.toFixed(1)}) charted=${a.charted} credits=${a.credits}`);
  }
  // 9. Every shot scene stages without ending the game early.
  {
    const names = ['cover', 'launch', 'scan', 'storm'];
    const ok = names.every((name) => {
      const w = makeWorld(1);
      const staged = stageShot(name, w);
      return (name === 'launch' ? staged === SCREEN_TITLE : staged === SCREEN_PLAY) && !w.over;
    });
    check('shots-stage-clean', ok, names.join(','));
  }

  const failed = results.filter((r) => !r.ok);
  const summary = failed.length === 0 ? 'TEST PASS' : `TEST FAIL (${failed.length})`;
  const lines = results.map((r) => `${r.ok ? 'ok' : 'FAIL'} ${r.name} ${r.detail}`.trim());
  const el = document.getElementById('test-results');
  if (el) el.textContent = `${summary}\n${lines.join('\n')}`;
  document.title = summary;
  setStatus(summary);
  // Also draw one frame so the page is visibly the game, not blank.
  world.screen = SCREEN_TITLE;
  screen = SCREEN_TITLE;
  followShip(camera, world.ship);
  render(ctx, world, camera, 1.234);
}
