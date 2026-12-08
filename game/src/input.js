// Backstreet Soccer — keyboard and mouse. WASD or arrows to run, Shift to
// sprint, Space to pass or shoot, click to pass or shoot toward the cursor,
// Tab to take control of another teammate, R to restart the match.
export class Input {
  constructor(canvas, toWorld) {
    this.canvas = canvas;
    this.toWorld = toWorld; // (clientX, clientY) -> {x, y} in pitch units
    this.keys = new Set();
    this.click = null;      // {x, y} in pitch units, consumed once
    this.mouse = null;      // {x, y} in pitch units, live cursor for the aim line
    this.spaceQueued = false;
    this.tabQueued = false;
    this.restartQueued = false;
    this.anyGesture = false;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      this.keys.add(e.key.toLowerCase());
      this.anyGesture = true;
      if (e.key === ' ') this.spaceQueued = true;
      if (e.key === 'Tab') { this.tabQueued = true; e.preventDefault(); }
      if (e.key.toLowerCase() === 'r') this.restartQueued = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousedown', (e) => {
      this.anyGesture = true;
      this.click = this.toWorld(e.clientX, e.clientY);
    });
    canvas.addEventListener('mousemove', (e) => {
      this.mouse = this.toWorld(e.clientX, e.clientY);
    });
    canvas.addEventListener('mouseleave', () => {
      this.mouse = null;
    });
    canvas.addEventListener('touchstart', (e) => {
      this.anyGesture = true;
      const t = e.touches[0];
      this.click = this.toWorld(t.clientX, t.clientY);
      e.preventDefault();
    }, { passive: false });
  }

  // Unit movement vector from the keys currently held, or zero.
  moveVector() {
    let x = 0;
    let y = 0;
    const k = this.keys;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;
    if (k.has('w') || k.has('arrowup')) y -= 1;
    if (k.has('s') || k.has('arrowdown')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  sprint() {
    return this.keys.has('shift');
  }

  takeSpace() {
    const v = this.spaceQueued;
    this.spaceQueued = false;
    return v;
  }

  takeClick() {
    const v = this.click;
    this.click = null;
    return v;
  }

  takeTab() {
    const v = this.tabQueued;
    this.tabQueued = false;
    return v;
  }

  takeRestart() {
    const v = this.restartQueued;
    this.restartQueued = false;
    return v;
  }
}
