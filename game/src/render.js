// Drawing only: the world's state and the current screen in, pixels out. A 1280x720 logical
// window of the star map is scaled to fit the browser window; the camera follows the ship
// and stays inside the map. Canvas text for the HUD, the expedition log and the panels, and
// flat shapes with gradients for the planets, the stations and the ship. Text that holds a
// number is rebuilt only when the number changes, so a frame allocates nothing.

import { FONT, FUEL, PALETTE, SCAN, VIEW, WORLD } from './config.js';
import { STATUS_COMPLETE, STATUS_OUT_OF_FUEL, STATUS_TIME_UP } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const LOG_WIDTH = 348;
const LOG_X = VIEW.width - LOG_WIDTH - 16;
const LOG_Y = 64;
const LOG_LINE = 19;
const MAP_WIDTH = 216;
const MAP_HEIGHT = 144;
const MAP_X = 16;
const MAP_Y = VIEW.height - MAP_HEIGHT - 16;

/** A tiny deterministic hash, so a site's craters and bands never move between frames. */
function hash(seed) {
  let value = seed | 0;
  value = Math.imul(value ^ (value >>> 15), 1 | value);
  value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  let cameraPlaced = false;
  const creditsLabel = cachedLabel('CREDITS ');
  const sitesLabel = cachedLabel('SITES ');
  const timeLabel = cachedLabel('TIME ');
  const scoreLabel = cachedLabel('SCORE ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** Turn a point on the canvas (CSS pixels) into a point on the star map. */
  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const deviceX = (clientX - rect.left) * (canvas.width / rect.width);
    const deviceY = (clientY - rect.top) * (canvas.height / rect.height);
    return {
      x: (deviceX - view.x) / view.scale + camera.x,
      y: (deviceY - view.y) / view.scale + camera.y,
    };
  }

  function updateCamera(state, screen) {
    const focus = screen === SCREEN_TITLE ? { x: state.stations[0].x, y: state.stations[0].y } : state.ship;
    const targetX = Math.min(WORLD.width - VIEW.width, Math.max(0, focus.x - VIEW.width / 2));
    const targetY = Math.min(WORLD.height - VIEW.height, Math.max(0, focus.y - VIEW.height / 2));
    // The first frame jumps straight to its target (a staged scene, or a fresh load,
    // starts far from the ship); afterwards the view eases, and still jumps when a
    // target is far away, so the ship is never left at the frame's edge.
    if (!cameraPlaced || Math.abs(targetX - camera.x) > 600 || Math.abs(targetY - camera.y) > 600) {
      camera.x = targetX;
      camera.y = targetY;
      cameraPlaced = true;
      return;
    }
    camera.x += (targetX - camera.x) * 0.12;
    camera.y += (targetY - camera.y) * 0.12;
  }

  function drawBackdrop(state) {
    context.fillStyle = PALETTE.space;
    context.fillRect(camera.x - 40, camera.y - 40, VIEW.width + 80, VIEW.height + 80);
    for (const nebula of state.nebulae) {
      const gradient = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius);
      const color = nebula.hue === 0 ? PALETTE.nebulaA : PALETTE.nebulaB;
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'rgba(10, 14, 30, 0)');
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(nebula.x, nebula.y, nebula.radius, 0, Math.PI * 2);
      context.fill();
    }
    for (const star of state.stars) {
      // Far stars drift slower than the camera: a little parallax depth.
      const x = camera.x * (1 - star.layer) + star.x * star.layer;
      const y = camera.y * (1 - star.layer) + star.y * star.layer;
      if (x < camera.x - 4 || x > camera.x + VIEW.width + 4 || y < camera.y - 4 || y > camera.y + VIEW.height + 4) continue;
      context.fillStyle = PALETTE.star;
      context.globalAlpha = 0.35 + star.layer * 0.6;
      context.fillRect(x, y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawSite(state, site, index) {
    const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 2 + index);
    // The scan ring: where a survey can run, and how far along it is.
    if (!site.scanned) {
      context.strokeStyle = PALETTE.scanRing;
      context.globalAlpha = 0.35;
      context.setLineDash([8, 10]);
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(site.x, site.y, site.radius + SCAN.range, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
      if (site.progress > 0) {
        context.strokeStyle = PALETTE.scanRing;
        context.lineWidth = 5;
        context.beginPath();
        context.arc(site.x, site.y, site.radius + 14, -Math.PI / 2, -Math.PI / 2 + site.progress * Math.PI * 2);
        context.stroke();
      }
    }
    const gradient = context.createRadialGradient(site.x - site.radius * 0.35, site.y - site.radius * 0.35, site.radius * 0.1, site.x, site.y, site.radius);
    gradient.addColorStop(0, site.color);
    gradient.addColorStop(0.55, site.color);
    gradient.addColorStop(1, '#0a0e1e');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
    context.fill();
    // A soft light from the upper left, so the planet reads as a sphere, not a disc.
    const shine = context.createRadialGradient(site.x - site.radius * 0.4, site.y - site.radius * 0.45, 0, site.x - site.radius * 0.4, site.y - site.radius * 0.45, site.radius * 0.75);
    shine.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = shine;
    context.beginPath();
    context.arc(site.x, site.y, site.radius, 0, Math.PI * 2);
    context.fill();
    // Surface marks, fixed per site so they never jump around.
    context.fillStyle = 'rgba(5, 7, 15, 0.28)';
    for (let spot = 0; spot < 4; spot += 1) {
      const angle = hash(index * 31 + spot * 7) * Math.PI * 2;
      const distance = hash(index * 17 + spot * 3) * site.radius * 0.55;
      context.beginPath();
      context.arc(site.x + Math.cos(angle) * distance, site.y + Math.sin(angle) * distance, site.radius * (0.12 + hash(spot + index) * 0.12), 0, Math.PI * 2);
      context.fill();
    }
    if (site.kind === 'Ringed giant' || site.kind === 'Gas giant') {
      context.strokeStyle = 'rgba(232, 238, 252, 0.55)';
      context.lineWidth = site.kind === 'Ringed giant' ? 7 : 3;
      context.beginPath();
      context.ellipse(site.x, site.y, site.radius * 1.55, site.radius * 0.42, -0.35, 0, Math.PI * 2);
      context.stroke();
    }
    if (site.kind === 'Anomaly') {
      context.strokeStyle = site.color;
      context.globalAlpha = 0.35 + pulse * 0.45;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(site.x, site.y, site.radius + 10 + pulse * 6, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    if (site.scanned) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(site.x, site.y, site.radius + 6, 0, Math.PI * 2);
      context.stroke();
    }
    text(site.name, site.x, site.y - site.radius - 12, 17, site.scanned ? PALETTE.gold : PALETTE.text, 'center');
    text(site.kind, site.x, site.y + site.radius + 22, 13, PALETTE.muted, 'center');
  }

  function drawStation(station) {
    context.strokeStyle = PALETTE.fuel;
    context.lineWidth = 3;
    context.strokeRect(station.x - 34, station.y - 14, 68, 28);
    context.fillStyle = PALETTE.panel;
    context.fillRect(station.x - 34, station.y - 14, 68, 28);
    context.fillStyle = PALETTE.fuel;
    context.beginPath();
    context.arc(station.x, station.y, 7, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(station.x - 46, station.y);
    context.lineTo(station.x - 34, station.y);
    context.moveTo(station.x + 34, station.y);
    context.lineTo(station.x + 46, station.y);
    context.stroke();
    text(station.name, station.x, station.y - 52, 15, PALETTE.fuel, 'center');
    text('REFUEL', station.x, station.y + 34, 12, PALETTE.muted, 'center');
  }

  function drawShip(state, waypoint) {
    const ship = state.ship;
    if (waypoint) {
      context.strokeStyle = PALETTE.waypoint;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(waypoint.x, waypoint.y, 12, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(waypoint.x - 18, waypoint.y);
      context.lineTo(waypoint.x + 18, waypoint.y);
      context.moveTo(waypoint.x, waypoint.y - 18);
      context.lineTo(waypoint.x, waypoint.y + 18);
      context.stroke();
    }
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 0.7 + 0.3 * Math.sin(state.elapsed * 40);
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.moveTo(-12, 6);
      context.lineTo(-12 - 22 * flicker, 0);
      context.lineTo(-12, -6);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-12, 11);
    context.lineTo(-6, 0);
    context.lineTo(-12, -11);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.arc(6, 0, 3.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawHud(state) {
    context.fillStyle = 'rgba(5, 7, 15, 0.72)';
    context.fillRect(0, 0, VIEW.width, 48);
    context.textBaseline = 'top';
    text(creditsLabel(state.credits), 18, 12, 26, PALETTE.gold, 'left');
    text('cr', 18 + context.measureText(creditsLabel(state.credits)).width + 6, 20, 16, PALETTE.muted, 'left');
    // Fuel bar.
    const barX = 260;
    const barWidth = 220;
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(barX, 16, barWidth, 18);
    context.fillStyle = state.ship.fuel < FUEL.lowWarn ? PALETTE.danger : PALETTE.fuel;
    context.fillRect(barX, 16, barWidth * (state.ship.fuel / FUEL.max), 18);
    text('FUEL', barX + barWidth + 10, 15, 16, PALETTE.text, 'left');
    text(timeLabel(formatTime(state.timeLeft)), VIEW.width / 2, 12, 26, state.timeLeft < 60 ? PALETTE.danger : PALETTE.text, 'center');
    text(sitesLabel(`${state.found}/12`), VIEW.width - 18, 12, 26, PALETTE.text, 'right');
    if (state.scanning) {
      const site = state.scanning;
      text(`SCANNING ${site.name} — ${Math.floor(site.progress * 100)}%`, VIEW.width / 2, 56, 18, PALETTE.scanRing, 'center');
    }
  }

  function wrapLogLine(line, maxWidth) {
    const words = line.split(' ');
    const lines = [];
    let current = '';
    for (const word of words) {
      const next = current === '' ? word : `${current} ${word}`;
      if (context.measureText(next).width > maxWidth && current !== '') {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current !== '') lines.push(current);
    return lines;
  }

  function drawLog(state) {
    // Wrap every entry first: the panel is sized to the lines it actually holds.
    context.font = `13px ${FONT}`;
    const wrapped = [];
    for (const entry of state.log) wrapped.push(...wrapLogLine(entry, LOG_WIDTH - 24));
    const height = 32 + wrapped.length * LOG_LINE + 10;
    context.fillStyle = 'rgba(5, 7, 15, 0.72)';
    context.fillRect(LOG_X, LOG_Y, LOG_WIDTH, height);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(LOG_X, LOG_Y, LOG_WIDTH, 2);
    context.textBaseline = 'top';
    text('EXPEDITION LOG', LOG_X + 12, LOG_Y + 8, 14, PALETTE.gold, 'left');
    let y = LOG_Y + 32;
    for (const line of wrapped) {
      text(line, LOG_X + 12, y, 13, PALETTE.text, 'left');
      y += LOG_LINE;
    }
  }

  function drawMinimap(state) {
    const scaleX = MAP_WIDTH / WORLD.width;
    const scaleY = MAP_HEIGHT / WORLD.height;
    context.fillStyle = 'rgba(5, 7, 15, 0.78)';
    context.fillRect(MAP_X, MAP_Y, MAP_WIDTH, MAP_HEIGHT);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(MAP_X, MAP_Y, MAP_WIDTH, MAP_HEIGHT);
    for (const site of state.sites) {
      context.fillStyle = site.scanned ? PALETTE.gold : site.color;
      context.beginPath();
      context.arc(MAP_X + site.x * scaleX, MAP_Y + site.y * scaleY, site.scanned ? 3.5 : 3, 0, Math.PI * 2);
      context.fill();
    }
    for (const station of state.stations) {
      context.fillStyle = PALETTE.fuel;
      context.fillRect(MAP_X + station.x * scaleX - 3, MAP_Y + station.y * scaleY - 3, 6, 6);
    }
    const shipX = MAP_X + state.ship.x * scaleX;
    const shipY = MAP_Y + state.ship.y * scaleY;
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.arc(shipX, shipY, 4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(232, 238, 252, 0.5)';
    context.strokeRect(MAP_X + camera.x * scaleX, MAP_Y + camera.y * scaleY, VIEW.width * scaleX, VIEW.height * scaleY);
    text('STAR MAP', MAP_X, MAP_Y - 20, 13, PALETTE.muted, 'left');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(5, 7, 15, 0.82)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 38, 23, PALETTE.gold, 'center');
  }

  /** Paint one frame: the map, then the HUD, the log and the minimap, then a panel for the screen. */
  function draw(state, screen, best, waypoint) {
    updateCamera(state, screen);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x - camera.x * view.scale, view.y - camera.y * view.scale);
    drawBackdrop(state);
    for (const station of state.stations) drawStation(station);
    for (let index = 0; index < state.sites.length; index += 1) drawSite(state, state.sites[index], index);
    drawShip(state, screen === SCREEN_PLAY ? waypoint : null);
    // HUD, log and panels are drawn in window space, not map space.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen !== SCREEN_TITLE) {
      drawHud(state);
      drawLog(state);
      drawMinimap(state);
    }
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Pilot the survey ship across the Meridian Reach.',
        'Scan all 12 sites — planets, moons and anomalies —',
        'before the mission clock runs out. Fuel is precious:',
        'thrust burns it, stations refill it.',
        `Thrust with WASD or arrow keys, or click a place to fly there.`,
        '',
        bestLabel(best),
      ];
      drawPanel('STARLIGHT EXPEDITION', lines, 'Press Space or click to launch');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Reach will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const status = state.status;
      const title = status === STATUS_COMPLETE ? 'Expedition Complete!' : status === STATUS_OUT_OF_FUEL ? 'Out of Fuel' : 'Time Up';
      const lines = [
        scoreLabel(state.score),
        `Sites surveyed: ${state.found} of 12`,
        `Credits earned: ${state.credits}`,
        bestLabel(best),
        '',
      ];
      if (status === STATUS_COMPLETE) lines.splice(1, 0, 'Every site in the Reach is charted.');
      else if (status === STATUS_OUT_OF_FUEL) lines.splice(1, 0, 'The rescue beacon brought the ship home.');
      else lines.splice(1, 0, 'The survey ship returns with what it found.');
      drawPanel(title, lines, 'Press Space or click to fly again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, screenToWorld };
}
