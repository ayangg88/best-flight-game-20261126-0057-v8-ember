// Ember Archipelago renderer: every pixel is drawn on one 2D canvas — the
// ember dusk sky, the teal sea, the basalt islands with lava, the floatplane,
// the glass HUD and the lit cockpit dashboard. No images, no network.

import { FIELD, PALETTE, FONT, ALT_MAX, MISSIONS } from './config.js';
import { groundHeightAt, lakeAt, nextTarget } from './world.js';
import { hashNoise, mulberry32 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';
export const SCREEN_DONE = 'done';

const SX = 0.8; // screen px per world metre, horizontally
const SY = 1.15; // screen px per metre of altitude
const PLANE_SX = 380; // the plane's fixed screen x in chase view

function altToY(alt) {
  return FIELD.seaY - alt * SY;
}
function worldToX(state, wx) {
  return (wx - (state.x - PLANE_SX / SX)) * SX;
}

/** A soft radial glow. */
function glow(ctx, x, y, radius, colour, alpha = 0.8) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, colour);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function glassPanel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.glass;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.glassEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** The ember dusk sky: gradient, low sun, early stars, drifting ash clouds. */
function drawSky(ctx, state, t) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.seaY);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.45, PALETTE.skyMid);
  g.addColorStop(0.78, PALETTE.skyLow);
  g.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.seaY + 2);

  // Early stars, fading in with altitude.
  const starAlpha = Math.min(0.9, 0.25 + state.alt / 500);
  const rng = mulberry32(99);
  ctx.fillStyle = '#ffe9c9';
  for (let i = 0; i < 70; i += 1) {
    const sx = rng() * FIELD.width;
    const sy = rng() * 260;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.7 + i));
    ctx.globalAlpha = starAlpha * tw * (0.4 + rng() * 0.6);
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Low sun, half-sunk into the haze.
  const sunX = FIELD.width * 0.76;
  const sunY = FIELD.seaY - 96;
  glow(ctx, sunX, sunY, 190, 'rgba(255, 170, 60, 0.55)');
  glow(ctx, sunX, sunY, 90, 'rgba(255, 210, 110, 0.7)');
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Ash clouds: dark, slow, two parallax layers.
  for (let layer = 0; layer < 2; layer += 1) {
    const speed = layer === 0 ? 6 : 14;
    const yBase = 90 + layer * 110;
    ctx.fillStyle = layer === 0 ? 'rgba(43, 27, 55, 0.55)' : 'rgba(74, 38, 52, 0.6)';
    for (let i = 0; i < 7; i += 1) {
      const span = FIELD.width + 500;
      const cx = (((i * 397 + 120 * layer - t * speed) % span) + span) % span - 250;
      const cy = yBase + hashNoise(layer * 31 + i, 5) * 26;
      const w = 190 + hashNoise(i, layer) * 60;
      ctx.beginPath();
      ctx.ellipse(cx, cy, w, 26 + layer * 8, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.4, cy - 12, w * 0.55, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The teal sea with a sun-reflection path and moving swell lines. */
function drawSea(ctx, state, t) {
  const g = ctx.createLinearGradient(0, FIELD.seaY, 0, FIELD.height);
  g.addColorStop(0, PALETTE.seaLight);
  g.addColorStop(0.25, PALETTE.sea);
  g.addColorStop(1, PALETTE.seaDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, FIELD.seaY, FIELD.width, FIELD.height - FIELD.seaY);

  // Sun glitter path.
  const sunX = FIELD.width * 0.76;
  for (let i = 0; i < 26; i += 1) {
    const y = FIELD.seaY + 8 + i * 4.6;
    const w = 26 + i * 9 + Math.sin(t * 2 + i * 1.7) * 14;
    ctx.fillStyle = `rgba(255, 190, 90, ${0.34 - i * 0.011})`;
    ctx.fillRect(sunX - w / 2, y, w, 2.4);
  }
  // Swell lines drifting past.
  ctx.strokeStyle = 'rgba(191, 232, 226, 0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 14; i += 1) {
    const span = FIELD.width + 320;
    const x = (((i * 251 - t * (18 + state.speed * 0.55)) % span) + span) % span - 160;
    const y = FIELD.seaY + 14 + ((i * 67) % 108);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 40, y - 4, x + 84, y);
    ctx.stroke();
  }
}

/** Islands, lava flows, crater glow, ash plumes, villages and docks. */
function drawIslands(ctx, state, t) {
  const camX = state.x - PLANE_SX / SX;
  const viewX0 = camX - 100;
  const viewX1 = camX + FIELD.width / SX + 100;

  for (const island of state.archipelago.islands) {
    if (island.x1 < viewX0 || island.x0 > viewX1) continue;
    // Silhouette.
    ctx.beginPath();
    let first = true;
    for (let sx = 0; sx <= FIELD.width; sx += 6) {
      const wx = camX + sx / SX;
      if (wx < island.x0 - 20 || wx > island.x1 + 20) continue;
      const h = groundHeightAt(state.archipelago.islands, wx);
      const y = altToY(h);
      if (first) {
        ctx.moveTo(sx, FIELD.height);
        ctx.lineTo(sx, y);
        first = false;
      } else ctx.lineTo(sx, y);
    }
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, altToY(island.peak), 0, FIELD.height);
    grad.addColorStop(0, PALETTE.basaltLight);
    grad.addColorStop(1, PALETTE.basalt);
    ctx.fillStyle = grad;
    ctx.fill();

    // Black-sand beach rim where the island meets the sea.
    ctx.strokeStyle = 'rgba(255, 210, 150, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let sx = 0; sx <= FIELD.width; sx += 6) {
      const wx = camX + sx / SX;
      if (wx < island.x0 || wx > island.x1) continue;
      const h = groundHeightAt(state.archipelago.islands, wx);
      if (h > 6) continue;
      const y = altToY(Math.max(0, h));
      if (sx === 0) ctx.moveTo(sx, y);
      else ctx.lineTo(sx, y);
    }
    ctx.stroke();

    // Crater glow + lava flow.
    if (island.crater) {
      const cx = worldToX(state, island.cx);
      const cy = altToY(island.peak * 0.72);
      glow(ctx, cx, cy, 90 + Math.sin(t * 2.1) * 10, 'rgba(255, 90, 0, 0.5)');
      glow(ctx, cx, cy, 34, 'rgba(255, 210, 62, 0.85)');
      if (island.lava) {
        // A glowing flow down one flank.
        ctx.strokeStyle = PALETTE.lava;
        ctx.lineWidth = 5;
        ctx.shadowColor = '#ff6a00';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        const dir = island.flowSide;
        ctx.moveTo(cx, cy + 6);
        for (let s = 0; s <= 1; s += 0.12) {
          const wx = island.cx + dir * s * island.width * 0.46;
          const h = groundHeightAt(state.archipelago.islands, wx);
          ctx.lineTo(worldToX(state, wx), altToY(Math.max(0, h)) - 2);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = PALETTE.lavaHot;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 6);
        for (let s = 0; s <= 1; s += 0.12) {
          const wx = island.cx + dir * s * island.width * 0.46;
          const h = groundHeightAt(state.archipelago.islands, wx);
          ctx.lineTo(worldToX(state, wx), altToY(Math.max(0, h)) - 2);
        }
        ctx.stroke();
      }
      // Ash plume rising from the crater.
      for (let i = 0; i < 12; i += 1) {
        const age = ((t * 0.24 + i / 12) % 1);
        const px = cx + Math.sin(i * 7.3) * 14 + age * 46 * (island.flowSide || 1);
        const py = cy - age * 190;
        const pr = 8 + age * 30;
        ctx.fillStyle = `rgba(120, 105, 115, ${0.5 * (1 - age)})`;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      // Rising embers.
      for (let i = 0; i < 16; i += 1) {
        const age = ((t * 0.5 + i / 16) % 1);
        const ex = cx + hashNoise(i, 11) * 60 * (1 - age * 0.4) + age * 30;
        const ey = cy - age * 150;
        ctx.fillStyle = `rgba(255, ${140 + Math.floor(age * 60)}, 40, ${0.9 * (1 - age)})`;
        ctx.fillRect(ex, ey, 2.6, 2.6);
      }
    }
    // Steam vents.
    if (island.vent) {
      const vx = worldToX(state, island.x0 + island.width * 0.72);
      const vy = altToY(groundHeightAt(state.archipelago.islands, island.x0 + island.width * 0.72));
      for (let i = 0; i < 6; i += 1) {
        const age = ((t * 0.4 + i / 6) % 1);
        ctx.fillStyle = `rgba(230, 240, 238, ${0.4 * (1 - age)})`;
        ctx.beginPath();
        ctx.arc(vx + age * 18, vy - age * 60, 5 + age * 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Village: warm-lit huts on the beach.
    if (island.village) {
      const vx = worldToX(state, island.villageX);
      const vy = altToY(groundHeightAt(state.archipelago.islands, island.villageX));
      for (let h = 0; h < 3; h += 1) {
        const hx = vx + (h - 1) * 26;
        ctx.fillStyle = '#3a2a22';
        ctx.fillRect(hx - 8, vy - 14, 16, 14);
        ctx.fillStyle = '#241a16';
        ctx.beginPath();
        ctx.moveTo(hx - 10, vy - 14);
        ctx.lineTo(hx, vy - 24);
        ctx.lineTo(hx + 10, vy - 14);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 200, 90, 0.95)';
        ctx.fillRect(hx - 3, vy - 10, 6, 6);
      }
    }
  }

  // Floating refuel docks.
  for (const dock of state.archipelago.docks) {
    const dx = worldToX(state, dock.x);
    if (dx < -80 || dx > FIELD.width + 80) continue;
    ctx.fillStyle = '#2c2118';
    roundRect(ctx, dx - 52, FIELD.seaY - 4, 104, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#4a3423';
    ctx.fillRect(dx - 52, FIELD.seaY - 4, 104, 4);
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('⛽ FUEL DOCK', dx, FIELD.seaY - 12);
    const blink = Math.sin(t * 3) > 0;
    ctx.fillStyle = blink ? '#7fe7d2' : '#ff5e3a';
    ctx.beginPath();
    ctx.arc(dx - 44, FIELD.seaY - 10, 4, 0, Math.PI * 2);
    ctx.arc(dx + 44, FIELD.seaY - 10, 4, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, dx, FIELD.seaY - 8, 60, 'rgba(127, 231, 210, 0.25)');
  }
}

/** Mission markers: rings, survey craters, drop zones, crates, next-target arrow. */
function drawMarkers(ctx, state, t) {
  const { mission } = state;
  if (mission.id === 'hop') {
    for (const ring of state.archipelago.rings) {
      const rx = worldToX(state, ring.x);
      const ry = altToY(ring.alt);
      if (rx < -120 || rx > FIELD.width + 120) continue;
      if (ring.passed) {
        ctx.strokeStyle = 'rgba(127, 231, 210, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 30, 40, 0, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      const pulse = 1 + Math.sin(t * 4) * 0.05;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.scale(pulse, pulse);
      ctx.strokeStyle = '#ffb347';
      ctx.lineWidth = 6;
      ctx.shadowColor = '#ff9a3c';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff3e0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.font = 'bold 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(String(ring.index + 1), 0, 5);
      ctx.restore();
    }
  }
  if (mission.id === 'survey') {
    for (const crater of state.archipelago.craters) {
      const cx = worldToX(state, crater.x);
      const cy = altToY(crater.alt);
      if (cx < -120 || cx > FIELD.width + 120) continue;
      ctx.strokeStyle = crater.done ? 'rgba(127,231,210,0.7)' : 'rgba(255,94,58,0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, 52, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = crater.done ? '#7fe7d2' : '#ff5e3a';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(crater.done ? '✓ PHOTO' : '◉ SURVEY — fly level here', cx, cy - 62);
      if (crater.progress > 0 && !crater.done) {
        ctx.strokeStyle = '#fff3e0';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(cx, cy, 62, -Math.PI / 2, -Math.PI / 2 + (crater.progress / 2) * Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  if (mission.id === 'rescue') {
    for (const village of state.archipelago.villages) {
      const vx = worldToX(state, village.x);
      const vy = altToY(village.alt);
      if (vx < -140 || vx > FIELD.width + 140) continue;
      ctx.strokeStyle = village.done ? 'rgba(127,231,210,0.8)' : 'rgba(127,231,210,0.95)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.ellipse(vx, vy - 4, 78, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#7fe7d2';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(village.done ? '✓ SUPPLIED' : '▼ DROP ZONE — press SPACE', vx, vy - 76 + Math.sin(t * 3) * 5);
    }
    for (const crate of state.crates) {
      if (crate.done) continue;
      const cx = worldToX(state, crate.x);
      const cy = altToY(crate.alt);
      ctx.fillStyle = '#c98a3d';
      ctx.fillRect(cx - 9, cy - 9, 18, 18);
      ctx.strokeStyle = '#7a4d16';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 9, cy - 9, 18, 18);
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy - 9);
      ctx.lineTo(cx + 9, cy + 9);
      ctx.moveTo(cx + 9, cy - 9);
      ctx.lineTo(cx - 9, cy + 9);
      ctx.stroke();
    }
  }
  // Next-target arrow at the screen edge when the target is off-screen.
  const target = nextTarget(state);
  const tx = worldToX(state, target.x);
  if (tx > FIELD.width - 40 || tx < 40) {
    const ax = tx > FIELD.width - 40 ? FIELD.width - 46 : 46;
    const ay = Math.max(60, Math.min(FIELD.seaY - 60, altToY(target.alt)));
    ctx.fillStyle = 'rgba(255, 179, 71, 0.9)';
    ctx.beginPath();
    ctx.moveTo(ax + (tx > FIELD.width - 40 ? 16 : -16), ay);
    ctx.lineTo(ax, ay - 12);
    ctx.lineTo(ax, ay + 12);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.max(0, Math.round(Math.abs(target.x - state.x) / 1000 * 10) / 10)} km`, ax, ay + 28);
  }
}

/** The floatplane, drawn in detail: high wing, floats, prop blur, lit windows. */
function drawPlane(ctx, state, t, px, py, scale = 1) {
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-state.pitch * 0.9);
  ctx.scale(scale, scale);
  const blink = Math.sin(t * 5) > 0.4;

  // Floats.
  ctx.fillStyle = '#20262e';
  roundRect(ctx, -34, 16, 74, 9, 4);
  ctx.fill();
  ctx.fillStyle = '#3a4550';
  roundRect(ctx, -34, 16, 74, 4, 2);
  ctx.fill();
  // Struts.
  ctx.strokeStyle = '#c8b49a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-18, 14);
  ctx.lineTo(-14, -2);
  ctx.moveTo(16, 14);
  ctx.lineTo(12, -2);
  ctx.stroke();
  // Fuselage.
  const fus = ctx.createLinearGradient(0, -16, 0, 12);
  fus.addColorStop(0, PALETTE.planeCream);
  fus.addColorStop(0.45, PALETTE.planeOrange);
  fus.addColorStop(1, '#c94d00');
  ctx.fillStyle = fus;
  ctx.beginPath();
  ctx.moveTo(-46, 2);
  ctx.quadraticCurveTo(-48, -8, -30, -11);
  ctx.lineTo(18, -13);
  ctx.quadraticCurveTo(40, -12, 48, -4);
  ctx.quadraticCurveTo(50, 2, 40, 6);
  ctx.lineTo(-30, 8);
  ctx.quadraticCurveTo(-44, 7, -46, 2);
  ctx.closePath();
  ctx.fill();
  // Teal cheatline.
  ctx.fillStyle = PALETTE.planeTeal;
  ctx.fillRect(-30, -2, 62, 4);
  // Registration.
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 8px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('PK-EMBER', -8, -5);
  // Cockpit windows, warm lit.
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.moveTo(14, -11);
  ctx.lineTo(26, -11);
  ctx.lineTo(30, -4);
  ctx.lineTo(14, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 30, 44, 0.85)';
  ctx.beginPath();
  ctx.moveTo(27, -11);
  ctx.lineTo(34, -10);
  ctx.lineTo(36, -4);
  ctx.lineTo(31, -4);
  ctx.closePath();
  ctx.fill();
  // High wing.
  ctx.fillStyle = '#e85d04';
  ctx.beginPath();
  ctx.moveTo(-16, -12);
  ctx.lineTo(6, -12);
  ctx.lineTo(2, -26);
  ctx.lineTo(-12, -26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.planeCream;
  ctx.fillRect(-13, -27, 13, 3);
  // Tail.
  ctx.fillStyle = '#c94d00';
  ctx.beginPath();
  ctx.moveTo(-44, -8);
  ctx.lineTo(-56, -26);
  ctx.lineTo(-48, -26);
  ctx.lineTo(-36, -10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.planeTeal;
  ctx.fillRect(-52, -4, 14, 3);
  // Propeller blur + spinner.
  ctx.fillStyle = 'rgba(230, 235, 240, 0.28)';
  ctx.beginPath();
  ctx.ellipse(50, -4, 5, 26 + Math.sin(t * 40) * 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe8c9';
  ctx.beginPath();
  ctx.arc(50, -4, 4, 0, Math.PI * 2);
  ctx.fill();
  // Nav lights.
  if (blink) {
    glow(ctx, -52, -24, 10, 'rgba(255, 60, 60, 0.9)');
    glow(ctx, 4, -27, 8, 'rgba(80, 255, 140, 0.9)');
  }
  // Water spray when planing.
  if (state.spray > 0.1) {
    ctx.fillStyle = `rgba(191, 232, 226, ${0.5 * state.spray})`;
    for (let i = 0; i < 10; i += 1) {
      const sx = -40 - hashNoise(i, 3) * 30 * state.spray;
      const sy = 24 + hashNoise(i, 8) * 14 * state.spray;
      ctx.beginPath();
      ctx.arc(sx, sy, 2 + hashNoise(i, 13) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** One lit cockpit dial. */
function drawDial(ctx, cx, cy, r, label, value, min, max, unit, dangerAt) {
  ctx.save();
  ctx.translate(cx, cy);
  // Bezel.
  ctx.fillStyle = '#10151c';
  ctx.beginPath();
  ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d4a58';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Face.
  const face = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r);
  face.addColorStop(0, '#2a3430');
  face.addColorStop(1, '#12181d');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  // Ticks.
  for (let i = 0; i <= 10; i += 1) {
    const a = (-225 + i * 27) * (Math.PI / 180);
    const v = min + ((max - min) * i) / 10;
    const isDanger = dangerAt !== undefined && v >= dangerAt;
    ctx.strokeStyle = isDanger ? '#ff5e3a' : '#cfe8e2';
    ctx.lineWidth = i % 5 === 0 ? 2.5 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r - 3), Math.sin(a) * (r - 3));
    ctx.lineTo(Math.cos(a) * (r - 9), Math.sin(a) * (r - 9));
    ctx.stroke();
  }
  // Needle.
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const na = (-225 + frac * 270) * (Math.PI / 180);
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-Math.cos(na) * 6, -Math.sin(na) * 6);
  ctx.lineTo(Math.cos(na) * (r - 10), Math.sin(na) * (r - 10));
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Label + digital readout.
  ctx.fillStyle = '#8fb8ad';
  ctx.font = 'bold 10px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, r * 0.42);
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 13px ' + FONT;
  ctx.fillText(`${Math.round(value)}${unit}`, 0, r * 0.72);
  ctx.restore();
}

/** The cockpit dashboard: six lit dials, throttle, warnings, windshield frame. */
function drawCockpit(ctx, state, t) {
  // Windshield frame: the world shows through a trapezoid windshield; the
  // frame is drawn around it (top strip, side wedges, centre pillar).
  ctx.fillStyle = 'rgba(12, 16, 22, 0.96)';
  ctx.fillRect(0, 0, FIELD.width, 36);
  ctx.beginPath();
  ctx.moveTo(0, 36);
  ctx.lineTo(246, 36);
  ctx.lineTo(146, 308);
  ctx.lineTo(0, 330);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(FIELD.width, 36);
  ctx.lineTo(1034, 36);
  ctx.lineTo(1134, 308);
  ctx.lineTo(FIELD.width, 330);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(628, 36, 24, 272);
  ctx.strokeStyle = 'rgba(255, 179, 71, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(246, 36);
  ctx.lineTo(146, 308);
  ctx.moveTo(1034, 36);
  ctx.lineTo(1134, 308);
  ctx.moveTo(146, 308);
  ctx.lineTo(1134, 308);
  ctx.stroke();
  // Dashboard panel.
  const panel = ctx.createLinearGradient(0, 330, 0, 720);
  panel.addColorStop(0, '#232c36');
  panel.addColorStop(1, '#12181f');
  ctx.fillStyle = panel;
  ctx.fillRect(0, 330, FIELD.width, 390);
  ctx.fillStyle = 'rgba(255, 179, 71, 0.25)';
  ctx.fillRect(0, 330, FIELD.width, 3);
  // Nose + spinner hint at the bottom centre.
  ctx.fillStyle = '#1a1216';
  ctx.beginPath();
  ctx.moveTo(560, 720);
  ctx.lineTo(640, 622);
  ctx.lineTo(720, 720);
  ctx.closePath();
  ctx.fill();

  const dials = [
    { label: 'ALT', value: state.alt, min: 0, max: 420, unit: 'm', x: 170, y: 470 },
    { label: 'SPD', value: state.speed * 3.6, min: 0, max: 280, unit: 'km/h', x: 330, y: 470 },
    { label: 'HDG', value: state.heading, min: 0, max: 360, unit: '°', x: 490, y: 470 },
    { label: 'FUEL', value: state.fuel, min: 0, max: 100, unit: '%', x: 790, y: 470, dangerAt: 20 },
    { label: 'RPM', value: state.throttle * 100, min: 0, max: 100, unit: '%', x: 950, y: 470 },
    { label: 'VSI', value: state.vy, min: -20, max: 20, unit: 'm/s', x: 1110, y: 470 },
  ];
  for (const d of dials) drawDial(ctx, d.x, d.y, 62, d.label, d.value, d.min, d.max, d.unit, d.dangerAt);

  // Warning lights.
  const warnings = [
    { on: state.fuel < 20, label: 'LOW FUEL', colour: '#ff4d4d' },
    { on: state.hull < 3, label: 'HULL', colour: '#ffb347' },
    { on: state.refuelling, label: 'REFUEL', colour: '#7fe7d2' },
    { on: state.alt < 30 && state.airborne, label: 'LOW ALT', colour: '#ff4d4d' },
  ];
  warnings.forEach((w, i) => {
    const x = 560 + i * 96;
    ctx.fillStyle = w.on ? w.colour : 'rgba(120,120,120,0.25)';
    if (w.on) glow(ctx, x, 610, 16, w.colour, 0.6);
    ctx.beginPath();
    ctx.arc(x, 610, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfe8e2';
    ctx.font = 'bold 10px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(w.label, x, 632);
  });

  // Throttle lever.
  ctx.fillStyle = '#10151c';
  roundRect(ctx, 600, 640, 80, 60, 8);
  ctx.fill();
  ctx.strokeStyle = '#3d4a58';
  ctx.stroke();
  const leverY = 692 - state.throttle * 44;
  ctx.strokeStyle = '#8b93a3';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(640, 692);
  ctx.lineTo(640, leverY);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(640, leverY, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cfe8e2';
  ctx.font = 'bold 10px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('THR', 640, 660 - 8 + 44);
  ctx.fillText('W / S', 700, 668);

  // Centre readout: mission + timer + score.
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 20px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText(`${state.mission.name}  ·  ${formatTime(state.time)}  ·  ${state.score} pts`, 640, 380);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px ' + FONT;
  ctx.fillText(state.mission.goal, 640, 404);
}

/** Compass strip across the top of the glass HUD. */
function drawCompass(ctx, state) {
  const heading = state.heading;
  ctx.save();
  ctx.beginPath();
  ctx.rect(430, 8, 420, 30);
  ctx.clip();
  for (let d = -60; d <= 60; d += 5) {
    const h = ((Math.round(heading) + d) % 360 + 360) % 360;
    const x = 640 + d * 3.2;
    const major = h % 30 === 0;
    ctx.strokeStyle = major ? '#fff3e0' : 'rgba(255,243,224,0.4)';
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, major ? 12 : 18);
    ctx.lineTo(x, 30);
    ctx.stroke();
    if (major) {
      ctx.fillStyle = '#fff3e0';
      ctx.font = 'bold 11px ' + FONT;
      ctx.textAlign = 'center';
      const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
      ctx.fillText(names[h] || String(h).padStart(3, '0'), x, 11);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(640, 38);
  ctx.lineTo(634, 30);
  ctx.lineTo(646, 30);
  ctx.closePath();
  ctx.fill();
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

/** The glass HUD: ALT / SPD / HDG, fuel, throttle, timer, score, wind, hull. */
function drawHud(ctx, state) {
  glassPanel(ctx, 16, 8, 400, 74);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fb8ad';
  ctx.font = 'bold 11px ' + FONT;
  ctx.fillText('ALT', 30, 26);
  ctx.fillText('SPD', 140, 26);
  ctx.fillText('HDG', 250, 26);
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText(`${Math.round(state.alt)}m`, 30, 58);
  ctx.fillText(`${Math.round(state.speed * 3.6)}`, 140, 58);
  ctx.font = 'bold 13px ' + FONT;
  ctx.fillText('km/h', 205, 58);
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText(`${String(Math.round(state.heading)).padStart(3, '0')}°`, 250, 58);
  drawCompass(ctx, state);

  // Right cluster: fuel, throttle, timer, score.
  glassPanel(ctx, 864, 8, 400, 74);
  ctx.fillStyle = '#8fb8ad';
  ctx.font = 'bold 11px ' + FONT;
  ctx.fillText('FUEL', 880, 26);
  ctx.fillText('THR', 880, 52);
  const fuelW = 150;
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, 930, 16, fuelW, 12, 6);
  ctx.fill();
  ctx.fillStyle = state.fuel < 20 ? '#ff4d4d' : state.refuelling ? '#7fe7d2' : '#ffb347';
  roundRect(ctx, 930, 16, fuelW * (state.fuel / 100), 12, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, 930, 42, fuelW, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#7fe7d2';
  roundRect(ctx, 930, 42, fuelW * state.throttle, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 15px ' + FONT;
  ctx.fillText(`${Math.round(state.fuel)}%`, 1090, 28);
  ctx.fillText(`${Math.round(state.throttle * 100)}%`, 1090, 54);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8fb8ad';
  ctx.font = 'bold 11px ' + FONT;
  ctx.fillText('TIME', 1248, 26);
  ctx.fillText('SCORE', 1248, 52);
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 15px ' + FONT;
  ctx.fillText(formatTime(state.time), 1248, 42);
  ctx.fillText(String(state.score), 1248, 68);
  ctx.textAlign = 'left';

  // Hull hearts + wind, lower left.
  ctx.font = 'bold 15px ' + FONT;
  ctx.fillStyle = '#ff6a6a';
  ctx.fillText('♥'.repeat(state.hull) + '♡'.repeat(Math.max(0, 3 - state.hull)), 24, 116);
  ctx.fillStyle = '#fff3e0';
  ctx.font = '13px ' + FONT;
  const windDir = state.gust >= 0 ? '→ tail' : '← head';
  ctx.fillText(`WIND ${windDir} ${Math.abs(state.gust).toFixed(1)} m/s`, 110, 116);

  // Mission objective line.
  glassPanel(ctx, 16, 660, 560, 44);
  ctx.fillStyle = state.mission.colour;
  ctx.font = 'bold 14px ' + FONT;
  ctx.fillText(state.mission.name, 30, 678);
  ctx.fillStyle = '#fff3e0';
  ctx.font = '13px ' + FONT;
  const done =
    state.mission.id === 'hop'
      ? `${state.ringsPassed}/8 rings`
      : state.mission.id === 'survey'
        ? `${state.photosTaken}/3 photos`
        : `${state.dropsDone}/3 drops · ${state.cratesLeft} crates`;
  ctx.fillText(`${done} — ${state.mission.goal}`, 30, 696);

  // Route progress bar, bottom right.
  const progress = Math.max(0, Math.min(1, state.x / 26000));
  ctx.fillStyle = 'rgba(10,22,30,0.55)';
  roundRect(ctx, 900, 668, 360, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  roundRect(ctx, 900, 668, 360 * progress, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 11px ' + FONT;
  ctx.fillText(`ROUTE ${(progress * 100).toFixed(0)}%`, 900, 696);

  // Centre message banner.
  if (state.messageTime > 0 && state.message) {
    ctx.globalAlpha = Math.min(1, state.messageTime);
    glassPanel(ctx, 440, 96, 400, 44);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 17px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(state.message, 640, 125);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
  // Refuel hint.
  if (state.refuelling) {
    ctx.fillStyle = '#7fe7d2';
    ctx.font = 'bold 14px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('REFUELLING…', 640, 160);
    ctx.textAlign = 'left';
  }
  // View + pause hints.
  ctx.fillStyle = 'rgba(255,243,224,0.65)';
  ctx.font = '12px ' + FONT;
  ctx.textAlign = 'right';
  ctx.fillText('C cockpit · P pause · M mute · R restart', 1264, 116);
  ctx.textAlign = 'left';
}

/** Title screen with the three mission cards. */
function drawTitle(ctx, state, best) {
  drawSky(ctx, state, state.time);
  drawSea(ctx, state, state.time);
  drawIslands(ctx, state, state.time);
  // A hero plane, parked on the water by the dock.
  drawPlane(ctx, state, state.time, 300, altToY(0) - 14, 1.35);
  glow(ctx, 300, altToY(0) - 30, 120, 'rgba(255, 150, 60, 0.25)');
  ctx.fillStyle = 'rgba(10, 16, 24, 0.45)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 15px ' + FONT;
  ctx.fillText('A  F L O A T P L A N E  A T  D U S K', 640, 108);
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 72px ' + FONT;
  ctx.fillText('EMBER ARCHIPELAGO', 640, 178);
  ctx.fillStyle = '#ffb347';
  ctx.font = '20px ' + FONT;
  ctx.fillText('Island-hop a volcanic chain. Thread the rings. Mind the fuel.', 640, 214);

  const cards = missionCards();
  cards.forEach((card, i) => {
    glassPanel(ctx, card.x, card.y, card.w, card.h);
    ctx.fillStyle = state.mission.colour;
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText(`${i + 1} · ${card.mission.short}`, 640, card.y + 40);
    ctx.fillStyle = '#fff3e0';
    ctx.font = '14px ' + FONT;
    const words = wrapText(card.mission.goal, 34);
    words.forEach((line, li) => ctx.fillText(line, 640, card.y + 66 + li * 20));
    const bestTime = best[card.mission.id];
    ctx.fillStyle = '#7fe7d2';
    ctx.font = 'bold 13px ' + FONT;
    ctx.fillText(bestTime ? `BEST ${formatTime(bestTime)}` : 'NO TIME YET — BE THE FIRST', 640, card.y + 122);
  });
  ctx.fillStyle = '#fff3e0';
  ctx.font = '15px ' + FONT;
  ctx.fillText('Click a mission or press 1 / 2 / 3 — then Enter to fly', 640, 596);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '13px ' + FONT;
  ctx.fillText('W/S throttle · ↑/↓ pitch · mouse steers · SPACE drop crate · C cockpit · P pause', 640, 624);
  ctx.fillText('Land on water or a crater lake to stop. Refuel at the glowing docks. Ash gusts will push you around.', 640, 646);
  ctx.textAlign = 'left';
}

/** The three clickable mission cards on the title screen. */
export function missionCards() {
  return MISSIONS.map((mission, i) => ({
    mission,
    x: 190 + i * 310,
    y: 250,
    w: 290,
    h: 140,
  }));
}

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars) {
      lines.push(line.trim());
      line = word;
    } else line += ' ' + word;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10, 16, 24, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 54px ' + FONT;
  ctx.fillText('PAUSED', 640, 320);
  ctx.font = '18px ' + FONT;
  ctx.fillText('P or Esc to resume · R to restart · C to switch view', 640, 360);
  ctx.textAlign = 'left';
}

function drawEnd(ctx, state, best, won) {
  ctx.fillStyle = 'rgba(10, 16, 24, 0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7fe7d2' : '#ff6a6a';
  ctx.font = 'bold 54px ' + FONT;
  ctx.fillText(won ? 'MISSION COMPLETE' : 'FLIGHT OVER', 640, 280);
  ctx.fillStyle = '#fff3e0';
  ctx.font = 'bold 26px ' + FONT;
  ctx.fillText(`${state.mission.name} — ${formatTime(state.time)} — ${state.score} pts`, 640, 336);
  const bestTime = best[state.mission.id];
  ctx.fillStyle = '#ffd23e';
  ctx.font = '19px ' + FONT;
  if (won && bestTime && state.time <= bestTime + 0.05) ctx.fillText('★ NEW BEST TIME ★', 640, 372);
  else if (bestTime) ctx.fillText(`Best time: ${formatTime(bestTime)}`, 640, 372);
  ctx.fillStyle = '#fff3e0';
  ctx.font = '17px ' + FONT;
  ctx.fillText('R to fly again · 1 / 2 / 3 to switch mission', 640, 420);
  ctx.textAlign = 'left';
}

/**
 * Draw the whole frame. `screen` is one of the SCREEN_* constants, `view` is
 * 'chase' or 'cockpit', `t` is the visual clock (state.time while playing).
 */
export function draw(ctx, state, screen, view, best) {
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  const t = state.time;
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, state, best);
    return;
  }
  drawSky(ctx, state, t);
  drawSea(ctx, state, t);
  drawIslands(ctx, state, t);
  drawMarkers(ctx, state, t);
  if (view === 'cockpit') {
    // In the cockpit the world is the view through the windshield; the plane
    // itself is not drawn, only its nose at the bottom of the frame.
    drawCockpit(ctx, state, t);
  } else {
    drawPlane(ctx, state, t, PLANE_SX, altToY(state.alt) - 10);
    drawHud(ctx, state);
  }
  if (screen === SCREEN_PAUSE) drawPause(ctx);
  if (screen === SCREEN_OVER) drawEnd(ctx, state, best, false);
  if (screen === SCREEN_DONE) drawEnd(ctx, state, best, true);
}
