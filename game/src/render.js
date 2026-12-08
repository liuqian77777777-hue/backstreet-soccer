// Backstreet Soccer — everything the eye sees: the stands and crowd, the
// striped pitch and its markings, both goals, the players, the ball, the
// confetti, and the scoreboard. All drawing is plain canvas 2D; the only
// randomness is the crowd, seeded so staged screenshots are repeatable.
import { FIELD, GOAL_DEPTH, GOAL_HALF, KEEPER, PLAYER, TEAMS, VIEW } from './config.js';
import { GOAL_CY, decideKick } from './world.js';
import { mulberry32 } from './random.js';

const STRIPES = ['#43a85f', '#389a52'];
const CROWD_COLORS = ['#f5d76e', '#e8e8e8', '#7fb3ff', '#ff9d9d', '#9be29b', '#d9a5ff'];

function crowdDots(rng, count) {
  const dots = [];
  for (let i = 0; i < count; i++) {
    dots.push({
      x: rng() * VIEW.w,
      y: rng() * VIEW.h,
      c: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
      r: 2 + rng() * 2.2,
    });
  }
  return dots;
}

let crowdCache = null;
function crowd() {
  if (!crowdCache) crowdCache = crowdDots(mulberry32(20261208), 260);
  return crowdCache;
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

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 10;
  const sw = FIELD.w / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = STRIPES[i % 2];
    ctx.fillRect(FIELD.x + i * sw, FIELD.y, sw + 1, FIELD.h);
  }
  // Chalk lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  ctx.beginPath();
  ctx.moveTo(FIELD.x + FIELD.w / 2, FIELD.y);
  ctx.lineTo(FIELD.x + FIELD.w / 2, FIELD.y + FIELD.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(FIELD.x + FIELD.w / 2, GOAL_CY, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(FIELD.x + FIELD.w / 2, GOAL_CY, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? FIELD.x : FIELD.x + FIELD.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 132), GOAL_CY - 108, 132, 216);
    ctx.strokeRect(Math.min(x0, x0 + dir * 52), GOAL_CY - 62, 52, 124);
    ctx.beginPath();
    ctx.arc(x0 + dir * 92, GOAL_CY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [FIELD.y, FIELD.y + FIELD.h]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoal(ctx, side) {
  const x0 = side === 0 ? FIELD.x : FIELD.x + FIELD.w;
  const dir = side === 0 ? -1 : 1;
  const gx = x0 + dir * GOAL_DEPTH;
  // Net: a light mesh behind the mouth.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(Math.min(x0, gx), GOAL_CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const y = GOAL_CY - GOAL_HALF + (i * GOAL_HALF * 2) / 5;
    ctx.beginPath(); ctx.moveTo(Math.min(x0, gx), y); ctx.lineTo(Math.max(x0, gx), y); ctx.stroke();
  }
  for (let i = 1; i < 3; i++) {
    const x = Math.min(x0, gx) + (i * GOAL_DEPTH) / 3;
    ctx.beginPath(); ctx.moveTo(x, GOAL_CY - GOAL_HALF); ctx.lineTo(x, GOAL_CY + GOAL_HALF); ctx.stroke();
  }
  // Frame and posts.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0, GOAL_CY - GOAL_HALF);
  ctx.lineTo(gx, GOAL_CY - GOAL_HALF);
  ctx.lineTo(gx, GOAL_CY + GOAL_HALF);
  ctx.lineTo(x0, GOAL_CY + GOAL_HALF);
  ctx.stroke();
}

function drawPlayer(ctx, world, p, time, isControlled) {
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 2, p.y + PLAYER.radius * 0.75, PLAYER.radius * 0.9, PLAYER.radius * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  const team = TEAMS[p.team];
  const kit = p.role === 'GK' ? KEEPER : team;
  const fx = Math.cos(p.face);
  const fy = Math.sin(p.face);
  // Controlled player: a gold ring and a marker above the head.
  if (isControlled) {
    const pulse = 3 + Math.sin(time * 5) * 1.2;
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius + 5 + pulse * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - PLAYER.radius - 14);
    ctx.lineTo(p.x - 6, p.y - PLAYER.radius - 22);
    ctx.lineTo(p.x + 6, p.y - PLAYER.radius - 22);
    ctx.closePath();
    ctx.fill();
  }
  // Shorts: a darker crescent peeking out behind the shirt.
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.arc(p.x - fx * 6, p.y - fy * 6, 9, 0, Math.PI * 2);
  ctx.fill();
  // Shirt.
  ctx.fillStyle = kit.shirt;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = kit.trim;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Head: a skin-tone circle nudged toward the facing direction, so the
  // player reads as a footballer and the eye sees where he is heading.
  ctx.fillStyle = team.skin;
  ctx.beginPath();
  ctx.arc(p.x + fx * 8, p.y + fy * 8, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Number, on the back of the shirt.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x - fx * 3, p.y - fy * 3 + 0.5);
  // Stamina bar under the controlled player only.
  if (isControlled) {
    const w = 30;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 7, w, 4);
    ctx.fillStyle = p.stamina < 18 ? '#ff5d5d' : '#7ee787';
    ctx.fillRect(p.x - w / 2, p.y + PLAYER.radius + 7, (w * p.stamina) / 100, 4);
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  // Motion trail for fast balls.
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.05 + (i / b.trail.length) * 0.22})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 7 - (i / b.trail.length) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 6, 7, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9aa5b1';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Pentagon patch in the middle, like a real ball.
  ctx.fillStyle = '#222';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    const px = b.x + Math.cos(a) * 3.1;
    const py = b.y + Math.sin(a) * 3.1;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// The aim line: while the controlled player has the ball, a dotted line
