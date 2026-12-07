// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: menu, play, paused, full time, champion.
// The menu runs a live AI-vs-AI demo behind its panel; a tournament runs a semi-final
// and then a final against the winner of the other semi.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, DIFFICULTY, DIFFICULTY_ORDER, MATCH_LENGTHS, STEP } from './config.js';
import { createRandom } from './random.js';
import { TEAMS } from './teams.js';
import {
  ACTION_CONFIRM, ACTION_MENU_DOWN, ACTION_MENU_LEFT, ACTION_MENU_RIGHT,
  ACTION_MENU_UP, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, ACTION_TACKLE,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createCrowd } from './crowd.js';
import {
  EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, EVENT_PASS, EVENT_POST, EVENT_SAVE,
  EVENT_SHOT, EVENT_TACKLE, createMatch,
} from './world.js';
import {
  MENU_ROWS, SCREEN_CHAMPION, SCREEN_MENU, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const random = createRandom(seed);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const crowd = createCrowd(random);
const renderer = createRenderer(canvas, crowd);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

// ---- menu and tournament state ----
const menu = {
  mode: 'kickoff',
  teamIndex: 0,
  opponentIndex: 1,
  difficultyIndex: 1,
  lengthIndex: 0,
  row: 'mode',
};
const tournament = {
  active: false,
  stage: 'semi',
  finalOpponent: null,
  semiResult: '',
};

function matchConfig(homeIndex, awayIndex) {
  return {
    homeTeam: TEAMS[homeIndex],
    awayTeam: TEAMS[awayIndex],
    difficulty: DIFFICULTY_ORDER[menu.difficultyIndex],
    duration: MATCH_LENGTHS[menu.lengthIndex],
  };
}

let match = createMatch(random, matchConfig(menu.teamIndex, menu.opponentIndex));
let screen = SCREEN_MENU;
let best = readBest();

function ui() {
  return {
    mode: menu.mode,
    team: TEAMS[menu.teamIndex],
    opponentIndex: menu.opponentIndex,
    difficultyLabel: DIFFICULTY[DIFFICULTY_ORDER[menu.difficultyIndex]].label,
    length: MATCH_LENGTHS[menu.lengthIndex],
    menuRow: menu.row,
    best,
    muted: audio.muted,
    tournamentLabel: tournament.active
      ? `TOURNAMENT · ${tournament.stage === 'semi' ? 'SEMI-FINAL' : 'FINAL'}`
      : '',
    nextLabel: tournament.active && tournament.stage === 'semi'
      ? 'Enter — play the final  ·  Esc menu'
      : 'Enter play again  ·  Esc menu',
    teamName: TEAMS[menu.teamIndex].name,
    championLine: tournament.semiResult,
  };
}

function announce(message) {
  status.textContent = message;
}

function rebuildDemo() {
  match = createMatch(random, matchConfig(menu.teamIndex, menu.opponentIndex));
}

function cycleValue(row, dir) {
  if (row === 'mode') menu.mode = menu.mode === 'kickoff' ? 'tournament' : 'kickoff';
  else if (row === 'team') {
    menu.teamIndex = (menu.teamIndex + dir + TEAMS.length) % TEAMS.length;
    if (menu.opponentIndex === menu.teamIndex) {
      menu.opponentIndex = (menu.opponentIndex + 1) % TEAMS.length;
    }
    rebuildDemo();
  } else if (row === 'opponent') {
    do {
      menu.opponentIndex = (menu.opponentIndex + dir + TEAMS.length) % TEAMS.length;
    } while (menu.opponentIndex === menu.teamIndex);
    rebuildDemo();
  } else if (row === 'difficulty') {
    menu.difficultyIndex = (menu.difficultyIndex + dir + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length;
  } else if (row === 'length') {
    menu.lengthIndex = (menu.lengthIndex + dir + MATCH_LENGTHS.length) % MATCH_LENGTHS.length;
  }
  audio.click();
}

function visibleRows() {
  return MENU_ROWS.filter((r) => !(r === 'opponent' && menu.mode === 'tournament'));
}

function moveRow(dir) {
  const rows = visibleRows();
  const i = rows.indexOf(menu.row);
  menu.row = rows[(i + dir + rows.length) % rows.length];
  audio.click();
}

function startMatch() {
  audio.unlock();
  audio.click();
  if (menu.mode === 'tournament') {
    tournament.active = true;
    tournament.stage = 'semi';
    // Semi-final opponent: the next team round the list; the other two play the other semi.
    const others = TEAMS.map((_, i) => i).filter((i) => i !== menu.teamIndex);
    const semiOpponent = others[(seed + 1) % others.length];
    const otherSemi = others.filter((i) => i !== semiOpponent);
    const a = Math.floor(random() * 4);
    const b = Math.floor(random() * 4);
    const winner = a === b ? otherSemi[0] : (a > b ? otherSemi[0] : otherSemi[1]);
    tournament.finalOpponent = winner;
    tournament.semiResult = `Other semi: ${TEAMS[otherSemi[0]].name} ${a}–${b} ${TEAMS[otherSemi[1]].name}`;
    match = createMatch(random, matchConfig(menu.teamIndex, semiOpponent));
  } else {
    tournament.active = false;
    match = createMatch(random, matchConfig(menu.teamIndex, menu.opponentIndex));
  }
  screen = SCREEN_PLAY;
  announce(`Kick-off. ${TEAMS[menu.teamIndex].name} against ${match.state.away[0].team.name}.`);
}

function toMenu() {
  screen = SCREEN_MENU;
  tournament.active = false;
  rebuildDemo();
  announce('Menu.');
}

function handleMenuClick(logical) {
  const rects = renderer.menuRects(ui());
  for (const row of visibleRows()) {
    const r = rects[row];
    if (logical.x >= r.x && logical.x <= r.x + r.width && logical.y >= r.y && logical.y <= r.y + r.height) {
      if (row === 'start') { startMatch(); return; }
      menu.row = row;
      // Clicking the left third steps back, the right third steps forward, the middle selects.
      const third = (logical.x - r.x) / r.width;
      if (third < 0.33) cycleValue(row, -1);
      else if (third > 0.67) cycleValue(row, 1);
      else audio.click();
      return;
    }
  }
}

function handlePlayClick(logical) {
  const state = match.state;
  const c = state.controlled;
  if (!c) return;
  if (state.ball.owner === c) {
    // Click the pitch to shoot toward that spot.
    match.doShoot(c, logical.x, logical.y);
    audio.kick(0.9);
    crowd.setExcitement(0.4);
  } else {
    // Click a teammate to pass to them.
    let target = null;
    let bestD = 48;
    for (const mate of state.home) {
      if (mate === c || mate.role === 'GK') continue;
      const d = Math.hypot(mate.x - logical.x, mate.y - logical.y);
      if (d < bestD) { bestD = d; target = mate; }
    }
    if (target) match.doPass(c, target, false);
  }
}

function handleEvents(events) {
  const state = match.state;
  if (events & EVENT_GOAL) {
    audio.cheer();
    crowd.cheer();
    const scorer = state.scorer;
    announce(`Goal! ${scorer ? scorer.name : ''}. ${state.scoreHome} ${state.scoreAway}.`);
  }
  if (events & EVENT_SAVE) {
    audio.save();
    crowd.setExcitement(0.55);
  }
  if (events & EVENT_SHOT) audio.kick(0.8);
  if (events & EVENT_PASS) audio.kick(0.25);
  if (events & EVENT_TACKLE) audio.tackle();
  if (events & EVENT_POST) {
    audio.kick(0.5);
    crowd.setExcitement(0.4);
  }
  if (events & EVENT_KICKOFF) audio.whistle(false);
  if (events & EVENT_FULLTIME) {
    audio.whistle(true);
    const s = match.state;
    const won = s.scoreHome > s.scoreAway;
    const draw = s.scoreHome === s.scoreAway;
    const line = `${TEAMS[menu.teamIndex].name} ${s.scoreHome}–${s.scoreAway} ${s.away[0].team.name}`;
    if (tournament.active && tournament.stage === 'semi' && won) {
      tournament.semiResult = `Semi-final won ${s.scoreHome}–${s.scoreAway}. Final: ${TEAMS[tournament.finalOpponent].name}.`;
      saveBest(`🏆 Semi-final won ${s.scoreHome}–${s.scoreAway} — final next`);
      best = readBest();
    } else if (tournament.active && tournament.stage === 'final' && won) {
      saveBest(`🏆 CHAMPIONS — ${TEAMS[menu.teamIndex].name} won the Striker’s Cup ${s.scoreHome}–${s.scoreAway}`);
      best = readBest();
      screen = SCREEN_CHAMPION;
      announce(`Champions! ${line}.`);
      return;
    } else {
      saveBest(`Last match: ${line}${draw ? ' (draw)' : won ? ' — won' : ' — lost'}`);
      best = readBest();
    }
    screen = SCREEN_OVER;
    announce(`Full time. ${line}.`);
  }
}

function handleActions(actions) {
  if (actions & ACTION_MUTE) {
    audio.toggleMute();
    announce(audio.muted ? 'Muted.' : 'Sound on.');
  }
  if (screen === SCREEN_MENU) {
    if (actions & ACTION_MENU_UP) moveRow(-1);
    else if (actions & ACTION_MENU_DOWN) moveRow(1);
    if (actions & ACTION_MENU_LEFT) cycleValue(menu.row, -1);
    else if (actions & ACTION_MENU_RIGHT) cycleValue(menu.row, 1);
    if (actions & ACTION_CONFIRM) {
      if (menu.row === 'start') startMatch();
      else cycleValue(menu.row, 1);
    }
    if (input.takeClick()) {
      const m = input.mouse();
      handleMenuClick(renderer.toLogical(m.x, m.y));
    }
    return;
  }
  if (screen === SCREEN_PLAY) {
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
    if (input.takeClick()) {
      const m = input.mouse();
      handlePlayClick(renderer.toLogical(m.x, m.y));
    }
    return;
  }
  if (screen === SCREEN_PAUSED) {
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      if (actions & ACTION_CONFIRM) toMenu();
      else {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    return;
  }
  if (screen === SCREEN_OVER) {
    if (actions & ACTION_CONFIRM) {
      if (tournament.active && tournament.stage === 'semi' && match.state.scoreHome > match.state.scoreAway) {
        tournament.stage = 'final';
        match = createMatch(random, matchConfig(menu.teamIndex, tournament.finalOpponent));
        screen = SCREEN_PLAY;
        announce(`Final. ${TEAMS[menu.teamIndex].name} against ${TEAMS[tournament.finalOpponent].name}.`);
      } else {
        startMatch();
      }
    } else if (actions & ACTION_PAUSE) toMenu();
    return;
  }
  if (screen === SCREEN_CHAMPION) {
    if (actions & (ACTION_CONFIRM | ACTION_PAUSE)) toMenu();
  }
}

function stepGame(actions) {
  const mv = input.move();
  const state = match.state;
  const c = state.controlled;
  const mouse = input.mouse();
  const logical = renderer.toLogical(mouse.x, mouse.y);
  const inputState = {
    mx: mv.x,
    my: mv.y,
    sprint: input.sprinting(),
    pass: Boolean(actions & ACTION_PASS),
    shoot: Boolean(actions & ACTION_SHOOT),
    tackle: Boolean(actions & ACTION_TACKLE),
    aimX: undefined,
    aimY: undefined,
    passTarget: null,
  };
  // A mouse click while carrying the ball shoots toward the click; the world aims there.
  if (c && state.ball.owner === c && mouse.down) {
    inputState.aimX = logical.x;
    inputState.aimY = logical.y;
  }
  const events = match.step(STEP, inputState, false);
  handleEvents(events);
}

function runShot(name) {
  const scene = stageShot(name, match);
  screen = scene.screen;
  // The staged goal scene never runs the live event handler, so fire its crowd here.
  if (name === 'goal') crowd.cheer();
  if (name === 'play' || name === 'end') crowd.setExcitement(0.25);
  let painted = 0;
  function paint() {
    renderer.draw(match.state, screen, ui(), STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    crowd.update(Math.min(accumulator, MAX_FRAME));
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_MENU) {
      while (accumulator >= STEP) {
        match.step(STEP, null, true);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      // One-shot presses act on the first step only, not on every catch-up step.
      let firstStep = true;
      while (accumulator >= STEP) {
        stepGame(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match.state, screen, ui(), STEP);
  }
  requestAnimationFrame(frame);
}

// For play-testing from a console or a script: the live match and its screen.
window.__strikers = { get match() { return match; }, get screen() { return screen; }, menu, tournament };

if (shot) runShot(shot);
else runGame();
