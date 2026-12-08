// Backstreet Soccer — the three staged poses the screenshots are taken
// from. Each one sets exact positions (seeded, so every run matches), so a
// screenshot is a photograph of a real rendered frame, not a mock-up.
import { FIELD, PHASE } from './config.js';
import { GOAL_CY, resetKickoff } from './world.js';

function place(world, team, role, x, y, face) {
  const p = world.players.find((q) => q.team === team && q.role === role && !q._placed);
  if (!p) return null;
  p._placed = true;
  p.x = x; p.y = y;
  p.vx = 0; p.vy = 0;
  p.face = face;
  p.tx = x; p.ty = y;
  return p;
}

function clearPlaced(world) {
  for (const p of world.players) delete p._placed;
}

function faceToward(p, x, y) {
  if (p) p.face = Math.atan2(y - p.y, x - p.x);
}

// Kick-off: both teams in formation, ball on the spot, clock at 01:30.
export function poseStart(world) {
  resetKickoff(world, 0);
  world.time = 90;
  world.score = [0, 0];
  world.banner = 'KICK-OFF';
  world.status = 'Azure to kick off — first to the ball wins it';
}

// Mid-match: Azure lead 1-0, 47 seconds left, the #9 is about to shoot
// from the edge of the Crimson box while the keeper sets himself.
export function posePlay(world) {
  resetKickoff(world, 0);
  clearPlaced(world);
  world.phase = 'play';
  world.phaseT = 0;
  world.banner = '';
  world.time = 47;
  world.score = [1, 0];
  world.status = 'Azure lead 1-0 — #9 lines up the shot';
  const cy = GOAL_CY;
  const rx = FIELD.x + FIELD.w; // Crimson goal line
  // Crimson shape: keeper on his line, two defenders closing down.
  place(world, 1, 'GK', rx - 26, cy + 8, Math.PI);
  place(world, 1, 'DF', rx - 170, cy - 96, Math.PI);
  place(world, 1, 'DF', rx - 130, cy + 120, Math.PI);
  place(world, 1, 'MF', FIELD.x + FIELD.w * 0.66, cy - 150, Math.PI);
  place(world, 1, 'FW', FIELD.x + FIELD.w * 0.52, cy + 160, Math.PI);
  // Azure: the shooter, a runner arriving at the far post, support behind.
  const shooter = place(world, 0, 'FW', rx - 265, cy - 30, 0);
  place(world, 0, 'MF', rx - 330, cy + 120, 0);
  place(world, 0, 'DF', FIELD.x + FIELD.w * 0.42, cy - 140, 0);
  place(world, 0, 'DF', FIELD.x + FIELD.w * 0.40, cy + 150, 0);
  place(world, 0, 'GK', FIELD.x + 30, cy, 0);
  faceToward(shooter, rx, cy + 10);
  // The ball, a yard in front of the shooter's boot, already moving.
  world.ball.owner = null;
  world.ball.x = shooter.x + 24;
  world.ball.y = shooter.y + 4;
  world.ball.vx = 430;
  world.ball.vy = 60;
  world.ball.curve = 0;
  world.ball.trail = [];
  for (let i = 8; i >= 1; i--) {
    world.ball.trail.push({ x: world.ball.x - i * 14, y: world.ball.y - i * 2 });
  }
  world.controlledId = shooter.id;
  world.excitement = 0.35;
}

