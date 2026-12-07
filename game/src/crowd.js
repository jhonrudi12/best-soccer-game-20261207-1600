// The crowd: dots of colour in the stands that bounce when the game excites them, plus
// confetti that bursts over the pitch when a goal goes in. No drawing of players here:
// this file only owns the stands.
import { VIEW } from './config.js';

const FAN_COLORS = [
  '#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#a78bfa',
  '#f8fafc', '#fb923c', '#2dd4bf', '#e879f9', '#facc15', '#93c5fd',
];

const CONFETTI_COLORS = ['#f2c94c', '#ef4444', '#3b82f6', '#22c55e', '#f8fafc', '#e879f9'];

export function createCrowd(random) {
  const dots = [];
  // Top stand and bottom stand, two rows each, skipping the scoreboard's middle strip.
  for (const band of [{ y0: 10, y1: 88 }, { y0: 648, y1: 706 }]) {
    for (let x = 16; x < VIEW.width - 8; x += 13) {
      for (let y = band.y0; y < band.y1; y += 15) {
        dots.push({
          x: x + random() * 6,
          y: y + random() * 5,
          color: FAN_COLORS[Math.floor(random() * FAN_COLORS.length)],
          phase: random() * Math.PI * 2,
        });
      }
    }
  }
  const confetti = [];
  let excitement = 0;

  function cheer() {
    excitement = 1;
    for (let i = 0; i < 220; i += 1) {
      confetti.push({
        x: 140 + random() * (VIEW.width - 280),
        y: 110 + random() * 260,
        vx: (random() - 0.5) * 90,
        vy: 40 + random() * 120,
        color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)],
        size: 3 + random() * 4,
        rot: random() * Math.PI,
        vr: (random() - 0.5) * 8,
        life: 2.2 + random() * 0.8,
      });
    }
  }

  function update(dt) {
    excitement = Math.max(0, excitement - dt * 0.35);
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const c = confetti[i];
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 60 * dt;
      c.rot += c.vr * dt;
      if (c.life <= 0 || c.y > VIEW.height) confetti.splice(i, 1);
    }
  }

  /** The crowd's bounce right now, 0 (still) to 1 (jumping): the game sets excitement. */
  function setExcitement(value) {
    excitement = Math.max(excitement, value);
  }

  function draw(context, time) {
    for (const d of dots) {
      const bounce = excitement * (3 + 3 * Math.abs(Math.sin(time * 6 + d.phase)));
      context.fillStyle = d.color;
      context.fillRect(d.x, d.y - bounce, 5, 5);
    }
  }

  /** Confetti falls over the pitch, so it is drawn after the pitch, not with the stands. */
  function drawConfetti(context) {
    for (const c of confetti) {
      context.save();
      context.translate(c.x, c.y);
      context.rotate(c.rot);
      context.globalAlpha = Math.min(1, c.life);
      context.fillStyle = c.color;
      context.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
      context.restore();
    }
    context.globalAlpha = 1;
  }

  return { update, draw, drawConfetti, cheer, setExcitement, get excitement() { return excitement; } };
}