// runs from him to the cursor, gold for a shot, white for a pass — so the
// player always sees what Space or a click is about to do.
function drawAim(ctx, world, aim) {
  if (!aim) return;
  const me = world.players.find((p) => p.id === world.controlledId);
  if (!me || world.ball.owner !== me || world.phase !== 'play') return;
  const ax = Math.max(FIELD.x - 10, Math.min(FIELD.x + FIELD.w + 10, aim.x));
  const ay = Math.max(FIELD.y - 10, Math.min(FIELD.y + FIELD.h + 10, aim.y));
  const kind = decideKick(world, me, ax, ay);
  ctx.save();
  ctx.strokeStyle = kind === 'shoot' ? '#ffd23e' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([2, 7]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(me.x, me.y);
  ctx.lineTo(ax, ay);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(ax, ay, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawHud(ctx, world) {
  // Top bar.
  ctx.fillStyle = 'rgba(8,20,12,0.92)';
  ctx.fillRect(0, 0, VIEW.w, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BACKSTREET SOCCER', 16, 27);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('5 v 5  ·  90 seconds', 16, 43);

  // Scoreboard, centred.
  const cx = VIEW.w / 2;
  ctx.textAlign = 'center';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[0].shirt;
  roundRect(ctx, cx - 230, 10, 104, 32, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(TEAMS[0].name, cx - 178, 27);
  ctx.fillStyle = TEAMS[1].shirt;
  roundRect(ctx, cx + 126, 10, 104, 32, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(TEAMS[1].name, cx + 178, 27);
  ctx.fillStyle = '#0b1f11';
  roundRect(ctx, cx - 126, 10, 252, 32, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = '#0b1f11';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${world.score[0]}  –  ${world.score[1]}`, cx - 58, 27);
  ctx.font = 'bold 20px system-ui, monospace';
  ctx.fillText(clockText(world.time), cx + 74, 27);

  // Status line, bottom-left.
  if (world.status) {
    ctx.textAlign = 'left';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(world.status, 16, VIEW.h - 14);
  }
  ctx.textAlign = 'right';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText('WASD move · Shift sprint · Space / Click pass or shoot · Tab switch · R restart',
    VIEW.w - 16, VIEW.h - 14);
}

function drawBanner(ctx, world, time) {
  if (!world.banner || world.phase === 'play') return;
  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(VIEW.w / 2, 250);
  ctx.scale(pulse, pulse);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = world.banner === 'GOAL!' ? '#ffd23e' : '#ffffff';
  ctx.fillText(world.banner, 0, 0);
  ctx.shadowBlur = 0;
  if (world.phase === 'fulltime') {
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${TEAMS[0].name} ${world.score[0]}  –  ${world.score[1]} ${TEAMS[1].name}`, 0, 52);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText('Press R to play again', 0, 82);
  } else if (world.phase === 'kickoff') {
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText('First to the ball wins it', 0, 52);
  } else if (world.phase === 'goal') {
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = '#ffd23e';
    const scorer = world.goalScorer;
    ctx.fillText(
      scorer ? `#${scorer.num} scores for ${TEAMS[scorer.team].name}!` : 'What a finish!',
      0, 52,
    );
  }
  ctx.restore();
}

export function render(ctx, world, time, aim = null) {
  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  // Surround and stands.
  ctx.fillStyle = '#14301f';
  ctx.fillRect(-10, -10, VIEW.w + 20, VIEW.h + 20);
  // Crowd: dots in the margin around the pitch, bouncing with excitement.
  for (let i = 0; i < crowd().length; i++) {
    const d = crowd()[i];
    const inside = d.x > FIELD.x - 6 && d.x < FIELD.x + FIELD.w + 6 &&
      d.y > FIELD.y - 6 && d.y < FIELD.y + FIELD.h + 6;
    if (inside) continue;
    const bounce = world.excitement > 0.05
      ? Math.abs(Math.sin(time * 6 + i * 1.7)) * world.excitement * 7
      : 0;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  drawPitch(ctx);
  drawGoal(ctx, 0);
  drawGoal(ctx, 1);
  // Players, controlled one last so the ring stays visible.
  const me = world.players.find((p) => p.id === world.controlledId);
  for (const p of world.players) {
    if (p !== me) drawPlayer(ctx, world, p, time, false);
  }
  if (me) drawPlayer(ctx, world, me, time, true);
  drawBall(ctx, world);
  drawAim(ctx, world, aim);
  // Confetti.
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.7);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawHud(ctx, world);
  drawBanner(ctx, world, time);
}
