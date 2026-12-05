// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the starfield and the drift. ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot. ?selftest=1 runs the autopilot through a whole expedition at load and
// writes the result into document.title, so a headless check can read it without input.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COMPLETE, EVENT_FUEL_LOW, EVENT_OVER, EVENT_SCAN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot, autopilot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** How far a click may be from the ship before the ship flies to it instead of drifting. */
const WAYPOINT_MIN_DISTANCE = 40;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** Headless check: fly the autopilot through a whole expedition and report the outcome. */
function runSelftest() {
  world.reset();
  let steps = 0;
  for (; steps < 300 / STEP; steps += 1) {
    if (world.state.status !== 'playing') break;
    world.step(STEP, autopilot(world), false);
  }
  const state = world.state;
  document.title = `selftest found=${state.found} credits=${state.credits} fuel=${state.ship.fuel.toFixed(1)} status=${state.status} score=${state.score} steps=${steps}`;
  window.__selftestDone = true;
}

function runGame() {
  const input = createInput(canvas);
  const audioUnlock = () => audio.unlock();
  window.addEventListener('pointerdown', audioUnlock);
  window.addEventListener('keydown', audioUnlock);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let waypoint = null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each find.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    waypoint = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Expedition launched. Survey all 12 sites before the clock runs out.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.thrust(false);
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(
      world.state.status === 'complete'
        ? `Expedition complete. Score ${world.state.score}. Best ${best}.`
        : `Expedition over. Score ${world.state.score}. Best ${best}.`,
    );
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.thrust(false);
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    const click = input.takeClick();
    if (click && screen === SCREEN_PLAY) {
      const point = renderer.screenToWorld(click.x, click.y);
      const distance = Math.hypot(point.x - world.state.ship.x, point.y - world.state.ship.y);
      waypoint = distance > WAYPOINT_MIN_DISTANCE ? point : null;
    }
  }

  /** Thrust from the keys, or toward the waypoint when no key is held. */
  function thrustVector() {
    const keys = input.keys();
    if (keys.x !== 0 || keys.y !== 0) {
      waypoint = null;
      return keys;
    }
    if (waypoint === null) return { x: 0, y: 0 };
    const ship = world.state.ship;
    const dx = waypoint.x - ship.x;
    const dy = waypoint.y - ship.y;
    const distance = Math.hypot(dx, dy);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (distance < WAYPOINT_MIN_DISTANCE) {
      waypoint = null;
      return { x: -ship.vx / 380, y: -ship.vy / 380 };
    }
    const cruise = Math.min(320, distance * 0.5);
    const wantX = (dx / distance) * cruise;
    const wantY = (dy / distance) * cruise;
    return { x: (wantX - ship.vx) / 380, y: (wantY - ship.vy) / 380 };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title screen is a still view of the Reach: the ship waits by the station.
      world.step(STEP, { x: 0, y: 0 }, true);
      return;
    }
    const thrust = thrustVector();
    audio.thrust(thrust.x !== 0 || thrust.y !== 0);
    const events = world.step(STEP, thrust, false);
    if (events & EVENT_SCAN) {
      audio.discovery();
      announce(world.state.log[world.state.log.length - 1] ?? 'Site surveyed.');
    } else if (events & EVENT_FUEL_LOW) {
      audio.warning();
      announce('Fuel low. Head for a station.');
    }
    if (events & (EVENT_OVER | EVENT_COMPLETE)) {
      if (events & EVENT_COMPLETE) audio.discovery();
      else audio.thud();
      endGame();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, waypoint);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.thrust(false);
      announce('Paused.');
    }
  });

  // A handle for headless play-tests: read the live state without touching the game.
  window.__expedition = { world, get screen() { return screen; } };
  announce('Starlight Expedition. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (selftest) runSelftest();
else if (shot) runShot(shot);
else runGame();
