// PETA BINTANG — render.js
// One job: draw everything — the sector, the ship, the HUD, the log, the
// minimap and the screens — on one canvas. No game logic here.

import { PALETTE, STORM, VIEW, WORLD } from './config.js';
import { SCREEN_PLAY, formatTime, planetStormed, surveyFraction } from './world.js';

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
  drawSlipLane(ctx, world, camera);
  drawStation(ctx, world, camera, time);
  drawPlanets(ctx, world, camera, time);
  drawAnomalies(ctx, world, camera, time);
  drawStorm(ctx, world, camera, time);
  drawShip(ctx, world, camera, time);
  drawHud(ctx, world, time);
  drawLogPanel(ctx, world);
  drawMinimap(ctx, world, camera);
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
    // Surface marks.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (const mark of planet.marks) {
      const mx = sx + Math.cos(mark.angle) * mark.dist * r;
      const my = sy + Math.sin(mark.angle) * mark.dist * r;
      ctx.beginPath();
      ctx.arc(mx, my, mark.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ring (Senja, Embun).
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
    // Name label + scan hint only when the planet is on screen and the
    // label would not land on the bottom controls line: a planet just
    // past the bottom edge would otherwise leave its label floating over
    // the controls (e.g. Rimba's label in the scan shot, at y=698 over
    // the controls at y=704). The disc may still peek in at the edge.
    const onScreen = sx > -r && sx < VIEW.width + r && sy > -r && sy < VIEW.height + r;
    if (!onScreen) continue;
    const labelY = sy - r - 14;
    if (labelY > 24 && labelY < VIEW.height - 40) {
      const status = planet.charted ? ' ✓ terpetakan' : stormed ? ' — tertelan badai' : '';
      label(ctx, `${planet.name}${status}`, sx, labelY, planet.charted ? PALETTE.hudGood : '#e8ecf4');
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
  // x=312) and the top-centre clock (starts ~x=600): anywhere else it
  // collides with the HUD. The wall itself plus the top-centre
  // "BADAI …u DI BELAKANG" line carry the storm when the label is off.
  if (front > 330 && front < 460) {
    ctx.fillStyle = PALETTE.stormEdge;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('▲ BADAI DEBU', Math.max(12, front + 14), 30);
  }
  ctx.restore();
}

function drawShip(ctx, world, camera, time) {
  const ship = world.ship;
  const sx = ship.x - camera.x;
  const sy = ship.y - camera.y;
  ctx.save();
  // Engine trail.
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
  // Top-left: fuel, credits, survey.
  panel(ctx, 16, 16, 296, 92);
  ctx.textAlign = 'left';
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('SKV CAKRA', 28, 36);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText(`BAHAN BAKAR`, 28, 58);
  const fuelW = 150;
  const fuelFrac = ship.fuel / 100;
  ctx.fillStyle = '#1c2547';
  ctx.fillRect(140, 46, fuelW, 14);
  ctx.fillStyle = fuelFrac > 0.25 ? PALETTE.hudGood : PALETTE.hudBad;
  ctx.fillRect(140, 46, fuelW * fuelFrac, 14);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`${Math.round(ship.fuel)}%`, 296, 58);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('KREDIT', 28, 82);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(`${world.credits}`, 100, 82);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('SURVEI', 180, 82);
  ctx.fillStyle = PALETTE.hudText;
  ctx.fillText(`${world.charted}/${world.totalPlanets}`, 246, 82);
  // Survey progress bar under the panel.
  ctx.fillStyle = '#1c2547';
  ctx.fillRect(28, 94, 260, 6);
  ctx.fillStyle = PALETTE.scanRing;
  ctx.fillRect(28, 94, 260 * surveyFraction(world), 6);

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
    ctx.fillText('Pindai planet untuk menemukan kota terapung, laut bawah es,', VIEW.width / 2, 356);
    ctx.fillText('hutan kristal — dan isi bahan bakar di Bara atau Pelabuhan Cakra.', VIEW.width / 2, 382);
    const blink = 0.6 + 0.4 * Math.sin(time * 3);
    ctx.fillStyle = `rgba(255, 233, 176, ${blink})`;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('TEKAN ENTER UNTUK BERANGKAT', VIEW.width / 2, 450);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('WASD / panah: dorong   •   SPASI: pindai planet   •   Klik: tuju otomatis   •   P: jeda   •   M: suara', VIEW.width / 2, 500);
  } else if (world.screen === 'win') {
    ctx.fillStyle = PALETTE.hudGood;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('SEKTOR TERPETAKAN', VIEW.width / 2, 280);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`6/6 planet — ${world.credits} kredit dalam ${formatTime(world.winTime)}`, VIEW.width / 2, 330);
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
    ctx.fillText(`${world.charted}/6 planet terpetakan — ${world.credits} kredit`, VIEW.width / 2, 330);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(world.screen === 'lose-fuel' ? 'SKV Cakra hanyut tanpa daya. Isi bahan bakar di Bara atau di pelabuhan.' : 'Badai debu menelan SKV Cakra. Terbang lebih jauh ke kanan, menjauhi badai.', VIEW.width / 2, 368);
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
