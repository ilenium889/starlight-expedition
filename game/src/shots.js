// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot, so the frame
// is what a short game really looks like and the same seed always gives the same frame.
//
// The autopilot flies like a careful player: it heads for the nearest unsurveyed site, and
// when its tanks run low it detours to the nearest station first. Near a site it brakes to
// a crawl so the scan lock holds. The end scene starts with eleven sites already surveyed
// and flies the last leg, so the frame shows the expedition completing.

import { FUEL, SCAN, SHIP, STEP } from './config.js';
import { EVENT_OVER, STATUS_PLAYING } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 48;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;
/** How far the pilot may be from its target before it stops thrusting and brakes instead. */
const ARRIVE_DISTANCE = 60;
/** The speed below which the pilot holds still and lets a scan run. */
const SCAN_SPEED = 60;

/**
 * The thrust that steers the ship toward `target` at a cruise speed that slows as it
 * closes in, or holds it still when it is already there.
 */
function steerTo(state, target, cruise) {
  const ship = state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const distance = Math.hypot(dx, dy);
  if (distance < ARRIVE_DISTANCE) {
    // Close in: brake toward a stop.
    return { x: -ship.vx / SHIP.maxSpeed, y: -ship.vy / SHIP.maxSpeed };
  }
  const speed = Math.min(cruise, distance * 0.55);
  const wantX = (dx / distance) * speed;
  const wantY = (dy / distance) * speed;
  return { x: (wantX - ship.vx) / SHIP.maxSpeed, y: (wantY - ship.vy) / SHIP.maxSpeed };
}

/** Where the pilot wants to go next: a station when fuel is low, else the nearest site. */
function autopilotTarget(world) {
  const state = world.state;
  if (state.ship.fuel < FUEL.lowWarn + 12) return world.nearestStation();
  return world.nearestUnscanned();
}

/** One step of the pilot: a thrust vector for this frame. Exported for headless self-tests. */
export function autopilot(world) {
  const state = world.state;
  const target = autopilotTarget(world);
  if (target === null) return { x: 0, y: 0 };
  const distance = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
  const speed = Math.hypot(state.ship.vx, state.ship.vy);
  const isSite = target.scanned === false && target.value !== undefined;
  if (isSite && distance < target.radius + SCAN.range && speed < SCAN_SPEED) {
    // In scan range and slow enough: hold still and let the survey run.
    return { x: -state.ship.vx / SHIP.maxSpeed, y: -state.ship.vy / SHIP.maxSpeed };
  }
  return steerTo(state, target, SHIP.maxSpeed * 0.85);
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { x: 0.1, y: 0.05 }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    // Eleven sites surveyed already; the pilot flies the last leg and finishes the expedition.
    const sites = world.state.sites;
    for (let index = 0; index < sites.length - 1; index += 1) {
      sites[index].scanned = true;
      sites[index].progress = 1;
      world.state.found += 1;
      world.state.credits += sites[index].value;
    }
    world.state.log.push('Surveyed Halcyon — storm bands worth a weather station (+120 cr).');
    world.state.log.push('One site left in the Reach. Bring her home, pilot.');
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.state.status !== STATUS_PLAYING) break;
    if (world.step(STEP, autopilot(world), false) & EVENT_OVER) break;
  }
  const over = world.state.status !== STATUS_PLAYING;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
