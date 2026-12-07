// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh match with both teams driven by the AI, so the frame is what a
// real game looks like and the same seed always gives the same frame. The goal scene
// plays until a goal actually happens (or, if the AI will not oblige, a shot is lined up
// by hand); the end scene plays a whole match through to full time.
import { STEP } from './config.js';
import { EVENT_GOAL } from './world.js';
import { SCREEN_MENU, SCREEN_OVER, SCREEN_PLAY } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 42;
const GOAL_LIMIT_SECONDS = 300;
const END_LIMIT_SECONDS = 600;

/** Step the demo forward `seconds`, or until `stop` says to stop. Returns the events seen. */
function playFor(match, seconds, stop) {
  let events = 0;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    events |= match.step(STEP, null, true);
    if (stop && stop(match.state, events)) break;
  }
  return events;
}

/**
 * Set `match` to the named scene (start, play, goal or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, match) {
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    match.reset(true);
    playFor(match, START_SECONDS);
    return { screen: SCREEN_MENU };
  }
  if (name === 'play') {
    match.reset(true);
    playFor(match, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    match.reset(true);
    let scored = false;
    playFor(match, GOAL_LIMIT_SECONDS, (state, events) => {
      if (events & EVENT_GOAL) { scored = true; return true; }
      return false;
    });
    if (!scored) {
      // The AI would not score: line up a shot by hand and play it in.
      const s = match.state;
      const shooter = s.home.find((p) => p.role === 'FW');
      s.ball.owner = null;
      s.ball.x = shooter.x;
      s.ball.y = shooter.y;
      s.ball.vx = 0;
      s.ball.vy = 0;
      match.doShoot(shooter);
      playFor(match, 5, (state2, events) => Boolean(events & EVENT_GOAL));
    }
    // A few frames into the celebration, so the ball is in the net and the banner is up.
    playFor(match, 0.5);
    return { screen: SCREEN_PLAY };
  }
  // end: a whole match, through to the final whistle (golden goal included).
  match.reset(true);
  playFor(match, END_LIMIT_SECONDS, (state) => state.phase === 'fulltime');
  return { screen: SCREEN_OVER };
}
