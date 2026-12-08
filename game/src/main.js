// Backstreet Soccer — wiring: canvas sizing, the fixed-step loop, input
// handling, and the deterministic ?shot= poses the screenshots are taken
// from. The simulation runs at a fixed 60 steps a second so the game plays
// the same on any machine; rendering just draws the latest state.
import { VIEW } from './config.js';
import { createWorld, resetKickoff, updateWorld } from './world.js';
import { updateAI } from './ai.js';
import { render } from './render.js';
import { Input } from './input.js';
import { SoundFX } from './audio.js';
import { POSES } from './shots.js';
import { seedFrom } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = seedFrom(params.get('seed') ?? '1');
const shotName = params.get('shot');
const startClock = Number(params.get('clock') ?? NaN);

const world = createWorld(seed);
if (Number.isFinite(startClock) && startClock > 0) world.time = Math.min(90, startClock);

const sfx = new SoundFX();

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = `${Math.floor(VIEW.w * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.h * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// Mouse coordinates are in page pixels; convert them to pitch units.
function toWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * VIEW.w,
    y: ((clientY - rect.top) / rect.height) * VIEW.h,
  };
}

const input = new Input(canvas, toWorld);
let frozen = false;
let startTime = performance.now();

function frameTime() {
  return (performance.now() - startTime) / 1000;
}

function announce() {
  if (!statusLine) return;
  const phase = world.phase === 'fulltime' ? 'Full time' : world.phase === 'goal' ? 'Goal' : 'Playing';
  statusLine.textContent =
    `${phase}. Azure ${world.score[0]}, Crimson ${world.score[1]}, ${Math.ceil(world.time)} seconds left.`;
}

// The staged screenshot poses freeze the world and render one frame.
if (shotName && POSES[shotName]) {
  POSES[shotName](world);
  frozen = true;
  render(ctx, world, 1.25, null);
  announce();
  // Expose the world so a screenshot harness can assert on it.
  window.__world = world;
  window.__shot = shotName;
} else {
  window.__world = world;
  const STEP = 1 / 60;
  let acc = 0;
  let last = performance.now();
  let announcedAt = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.25, (now - last) / 1000);
    last = now;
    acc += elapsed;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      // Human intent first: kicks and switches land on this step.
      if (input.anyGesture) sfx.ensure();
      if (input.takeRestart()) {
        const w2 = createWorld(seed + 1);
        Object.assign(world, w2);
        resetKickoff(world, 0);
        sfx.click();
      }
      if (input.takeTab()) {
        // Cycle to the next home outfield player by distance to the ball.
        const mates = world.players
          .filter((p) => p.team === 0 && p.role !== 'GK')
          .sort((a, b) =>
            Math.hypot(a.x - world.ball.x, a.y - world.ball.y) -
            Math.hypot(b.x - world.ball.x, b.y - world.ball.y));
        const cur = mates.findIndex((p) => p.id === world.controlledId);
        world.controlledId = mates[(cur + 1) % mates.length].id;
        sfx.click();
      }
      const me = world.players.find((p) => p.id === world.controlledId);
      const click = input.takeClick();
      if (click && me && world.ball.owner === me) {
        me.kick = { x: click.x, y: click.y };
      }
      if (input.takeSpace() && me && world.ball.owner === me) {
        const fx = Math.cos(me.face);
        const fy = Math.sin(me.face);
        me.kick = { x: me.x + fx * 320, y: me.y + fy * 320 };
      }
      updateAI(world, STEP);
      const phaseBefore = world.phase;
      updateWorld(world, input, STEP, sfx);
      if (world.phase === 'goal' && phaseBefore !== 'goal') sfx.cheer();
      acc -= STEP;
      steps++;
    }
    if (acc > STEP) acc = 0; // never spiral after a long tab-away
    render(ctx, world, frameTime(), input.mouse);
    if (now - announcedAt > 1000) {
      announcedAt = now;
      announce();
    }
  }
  requestAnimationFrame(frame);
}
