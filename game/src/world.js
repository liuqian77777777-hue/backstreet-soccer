// Backstreet Soccer — the match itself: players, ball, score, clock and
// phases. This module owns state and physics; the AI module only writes
// movement targets and kick requests, and main.js drives the loop.
import {
  AI, BALL, FIELD, FORMATION, GOAL_DEPTH, GOAL_HALF, MATCH_SECONDS,
  PHASE, PLAYER, POST_R, TEAMS,
} from './config.js';
import { chance, mulberry32, range } from './random.js';

export const GOAL_CY = FIELD.y + FIELD.h / 2;

let nextId = 1;

// The goal a team attacks: team 0 shoots right, team 1 shoots left.
export function attackedGoal(team) {
  return team === 0
    ? { x: FIELD.x + FIELD.w, y: GOAL_CY }
    : { x: FIELD.x, y: GOAL_CY };
}

export function fieldCenter() {
  return { x: FIELD.x + FIELD.w / 2, y: GOAL_CY };
}

function makePlayer(team, role, num, fx, fy) {
  const mx = team === 0 ? fx : 1 - fx;
  return {
    id: nextId++, team, role, num,
    x: FIELD.x + FIELD.w * mx, y: FIELD.y + FIELD.h * fy,
    homeX: FIELD.x + FIELD.w * mx, homeY: FIELD.y + FIELD.h * fy,
    vx: 0, vy: 0, face: team === 0 ? 0 : Math.PI,
    stamina: PLAYER.staminaMax,
    tx: FIELD.x + FIELD.w * mx, ty: FIELD.y + FIELD.h * fy,
    kick: null, thinkT: 0, stealT: 0, pressureT: 0, holdT: 0,
    kickCool: 0, sprinting: false,
  };
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const players = [];
  const numbers = { GK: [1], DF: [4, 5], MF: [8], FW: [9] };
  for (let team = 0; team < 2; team++) {
    for (const role of ['GK', 'DF', 'MF', 'FW']) {
      for (let i = 0; i < FORMATION[role].length; i++) {
        const spot = FORMATION[role][i];
        players.push(makePlayer(team, role, numbers[role][i] + team * 10, spot.x, spot.y));
      }
    }
  }
  const world = {
    rng, seed,
    time: MATCH_SECONDS,
    elapsed: 0,       // seconds of play since kick-off (counts up)
    controlT: 0,      // timer for handing the human the nearest man
    phase: 'kickoff',
    phaseT: PHASE.kickoff,
    score: [0, 0],
    players,
    ball: { x: 0, y: 0, vx: 0, vy: 0, owner: null, curve: 0, trail: [], intended: null, coolT: 0 },
    particles: [],
    excitement: 0,
    banner: 'KICK-OFF',
    controlledId: players.find((p) => p.team === 0 && p.role === 'FW').id,
    lastScorer: -1,
    lastKicker: null,   // who struck the ball last — credited on a goal
    goalScorer: null,   // set by celebrateGoal, cleared at each kick-off
    status: '',
    shake: 0,
  };
  resetKickoff(world, 0);
  return world;
}

// Put everybody on their formation spots and the ball on the centre spot.
// `kickingTeam` takes the kick-off.
export function resetKickoff(world, kickingTeam) {
  for (const p of world.players) {
    // homeX/homeY were already mirrored for the away team at creation, so
    // the formation spot is the reset position as-is.
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0; p.vy = 0;
    p.face = p.team === 0 ? 0 : Math.PI;
    p.tx = p.x; p.ty = p.y;
    p.kick = null; p.pressureT = 0; p.holdT = 0; p.stealT = 0; p.kickCool = 0;
  }
  const c = fieldCenter();
  const taker = world.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  taker.x = c.x - (kickingTeam === 0 ? 16 : -16);
  taker.y = c.y;
  taker.tx = taker.x;
  taker.ty = taker.y;
  taker.face = kickingTeam === 0 ? 0 : Math.PI;
  world.ball.x = c.x;
  world.ball.y = c.y;
  world.ball.vx = 0; world.ball.vy = 0;
  world.ball.owner = taker;
  world.ball.curve = 0;
  world.ball.trail = [];
  world.ball.intended = null;
  world.ball.coolT = 0;
  world.goalScorer = null;
  world.phase = 'kickoff';
  world.phaseT = PHASE.kickoff;
  world.banner = 'KICK-OFF';
  world.controlledId = world.players.find((p) => p.team === 0 && p.role === 'FW').id;
}

// Control passes to the home outfield player nearest the ball.
export function switchControl(world) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 0 || p.role === 'GK') continue;
    const d = Math.hypot(p.x - world.ball.x, p.y - world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) world.controlledId = best.id;
}

