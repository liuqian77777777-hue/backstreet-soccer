// Backstreet Soccer — the brains for everyone the human is not driving:
// teammates holding shape and making runs, opponents pressing and shooting,
// and both keepers reading the ball.
import { AI, FIELD, GOAL_HALF, TEAMS } from './config.js';
import {
  attackedGoal, bestPassTarget, controlledPlayer, GOAL_CY,
} from './world.js';
import { chance, range } from './random.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Where a player stands when his team does not have the ball: his formation
// anchor, pulled toward the ball and tucked goal-side of it.
function defensiveSpot(world, p) {
  const ball = world.ball;
  const goal = attackedGoal(1 - p.team);
  let ax = p.homeX + (ball.x - p.homeX) * 0.28;
  let ay = p.homeY + (ball.y - p.homeY) * 0.34;
  // Defenders stay between the ball and their own goal.
  if (p.role === 'DF') {
    ax = Math.min(ax, ball.x + (goal.x - ball.x) * 0.35 + (p.team === 0 ? -40 : 40));
  }
  return { x: clamp(ax, FIELD.x + 16, FIELD.x + FIELD.w - 16), y: clamp(ay, FIELD.y + 16, FIELD.y + FIELD.h - 16) };
}

// Where a player stands when his team has the ball: push up, spread wide,
// and offer a lane ahead of the carrier.
function attackingSpot(world, p) {
  const ball = world.ball;
  const dir = TEAMS[p.team].attackDir;
  const ax = clamp(p.homeX + dir * 70 + (ball.x - p.homeX) * 0.3,
    FIELD.x + 16, FIELD.x + FIELD.w - 16);
  const ay = clamp(p.homeY + (ball.y - p.homeY) * 0.42,
    FIELD.y + 16, FIELD.y + FIELD.h - 16);
  return { x: ax, y: ay };
}

function keeperSpot(world, p) {
  const ball = world.ball;
  const ownGoalX = p.team === 0 ? FIELD.x : FIELD.x + FIELD.w;
  const dir = p.team === 0 ? 1 : -1;
  const x = ownGoalX + dir * AI.gkLine;
  // Stand on the line between the ball and the middle of the goal.
  const y = GOAL_CY + (ball.y - GOAL_CY) * 0.55;
  return { x, y: clamp(y, GOAL_CY - GOAL_HALF - 30, GOAL_CY + GOAL_HALF + 30) };
}

// The carrier's decision: shoot when close, pass when pressed, otherwise
// dribble at the goal. Only called for AI-controlled carriers.
function carrierThink(world, p) {
  const ball = world.ball;
  if (ball.owner !== p) return;
  const goal = attackedGoal(p.team);
  const goalD = dist(p.x, p.y, goal.x, goal.y);
  let pressers = 0;
  for (const foe of world.players) {
    if (foe.team !== p.team && dist(foe.x, foe.y, p.x, p.y) < AI.pressRange) pressers++;
  }
  const goalDirX = goal.x - p.x;
  const goalDirY = goal.y - p.y;
  const gl = Math.hypot(goalDirX, goalDirY) || 1;
  const facingGoal = (Math.cos(p.face) * goalDirX + Math.sin(p.face) * goalDirY) / gl;
  if (goalD < AI.shootRange && facingGoal > AI.shootAngle) {
    // Shoot, with a little error so keepers sometimes get a glove on it.
    const aimY = goal.y + range(world.rng, -GOAL_HALF + 10, GOAL_HALF - 10);
    const aimX = goal.x + (p.team === 0 ? range(world.rng, -6, 2) : range(world.rng, -2, 6));
    p.kick = { x: aimX, y: aimY };
    return;
  }
  if (pressers > 0 && chance(world.rng, 0.55)) {
    const mate = bestPassTarget(world, p, goalDirX, goalDirY);
    if (mate) {
      p.kick = { x: mate.x + mate.vx * 0.3, y: mate.y + mate.vy * 0.3 };
      return;
    }
  }
  // Dribble: head for the goal, veering away from the nearest opponent.
  let dx = goalDirX / gl;
  let dy = goalDirY / gl;
  let nearest = null;
  let nearestD = Infinity;
  for (const foe of world.players) {
    if (foe.team === p.team) continue;
    const d = dist(foe.x, foe.y, p.x, p.y);
    if (d < nearestD) { nearestD = d; nearest = foe; }
  }
  if (nearest && nearestD < 70) {
    const ax = (p.x - nearest.x) / nearestD;
    const ay = (p.y - nearest.y) / nearestD;
    dx = dx * 0.6 + ax * 0.8;
    dy = dy * 0.6 + ay * 0.8;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
  }
  p.tx = clamp(p.x + dx * 140, FIELD.x + 12, FIELD.x + FIELD.w - 12);
  p.ty = clamp(p.y + dy * 140, FIELD.y + 12, FIELD.y + FIELD.h - 12);
}

