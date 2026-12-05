// PETA BINTANG v2 — render.js
// One job: draw everything — the sector, the ship, the HUD, the upgrade
// chips, the log, the minimap, the discovery banner and the screens — on
// one canvas. No game logic here. The world shakes (thrust, discoveries)
// and the banner lands here; the rules live in world.js.

import { PALETTE, SHIP, STORM, VIEW, WORLD, ECONOMY } from './config.js';
import { shakeOffset } from './effects.js';
import { upgradeChips } from './upgrades.js';
import { SCREEN_PLAY, formatTime, planetPayout, planetStormed, surveyFraction } from './world.js';

const FONT = 'ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace';

/** Camera: top-left world coordinate of the 1280x720 view. */
export function makeCamera() {
  return { x: 0, y: 0 };
}

/** Centre the camera on the ship, clamped to the world bounds. */
export function followShip(camera, ship) {
  camera.x = Math.max(0, Math.min(WORLD.width - VIEW.width, ship.x - VIEW.width / 2));
  camera.y = Math.max(0, Math.min(WORLD.height - VIEW.height, ship.y - VIEW.height / 2));
}

/** Draw the whole frame. `time` is seconds since the page loaded. */
export function render(ctx, world, camera, time) {
  drawSpace(ctx, world, camera, time);
  const shake = shakeOffset(world.effects, time);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  drawSlipLane(ctx, world, camera);
  drawStation(ctx, world, camera, time);
  drawPlanets(ctx, world, camera, time);
  drawAnomalies(ctx, world, camera, time);
  drawStorm(ctx, world, camera, time);
  drawParticles(ctx, world, camera);
  drawShip(ctx, world, camera, time);
  ctx.restore();
  drawHud(ctx, world, time);
  drawUpgradeChips(ctx, world);
  drawLogPanel(ctx, world);
  drawMinimap(ctx, world, camera);
  drawBanner(ctx, world, time);
  drawFlash(ctx, world);
  drawScreenOverlay(ctx, world, time);
}