export function controlledPlayer(world) {
  return world.players.find((p) => p.id === world.controlledId);
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// A kick: the ball leaves its owner toward (tx, ty) with the given power
// and an optional bend (a shot's arc). Returns true if it went through.
export function kickBall(world, player, tx, ty, power, curve = 0) {
  if (world.ball.owner !== player || player.kickCool > 0) return false;
  const dx = tx - player.x;
  const dy = ty - player.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = Math.min(power, BALL.maxSpeed);
  world.ball.owner = null;
  world.ball.vx = (dx / len) * speed;
  world.ball.vy = (dy / len) * speed;
  world.ball.curve = curve;
  world.ball.kickedAt = world.elapsed;
  world.ball.shot = power >= BALL.shootSpeed - 1;
  world.ball.intended = null;
  world.ball.coolT = 0.12;
  player.kickCool = PLAYER.kickCooldown;
  player.face = Math.atan2(dy, dx);
  world.lastKicker = player;
  return true;
}

// What a kick toward (tx, ty) means: a shot when the player is in range
// and pointing at the goal, or deep in the attacking third; otherwise a
// pass to the best teammate in that direction. One decision, shared by the
// game logic and the aim line the renderer draws.
export function decideKick(world, player, tx, ty) {
  const goal = attackedGoal(player.team);
  const goalD = dist(player.x, player.y, goal.x, goal.y);
  const dirX = tx - player.x;
  const dirY = ty - player.y;
  const inRange = goalD < AI.shootRange;
  const towardGoal = (goal.x - player.x) * dirX + (goal.y - player.y) * dirY > 0;
  const attackingThird = player.team === 0
    ? player.x > FIELD.x + FIELD.w * 0.72
    : player.x < FIELD.x + FIELD.w * 0.28;
  return (inRange && towardGoal) || attackingThird ? 'shoot' : 'pass';
}

// Pick the pass target: the teammate best placed to receive a ball played
// roughly toward (dirX, dirY) — open, forward, and in the right direction.
export function bestPassTarget(world, passer, dirX, dirY) {
  let best = null;
  let bestScore = -Infinity;
  const dLen = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / dLen;
  const ny = dirY / dLen;
  for (const mate of world.players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * nx + dy * ny) / d;              // -1..1, wants forward
    if (align < -0.25) continue;                          // never pass backwards
    let nearestFoe = Infinity;
    for (const foe of world.players) {
      if (foe.team === passer.team) continue;
      nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
    }
    const forward = (mate.x - passer.x) * TEAMS[passer.team].attackDir;
    const score = align * 1.6 + Math.min(nearestFoe, 220) / 110 + forward / 320;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

// Decide what a kick toward (tx, ty) means: a shot when the player is in
// range and pointing at the goal, otherwise a pass to the best teammate in
// that direction. The mouse click and the space bar both end up here.
export function attemptKick(world, player, tx, ty) {
  if (world.ball.owner !== player) return;
  if (decideKick(world, player, tx, ty) === 'shoot') {
    const goal = attackedGoal(player.team);
    // Shoot: aim inside the mouth, favouring the far post from the keeper.
    const aimY = goal.y + range(world.rng, -GOAL_HALF + 10, GOAL_HALF - 10);
    const curve = range(world.rng, -26, 26);
    if (kickBall(world, player, goal.x, aimY, BALL.shootSpeed, curve)) {
      world.status = `${TEAMS[player.team].name} shoots!`;
      return 'shoot';
    }
    return null;
  }
  const dirX = tx - player.x;
  const dirY = ty - player.y;
  const mate = bestPassTarget(world, player, dirX, dirY);
  if (mate) {
    const leadX = mate.x + mate.vx * 0.32;
    const leadY = mate.y + mate.vy * 0.32;
    const d = dist(player.x, player.y, leadX, leadY);
    const power = Math.min(BALL.passMax, Math.max(BALL.passMin, d * 1.55));
    if (kickBall(world, player, leadX, leadY, power, 0)) {
      world.ball.intended = mate;
      world.status = `${TEAMS[player.team].name} passes to #${mate.num}`;
      return 'pass';
    }
  }
  return null;
}

function spawnConfetti(world, x, y, team) {
  const colors = team === 0
    ? ['#2f7bff', '#cfe4ff', '#ffffff', '#ffd23e']
    : ['#e5484d', '#ffd9d9', '#ffffff', '#ffd23e'];
  for (let i = 0; i < 90; i++) {
    world.particles.push({
      x: x + range(world.rng, -30, 30),
      y: y + range(world.rng, -40, 40),
      vx: range(world.rng, -160, 160),
      vy: range(world.rng, -260, -40),
      life: range(world.rng, 0.9, 1.8),
      max: 1.8,
      color: colors[i % colors.length],
      size: range(world.rng, 3, 7),
    });
  }
  world.excitement = 1;
}

function celebrateGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.lastScorer = scoringTeam;
  world.phase = 'goal';
  world.phaseT = PHASE.goal;
  world.banner = 'GOAL!';
  world.goalScorer = world.lastKicker;
  const scorer = world.lastKicker;
  world.status = scorer
    ? `#${scorer.num} scores for ${TEAMS[scoringTeam].name}! ${world.score[0]} - ${world.score[1]}`
    : `${TEAMS[scoringTeam].name} score! ${world.score[0]} - ${world.score[1]}`;
  const goal = attackedGoal(scoringTeam);
  spawnConfetti(world, goal.x, goal.y, scoringTeam);
  world.shake = 6;
  world.ball.owner = null;
  world.ball.vx = 0; world.ball.vy = 0;
}

function movePlayer(world, p, dt, wantSprint) {
  const dx = p.tx - p.x;
  const dy = p.ty - p.y;
  const d = Math.hypot(dx, dy);
  const tired = p.stamina < PLAYER.tiredBelow;
  const want = d > 6;
  let top = PLAYER.maxSpeed;
  if (wantSprint && !tired && p.stamina > 0) top = PLAYER.sprintSpeed;
  if (tired) top *= 0.85;
  p.sprinting = want && wantSprint && !tired;
  if (want) {
    p.vx += (dx / d) * PLAYER.accel * dt;
    p.vy += (dy / d) * PLAYER.accel * dt;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > top) {
      p.vx = (p.vx / speed) * top;
      p.vy = (p.vy / speed) * top;
    }
    p.face = Math.atan2(p.vy, p.vx);
  } else {
    p.vx *= Math.pow(0.0001, dt);
    p.vy *= Math.pow(0.0001, dt);
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // Stay on the pitch (keepers may step a little into their net mouth).
  const m = 10;
  p.x = Math.max(FIELD.x - GOAL_DEPTH - 4, Math.min(FIELD.x + FIELD.w + GOAL_DEPTH + 4, p.x));
  p.y = Math.max(FIELD.y - m, Math.min(FIELD.y + FIELD.h + m, p.y));
  // Stamina: sprinting drains, running a little, standing still recovers.
  const moving = Math.hypot(p.vx, p.vy) > 40;
  if (p.sprinting) p.stamina -= PLAYER.sprintDrain * dt;
  else if (moving) p.stamina -= PLAYER.moveDrain * dt;
  else p.stamina += PLAYER.regen * dt;
  p.stamina = Math.max(0, Math.min(PLAYER.staminaMax, p.stamina));
  if (p.kickCool > 0) p.kickCool -= dt;
}

function bounceOffPost(world, px, py) {
  const ball = world.ball;
  const dx = ball.x - px;
  const dy = ball.y - py;
  const d = Math.hypot(dx, dy);
  const min = POST_R + BALL.radius;
  if (d > 0 && d < min) {
    const nx = dx / d;
    const ny = dy / d;
    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx -= 2 * dot * nx;
      ball.vy -= 2 * dot * ny;
      ball.vx *= 0.82;
      ball.vy *= 0.82;
      ball.x = px + nx * min;
      ball.y = py + ny * min;
      return true;
    }
  }
  return false;
}

