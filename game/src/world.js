// The game's rules and state, with no drawing and no browser in it: the survey ship, the
// twelve sites, the two fuel stations, scanning, fuel, the mission clock and the discovery
// log. step() advances one fixed step and returns what happened as bit flags, so the caller
// can react (and play sounds) without the world knowing about screens or audio.

import { FUEL, SCAN, SHIP, SITES, STATIONS, TIME_LIMIT, WORLD } from './config.js';

export const EVENT_SCAN = 1;
export const EVENT_COMPLETE = 2;
export const EVENT_OVER = 4;
export const EVENT_FUEL_LOW = 8;
export const EVENT_REFUEL = 16;

export const STATUS_PLAYING = 'playing';
export const STATUS_COMPLETE = 'complete';
export const STATUS_OUT_OF_FUEL = 'out-of-fuel';
export const STATUS_TIME_UP = 'time-up';

/** How many log lines the expedition keeps. */
const LOG_KEEP = 7;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const ship = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, fuel: FUEL.max, thrusting: false };
  const sites = SITES.map((site) => ({ ...site, scanned: false, progress: 0 }));
  const stations = STATIONS.map((station) => ({ ...station }));
  const log = [];
  // The starfield is fixed at creation so the backdrop never shimmers between frames.
  const stars = [];
  for (let index = 0; index < 420; index += 1) {
    stars.push({ x: random() * WORLD.width, y: random() * WORLD.height, size: 0.6 + random() * 1.8, layer: 0.25 + random() * 0.75 });
  }
  const nebulae = [];
  for (let index = 0; index < 7; index += 1) {
    nebulae.push({ x: random() * WORLD.width, y: random() * WORLD.height, radius: 260 + random() * 320, hue: index % 2 });
  }
  const state = {
    ship, sites, stations, stars, nebulae, log,
    credits: 0, found: 0, timeLeft: TIME_LIMIT, elapsed: 0,
    status: STATUS_PLAYING, scanning: null, lowFuelWarned: false, score: 0,
  };

  function addLog(text) {
    log.push(text);
    if (log.length > LOG_KEEP) log.shift();
  }

  function reset() {
    ship.x = stations[0].x + 130;
    ship.y = stations[0].y + 40;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -0.4;
    ship.fuel = FUEL.max;
    ship.thrusting = false;
    for (const site of sites) {
      site.scanned = false;
      site.progress = 0;
    }
    log.length = 0;
    state.credits = 0;
    state.found = 0;
    state.timeLeft = TIME_LIMIT;
    state.elapsed = 0;
    state.status = STATUS_PLAYING;
    state.scanning = null;
    state.lowFuelWarned = false;
    state.score = 0;
    addLog('Expedition launched from Meridian Station.');
    addLog('Survey all 12 sites before the clock runs out.');
  }

  /** The nearest site the expedition has not surveyed yet, or null when all are done. */
  function nearestUnscanned() {
    let best = null;
    let bestDistance = Infinity;
    for (const site of sites) {
      if (site.scanned) continue;
      const d = distance(ship.x, ship.y, site.x, site.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = site;
      }
    }
    return best;
  }

  function nearestStation() {
    let best = stations[0];
    let bestDistance = distance(ship.x, ship.y, stations[0].x, stations[0].y);
    for (const station of stations) {
      const d = distance(ship.x, ship.y, station.x, station.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = station;
      }
    }
    return best;
  }

  /**
   * One fixed step. `thrust` is the steering vector {x, y} (each -1..1, zero for no thrust).
   * With `harmless` set (the title screen's backdrop) the clock, fuel and scoring all pause.
   */
  function step(dt, thrust, harmless) {
    let events = 0;
    if (state.status !== STATUS_PLAYING) return events;
    state.elapsed += dt;

    const magnitude = Math.hypot(thrust.x, thrust.y);
    const hasThrust = magnitude > 0.01 && ship.fuel > 0;
    ship.thrusting = hasThrust;
    if (hasThrust) {
      const nx = thrust.x / Math.max(1, magnitude);
      const ny = thrust.y / Math.max(1, magnitude);
      ship.vx += nx * SHIP.accel * dt;
      ship.vy += ny * SHIP.accel * dt;
      ship.angle = Math.atan2(ny, nx);
      if (!harmless) ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrain * dt);
    }
    // Drag bleeds speed so the ship settles instead of sliding forever.
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x = Math.min(WORLD.width - SHIP.radius, Math.max(SHIP.radius, ship.x + ship.vx * dt));
    ship.y = Math.min(WORLD.height - SHIP.radius, Math.max(SHIP.radius, ship.y + ship.vy * dt));
    if (ship.x === SHIP.radius || ship.x === WORLD.width - SHIP.radius) ship.vx = 0;
    if (ship.y === SHIP.radius || ship.y === WORLD.height - SHIP.radius) ship.vy = 0;

    if (harmless) return events;

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.status = STATUS_TIME_UP;
      state.score = state.credits;
      addLog('Mission clock expired. The survey ship returns home.');
      return events | EVENT_OVER;
    }

    if (ship.fuel <= 0) {
      state.status = STATUS_OUT_OF_FUEL;
      state.score = state.credits;
      addLog('Out of fuel. The rescue beacon is lit.');
      return events | EVENT_OVER;
    }
    if (ship.fuel < FUEL.lowWarn && !state.lowFuelWarned) {
      state.lowFuelWarned = true;
      addLog('Fuel low — head for a station to refuel.');
      events |= EVENT_FUEL_LOW;
    } else if (ship.fuel >= FUEL.lowWarn + 10) {
      state.lowFuelWarned = false;
    }

    // Refuelling: drift close to a station and the tanks fill.
    let refuelling = false;
    for (const station of stations) {
      if (distance(ship.x, ship.y, station.x, station.y) < station.radius + FUEL.refillRange) {
        if (ship.fuel < FUEL.max) {
          ship.fuel = Math.min(FUEL.max, ship.fuel + FUEL.refillRate * dt);
          refuelling = true;
        }
        break;
      }
    }
    if (refuelling) events |= EVENT_REFUEL;

    // Scanning: slow and close to a site, the survey builds until it completes.
    state.scanning = null;
    const currentSpeed = Math.hypot(ship.vx, ship.vy);
    for (const site of sites) {
      if (site.scanned) continue;
      const d = distance(ship.x, ship.y, site.x, site.y);
      if (d < site.radius + SCAN.range && currentSpeed < SCAN.maxSpeed) {
        state.scanning = site;
        site.progress += dt / SCAN.seconds;
        ship.fuel = Math.max(0, ship.fuel - SHIP.scanDrain * dt);
        if (site.progress >= 1) {
          site.scanned = true;
          site.progress = 1;
          state.found += 1;
          state.credits += site.value;
          addLog(`Surveyed ${site.name} — ${site.resource} (+${site.value} cr).`);
          events |= EVENT_SCAN;
          state.scanning = null;
          if (state.found === sites.length) {
            state.status = STATUS_COMPLETE;
            state.score = state.credits + Math.round(state.timeLeft) * 2;
            addLog(`All 12 sites surveyed. Expedition complete!`);
            return events | EVENT_COMPLETE | EVENT_OVER;
          }
        }
        break;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, nearestUnscanned, nearestStation };
}
