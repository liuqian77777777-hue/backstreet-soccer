// Backstreet Soccer — tuning constants. One place for every number the
// rest of the game reads: pitch geometry, match length, teams, physics.
export const VIEW = { w: 1000, h: 640 };

// The pitch rectangle, in the same units as the canvas.
export const FIELD = { x: 40, y: 64, w: 920, h: 512 };
export const GOAL_HALF = 62;      // half the width of a goal mouth
export const GOAL_DEPTH = 22;     // how far the net sticks out past the line
export const POST_R = 5;          // goalpost radius (the ball can clang off it)

export const MATCH_SECONDS = 90;

export const TEAMS = [
  {
    name: 'AZURE', short: 'AZU',
    shirt: '#2f7bff', trim: '#cfe4ff', shorts: '#123a7a',
    skin: '#f2c79b', attackDir: 1,   // attacks the right-hand goal
  },
  {
    name: 'CRIMSON', short: 'CRI',
    shirt: '#e5484d', trim: '#ffd9d9', shorts: '#6e1420',
    skin: '#e8b48c', attackDir: -1,  // attacks the left-hand goal
  },
];

// Keepers wear one loud colour on both sides so the eye finds them at a
// glance; their skin tone still comes from their own team.
export const KEEPER = {
  shirt: '#b45cff', trim: '#e9d5ff', shorts: '#3b0764',
};

// Home (team 0) kicks off; formations are given as fractions of the field
// so they stay sensible if the pitch size ever changes.
export const FORMATION = {
  GK: [{ x: 0.06, y: 0.50 }],
  DF: [{ x: 0.24, y: 0.22 }, { x: 0.24, y: 0.78 }],
  MF: [{ x: 0.44, y: 0.50 }],
  FW: [{ x: 0.62, y: 0.50 }],
};

export const PLAYER = {
  radius: 13,
  accel: 1500,        // px/s^2 while running
  maxSpeed: 215,      // px/s, before stamina scaling
  sprintSpeed: 268,   // px/s while Shift is held
  staminaMax: 100,
  sprintDrain: 24,    // stamina/s while sprinting
  moveDrain: 2.5,     // stamina/s while running normally
  regen: 13,          // stamina/s while nearly still
  tiredBelow: 18,     // under this, no sprint and 15% slower
  stealRange: 15,     // how close a defender must get to pressure the carrier
  controlRange: 19,   // how close a loose ball must be to be collected
  kickCooldown: 0.25, // seconds after a kick before the kicker can retake it
};

export const BALL = {
  radius: 7,
  friction: 0.62,     // per-second velocity retention while rolling (exp decay)
  stopSpeed: 6,       // below this the ball is treated as still
  passMin: 300,
  passMax: 470,
  shootSpeed: 560,
  maxSpeed: 780,
  curveDecay: 1.8,    // per-second decay of a shot's bend
};

export const AI = {
  thinkEvery: 0.15,   // seconds between decisions for one player
  pressRange: 34,     // carrier pressure distance that triggers a pass
  shootRange: 330,    // inside this, an attacker may shoot
  shootAngle: 0.62,   // cos of the max angle off the goal line to shoot
  gkLine: 26,         // how far off his line a keeper stands
  gkSaveSpeed: 230,   // a ball faster than this can be caught, not just blocked
  holdAfterSave: 0.9, // seconds a keeper holds the ball before distributing
};

export const PHASE = {
  kickoff: 1.1,  // seconds of kick-off countdown
  goal: 2.4,     // seconds the goal celebration lasts
};