// One decision tick for one AI player.
function think(world, p) {
  const ball = world.ball;
  const me = controlledPlayer(world);
  if (p === me) return;
  p.thinkT = AI.thinkEvery * (0.8 + world.rng() * 0.4);

  if (p.role === 'GK') {
    if (ball.owner === p) { p.tx = p.x; p.ty = p.y; return; }
    const spot = keeperSpot(world, p);
    // A shot screaming at the goal: lunge at its line — but a keeper
    // reacts a beat late, which is what lets a placed shot beat him.
    const speed = Math.hypot(ball.vx, ball.vy);
    const ownGoalX = p.team === 0 ? FIELD.x : FIELD.x + FIELD.w;
    const towardMe = (ball.vx * (ownGoalX - ball.x)) > 0;
    const reacted = !ball.shot || (world.elapsed - (ball.kickedAt ?? 0)) > 0.22;
    if (!ball.owner && speed > 240 && towardMe && reacted && Math.abs(ball.x - ownGoalX) < 260) {
      // Dive for the full crossing point, not a fraction of it: a keeper
      // who guesses short concedes the far post on every straight shot.
      const t = clamp((ownGoalX - ball.x) / (ball.vx || 1), 0, 1.2);
      p.tx = clamp(ownGoalX + (p.team === 0 ? 14 : -14), FIELD.x, FIELD.x + FIELD.w);
      p.ty = clamp(ball.y + ball.vy * t, GOAL_CY - GOAL_HALF - 24, GOAL_CY + GOAL_HALF + 24);
    } else {
      p.tx = spot.x;
      p.ty = spot.y;
    }
    return;
  }

  // Chase a pass meant for me.
  if (ball.intended === p) {
    const t = clamp(dist(p.x, p.y, ball.x, ball.y) / (Math.hypot(ball.vx, ball.vy) + 60), 0, 0.8);
    p.tx = clamp(ball.x + ball.vx * t, FIELD.x + 12, FIELD.x + FIELD.w - 12);
    p.ty = clamp(ball.y + ball.vy * t, FIELD.y + 12, FIELD.y + FIELD.h - 12);
    return;
  }

  const ourBall = ball.owner && ball.owner.team === p.team;
  if (ourBall) {
    if (ball.owner === p) { carrierThink(world, p); return; }
    const spot = attackingSpot(world, p);
    p.tx = spot.x; p.ty = spot.y;
    return;
  }

  // The ball is loose or theirs: the closest man presses, the rest shape up.
  const dBall = dist(p.x, p.y, ball.x, ball.y);
  let closest = true;
  for (const mate of world.players) {
    if (mate.team !== p.team || mate.role === 'GK' || mate === p) continue;
    if (dist(mate.x, mate.y, ball.x, ball.y) < dBall - 8) { closest = false; break; }
  }
  if (closest) {
    const t = clamp(dBall / (Math.hypot(ball.vx, ball.vy) + 120), 0, 0.7);
    p.tx = clamp(ball.x + ball.vx * t, FIELD.x + 12, FIELD.x + FIELD.w - 12);
    p.ty = clamp(ball.y + ball.vy * t, FIELD.y + 12, FIELD.y + FIELD.h - 12);
  } else {
    const spot = defensiveSpot(world, p);
    p.tx = spot.x; p.ty = spot.y;
  }
}

// Run one think tick for every AI player whose timer expired.
export function updateAI(world, dt) {
  for (const p of world.players) {
    p.thinkT -= dt;
    if (p.thinkT > 0) continue;
    think(world, p);
  }
}