function updateBall(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    const o = ball.owner;
    const fx = Math.cos(o.face);
    const fy = Math.sin(o.face);
    ball.x = o.x + fx * (PLAYER.radius + BALL.radius + 2);
    ball.y = o.y + fy * (PLAYER.radius + BALL.radius + 2);
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.trail.length = 0;
    return;
  }
  if (ball.coolT > 0) ball.coolT -= dt;
  // A shot bends a little while it flies.
  if (ball.curve !== 0) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 60) {
      const px = -ball.vy / speed;
      const py = ball.vx / speed;
      ball.vx += px * ball.curve * dt;
      ball.vy += py * ball.curve * dt;
      ball.curve *= Math.pow(0.5, dt * BALL.curveDecay);
      if (Math.abs(ball.curve) < 1) ball.curve = 0;
    }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.exp(-BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed) {
    ball.vx = 0; ball.vy = 0;
  }
  // Trail for fast balls, so passes and shots read as motion.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 200) {
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 10) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }
  // Goal mouths: crossing the line inside the mouth is a goal — but only
  // while play is live. After a goal the ball sits behind the line until
  // the kick-off reset, and must not score again every step.
  const cy = GOAL_CY;
  if (world.phase === 'play') {
    if (ball.x < FIELD.x && Math.abs(ball.y - cy) < GOAL_HALF - 2) {
      celebrateGoal(world, 1);
      return;
    }
    if (ball.x > FIELD.x + FIELD.w && Math.abs(ball.y - cy) < GOAL_HALF - 2) {
      celebrateGoal(world, 0);
      return;
    }
  }
  // Posts clang, walls bounce — the ball never leaves play.
  bounceOffPost(world, FIELD.x, cy - GOAL_HALF);
  bounceOffPost(world, FIELD.x, cy + GOAL_HALF);
  bounceOffPost(world, FIELD.x + FIELD.w, cy - GOAL_HALF);
  bounceOffPost(world, FIELD.x + FIELD.w, cy + GOAL_HALF);
  if (ball.x < FIELD.x + BALL.radius) { ball.x = FIELD.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.72; }
  if (ball.x > FIELD.x + FIELD.w - BALL.radius) { ball.x = FIELD.x + FIELD.w - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.72; }
  if (ball.y < FIELD.y + BALL.radius) { ball.y = FIELD.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.72; }
  if (ball.y > FIELD.y + FIELD.h - BALL.radius) { ball.y = FIELD.y + FIELD.h - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.72; }
}

