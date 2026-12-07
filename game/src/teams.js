// The four clubs of the Striker's Cup. All names, kits and players are original:
// no real club, player or sponsor appears anywhere in the game.
import { PITCH, PITCH_CX, PITCH_CY } from './config.js';

export const TEAMS = [
  {
    id: 'harbor',
    name: 'Harbor City',
    short: 'HAR',
    color: '#2563eb',
    trim: '#dbeafe',
    names: ['M. Okafor', 'T. Lindqvist', 'R. Duarte', 'K. Adeyemi', 'S. Moreau', 'J. Ferreira'],
  },
  {
    id: 'ember',
    name: 'Ember Rovers',
    short: 'EMB',
    color: '#dc2626',
    trim: '#fee2e2',
    names: ['D. Kovac', 'L. Marchetti', 'A. Haddad', 'P. Novak', 'C. Fontaine', 'E. Osei'],
  },
  {
    id: 'jade',
    name: 'Jade United',
    short: 'JAD',
    color: '#059669',
    trim: '#d1fae5',
    names: ['H. Tanaka', 'W. Boateng', 'N. Petrov', 'O. Gallagher', 'F. Almeida', 'Y. Nakamura'],
  },
  {
    id: 'golden',
    name: 'Golden Coast',
    short: 'GLD',
    color: '#d97706',
    trim: '#fef3c7',
    names: ['B. Castillo', 'I. Mensah', 'V. Rossi', 'Q. Adebayo', 'L. Bergström', 'S. Diallo'],
  },
];

/** Shirt numbers and roles for a six-a-side team: keeper, two defenders, two midfielders, a striker. */
export const ROLES = ['GK', 'DF', 'DF', 'MF', 'MF', 'FW'];
export const NUMBERS = [1, 2, 4, 6, 8, 10];

/**
 * Where each role stands at kick-off, as a fraction across the pitch from its own goal
 * (x) and down the pitch (y). The away team mirrors these.
 */
const SPOTS = [
  { x: 0.04, y: 0.5 },
  { x: 0.24, y: 0.26 },
  { x: 0.24, y: 0.74 },
  { x: 0.46, y: 0.3 },
  { x: 0.46, y: 0.7 },
  { x: 0.64, y: 0.5 },
];

/** Build the six players of one team. `attacksRight` is true for the home side. */
export function buildTeam(team, attacksRight) {
  const players = [];
  for (let i = 0; i < 6; i += 1) {
    const spot = SPOTS[i];
    const fx = attacksRight ? spot.x : 1 - spot.x;
    players.push({
      index: i,
      role: ROLES[i],
      number: NUMBERS[i],
      name: team.names[i],
      team,
      home: attacksRight,
      x: PITCH.x + fx * PITCH.width,
      y: PITCH.y + spot.y * PITCH.height,
      vx: 0,
      vy: 0,
      faceX: attacksRight ? 1 : -1,
      faceY: 0,
      stamina: 100,
      tackleTimer: 0,
      trapTimer: 0,
      controlled: false,
    });
  }
  return players;
}

/** The spot a role drifts back to when its team has no shape to hold (kick-off reset). */
export function homeSpot(player, attacksRight) {
  const spot = SPOTS[player.index];
  const fx = attacksRight ? spot.x : 1 - spot.x;
  return { x: PITCH.x + fx * PITCH.width, y: PITCH.y + spot.y * PITCH.height };
}

export { PITCH_CX, PITCH_CY };