function drawSpace(ctx, world, camera, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, PALETTE.spaceTop);
  grad.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Nebulae: soft radial blobs, fixed in world space.
  for (const neb of world.sector.nebulae) {
    const sx = neb.x - camera.x;
    const sy = neb.y - camera.y;
    if (sx < -neb.r || sx > VIEW.width + neb.r || sy < -neb.r || sy > VIEW.height + neb.r) continue;
    const color = neb.color === 'teal' ? PALETTE.nebulaTeal : neb.color === 'violet' ? PALETTE.nebulaViolet : PALETTE.nebulaAmber;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - neb.r, sy - neb.r, neb.r * 2, neb.r * 2);
  }

  // Stars: three parallax layers, gently twinkling.
  for (const star of world.sector.stars) {
    const par = [1, 0.75, 0.5][star.layer];
    const sx = star.x * par - camera.x * par;
    const sy = star.y * par - camera.y * par;
    const wx = ((sx % VIEW.width) + VIEW.width) % VIEW.width;
    const wy = ((sy % VIEW.height) + VIEW.height) % VIEW.height;
    const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + star.twinkle);
    ctx.globalAlpha = tw * (0.5 + star.layer * 0.25);
    ctx.fillStyle = star.layer === 2 ? '#ffe9b0' : '#dfe8ff';
    ctx.fillRect(wx, wy, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawSlipLane(ctx, world, camera) {
  if (!world.sector.slipLaneRevealed) return;
  const a = world.sector.anomalies[0];
  const b = world.sector.anomalies[1];
  ctx.save();
  ctx.strokeStyle = 'rgba(127, 224, 224, 0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.moveTo(a.x - camera.x, a.y - camera.y);
  ctx.lineTo(b.x - camera.x, b.y - camera.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#7fe0e0';
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('JALUR SLIP', (a.x + b.x) / 2 - camera.x, (a.y + b.y) / 2 - camera.y - 12);
  ctx.restore();
}

function drawStation(ctx, world, camera, time) {
  const s = world.sector.station;
  const sx = s.x - camera.x;
  const sy = s.y - camera.y;
  if (sx < -120 || sx > VIEW.width + 120 || sy < -120 || sy > VIEW.height + 120) return;
  ctx.save();
  ctx.translate(sx, sy);
  // Docking arms.
  ctx.strokeStyle = '#8fa3c8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-s.size, 0);
  ctx.lineTo(s.size, 0);
  ctx.moveTo(0, -s.size * 0.6);
  ctx.lineTo(0, s.size * 0.6);
  ctx.stroke();
  // Hub.
  ctx.fillStyle = '#2a3352';
  ctx.beginPath();
  ctx.arc(0, 0, s.size * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Blinking beacon.
  const blink = 0.5 + 0.5 * Math.sin(time * 3);
  ctx.fillStyle = `rgba(255, 179, 71, ${0.4 + 0.6 * blink})`;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  label(ctx, s.name, sx, sy - s.size - 12, '#9fb2d8');
}

/** Terrain inside one planet's disc, clipped to the disc. */
function drawPlanetTerrain(ctx, planet, sx, sy, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  if (planet.terrain === 'bands') {
    // Senja: amber cloud bands across the disc.
    ctx.fillStyle = 'rgba(255, 220, 150, 0.28)';
    for (const [y0, h] of [[-0.55, 0.16], [-0.05, 0.2], [0.45, 0.14]]) {
      ctx.fillRect(sx - r, sy + y0 * r, r * 2, h * r);
    }
    ctx.fillStyle = 'rgba(120, 70, 20, 0.25)';
    ctx.fillRect(sx - r, sy + 0.18 * r, r * 2, 0.1 * r);
  } else if (planet.terrain === 'waves') {
    // Kala: ocean wave arcs and a white ice cap.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 3;
    for (const y0 of [-0.4, 0, 0.4]) {
      ctx.beginPath();
      ctx.arc(sx, sy + y0 * r, r * 0.55, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(240, 248, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(sx, sy - r * 0.82, r * 0.62, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (planet.terrain === 'storm') {
    // Bara: gas bands and one great oval storm spot.
    const bands = ['rgba(255, 190, 120, 0.30)', 'rgba(140, 50, 30, 0.30)', 'rgba(255, 220, 160, 0.25)', 'rgba(160, 60, 40, 0.28)'];
    bands.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(sx - r, sy - r + (i * 2 * r) / bands.length, r * 2, (2 * r) / bands.length);
    });
    ctx.fillStyle = 'rgba(200, 60, 50, 0.55)';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.25, sy + r * 0.3, r * 0.34, r * 0.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 230, 200, 0.5)';
    ctx.beginPath();
    ctx.ellipse(sx + r * 0.25, sy + r * 0.3, r * 0.2, r * 0.11, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (planet.terrain === 'craters') {
    // Purnama: craters, and the ruin spire (a bright sliver).
    for (const mark of planet.marks) {
      const mx = sx + Math.cos(mark.angle) * mark.dist * r;
      const my = sy + Math.sin(mark.angle) * mark.dist * r;
      if (mark.spire) {
        ctx.fillStyle = 'rgba(255, 240, 190, 0.95)';
        ctx.beginPath();
        ctx.moveTo(mx, my - 12);
        ctx.lineTo(mx + 4, my + 4);
        ctx.lineTo(mx - 4, my + 4);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.arc(mx, my, mark.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, mark.size, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else if (planet.terrain === 'crystals') {
    // Embun: crystal spikes rising out of the surface.
    for (const mark of planet.marks) {
      const mx = sx + Math.cos(mark.angle) * mark.dist * r;
      const my = sy + Math.sin(mark.angle) * mark.dist * r;
      const tipX = sx + Math.cos(mark.angle) * (mark.dist * r + mark.size);
      const tipY = sy + Math.sin(mark.angle) * (mark.dist * r + mark.size);
      const px = -Math.sin(mark.angle) * 4;
      const py = Math.cos(mark.angle) * 4;
      ctx.fillStyle = 'rgba(220, 190, 255, 0.75)';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(mx + px, my + py);
      ctx.lineTo(mx - px, my - py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.arc(sx - r * 0.3, sy - r * 0.3, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (planet.terrain === 'canopy') {
    // Rimba: dark canopy blobs and one glowing river.
    for (const mark of planet.marks) {
      const mx = sx + Math.cos(mark.angle) * mark.dist * r;
      const my = sy + Math.sin(mark.angle) * mark.dist * r;
      ctx.fillStyle = 'rgba(20, 60, 30, 0.45)';
      ctx.beginPath();
      ctx.arc(mx, my, mark.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(150, 255, 190, 0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy + r * 0.1, r * 0.7, Math.PI * 0.9, Math.PI * 1.7);
    ctx.stroke();
  } else {
    // Fallback: a few soft cloud marks.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (const mark of planet.marks) {
      const mx = sx + Math.cos(mark.angle) * mark.dist * r;
      const my = sy + Math.sin(mark.angle) * mark.dist * r;
      ctx.beginPath();
      ctx.arc(mx, my, mark.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPlanets(ctx, world, camera, time) {
  for (const planet of world.sector.planets) {
    const sx = planet.x - camera.x;
    const sy = planet.y - camera.y;
    const r = planet.size;
    if (sx < -r - 140 || sx > VIEW.width + r + 140 || sy < -r - 140 || sy > VIEW.height + r + 140) continue;
    const stormed = planetStormed(world, planet);
    ctx.save();
    ctx.globalAlpha = stormed ? 0.45 : 1;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(sx, sy, r * 0.7, sx, sy, r * 1.35);
    glow.addColorStop(0, planet.color + '44');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.35, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
    body.addColorStop(0, lighten(planet.color, 70));
    body.addColorStop(0.55, planet.color);
    body.addColorStop(1, darken(planet.color, 60));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    // Terrain: what makes this planet a place, not a coloured disc.
    drawPlanetTerrain(ctx, planet, sx, sy, r);
    // Ring (Senja, Embun) — Embun's ring has a gap where the crystals cut it.
    if (planet.ring) {
      ctx.strokeStyle = planet.color + 'aa';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.55, r * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.75, r * 0.5, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Charted tick.
    if (planet.charted) {
      ctx.strokeStyle = PALETTE.hudGood;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.hudGood;
      ctx.font = `bold 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('✓', sx + r * 0.75, sy - r * 0.75);
    }
    // Scan progress ring.
    const ship = world.ship;
    if (ship.scanning && ship.scanTarget === planet) {
      ctx.strokeStyle = PALETTE.scanRing;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, r + 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ship.scanProgress);
      ctx.stroke();
    }
    ctx.restore();
    // Name label + value: the map's payout ladder is visible at a glance.
    const onScreen = sx > -r && sx < VIEW.width + r && sy > -r && sy < VIEW.height + r;
    if (!onScreen) continue;
    const labelY = sy - r - 14;
    if (labelY > 24 && labelY < VIEW.height - 40) {
      const text = planet.charted ? `${planet.name} ✓ terpetakan` : `${planet.name} · ${planetPayout(planet)} kr`;
      label(ctx, text, sx, labelY, planet.charted ? PALETTE.hudGood : '#e8ecf4');
    }
    // Scan hint when the ship is in range of an uncharted planet.
    if (ship.scanTarget === planet && !planet.charted && sy + r + 26 < VIEW.height - 24) {
      ctx.fillStyle = PALETTE.scanRing;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('TAHAN SPASI — MEMINDAI…', sx, sy + r + 26);
    }
  }
}

function drawAnomalies(ctx, world, camera, time) {
  for (const anomaly of world.sector.anomalies) {
    const sx = anomaly.x - camera.x;
    const sy = anomaly.y - camera.y;
    if (sx < -60 || sx > VIEW.width + 60 || sy < -60 || sy > VIEW.height + 60) continue;
    const pulse = 0.6 + 0.4 * Math.sin(time * 2.4 + anomaly.pulse);
    ctx.save();
    ctx.globalAlpha = anomaly.scanned ? 0.5 : 1;
    ctx.strokeStyle = `rgba(127, 224, 224, ${pulse})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(sx, sy, 12 + i * 9 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#7fe0e0';
    ctx.beginPath();
    ctx.arc(sx, sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    label(ctx, anomaly.scanned ? `${anomaly.name} ✓` : anomaly.name, sx, sy - 46, '#7fe0e0');
  }
}

function drawStorm(ctx, world, camera, time) {
  const front = world.stormX - camera.x;
  if (front > VIEW.width + 80) return; // not on screen yet
  const left = Math.max(0, front);
  ctx.save();
  const grad = ctx.createLinearGradient(left, 0, Math.max(left + 1, front + 160), 0);
  grad.addColorStop(0, 'rgba(255, 94, 122, 0.55)');
  grad.addColorStop(1, PALETTE.stormFill);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, Math.max(0, front + 160), VIEW.height);
  // The front edge: a wavy glowing wall.
  ctx.strokeStyle = PALETTE.stormEdge;
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let y = 0; y <= VIEW.height; y += 24) {
    const x = front + Math.sin(y * 0.02 + time * 2.2) * 10;
    if (y === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // Label the front only in the clear band between the HUD panel (ends
  // x=312) and the top-centre clock (starts ~x=600).
  if (front > 330 && front < 460) {
    ctx.fillStyle = PALETTE.stormEdge;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('▲ BADAI DEBU', Math.max(12, front + 14), 30);
  }
  ctx.restore();
}

function drawParticles(ctx, world, camera) {
  for (const p of world.effects.particles) {
    const sx = p.x - camera.x;
    const sy = p.y - camera.y;
    if (sx < -40 || sx > VIEW.width + 40 || sy < -40 || sy > VIEW.height + 40) continue;
    const frac = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'ring') {
      ctx.save();
      ctx.globalAlpha = frac * 0.8;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = frac * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, p.size * (0.5 + frac * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawShip(ctx, world, camera, time) {
  const ship = world.ship;
  const sx = ship.x - camera.x;
  const sy = ship.y - camera.y;
  ctx.save();
  // Engine trail: the fading wake behind the skiff.
  for (const p of ship.trail) {
    ctx.globalAlpha = Math.max(0, p.life / 0.45) * 0.7;
    ctx.fillStyle = PALETTE.shipAccent;
    ctx.beginPath();
    ctx.arc(p.x - camera.x, p.y - camera.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  // Storm shield: a faint teal ring while the shield holds.
  if (ship.shield > 0) {
    ctx.strokeStyle = 'rgba(127, 224, 224, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, SHIP.radius + 12, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Solar wings: the survey skiff's silhouette — two panels either side.
  ctx.fillStyle = '#3a4a72';
  ctx.fillRect(-19, -3, 9, 6);
  ctx.fillRect(10, -3, 9, 6);
  ctx.strokeStyle = PALETTE.shipAccent;
  ctx.lineWidth = 1;
  ctx.strokeRect(-19.5, -3.5, 10, 7);
  ctx.strokeRect(9.5, -3.5, 10, 7);
  // Engine flame while thrusting.
  if (ship.thrusting) {
    const flick = 14 + Math.sin(time * 42) * 5;
    ctx.fillStyle = 'rgba(255, 179, 71, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-7, 10);
    ctx.lineTo(0, 10 + flick);
    ctx.lineTo(7, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a small survey skiff, nose up.
  ctx.fillStyle = PALETTE.shipHull;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(11, 12);
  ctx.lineTo(0, 6);
  ctx.lineTo(-11, 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PALETTE.shipAccent;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Sensor dish on the nose.
  ctx.strokeStyle = '#8fa3c8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, -24);
  ctx.stroke();
  ctx.fillStyle = '#2a3352';
  ctx.beginPath();
  ctx.arc(0, -24, 3, 0, Math.PI * 2);
  ctx.fill();
  // Cockpit.
  ctx.fillStyle = '#2a3352';
  ctx.beginPath();
  ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Nav target marker.
  if (ship.target) {
    const tx = ship.target.x - camera.x;
    const ty = ship.target.y - camera.y;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 233, 176, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(tx, ty, 12, 0, Math.PI * 2);
    ctx.moveTo(tx - 18, ty);
    ctx.lineTo(tx - 8, ty);
    ctx.moveTo(tx + 8, ty);
    ctx.lineTo(tx + 18, ty);
    ctx.moveTo(tx, ty - 18);
    ctx.lineTo(tx, ty - 8);
    ctx.moveTo(tx, ty + 8);
    ctx.lineTo(tx, ty + 18);
    ctx.stroke();
    ctx.restore();
  }
}

function drawHud(ctx, world, time) {
  const ship = world.ship;
  // Top-left: fuel, credits, survey, refuel hint. Panel is 296x116.
  panel(ctx, 16, 16, 296, 116);
  ctx.textAlign = 'left';
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('SKV CAKRA', 28, 36);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('BAHAN BAKAR', 28, 58);
  const fuelW = 150;
  const fuelFrac = ship.fuel / ship.fuelMax;
  ctx.fillStyle = '#1c2547';
  ctx.fillRect(140, 46, fuelW, 14);
  ctx.fillStyle = fuelFrac > 0.25 ? PALETTE.hudGood : PALETTE.hudBad;
  ctx.fillRect(140, 46, fuelW * fuelFrac, 14);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`${Math.round(ship.fuel)}/${ship.fuelMax}`, 296, 58);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('KREDIT', 28, 84);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(`${Math.round(world.credits)}`, 100, 84);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('SURVEI', 180, 84);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(`${world.charted}/${world.totalPlanets}`, 246, 84);
  // Refuel hint: what the station charges, or the free scoop at Bara.
  const hint = world.refuelNote
    || (ship.fuel < SHIP.fuelLowWarn ? 'BAHAN BAKAR MENIPIS — CARI BARA / PELABUHAN' : '');
  if (hint) {
    ctx.fillStyle = world.refuelNote && world.credits <= 0 && world.refuelNote.includes('HABIS') ? PALETTE.hudBad : PALETTE.hudWarn;
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillText(hint, 28, 108);
  }
  // Survey progress bar under the panel.
  ctx.fillStyle = '#1c2547';
  ctx.fillRect(28, 122, 260, 6);
  ctx.fillStyle = PALETTE.scanRing;
  ctx.fillRect(28, 122, 260 * surveyFraction(world), 6);

  // Top-centre: mission clock + storm distance.
  ctx.textAlign = 'center';
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(`T ${formatTime(world.time)}`, VIEW.width / 2, 36);
  if (world.stormActive) {
    const dist = Math.max(0, Math.round(ship.x - world.stormX));
    const near = dist < 500;
    ctx.fillStyle = near ? PALETTE.hudBad : PALETTE.hudWarn;
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(`BADAI ${dist}u DI BELAKANG`, VIEW.width / 2, 58);
  } else {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(`badai mulai ${Math.max(0, Math.ceil(STORM.graceSeconds - world.time))} dtk lagi`, VIEW.width / 2, 58);
  }

  // Bottom-left: controls.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(159, 178, 216, 0.85)';
  ctx.font = `12px ${FONT}`;
  ctx.fillText('WASD dorong  •  SPASI pindai  •  Klik tuju  •  P jeda  •  M suara', 16, VIEW.height - 16);
}

/** The collected upgrades as chips under the HUD panel (screen space). */
function drawUpgradeChips(ctx, world) {
  const chips = upgradeChips(world.ship);
  if (chips.length === 0) return;
  ctx.save();
  ctx.font = `bold 11px ${FONT}`;
  let x = 16;
  let y = 146;
  for (const chip of chips) {
    const w = ctx.measureText(chip).width + 18;
    if (x + w > 640) {
      x = 16;
      y += 28;
    }
    ctx.fillStyle = PALETTE.chipBg;
    ctx.fillRect(x, y, w, 22);
    ctx.strokeStyle = PALETTE.chipBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 21);
    ctx.fillStyle = '#7fe0e0';
    ctx.textAlign = 'left';
    ctx.fillText(chip, x + 9, y + 15);
    x += w + 6;
  }
  ctx.restore();
}

function drawLogPanel(ctx, world) {
  const x = 1000;
  const y = 176;
  const w = 264;
  const h = 34 + world.log.length * 30;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudBorder;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('LOG PENEMUAN', x + 12, y + 22);
  ctx.font = `12px ${FONT}`;
  world.log.forEach((entry, i) => {
    const ly = y + 44 + i * 30;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(formatTime(entry.t), x + 12, ly);
    ctx.fillStyle = PALETTE.hudText;
    // The text column runs x+52 .. x+w-8 = 204px at 12px monospace
    // (~7.2px/char), so cap at 28 chars or lines spill past the panel.
    const text = entry.text.length > 28 ? entry.text.slice(0, 27) + '…' : entry.text;
    ctx.fillText(text, x + 52, ly);
  });
}

function drawMinimap(ctx, world, camera) {
  const x = 1074;
  const y = 16;
  const w = 190;
  const h = 140;
  panel(ctx, x, y, w, h);
  const sx = (wx) => x + 8 + (wx / WORLD.width) * (w - 16);
  const sy = (wy) => y + 8 + (wy / WORLD.height) * (h - 16);
  ctx.save();
  // Storm front line.
  if (world.stormActive) {
    ctx.strokeStyle = PALETTE.stormEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx(world.stormX), y + 8);
    ctx.lineTo(sx(world.stormX), y + h - 8);
    ctx.stroke();
  }
  // Station + planets.
  ctx.fillStyle = '#9fb2d8';
  ctx.fillRect(sx(world.sector.station.x) - 2, sy(world.sector.station.y) - 2, 4, 4);
  for (const planet of world.sector.planets) {
    ctx.fillStyle = planet.charted ? PALETTE.hudGood : planet.color;
    ctx.beginPath();
    ctx.arc(sx(planet.x), sy(planet.y), planet.charted ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ship.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 7, 0, Math.PI * 2);
  ctx.stroke();
  // View rectangle.
  ctx.strokeStyle = 'rgba(255, 233, 176, 0.6)';
  ctx.strokeRect(sx(camera.x), sy(camera.y), (VIEW.width / WORLD.width) * (w - 16), (VIEW.height / WORLD.height) * (h - 16));
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 11px ${FONT}`;
  ctx.fillText('PETA SEKTOR', x + 10, y + h - 8);
}

/** The discovery banner: a big centre panel that lands with each find. */
function drawBanner(ctx, world, time) {
  const banner = world.effects.banner;
  if (!banner) return;
  const frac = banner.left / banner.total;
  // Lands at full strength the moment it appears, then fades out in the
  // last 0.6 s — a discovery should read at once, including in a staged
  // screenshot taken the moment the banner is set.
  const alpha = frac < 0.22 ? frac / 0.22 : 1;
  const w = 660;
  const h = 92;
  const x = (VIEW.width - w) / 2;
  // Lower-middle of the screen: below the ship and the planet being
  // charted, so the banner never covers a planet's name label or the ship.
  const y = 470;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = PALETTE.bannerPanel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.bannerBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudGood;
  ctx.font = `bold 27px ${FONT}`;
  ctx.fillText(banner.title, VIEW.width / 2, y + 40);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `15px ${FONT}`;
  ctx.fillText(banner.sub, VIEW.width / 2, y + 70);
  ctx.restore();
}

/** The full-screen flash that lands with a discovery or a shield break. */
function drawFlash(ctx, world) {
  const f = world.effects.flash;
  if (f <= 0) return;
  ctx.save();
  ctx.globalAlpha = f * 0.35;
  ctx.fillStyle = '#ffe9b0';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.restore();
}

function drawScreenOverlay(ctx, world, time) {
  if (world.screen === SCREEN_PLAY) return;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  if (world.screen === 'title') {
    ctx.fillStyle = PALETTE.hudBorder;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('PETA BINTANG', VIEW.width / 2, 250);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('Kartografer Antariksa — SKV Cakra', VIEW.width / 2, 292);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Petakan 6 planet sebelum badai debu menelan sektor ini.', VIEW.width / 2, 330);
    ctx.fillText('Tiap planet memberi peningkatan: tangki, pemindai, penyedot,', VIEW.width / 2, 356);
    ctx.fillText('penggerak hemat, perisai badai, mesin dorong. Planet jauh bayar lebih.', VIEW.width / 2, 382);
    ctx.fillText('Isi bahan bakar di pelabuhan (bayar kredit) atau sedot gratis di Bara.', VIEW.width / 2, 408);
    const blink = 0.6 + 0.4 * Math.sin(time * 3);
    ctx.fillStyle = `rgba(255, 233, 176, ${blink})`;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('TEKAN ENTER UNTUK BERANGKAT', VIEW.width / 2, 470);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('WASD / panah: dorong   •   SPASI: pindai planet   •   Klik: tuju otomatis   •   P: jeda   •   M: suara', VIEW.width / 2, 520);
  } else if (world.screen === 'win') {
    ctx.fillStyle = PALETTE.hudGood;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('SEKTOR TERPETAKAN', VIEW.width / 2, 280);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`6/6 planet — ${Math.round(world.credits)} kredit dalam ${formatTime(world.winTime)}`, VIEW.width / 2, 330);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Peta bintangmu kini terpampang di anjungan Pelabuhan Cakra.', VIEW.width / 2, 368);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText('Tekan R untuk terbang lagi', VIEW.width / 2, 430);
  } else if (world.screen === 'lose-fuel' || world.screen === 'lose-storm') {
    ctx.fillStyle = PALETTE.hudBad;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText(world.screen === 'lose-fuel' ? 'BAHAN BAKAR HABIS' : 'TERTELAN BADAI', VIEW.width / 2, 280);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`${world.charted}/6 planet terpetakan — ${Math.round(world.credits)} kredit`, VIEW.width / 2, 330);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(world.screen === 'lose-fuel' ? 'SKV Cakra hanyut tanpa daya. Beli bahan bakar di pelabuhan atau sedot di Bara.' : 'Badai debu menelan SKV Cakra. Terbang lebih jauh ke kanan, menjauhi badai.', VIEW.width / 2, 368);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText('Tekan R untuk terbang lagi', VIEW.width / 2, 430);
  } else if (world.screen === 'pause') {
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('JEDA', VIEW.width / 2, 320);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Tekan P untuk lanjut', VIEW.width / 2, 360);
  }
  ctx.restore();
}

// ---- small helpers (local to this file) ----

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255, 190, 90, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function label(ctx, text, x, y, color) {
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(4, 6, 18, 0.7)';
  const w = ctx.measureText(text).width + 12;
  ctx.fillRect(x - w / 2, y - 13, w, 17);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function lighten(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amount);
  const g = Math.min(255, ((n >> 8) & 0xff) + amount);
  const b = Math.min(255, (n & 0xff) + amount);
  return `rgb(${r},${g},${b})`;
}

function darken(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, (n >> 16) - amount);
  const g = Math.max(0, ((n >> 8) & 0xff) - amount);
  const b = Math.max(0, (n & 0xff) - amount);
  return `rgb(${r},${g},${b})`;
}