// Let a loose ball be collected, a keeper make a save, and a defender win
// the ball off a carrier who dawdles under pressure.
function updatePossession(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    const owner = ball.owner;
    if (owner.role === 'GK' && owner.holdT > 0) return; // keeper is holding it
    let pressers = 0;
    for (const foe of world.players) {
      if (foe.team === owner.team) continue;
      if (dist(foe.x, foe.y, ball.x, ball.y) < PLAYER.stealRange + 4) pressers++;
    }
    if (pressers > 0) {
      owner.pressureT += dt;
      if (owner.pressureT > 0.28) {
        owner.pressureT = 0;
        const p = pressers === 1 ? 0.34 : 0.55;
        if (chance(world.rng, p)) {
          // Tackled: the ball pops loose toward the nearest presser.
          const foe = world.players
            .filter((f) => f.team !== owner.team)
            .sort((a, b) => dist(a.x, a.y, owner.x, owner.y) - dist(b.x, b.y, owner.x, owner.y))[0];
          ball.owner = null;
          const a = Math.atan2(foe.y - owner.y, foe.x - owner.x) + range(world.rng, -0.5, 0.5);
          ball.vx = Math.cos(a) * 130;
          ball.vy = Math.sin(a) * 130;
          ball.coolT = 0.25;
          world.status = `#${foe.num} wins it back!`;
        }
      }
    } else {
      owner.pressureT = 0;
    }
    return;
  }
  if (ball.coolT > 0) return;
  const speed = Math.hypot(ball.vx, ball.vy);
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.kickCool > 0) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (!best || bestD > PLAYER.controlRange) return;
  const wasLoose = speed > 60;
  if (speed > BALL.maxSpeed * 0.45 && best.role !== 'GK') {
    // Too hot to trap: it deflects away instead.
    if (speed < BALL.maxSpeed * 0.62) {
      const a = Math.atan2(ball.vy, ball.vx) + range(world.rng, -0.9, 0.9);
      ball.vx = Math.cos(a) * speed * 0.45;
      ball.vy = Math.sin(a) * speed * 0.45;
      ball.coolT = 0.3;
    }
    return;
  }
  // A keeper smothers a slow ball — but a hard shot is parried loose half
  // the time instead of caught clean, so rebounds stay alive.
  if (best.role === 'GK' && speed > 260 && chance(world.rng, 0.5)) {
    const a = Math.atan2(ball.vy, ball.vx) + range(world.rng, -1.1, 1.1);
    ball.vx = Math.cos(a) * speed * 0.42;
    ball.vy = Math.sin(a) * speed * 0.42;
    ball.coolT = 0.35;
    world.status = `Parried by #${best.num}!`;
    return;
  }
  ball.owner = best;
  ball.vx = 0; ball.vy = 0;
  ball.trail.length = 0;
  ball.intended = null;
  if (best.role === 'GK') {
    best.holdT = AI.holdAfterSave;
    if (wasLoose && speed > AI.gkSaveSpeed) {
      world.status = `What a save by #${best.num}!`;
      world.excitement = Math.max(world.excitement, 0.7);
    }
  }
}

