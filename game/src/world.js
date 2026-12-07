// The match itself: no drawing and no browser in it. Eleven... six-a-side, top-down:
// two teams, a ball with real momentum, dribbling, passing, shooting, tackling, stamina,
// goalkeepers that dive, a clock, and a match that can end. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react (sound, crowd,
// banner) without the world knowing about screens.
import {
  BALL, DIFFICULTY, GOAL, GOLDEN_GOAL_SECONDS, PITCH, PITCH_BOTTOM, PITCH_CX,
  PITCH_CY, PITCH_RIGHT, PLAYER, STEP,
} from './config.js';
import { buildTeam, homeSpot } from './teams.js';
import { clamp, dist } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_SHOT = 4;
export const EVENT_PASS = 8;
export const EVENT_TACKLE = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_FULLTIME = 64;
export const EVENT_KICKOFF = 128;
export const EVENT_POST = 256;

const GOAL_TOP = PITCH_CY - GOAL.half;
const GOAL_BOTTOM = PITCH_CY + GOAL.half;

function freshStats() {
  return { shots: 0, onTarget: 0, passes: 0, passesOk: 0, tackles: 0, saves: 0, fouls: 0 };
}

export function createMatch(random, config) {
  const diff = DIFFICULTY[config.difficulty] ?? DIFFICULTY.pro;
  const homeTeam = config.homeTeam;
  const awayTeam = config.awayTeam;
  const duration = config.duration;

  const state = {
    home: buildTeam(homeTeam, true),
    away: buildTeam(awayTeam, false),
    ball: { x: PITCH_CX, y: PITCH_CY, vx: 0, vy: 0, owner: null, lastTouch: null, spin: 0 },
    clock: 0,
    duration,
    phase: 'kickoff',
    phaseTimer: 1.0,
    goldenGoal: false,
    goldenTimer: 0,
    scoreHome: 0,
    scoreAway: 0,
    kickoffHome: true,
    controlled: null,
    scorer: null,
    banner: '',
    bannerTimer: 0,
    statsHome: freshStats(),
    statsAway: freshStats(),
    possessionHome: 0,
    possessionAway: 0,
    shotTrail: [],
  };

  function statsOf(player) {
    return player.home ? state.statsHome : state.statsAway;
  }

  function resetPositions(kickoffHome) {
    for (const p of state.home) {
      const s = homeSpot(p, true);
      p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0;
      p.faceX = 1; p.faceY = 0; p.stamina = 100; p.tackleTimer = 0; p.trapTimer = 0;
    }
    for (const p of state.away) {
      const s = homeSpot(p, false);
      p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0;
      p.faceX = -1; p.faceY = 0; p.stamina = 100; p.tackleTimer = 0; p.trapTimer = 0;
    }
    state.ball.x = PITCH_CX;
    state.ball.y = PITCH_CY;
    state.ball.vx = 0;
    state.ball.vy = 0;
    const kicker = (kickoffHome ? state.home : state.away).find((p) => p.role === 'FW');
    kicker.x = PITCH_CX + (kickoffHome ? -16 : 16);
    kicker.y = PITCH_CY;
    state.ball.owner = kicker;
    state.ball.lastTouch = kicker;
    state.controlled = null;
  }

  function reset(kickoffHome) {
    state.kickoffHome = kickoffHome;
    resetPositions(kickoffHome);
    state.phase = 'kickoff';
    state.phaseTimer = 1.0;
    state.banner = '';
    state.bannerTimer = 0;
    state.scorer = null;
  }

  function teamOf(player) {
    return player.home ? state.home : state.away;
  }
  function otherTeam(player) {
    return player.home ? state.away : state.home;
  }
  function goalXFor(player) {
    return player.home ? PITCH_RIGHT : PITCH.x;
  }
  function ownGoalX(player) {
    return player.home ? PITCH.x : PITCH_RIGHT;
  }

  function nearestTo(list, x, y, exclude) {
    let best = null;
    let bestD = Infinity;
    for (const p of list) {
      if (p === exclude) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return { player: best, dist: bestD };
  }

  function speedOf(p, sprinting) {
    const tired = 0.78 + 0.22 * (p.stamina / 100);
    let speed = PLAYER.speed * tired;
    if (sprinting && p.stamina > 5) speed = PLAYER.sprintSpeed * tired;
    if (p.role === 'GK') speed *= 0.94;
    return speed;
  }

  function movePlayer(p, tx, ty, dt, sprinting) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 2) { p.vx *= 0.8; p.vy *= 0.8; return; }
    const speed = speedOf(p, sprinting);
    p.vx = (dx / d) * speed;
    p.vy = (dy / d) * speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.faceX = dx / d;
    p.faceY = dy / d;
    if (sprinting && d > 4) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
    p.x = clamp(p.x, PITCH.x + 4, PITCH_RIGHT - 4);
    p.y = clamp(p.y, PITCH.y + 4, PITCH_BOTTOM - 4);
  }

  function movePlayerDir(p, mx, my, dt, sprinting) {
    if (mx === 0 && my === 0) {
      p.vx *= 0.7; p.vy *= 0.7;
      p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
      return;
    }
    const speed = speedOf(p, sprinting) * (state.ball.owner === p ? 0.93 : 1);
    p.vx = mx * speed;
    p.vy = my * speed;
    p.x = clamp(p.x + p.vx * dt, PITCH.x + 4, PITCH_RIGHT - 4);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + 4, PITCH_BOTTOM - 4);
    p.faceX = mx;
    p.faceY = my;
    if (sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
  }

  /** A kick: the ball leaves the foot with a direction and speed, and is free. */
  function kickBall(p, tx, ty, speed) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const s = Math.min(speed, BALL.maxSpeed);
    state.ball.vx = (dx / d) * s;
    state.ball.vy = (dy / d) * s;
    state.ball.owner = null;
    state.ball.lastTouch = p;
    p.trapTimer = 0.25;
  }

  /** Pick the best teammate to pass to: forward progress, alignment, and openness. */
  function pickPassTarget(passer) {
    const mates = teamOf(passer).filter((p) => p !== passer && p.role !== 'GK');
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const align = (dx * passer.faceX + dy * passer.faceY) / d;
      const forward = passer.home ? dx / d : -dx / d;
      const nearestFoe = nearestTo(otherTeam(passer), mate.x, mate.y).dist;
      const openness = Math.min(nearestFoe, 220) / 220;
      const score = align * 1.4 + forward * 0.9 + openness * 1.6 - d / 900;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return best;
  }

  function doPass(passer, target, through) {
    if (!target) target = pickPassTarget(passer);
    if (!target) return false;
    const lead = through ? 0.55 : 0.28;
    const tx = target.x + target.vx * lead;
    const ty = target.y + target.vy * lead;
    const d = dist(passer.x, passer.y, tx, ty);
    const err = (random() - 0.5) * diff.passError;
    kickBall(passer, tx + err, ty + (random() - 0.5) * diff.passError, clamp(280 + d * 0.85, 300, PLAYER.passSpeed));
    statsOf(passer).passes += 1;
    return true;
  }

  function doShoot(shooter, aimX, aimY) {
    const gx = goalXFor(shooter);
    const gy = aimY !== undefined ? aimY : PITCH_CY + (random() - 0.5) * (GOAL.half * 1.2);
    const ax = aimX !== undefined ? aimX : gx;
    const d = dist(shooter.x, shooter.y, gx, PITCH_CY);
    const err = (random() - 0.5) * diff.shotError * (shooter === state.controlled ? 0.7 : 1);
    const tired = 0.85 + 0.15 * (shooter.stamina / 100);
    kickBall(shooter, ax, gy + err, clamp(PLAYER.shotSpeed * tired * (0.8 + Math.min(d / 700, 0.35)), 420, BALL.maxSpeed));
    const stats = statsOf(shooter);
    stats.shots += 1;
    // On target: the shot was aimed inside the mouth (before its error).
    if (Math.abs(gy - PITCH_CY) < GOAL.half - 4) stats.onTarget += 1;
    return EVENT_SHOT;
  }

  function doTackle(tackler) {
    if (tackler.tackleTimer > 0) return 0;
    tackler.tackleTimer = PLAYER.tackleCooldown;
    const carrier = state.ball.owner;
    if (!carrier || carrier.home === tackler.home) return 0;
    if (dist(tackler.x, tackler.y, carrier.x, carrier.y) > PLAYER.tackleRange + 6) return 0;
    const chance = 0.52 + 0.2 * (tackler.stamina / 100) - 0.12 * (carrier.stamina / 100);
    statsOf(tackler).tackles += 1;
    if (random() < chance) {
      // Won it: the ball pops loose toward the tackler's own half.
      const dir = tackler.home ? 1 : -1;
      state.ball.owner = null;
      state.ball.vx = dir * 160 + (random() - 0.5) * 120;
      state.ball.vy = (random() - 0.5) * 200;
      state.ball.lastTouch = tackler;
      carrier.trapTimer = 0.5;
      return EVENT_TACKLE;
    }
    // Missed: the tackler stumbles a beat, the carrier keeps it.
    tackler.trapTimer = 0.35;
    return 0;
  }

  /** Goalkeeper positioning and diving, called for each keeper every step. */
  function keeperThink(gk, dt) {
    const ball = state.ball;
    const gx = ownGoalX(gk);
    const lineX = gk.home ? gx + 26 : gx - 26;
    const ballComing = ball.owner === null && Math.abs(ball.vx) > 240 &&
      ((gk.home && ball.vx < 0) || (!gk.home && ball.vx > 0));
    if (ballComing) {
      // Dive at where the ball will cross the line.
      const time = Math.abs((gx - ball.x) / (ball.vx || 1));
      const interceptY = clamp(ball.y + ball.vy * time, GOAL_TOP - 20, GOAL_BOTTOM + 20);
      if (Math.abs(ball.x - gx) < 260) {
        movePlayer(gk, lineX + (gk.home ? 14 : -14), interceptY, dt, true);
        return;
      }
    }
    // Otherwise hold the line, tracking the ball and staying goal-side.
    const trackY = clamp(ball.y, GOAL_TOP - 46, GOAL_BOTTOM + 46);
    movePlayer(gk, lineX, trackY, dt, false);
  }

  /** One AI brain for an outfield player. Decisions are gated by a reaction timer so the
   * AI thinks in beats (per its difficulty) instead of deciding sixty times a second. */
  function aiThink(p, dt) {
    const ball = state.ball;
    const carrier = ball.owner;
    const myTeamHasIt = carrier !== null && carrier.home === p.home;
    const goalX = goalXFor(p);
    const goalDist = dist(p.x, p.y, goalX, PITCH_CY);
    p.think = (p.think ?? 0) - dt;
    const deciding = p.think <= 0;
    if (deciding) p.think = diff.aiReact + random() * 0.25;

    if (carrier === p) {
      // I have the ball: drive at goal, pass under pressure, shoot in range.
      const foe = nearestTo(otherTeam(p), p.x, p.y);
      if (deciding && goalDist < 320 && Math.abs(p.y - PITCH_CY) < 190 && random() < 0.55) {
        return doShoot(p);
      }
      if (deciding && foe.dist < 58) {
        const target = pickPassTarget(p);
        if (target && random() < 0.8) {
          doPass(p, target, random() < 0.35);
          return EVENT_PASS;
        }
      }
      // Dribble: toward goal, steering away from the nearest defender.
      let tx = goalX + (p.home ? -70 : 70);
      let ty = PITCH_CY + (p.y - PITCH_CY) * 0.55;
      if (foe.dist < 110) {
        const away = p.y < foe.player.y ? -1 : 1;
        ty = clamp(p.y + away * 90, PITCH.y + 30, PITCH_BOTTOM - 30);
        tx = p.x + (p.home ? 60 : -60);
      }
      movePlayer(p, tx, ty, dt, foe.dist < 130 && p.stamina > 25);
      return 0;
    }

    if (carrier === null) {
      // Loose ball: the two nearest chase it, the rest hold shape.
      const mates = teamOf(p);
      const sorted = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      if ((sorted[0] === p || sorted[1] === p) && p.role !== 'GK') {
        movePlayer(p, ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12, dt, true);
      } else {
        holdShape(p, dt);
      }
      return 0;
    }

    if (myTeamHasIt) {
      // Support the carrier: spread out, make runs, stay onside of the ball.
      const spot = supportSpot(p, carrier);
      movePlayer(p, spot.x, spot.y, dt, false);
      return 0;
    }

    // Defending: the nearest presses, the next contains, the rest go goal-side.
    const mates = teamOf(p);
    const sorted = [...mates].filter((m) => m.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y));
    if (sorted[0] === p) {
      movePlayer(p, carrier.x, carrier.y, dt, true);
      if (deciding && dist(p.x, p.y, carrier.x, carrier.y) < PLAYER.tackleRange && random() < 0.45) {
        return doTackle(p);
      }
    } else if (sorted[1] === p) {
      movePlayer(p, carrier.x + (p.home ? -70 : 70), clamp(carrier.y, PITCH.y + 40, PITCH_BOTTOM - 40), dt, false);
    } else {
      holdShape(p, dt);
    }
    return 0;
  }

  function holdShape(p, dt) {
    const ball = state.ball;
    const spot = homeSpot(p, p.home);
    // Drift the shape toward the ball a little, so the team stays compact.
    const pull = 0.35;
    const tx = spot.x + (ball.x - PITCH_CX) * pull * 0.5;
    const ty = spot.y + (ball.y - PITCH_CY) * pull * 0.5;
    movePlayer(p, tx, ty, dt, false);
  }

  function supportSpot(p, carrier) {
    // Spread across the pitch ahead of the carrier, one runner beyond it.
    const ahead = p.home ? 1 : -1;
    const lane = (p.index % 2 === 0 ? -1 : 1) * 150;
    let tx = clamp(carrier.x + ahead * (120 + p.index * 45), PITCH.x + 60, PITCH_RIGHT - 60);
    let ty = clamp(PITCH_CY + lane + (p.index - 2) * 30, PITCH.y + 40, PITCH_BOTTOM - 40);
    if (p.role === 'FW') {
      tx = clamp(carrier.x + ahead * 260, PITCH.x + 60, PITCH_RIGHT - 60);
      ty = clamp(PITCH_CY + (carrier.y > PITCH_CY ? -120 : 120), PITCH.y + 40, PITCH_BOTTOM - 40);
    }
    return { x: tx, y: ty };
  }

  function updateControlled() {
    const carrier = state.ball.owner;
    const mine = state.home;
    if (carrier && carrier.home) {
      if (carrier.role !== 'GK') state.controlled = carrier;
      return;
    }
    // Defending or loose: nearest outfield player to the ball, with hysteresis so the
    // control does not flicker between two players.
    let best = null;
    let bestD = Infinity;
    for (const p of mine) {
      if (p.role === 'GK') continue;
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (!best) return;
    if (!state.controlled || state.controlled.role === 'GK') state.controlled = best;
    else {
      const curD = dist(state.controlled.x, state.controlled.y, state.ball.x, state.ball.y);
      if (bestD < curD - 28) state.controlled = best;
    }
  }

  function stepBall(dt) {
    const ball = state.ball;
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.faceX * 16;
      ball.y = o.y + o.faceY * 16;
      ball.vx = o.vx;
      ball.vy = o.vy;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    ball.spin += Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy) * dt * 0.02;

    // Goal posts: small circles the ball bounces off.
    let events = 0;
    for (const gx of [PITCH.x, PITCH_RIGHT]) {
      for (const gy of [GOAL_TOP, GOAL_BOTTOM]) {
        const d = dist(ball.x, ball.y, gx, gy);
        if (d < BALL.radius + GOAL.postR && d > 0.01) {
          const nx = (ball.x - gx) / d;
          const ny = (ball.y - gy) / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            ball.vx *= 0.7;
            ball.vy *= 0.7;
            events |= EVENT_POST;
          }
          ball.x = gx + nx * (BALL.radius + GOAL.postR);
          ball.y = gy + ny * (BALL.radius + GOAL.postR);
        }
      }
    }

    // Goal! The ball crossed the line inside the mouth.
    if (ball.x < PITCH.x - 2 && ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) return goalScored(false);
    if (ball.x > PITCH_RIGHT + 2 && ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) return goalScored(true);

    // Otherwise the ball stays in: bounce off the lines and the netting behind the goals.
    if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.55; }
    if (ball.y > PITCH_BOTTOM - BALL.radius) { ball.y = PITCH_BOTTOM - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.55; }
    if (ball.x < PITCH.x + BALL.radius) {
      if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) {
        // Behind the goal line but outside the mouth: the netting stops it.
        ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.4;
      } else {
        ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.55;
      }
    }
    if (ball.x > PITCH_RIGHT - BALL.radius) {
      if (ball.y > GOAL_TOP && ball.y < GOAL_BOTTOM) {
        ball.x = PITCH_RIGHT - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.4;
      } else {
        ball.x = PITCH_RIGHT - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.55;
      }
    }
    return events;
  }

  function goalScored(homeScored) {
    if (homeScored) state.scoreHome += 1;
    else state.scoreAway += 1;
    const scorer = state.ball.lastTouch;
    state.scorer = scorer;
    state.phase = 'goal';
    state.phaseTimer = 2.8;
    state.banner = 'GOAL!';
    state.bannerTimer = 2.8;
    state.ball.vx *= 0.25;
    state.ball.vy *= 0.25;
    return EVENT_GOAL;
  }

  function tryTrap() {
    const ball = state.ball;
    if (ball.owner) return 0;
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    if (speed > BALL.trapSpeed) {
      // A fast ball can still be saved by a diving keeper — but only a ball actually
      // travelling toward that keeper's goal, not a pass across the box.
      for (const gk of [...state.home, ...state.away].filter((p) => p.role === 'GK')) {
        const towardGoal = (gk.home && ball.vx < -60) || (!gk.home && ball.vx > 60);
        if (towardGoal && dist(gk.x, gk.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 6) {
          deflectSave(gk);
          return EVENT_SAVE;
        }
      }
      return 0;
    }
    let best = null;
    let bestD = Infinity;
    for (const p of [...state.home, ...state.away]) {
      if (p.trapTimer > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < BALL.controlRadius + 4 && d < bestD) { bestD = d; best = p; }
    }
    if (best) {
      const prev = ball.lastTouch;
      if (prev && prev.home === best.home && prev !== best) {
        // A pass that reached a teammate: count it completed.
        statsOf(prev).passesOk += 1;
      }
      ball.owner = best;
      ball.lastTouch = best;
      ball.vx = 0;
      ball.vy = 0;
    }
    return 0;
  }

  function deflectSave(gk) {
    const ball = state.ball;
    const dir = gk.home ? 1 : -1;
    ball.vx = dir * (260 + random() * 220);
    ball.vy = (random() - 0.5) * 520;
    ball.owner = null;
    ball.lastTouch = gk;
    gk.trapTimer = 0.4;
    statsOf(gk).saves += 1;
  }

  function endMatch() {
    state.phase = 'fulltime';
    state.banner = '';
    return EVENT_FULLTIME | EVENT_WHISTLE;
  }

  /**
   * One fixed step. `input` is the user's move vector and one-shot flags (or null for a
   * demo, where both teams are AI). Returns EVENT_* flags.
   */
  function step(dt, input, demo) {
    let events = 0;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    for (const p of [...state.home, ...state.away]) {
      if (p.tackleTimer > 0) p.tackleTimer -= dt;
      if (p.trapTimer > 0) p.trapTimer -= dt;
    }

    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'play';
        events |= EVENT_KICKOFF;
      }
      return events;
    }
    if (state.phase === 'goal') {
      // Celebration: the ball rests in the net while the crowd goes wild.
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        if (state.goldenGoal) return endMatch();
        // The team that conceded restarts with the kick-off.
        reset(!(state.scorer && state.scorer.home));
      }
      return events;
    }
    if (state.phase === 'fulltime') return events;

    // Play: the clock runs, the ball moves, everyone plays.
    state.clock += dt;
    if (state.goldenGoal) {
      state.goldenTimer -= dt;
      if (state.goldenTimer <= 0) return endMatch();
    } else if (state.clock >= state.duration) {
      if (state.scoreHome === state.scoreAway) {
        state.goldenGoal = true;
        state.goldenTimer = GOLDEN_GOAL_SECONDS;
        state.banner = 'GOLDEN GOAL';
        state.bannerTimer = 2.5;
        state.clock = state.duration;
      } else {
        return endMatch();
      }
    }

    const carrier = state.ball.owner;
    if (carrier) {
      if (carrier.home) state.possessionHome += dt;
      else state.possessionAway += dt;
    }

    // The user's player, or the AI, moves each outfield player.
    if (!demo) updateControlled();
    for (const p of [...state.home, ...state.away]) {
      if (p.role === 'GK') { keeperThink(p, dt); continue; }
      if (!demo && p === state.controlled) continue; // driven by input below
      events |= aiThink(p, dt);
    }
    if (!demo && state.controlled && input) {
      const c = state.controlled;
      movePlayerDir(c, input.mx, input.my, dt, input.sprint);
      if (input.pass) {
        if (state.ball.owner === c) {
          const target = input.passTarget ?? null;
          if (doPass(c, target, false)) events |= EVENT_PASS;
        }
      }
      if (input.shoot && state.ball.owner === c) {
        events |= doShoot(c, input.aimX, input.aimY);
      }
      if (input.tackle) events |= doTackle(c);
    }

    events |= stepBall(dt);
    // A goal ends the step early: the celebration phase takes over.
    if (state.phase === 'goal') return events;
    events |= tryTrap();
    // Keeper distribution: a keeper holding the ball plays it out quickly.
    for (const gk of [...state.home, ...state.away].filter((p) => p.role === 'GK')) {
      if (state.ball.owner === gk && gk.trapTimer <= 0) {
        gk.trapTimer = 0.8;
        doPass(gk, null, false);
        events |= EVENT_PASS;
      }
    }
    // Record a short trail so the renderer can draw the ball's motion.
    state.shotTrail.push({ x: state.ball.x, y: state.ball.y });
    if (state.shotTrail.length > 14) state.shotTrail.shift();
    return events;
  }

  reset(true);
  return {
    state,
    reset,
    step,
    doPass,
    doShoot,
    doTackle,
    pickPassTarget,
    nearestTo,
    goalScored,
  };
}