// Full time: 2-1 to Azure, the whistle has gone, players spread out and
// the crowd is still going.
export function poseEnd(world) {
  resetKickoff(world, 0);
  clearPlaced(world);
  world.phase = 'fulltime';
  world.phaseT = 0;
  world.banner = 'FULL TIME';
  world.time = 0;
  world.score = [2, 1];
  world.status = 'Full time: Azure 2 - 1 Crimson';
  const cy = GOAL_CY;
  const cx = FIELD.x + FIELD.w / 2;
  place(world, 0, 'GK', FIELD.x + 90, cy - 60, 0.4);
  place(world, 0, 'DF', cx - 160, cy - 150, 0.2);
  place(world, 0, 'DF', cx - 120, cy + 170, -0.3);
  place(world, 0, 'MF', cx + 40, cy - 90, 0.1);
  place(world, 0, 'FW', cx + 150, cy + 40, 0);
  place(world, 1, 'GK', FIELD.x + FIELD.w - 90, cy + 70, Math.PI - 0.4);
  place(world, 1, 'DF', cx + 180, cy - 160, Math.PI + 0.2);
  place(world, 1, 'DF', cx + 90, cy + 150, Math.PI - 0.2);
  place(world, 1, 'MF', cx - 60, cy + 60, Math.PI);
  place(world, 1, 'FW', cx - 220, cy - 40, Math.PI + 0.3);
  world.ball.owner = null;
  world.ball.x = cx + 60;
  world.ball.y = cy - 30;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.trail = [];
  world.excitement = 0.8;
  for (let i = 0; i < 40; i++) {
    world.particles.push({
      x: cx + (world.rng() - 0.5) * 500,
      y: FIELD.y + world.rng() * 120,
      vx: (world.rng() - 0.5) * 60,
      vy: world.rng() * 40,
      life: 1.6,
      max: 1.8,
      color: ['#ffd23e', '#ffffff', '#2f7bff', '#e5484d'][i % 4],
      size: 4 + world.rng() * 3,
    });
  }
}

export const POSES = { start: poseStart, play: posePlay, end: poseEnd, goal: poseGoal };

// Goal: Azure have just scored to lead 2-1 — the ball is in the net, the
// scorer wheels away from the Crimson goal, confetti bursts from the mouth.
export function poseGoal(world) {
  resetKickoff(world, 0);
  clearPlaced(world);
  world.phase = 'goal';
  world.phaseT = PHASE.goal;
  world.banner = 'GOAL!';
  world.time = 38;
  world.score = [2, 1];
  const cy = GOAL_CY;
  const rx = FIELD.x + FIELD.w; // Crimson goal line
  const scorer = place(world, 0, 'FW', rx - 200, cy + 30, -Math.PI * 0.75);
  place(world, 0, 'MF', rx - 330, cy - 110, 0);
  place(world, 0, 'DF', FIELD.x + FIELD.w * 0.45, cy + 150, 0);
  place(world, 0, 'DF', FIELD.x + FIELD.w * 0.4, cy - 140, 0);
  place(world, 0, 'GK', FIELD.x + 30, cy, 0);
  place(world, 1, 'GK', rx - 30, cy - 24, Math.PI);
  place(world, 1, 'DF', rx - 150, cy - 100, Math.PI);
  place(world, 1, 'DF', rx - 170, cy + 130, Math.PI);
  place(world, 1, 'MF', FIELD.x + FIELD.w * 0.6, cy - 60, Math.PI);
  place(world, 1, 'FW', FIELD.x + FIELD.w * 0.5, cy + 170, Math.PI);
  world.lastKicker = scorer;
  world.goalScorer = scorer;
  world.status = `#${scorer.num} scores for Azure! 2 - 1`;
  world.ball.owner = null;
  world.ball.x = rx + 8;
  world.ball.y = cy + 6;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.trail = [];
  world.excitement = 1;
  for (let i = 0; i < 70; i++) {
    world.particles.push({
      x: rx - 30 + (world.rng() - 0.5) * 120,
      y: cy + (world.rng() - 0.5) * 160,
      vx: (world.rng() - 0.5) * 220,
      vy: -world.rng() * 200,
      life: 1.6,
      max: 1.8,
      color: ['#ffd23e', '#ffffff', '#2f7bff', '#e5484d'][i % 4],
      size: 4 + world.rng() * 3,
    });
  }
  world.controlledId = scorer.id;
}