// One fixed step of the match. `input` carries the human's intent for the
// controlled player; the AI has already written every other player's tx/ty
// and kick request. `sfx` is optional (silent in screenshot poses).
export function updateWorld(world, input, dt, sfx) {
  // Particles and crowd excitement always age, even between phases.
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const pt = world.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 420 * dt;
    pt.life -= dt;
    if (pt.life <= 0) world.particles.splice(i, 1);
  }
  world.excitement = Math.max(0, world.excitement - dt * 0.45);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 22);

  if (world.phase === 'kickoff') {
    world.phaseT -= dt;
    if (world.phaseT <= 0) {
      world.phase = 'play';
      world.banner = '';
      if (sfx) sfx.whistle(1);
    }
  } else if (world.phase === 'goal') {
    world.phaseT -= dt;
    if (world.phaseT <= 0) resetKickoff(world, 1 - world.lastScorer);
  } else if (world.phase === 'fulltime') {
    return;
  }

  if (world.phase === 'play') {
    world.time -= dt;
    world.elapsed += dt;
    if (world.time <= 0) {
      world.time = 0;
      world.phase = 'fulltime';
      world.banner = 'FULL TIME';
      world.status = `Full time: ${TEAMS[0].name} ${world.score[0]} - ${world.score[1]} ${TEAMS[1].name}`;
      if (sfx) sfx.whistle(3);
      return;
    }
  }

  // Dead-ball phases are frozen: nobody moves, nobody kicks, until the
  // whistle. Without this the kick-off taker could dribble halfway to the
  // goal during the countdown, and a presser could win the ball before
  // play even started — cheap goals in the first seconds.
  if (world.phase === 'kickoff' || world.phase === 'goal') {
    for (const p of world.players) p.kick = null;
    return;
  }

  // Move everyone. The controlled player answers the keyboard/mouse; the
  // rest chase the target the AI wrote for them this tick.
  const me = controlledPlayer(world);
  for (const p of world.players) {
    if (p === me && input) {
      const v = input.moveVector();
      if (v.x !== 0 || v.y !== 0) {
        p.tx = p.x + v.x * 120;
        p.ty = p.y + v.y * 120;
      } else {
        p.tx = p.x;
        p.ty = p.y;
      }
      movePlayer(world, p, dt, input.sprint());
      if (p.holdT > 0) p.holdT -= dt;
      continue;
    }
    if (p.holdT > 0) {
      p.holdT -= dt;
      p.tx = p.x; p.ty = p.y;
      // A keeper who has held the ball long enough plays it out.
      if (p.role === 'GK' && p.holdT <= 0 && world.ball.owner === p) {
        const mate = bestPassTarget(world, p, TEAMS[p.team].attackDir, 0);
        if (mate) {
          const d = dist(p.x, p.y, mate.x, mate.y);
          kickBall(world, p, mate.x + mate.vx * 0.3, mate.y + mate.vy * 0.3,
            Math.min(BALL.passMax, Math.max(BALL.passMin, d * 1.5)), 0);
          world.ball.intended = mate;
        }
      }
    }
    movePlayer(world, p, dt, false);
  }

  // Kicks the AI or the human asked for this tick.
  for (const p of world.players) {
    if (!p.kick) continue;
    const kind = attemptKick(world, p, p.kick.x, p.kick.y);
    p.kick = null;
    if (kind && sfx) sfx.kick(kind === 'shoot' ? 1 : 0.6);
  }

  updateBall(world, dt);
  updatePossession(world, dt);

  // If the ball changed hands to the home side, hand the human the nearest man.
  if (world.ball.owner && world.ball.owner.team === 0 && me !== world.ball.owner) {
    if (world.ball.owner.role !== 'GK' && me !== null) {
      const dMe = dist(me.x, me.y, world.ball.x, world.ball.y);
      const dOwner = dist(world.ball.owner.x, world.ball.y, world.ball.x, world.ball.y);
      if (dOwner < dMe - 60) switchControl(world);
    }
  }
  // Otherwise, keep the human near the play: when the ball is loose or the
  // other team has it, switch to the nearest home outfielder if he is
  // clearly closer to the ball than the player being driven now.
  world.controlT += dt;
  if (world.controlT > 0.75 && me && world.ball.owner !== me) {
    world.controlT = 0;
    let nearest = null;
    let nearestD = Infinity;
    for (const p of world.players) {
      if (p.team !== 0 || p.role === 'GK') continue;
      const d = dist(p.x, p.y, world.ball.x, world.ball.y);
      if (d < nearestD) { nearestD = d; nearest = p; }
    }
    if (nearest && nearest !== me) {
      const dMe = dist(me.x, me.y, world.ball.x, world.ball.y);
      if (nearestD < dMe - 110) world.controlledId = nearest.id;
    }
  }
}
