// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The pitch sits between two stands of crowd, like a small stadium at night.
export const VIEW = { width: 1280, height: 720 };

/** The pitch rectangle, in logical pixels. */
export const PITCH = { x: 96, y: 108, width: 1088, height: 504 };
export const PITCH_RIGHT = PITCH.x + PITCH.width;
export const PITCH_BOTTOM = PITCH.y + PITCH.height;
export const PITCH_CX = PITCH.x + PITCH.width / 2;
export const PITCH_CY = PITCH.y + PITCH.height / 2;

/** Goal mouth: half-height of the opening, and how deep the net hangs behind the line. */
export const GOAL = { half: 72, depth: 24, postR: 5 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const BALL = {
  radius: 7,
  /** Ball speed lost per second while rolling. */
  friction: 0.55,
  /** Fastest a shot may travel. */
  maxSpeed: 1020,
  /** Below this speed a nearby player traps the ball. */
  trapSpeed: 260,
  /** How close a player must be to trap or dribble the ball. */
  controlRadius: 20,
};

export const PLAYER = {
  radius: 11,
  /** Base running speed, px/s, before stamina and difficulty scale it. */
  speed: 205,
  sprintSpeed: 272,
  /** Seconds of sprinting a full stamina bar buys. */
  staminaDrain: 26,
  staminaRegen: 13,
  /** A tackle only works this close to the carrier. */
  tackleRange: 30,
  tackleCooldown: 0.9,
  /** Passes and shots leave the foot at most this fast. */
  passSpeed: 640,
  shotSpeed: 880,
};

/** Match lengths offered on the menu, in seconds of play. */
export const MATCH_LENGTHS = [120, 240];

/** Golden-goal overtime after a drawn match, in seconds. */
export const GOLDEN_GOAL_SECONDS = 60;

/** What each difficulty changes for the AI side (and its goalkeeper). */
export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiSpeed: 0.88, aiReact: 0.55, shotError: 46, gkReach: 52, passError: 34 },
  pro: { label: 'Pro', aiSpeed: 0.97, aiReact: 0.3, shotError: 30, gkReach: 66, passError: 22 },
  world: { label: 'World Class', aiSpeed: 1.06, aiReact: 0.16, shotError: 18, gkReach: 80, passError: 12 },
};
export const DIFFICULTY_ORDER = ['amateur', 'pro', 'world'];

export const PALETTE = {
  backdrop: '#0b1020',
  stand: '#141a2e',
  standLine: '#232c49',
  boardA: '#1d2b52',
  boardB: '#7a1f2b',
  boardText: '#f5f0dc',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  goalNet: 'rgba(255,255,255,0.55)',
  ball: '#f8fafc',
  ballMark: '#1f2937',
  shadow: 'rgba(0,0,0,0.30)',
  text: '#eef1f5',
  muted: '#aab3c5',
  gold: '#f2c94c',
  panel: 'rgba(13,18,36,0.94)',
  panelEdge: '#3b4a73',
  accent: '#f2c94c',
  danger: '#e5534b',
  home: '#2563eb',
  away: '#dc2626',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'strikers-cup.best';
