// Drawing only: the match state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The stadium (stands, boards, pitch), the players, the ball, the scoreboard and
// every menu panel are drawn here; the rules live in world.js.
import {
  FONT, GOAL, PALETTE, PITCH, PITCH_BOTTOM, PITCH_CX, PITCH_CY, PITCH_RIGHT, VIEW,
} from './config.js';
import { TEAMS } from './teams.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_CHAMPION = 'champion';

const GOAL_TOP = PITCH_CY - GOAL.half;
const GOAL_BOTTOM = PITCH_CY + GOAL.half;
const BOARDS = ['STRIKER’S CUP', 'TOP CORNER COLA', 'PIXEL BOOTS', 'MAKE.FUN', 'NIGHT LEAGUE', 'GOLDEN GOAL ENERGY'];

/** Menu rows, in the order they are drawn and navigated. */
export const MENU_ROWS = ['mode', 'team', 'opponent', 'difficulty', 'length', 'start'];

export function createRenderer(canvas, crowd) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let time = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function plainText(value, x, y, size, color, align, baseline) {
    if (!fonts.has(`p${size}`)) fonts.set(`p${size}`, `${size}px ${FONT}`);
    context.font = fonts.get(`p${size}`);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
  }

  function drawStands() {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, VIEW.width, PITCH.y - 14);
    context.fillRect(0, PITCH_BOTTOM + 14, VIEW.width, VIEW.height - PITCH_BOTTOM - 14);
    // Advertising boards between the stands and the pitch.
    const boards = [0, 1, 2, 3, 4, 5];
    const bw = VIEW.width / boards.length;
    for (let i = 0; i < boards.length; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.boardA : PALETTE.boardB;
      context.fillRect(i * bw, PITCH.y - 14, bw - 2, 14);
      context.fillRect(i * bw, PITCH_BOTTOM, bw - 2, 14);
      context.fillStyle = PALETTE.boardText;
      plainText(BOARDS[i], i * bw + bw / 2, PITCH.y - 3, 10, PALETTE.boardText, 'center', 'alphabetic');
      plainText(BOARDS[(i + 3) % boards.length], i * bw + bw / 2, PITCH_BOTTOM + 11, 10, PALETTE.boardText, 'center', 'alphabetic');
    }
    crowd.draw(context, time);
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 11;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH_CX, PITCH.y);
    context.lineTo(PITCH_CX, PITCH_BOTTOM);
    context.stroke();
    context.beginPath();
    context.arc(PITCH_CX, PITCH_CY, 62, 0, Math.PI * 2);
    context.stroke();
    circle(PITCH_CX, PITCH_CY, 3, PALETTE.line);
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH_RIGHT;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), PITCH_CY - 150, 150, 300);
      context.strokeRect(Math.min(x0, x0 + dir * 62), PITCH_CY - 92, 62, 184);
      context.beginPath();
      context.arc(x0 + dir * 150, PITCH_CY, 78, side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      context.stroke();
      // Penalty spot.
      circle(x0 + dir * 104, PITCH_CY, 3, PALETTE.line);
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH_BOTTOM]) {
        context.beginPath();
        context.arc(side === 0 ? PITCH.x : PITCH_RIGHT, cy, 12, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // Goals with nets, hanging behind each line.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.x : PITCH_RIGHT;
      const dir = side === 0 ? -1 : 1;
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(Math.min(x0, x0 + dir * GOAL.depth), GOAL_TOP, GOAL.depth, GOAL_BOTTOM - GOAL_TOP);
      context.strokeStyle = PALETTE.goalNet;
      context.lineWidth = 1;
      for (let y = GOAL_TOP; y <= GOAL_BOTTOM; y += 9) {
        context.beginPath();
        context.moveTo(x0, y);
        context.lineTo(x0 + dir * GOAL.depth, y);
        context.stroke();
      }
      for (let x = 0; x <= GOAL.depth; x += 9) {
        context.beginPath();
        context.moveTo(x0 + dir * x, GOAL_TOP);
        context.lineTo(x0 + dir * x, GOAL_BOTTOM);
        context.stroke();
      }
      context.strokeStyle = PALETTE.line;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x0, GOAL_TOP);
      context.lineTo(x0 + dir * GOAL.depth, GOAL_TOP);
      context.lineTo(x0 + dir * GOAL.depth, GOAL_BOTTOM);
      context.lineTo(x0, GOAL_BOTTOM);
      context.stroke();
      context.fillStyle = PALETTE.ball;
      circle(x0, GOAL_TOP, GOAL.postR, PALETTE.ball);
      circle(x0, GOAL_BOTTOM, GOAL.postR, PALETTE.ball);
    }
  }

  function drawPlayers(state, controlled) {
    for (const p of [...state.away, ...state.home]) {
      // Shadow.
      context.fillStyle = PALETTE.shadow;
      context.beginPath();
      context.ellipse(p.x + 2, p.y + 9, 11, 4, 0, 0, Math.PI * 2);
      context.fill();
      // Body: kit colour with a trim ring, number on the shirt.
      circle(p.x, p.y, 11, p.team.color);
      context.strokeStyle = p.team.trim;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x, p.y, 11, 0, Math.PI * 2);
      context.stroke();
      text(String(p.number), p.x, p.y + 4, 11, '#ffffff', 'center');
      // Facing tick.
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(p.x + p.faceX * 15, p.y + p.faceY * 15);
      context.stroke();
      // The controlled player gets a gold ring and a marker.
      if (p === controlled) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, 16, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(p.x, p.y - 26);
        context.lineTo(p.x - 6, p.y - 35);
        context.lineTo(p.x + 6, p.y - 35);
        context.closePath();
        context.fill();
        // Stamina bar under the controlled player.
        context.fillStyle = 'rgba(0,0,0,0.55)';
        context.fillRect(p.x - 18, p.y + 19, 36, 5);
        context.fillStyle = p.stamina > 30 ? '#4ade80' : '#f87171';
        context.fillRect(p.x - 17, p.y + 20, 34 * (p.stamina / 100), 3);
      }
      // Ball carrier: white halo and name.
      if (state.ball.owner === p) {
        context.strokeStyle = 'rgba(255,255,255,0.9)';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(p.x, p.y, 14, 0, Math.PI * 2);
        context.stroke();
        plainText(p.name, p.x, p.y - 38, 12, '#ffffff', 'center');
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    // Motion trail when the ball is travelling.
    if (speed > 320) {
      for (let i = 0; i < state.shotTrail.length; i += 1) {
        const t = state.shotTrail[i];
        context.globalAlpha = (i / state.shotTrail.length) * 0.35;
        circle(t.x, t.y, 5, '#ffffff');
      }
      context.globalAlpha = 1;
    }
    // Shadow follows the ground; the ball lifts a little with speed.
    const lift = Math.min(10, speed / 110);
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x + 2, ball.y + 6, 8, 3.5, 0, 0, Math.PI * 2);
    context.fill();
    circle(ball.x, ball.y - lift, 7, PALETTE.ball);
    context.fillStyle = PALETTE.ballMark;
    circle(ball.x - 2, ball.y - lift - 1, 2, PALETTE.ballMark);
    circle(ball.x + 3, ball.y - lift + 2, 1.6, PALETTE.ballMark);
    context.strokeStyle = 'rgba(31,41,55,0.5)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 7, 0, Math.PI * 2);
    context.stroke();
  }

  function clockText(state) {
    if (state.goldenGoal) return 'GG';
    const total = Math.floor(state.clock);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function drawScoreboard(state, ui) {
    const home = state.home[0].team;
    const away = state.away[0].team;
    const cx = VIEW.width / 2;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    const w = 420;
    const x = cx - w / 2;
    context.beginPath();
    context.roundRect(x, 6, w, 62, 8);
    context.fill();
    context.stroke();
    text(home.short, x + 16, 36, 22, home.color === '#d97706' ? '#fbbf24' : home.color, 'left');
    text(`${state.scoreHome} – ${state.scoreAway}`, cx, 37, 24, PALETTE.text, 'center');
    text(away.short, x + w - 16, 36, 22, away.color, 'right');
    plainText(clockText(state), cx, 60, 13, PALETTE.text, 'center');
    if (ui.tournamentLabel) {
      plainText(ui.tournamentLabel, cx, 84, 12, PALETTE.gold, 'center');
    }
    if (ui.muted) plainText('MUTED (M)', VIEW.width - 16, 26, 12, PALETTE.muted, 'right');
  }

  function drawHint(state) {
    const c = state.controlled;
    const line = c && state.ball.owner === c
      ? 'Move WASD/Arrows · Shift sprint · X pass · Z shoot (or click) · C tackle'
      : 'Move WASD/Arrows · Shift sprint · C tackle · P pause · M mute';
    plainText(line, VIEW.width / 2, VIEW.height - 8, 12, 'rgba(238,241,245,0.75)', 'center');
  }

  function drawBanner(state) {
    if (state.bannerTimer <= 0 || !state.banner) return;
    const alpha = Math.min(1, state.bannerTimer);
    context.globalAlpha = alpha;
    text(state.banner, VIEW.width / 2, 250, 84, PALETTE.gold, 'center');
    if (state.banner === 'GOAL!' && state.scorer) {
      const s = state.scorer;
      plainText(`${s.name}  ·  ${s.team.name}  ·  ${state.scoreHome} – ${state.scoreAway}`,
        VIEW.width / 2, 292, 22, PALETTE.text, 'center');
    }
    if (state.banner === 'GOLDEN GOAL') {
      plainText('Next goal wins the match', VIEW.width / 2, 292, 20, PALETTE.text, 'center');
    }
    context.globalAlpha = 1;
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, w, h, 14);
    context.fill();
    context.stroke();
  }

  /** Rectangles of the menu's rows, for click hit-testing. Returned in logical pixels. */
  function menuRects(ui) {
    const rows = MENU_ROWS.filter((r) => !(r === 'opponent' && ui.mode === 'tournament'));
    const rects = {};
    const w = 560;
    const x = (VIEW.width - w) / 2;
    let y = 258;
    for (const row of rows) {
      rects[row] = { x, y, width: w, height: 44 };
      y += 52;
    }
    return rects;
  }

  function drawMenu(state, ui) {
    // A live demo match plays behind the panel.
    drawStands();
    drawPitch();
    drawPlayers(state, null);
    drawBall(state);
    context.fillStyle = 'rgba(5,8,18,0.45)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    text('STRIKER’S CUP', VIEW.width / 2, 128, 64, PALETTE.text, 'center');
    plainText('Six-a-side soccer under the lights — pass, shoot, win the cup.',
      VIEW.width / 2, 162, 18, PALETTE.muted, 'center');
    plainText('An original game: no real clubs, players or sponsors.',
      VIEW.width / 2, 188, 13, PALETTE.muted, 'center');
    const rects = menuRects(ui);
    const rows = MENU_ROWS.filter((r) => !(r === 'opponent' && ui.mode === 'tournament'));
    const values = {
      mode: ui.mode === 'tournament' ? 'Tournament — 4 teams, semis + final' : 'Kick-off — one match',
      team: ui.team.name,
      opponent: TEAMS[ui.opponentIndex].name,
      difficulty: ui.difficultyLabel,
      length: `${Math.floor(ui.length / 60)}:${String(ui.length % 60).padStart(2, '0')} match`,
      start: ui.mode === 'tournament' ? 'START TOURNAMENT' : 'KICK OFF',
    };
    const labels = {
      mode: 'Mode', team: 'Your team', opponent: 'Opponent', difficulty: 'Difficulty', length: 'Match length', start: '',
    };
    for (const row of rows) {
      const r = rects[row];
      const selected = ui.menuRow === row;
      context.fillStyle = selected ? 'rgba(242,201,76,0.16)' : 'rgba(255,255,255,0.05)';
      context.strokeStyle = selected ? PALETTE.gold : PALETTE.panelEdge;
      context.lineWidth = selected ? 2 : 1;
      context.beginPath();
      context.roundRect(r.x, r.y, r.width, r.height, 8);
      context.fill();
      context.stroke();
      if (row === 'start') {
        text(values.start, VIEW.width / 2, r.y + 31, 24, selected ? PALETTE.gold : PALETTE.text, 'center');
      } else {
        plainText(labels[row], r.x + 18, r.y + 28, 16, PALETTE.muted, 'left');
        text(`${selected ? '‹ ' : ''}${values[row]}${selected ? ' ›' : ''}`, r.x + r.width - 18, r.y + 29, 18, PALETTE.text, 'right');
      }
    }
    const footerY = rects.start.y + 44 + 30;
    plainText('↑↓ choose · ←→ change · Enter start · WASD move · X pass · Z shoot · C tackle · P pause',
      VIEW.width / 2, footerY, 13, PALETTE.muted, 'center');
    if (ui.best) {
      plainText(ui.best, VIEW.width / 2, footerY + 22, 13, PALETTE.gold, 'center');
    }
  }

  function drawPaused(state) {
    context.fillStyle = 'rgba(5,8,18,0.55)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 460;
    const h = 210;
    panel((VIEW.width - w) / 2, (VIEW.height - h) / 2, w, h);
    text('PAUSED', VIEW.width / 2, VIEW.height / 2 - 42, 44, PALETTE.text, 'center');
    plainText('Take a breath. The crowd waits.', VIEW.width / 2, VIEW.height / 2 + 2, 16, PALETTE.muted, 'center');
    plainText('P or Esc resume  ·  M mute  ·  Enter quit to menu', VIEW.width / 2, VIEW.height / 2 + 42, 15, PALETTE.gold, 'center');
  }

  function statRows(state) {
    const total = state.possessionHome + state.possessionAway || 1;
    const possH = Math.round((state.possessionHome / total) * 100);
    const passH = state.statsHome.passes ? Math.round((state.statsHome.passesOk / state.statsHome.passes) * 100) : 0;
    const passA = state.statsAway.passes ? Math.round((state.statsAway.passesOk / state.statsAway.passes) * 100) : 0;
    return [
      ['Shots', state.statsHome.shots, state.statsAway.shots],
      ['On target', state.statsHome.onTarget, state.statsAway.onTarget],
      ['Passes', `${state.statsHome.passes} (${passH}%)`, `${state.statsAway.passes} (${passA}%)`],
      ['Tackles won', state.statsHome.tackles, state.statsAway.tackles],
      ['Saves', state.statsHome.saves, state.statsAway.saves],
      ['Possession', `${possH}%`, `${100 - possH}%`],
    ];
  }

  function drawOver(state, ui) {
    drawStands();
    drawPitch();
    drawPlayers(state, null);
    drawBall(state);
    context.fillStyle = 'rgba(5,8,18,0.5)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    const w = 620;
    const h = 470;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    panel(x, y, w, h);
    const home = state.home[0].team;
    const away = state.away[0].team;
    const won = state.scoreHome > state.scoreAway;
    const draw = state.scoreHome === state.scoreAway;
    const title = draw ? 'FULL TIME — DRAW' : won ? 'FULL TIME — YOU WIN!' : 'FULL TIME — YOU LOSE';
    text(title, VIEW.width / 2, y + 58, 34, won ? PALETTE.gold : PALETTE.text, 'center');
    text(`${home.name}  ${state.scoreHome} – ${state.scoreAway}  ${away.name}`,
      VIEW.width / 2, y + 104, 26, PALETTE.text, 'center');
    if (ui.tournamentLabel) plainText(ui.tournamentLabel, VIEW.width / 2, y + 132, 14, PALETTE.gold, 'center');
    const rows = statRows(state);
    let ry = y + 168;
    plainText(home.short, VIEW.width / 2 - 150, ry - 8, 14, PALETTE.muted, 'center');
    plainText(away.short, VIEW.width / 2 + 150, ry - 8, 14, PALETTE.muted, 'center');
    for (const [label, hv, av] of rows) {
      plainText(label, VIEW.width / 2, ry + 8, 15, PALETTE.muted, 'center');
      text(String(hv), VIEW.width / 2 - 150, ry + 9, 16, PALETTE.text, 'center');
      text(String(av), VIEW.width / 2 + 150, ry + 9, 16, PALETTE.text, 'center');
      ry += 28;
    }
    const prompt = ui.nextLabel ?? 'Enter play again  ·  Esc menu';
    text(prompt, VIEW.width / 2, y + h - 30, 18, PALETTE.gold, 'center');
  }

  function drawChampion(state, ui) {
    drawStands();
    drawPitch();
    context.fillStyle = 'rgba(5,8,18,0.45)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    text('🏆', VIEW.width / 2, 210, 90, PALETTE.gold, 'center');
    text('CHAMPIONS!', VIEW.width / 2, 300, 64, PALETTE.gold, 'center');
    plainText(`${ui.teamName} lift the Striker’s Cup.`, VIEW.width / 2, 344, 22, PALETTE.text, 'center');
    plainText(ui.championLine ?? '', VIEW.width / 2, 376, 16, PALETTE.muted, 'center');
    plainText('Enter play again  ·  Esc menu', VIEW.width / 2, 440, 16, PALETTE.gold, 'center');
  }

  /** Paint one frame: the stadium, the match, then the screen's overlay. */
  function draw(state, screen, ui, dt) {
    time += dt;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_MENU) {
      drawMenu(state, ui);
      return;
    }
    if (screen === SCREEN_CHAMPION) {
      drawChampion(state, ui);
      return;
    }
    drawStands();
    drawPitch();
    drawPlayers(state, screen === SCREEN_PLAY ? state.controlled : null);
    drawBall(state);
    crowd.drawConfetti(context);
    drawScoreboard(state, ui);
    drawBanner(state);
    if (screen === SCREEN_PLAY) drawHint(state);
    else if (screen === SCREEN_PAUSED) drawPaused(state);
    else if (screen === SCREEN_OVER) drawOver(state, ui);
  }

  /** Convert CSS pixels over the canvas to logical playfield pixels. */
  function toLogical(cssX, cssY) {
    return { x: (cssX - view.x) / view.scale, y: (cssY - view.y) / view.scale };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, menuRects, toLogical };
}
