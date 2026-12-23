import { createMatch, stepMatch } from '../src/core/simulation.mjs';
import { create as createRenderer } from '../src/render/canvas-renderer.mjs';

const FPS = 24;
const DURATION = 34;
const shots = [
  { start: 0, end: 4.8, map: 'large', role: 'fortress', eyebrow: '开局就是围攻', headline: '二人小队\n迎战十五台敌军', subline: '战场拉开，下一秒就要走位。' },
  { start: 4.8, end: 9.6, map: 'medium', role: 'swift', eyebrow: '神话坦克登场', headline: '从哪吒到孙悟空\n每辆坦克都有自己的节奏', subline: '快速突进、重装推进、弹雨压制。' },
  { start: 9.6, end: 14.4, map: 'small', role: 'mage', eyebrow: '自由搭配技能', headline: '本命技能打底\n再选两招改变战局', subline: '冲锋、镜面反射、时光回溯……组合由你定。' },
  { start: 14.4, end: 19.2, map: 'medium', role: 'rail', eyebrow: '弹道与地形', headline: '传送门会改写\n坦克和炮弹的路线', subline: '绕墙偷袭，抓住战场另一侧的破绽。' },
  { start: 19.2, end: 24, map: 'large', role: 'arsenal', eyebrow: '每块地形都能改变打法', headline: '冰面滑行，毒池伤血\n风场推移，火坑灼烧', subline: '找路线，也要看准脚下。' },
  { start: 24, end: 28.8, map: 'medium', role: 'rapid', eyebrow: '战场没有安全距离', headline: '炮弹会误伤队友\n走位，才是硬道理', subline: '每一发都要想清楚，队友也在火线中。' },
  { start: 28.8, end: 34, map: 'large', role: 'warrior', eyebrow: '你的下一步，决定胜负', headline: '走位吧，坦克！', subline: '选好坦克，配上技能，冲进战场。', title: true },
];

const stage = document.querySelector('#stage');
const battleCanvas = document.querySelector('#battle');
const renderer = createRenderer(battleCanvas);
const eyebrow = document.querySelector('#eyebrow');
const headline = document.querySelector('#headline');
const subline = document.querySelector('#subline');
const copy = document.querySelector('#copy');
const titleLockup = document.querySelector('#title-lockup');
const progressFill = document.querySelector('#progress-fill');
let currentShot = -1;
let game;
let elapsed = 0;
let fired = false;

function targetFor(gameState) {
  const player = gameState.player;
  return gameState.enemies
    .filter(enemy => enemy.alive && enemy.active && enemy.visibleToPlayer !== false)
    .sort((first, second) => Math.hypot(first.x - player.x, first.y - player.y) - Math.hypot(second.x - player.x, second.y - player.y))[0];
}

function inputAt(time, state) {
  const target = targetFor(state) || { x: state.player.x + 240, y: state.player.y - 160 };
  const phase = (time % 4.8) / 4.8;
  const angle = phase * Math.PI * 2 + .65;
  const input = {
    x: Math.cos(angle), y: Math.sin(angle) * .7,
    aimX: target.x, aimY: target.y,
    fire: true, firePressed: !fired,
    skill1: false, skill2: false, skill3: false,
  };
  fired = true;
  if (phase > .72 && phase < .78) input.skill1 = true;
  if (phase > .38 && phase < .43) input.skill2 = true;
  return input;
}

function makeMatch(shotIndex) {
  const shot = shots[shotIndex];
  game = createMatch({ mapId: shot.map, role: shot.role, difficulty: 'hard', seed: 417 + shotIndex * 97,
    skills: shot.role === 'swift' ? ['dash', 'timeRewind', 'mirror'] : undefined });
  const aspect = game.width / game.height;
  const battleHeight = Math.min(1080, 1800 / aspect);
  const battleWidth = battleHeight * aspect;
  battleCanvas.parentElement.style.width = `${battleWidth}px`;
  battleCanvas.parentElement.style.height = `${battleHeight}px`;
  battleCanvas.parentElement.style.left = `${(1920 - battleWidth) / 2}px`;
  battleCanvas.parentElement.style.top = `${(1080 - battleHeight) / 2}px`;
  elapsed = 0;
  fired = false;
  for (let warmup = 0; warmup < 48; warmup += 1) {
    stepMatch(game, inputAt(elapsed, game), 1 / FPS);
    elapsed += 1 / FPS;
  }
}

function transitionProgress(time, shot) {
  const fade = .42;
  const fromStart = Math.min(1, Math.max(0, (time - shot.start) / fade));
  const toEnd = Math.min(1, Math.max(0, (shot.end - time) / fade));
  return Math.min(fromStart, toEnd);
}

function renderAt(time) {
  const boundedTime = Math.max(0, Math.min(DURATION - 1 / FPS, time));
  const shotIndex = shots.findIndex(shot => boundedTime >= shot.start && boundedTime < shot.end);
  const shot = shots[Math.max(0, shotIndex)];
  if (shotIndex !== currentShot) {
    currentShot = shotIndex;
    makeMatch(shotIndex);
    eyebrow.textContent = shot.eyebrow;
    headline.innerHTML = shot.headline.replaceAll('\n', '<br>');
    subline.textContent = shot.subline;
  }

  const localTime = boundedTime - shot.start;
  while (elapsed < localTime + 48 / FPS - 1e-6) {
    stepMatch(game, inputAt(elapsed, game), 1 / FPS);
    elapsed += 1 / FPS;
  }
  const target = targetFor(game) || { x: game.player.x + 240, y: game.player.y - 160 };
  renderer.render(game, { aimX: target.x, aimY: target.y, hasAim: true, reducedMotion: false });

  const appear = transitionProgress(boundedTime, shot);
  const closing = boundedTime > 30.8 ? Math.min(1, (boundedTime - 30.8) / .75) : 0;
  copy.style.opacity = String(appear * (1 - closing));
  copy.style.transform = `translateY(${(1 - appear) * 20}px)`;
  const lockupProgress = boundedTime > 31.55 ? Math.min(1, (boundedTime - 31.55) / .95) : 0;
  titleLockup.style.opacity = String(lockupProgress);
  titleLockup.style.transform = `translateY(${18 * (1 - lockupProgress)}px)`;
  const scale = shot.title ? 1.02 + Math.min(1, localTime / 3) * .025 : 1 + Math.min(1, localTime / (shot.end - shot.start)) * .035;
  battleCanvas.parentElement.style.transform = `scale(${scale})`;
  progressFill.style.width = `${boundedTime / DURATION * 100}%`;
  stage.dataset.shot = String(shotIndex + 1);
  stage.dataset.time = boundedTime.toFixed(3);
}

window.seek = renderAt;
window.duration = DURATION;
window.fps = FPS;
renderAt(0);
