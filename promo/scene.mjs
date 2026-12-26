import { createMatch, stepMatch } from '../src/core/simulation.mjs';
import { create as createRenderer } from '../src/render/canvas-renderer.mjs';

const FPS = 24;
const DURATION = 40.5;
const shots = [
  { start: 0, end: 4.5, map: 'large', role: 'fortress', eyebrow: '十五台敌军 · 正面压境', headline: '火线拉满。\n战场开机。', subline: '两名队友，冲进整座战场。', events: [0, 1.5, 3.3], pan: [-32, 8] },
  { start: 4.5, end: 9, map: 'small', role: 'mage', eyebrow: '奥术爆裂 · 冰霜领域', headline: '先炸开。\n再冻结。', subline: '范围爆发撕开阵线，冰霜控住整片区域。', events: [.5, 2.25, 3.75], pan: [-8, 8], skillCues: [
    { at: .5, slot: 0, title: '奥术爆裂', copy: '能量核心命中，范围引爆', focus: 'target' },
    { at: 2.25, slot: 1, title: '冰霜领域', copy: '冰环扩张，减速并持续伤害', focus: 'effect' },
  ] },
  { start: 9, end: 13.5, map: 'medium', role: 'warrior', skills: ['dash', 'shockwave', 'mirror'], eyebrow: '冲锋 · 冲击波 · 镜面反射', headline: '贴脸冲锋。\n整片震开。', subline: '硬闯敌阵，冲击波炸开空间，镜面反弹炮火。', events: [.5, 1.75, 3.25], pan: [20, 0], skillCues: [
    { at: .5, slot: 0, title: '冲锋', copy: '高速突进，装甲正面撞击', focus: 'player' },
    { at: 1.75, slot: 1, title: '震荡冲击', copy: '冲击环向外扩张，击退周围敌军', focus: 'player' },
    { at: 3.25, slot: 2, title: '镜面反射', copy: '迎面炮弹折返，反打敌阵', focus: 'player' },
  ], reflectionShotAt: 3.55 },
  { start: 13.5, end: 18, map: 'small', role: 'loader', skills: ['quickload', 'repair', 'timeRewind'], promoDamage: 34, eyebrow: '战地维修 · 时光回溯', headline: '血线拉回。\n时间倒转。', subline: '瞬间修复、弹仓重装，再把战局拨回两秒前。', events: [.5, 1.75, 3.25], pan: [-20, 4], skillCues: [
    { at: .5, slot: 1, title: '战地维修', copy: '绿光灌注，装甲即时修复', focus: 'player' },
    { at: 1.75, slot: 0, title: '快速装填', copy: '弹仓瞬间补满，火力重新上线', focus: 'player' },
    { at: 3.25, slot: 2, title: '时光回溯', copy: '时间折返，回到先前位置与状态', focus: 'player' },
  ] },
  { start: 18, end: 22.5, map: 'medium', role: 'rapid', skills: ['overdrive', 'volley', 'emp'], eyebrow: '超频引擎 · 扇形齐射 · EMP', headline: '火力超频。\n全场断电。', subline: '扇形弹幕轰出缺口，电磁脉冲让敌阵停摆。', events: [.5, 1.75, 3.25], pan: [12, -8], skillCues: [
    { at: .5, slot: 0, title: '超频引擎', copy: '引擎过载，射速与机动全开', focus: 'player' },
    { at: 1.75, slot: 1, title: '扇形齐射', copy: '五发弹丸同时铺开火力扇面', focus: 'target' },
    { at: 3.25, slot: 2, title: '电磁脉冲', copy: '紫色脉冲席卷全场，敌军短暂瘫痪', focus: 'player' },
  ] },
  { start: 22.5, end: 27, map: 'medium', role: 'rail', skills: ['rail', 'phase', 'shield'], eyebrow: '电磁贯穿 · 相位跃迁', headline: '一道贯穿。\n瞬间换位。', subline: '高速电磁束穿透敌军，相位跃迁闪出包围。', events: [.5, 1.75, 3.25], pan: [26, 4], skillCues: [
    { at: .5, slot: 0, title: '电磁贯穿', copy: '高能直线束打穿沿途目标', focus: 'target' },
    { at: 1.75, slot: 1, title: '相位跃迁', copy: '蓝白能量爆闪，瞬移脱离火线', focus: 'player' },
    { at: 3.25, slot: 2, title: '协同护盾', copy: '护盾同步展开，守住队友', focus: 'player' },
  ] },
  { start: 27, end: 31.5, map: 'small', role: 'arsenal', eyebrow: '激光 · 导弹 · 遥爆 · 地雷', headline: '道具全开。\n一轮清场。', subline: '折射激光、追踪导弹、遥爆弹片和感应地雷。', events: [.5, 1.75, 3.25], pan: [-8, 6], itemCues: [
    { at: .5, kind: 'laser', title: '折射激光', copy: '粉色光束沿墙连续折射', focus: 'target' },
    { at: 1.25, kind: 'gatling', title: '加特林', copy: '密集金色弹雨持续扫射', focus: 'target', hold: .65 },
    { at: 2.25, kind: 'missile', title: '追踪导弹', copy: '橙红导弹自动追敌，范围爆炸', focus: 'target' },
    { at: 3, kind: 'frag', title: '遥爆弹', copy: '先发射，再遥控引爆弹片', focus: 'target' },
    { at: 3.75, kind: 'fragRemote', title: '弹片风暴', copy: '遥爆瞬间分裂，弹片向外散射', focus: 'target' },
    { at: 4.25, kind: 'mine', title: '感应地雷', copy: '敌军触发，近距离爆破', focus: 'target' },
  ] },
  { start: 31.5, end: 36, map: 'large', role: 'rail', eyebrow: '传送 · 地形 · 战场机制', headline: '每条路线。\n都能变成杀招。', subline: '炮弹穿门换边，冰火毒风重写战局。', events: [.5, 1.75, 3.25], pan: [0, -4], portalLaunchAt: .65, portalCueAt: .65, terrainCues: [
    { at: 2, type: 'fireHit', title: '熔火区域', copy: '踏入火坑，持续灼烧' },
    { at: 3, type: 'acidHit', title: '腐蚀毒池', copy: '毒液侵蚀，耐久持续下降' },
  ] },
  { start: 36, end: 40.5, map: 'large', role: 'warrior', eyebrow: '现在，轮到你', headline: '走位吧，坦克！', subline: '选车 · 配技 · 开战', title: true, events: [0, 1.5, 3.3], pan: [0, 0] },
];
const SHOT_TONES = ['255,80,32', '0,224,255', '255,112,40', '150,72,255', '255,174,0', '0,224,255', '255,62,220', '255,86,24', '204,140,117'];

const stage = document.querySelector('#stage');
const battleCanvas = document.querySelector('#battle');
const renderer = createRenderer(battleCanvas);
const eyebrow = document.querySelector('#eyebrow');
const headline = document.querySelector('#headline');
const subline = document.querySelector('#subline');
const copy = document.querySelector('#copy');
const titleLockup = document.querySelector('#title-lockup');
const progressFill = document.querySelector('#progress-fill');
const impactBurst = document.querySelector('#impact-burst');
const flareStreak = document.querySelector('#flare-streak');
const featureCard = document.querySelector('#feature-card');
const featureTitle = document.querySelector('#feature-title');
const featureCopy = document.querySelector('#feature-copy');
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

function pulseAt(time, eventTime, width = 1 / FPS * .55) {
  return Math.abs(time - eventTime) <= width;
}

function inputAt(time, state) {
  const shot = shots[currentShot];
  const target = targetFor(state) || { x: state.player.x + 240, y: state.player.y - 160 };
  const phase = (time % 4.5) / 4.5;
  const angle = phase * Math.PI * 2 + .65;
  const input = {
    x: Math.cos(angle), y: Math.sin(angle) * .7,
    aimX: target.x, aimY: target.y,
    fire: !shot.itemCues, firePressed: !shot.itemCues && !fired,
    skill1: false, skill2: false, skill3: false,
  };
  fired = true;

  for (const cue of shot.skillCues || []) {
    if (pulseAt(time, cue.at)) input[`skill${cue.slot + 1}`] = true;
  }

  const itemCues = shot.itemCues || [];
  const activeItem = itemCues.find((cue, index) => cue.kind !== 'fragRemote' && time >= cue.at &&
    time < (itemCues[index + 1]?.at ?? Infinity));
  if (activeItem && state.promoItemIndex !== itemCues.indexOf(activeItem)) {
    state.promoItemIndex = itemCues.indexOf(activeItem);
    if (activeItem.kind === 'mine') {
        const approach = Math.atan2(target.y - state.player.y, target.x - state.player.x);
        state.player.bodyAngle = approach + Math.PI;
        state.player.x = target.x - Math.cos(approach) * (target.radius + 34);
        state.player.y = target.y - Math.sin(approach) * (target.radius + 34);
    }
    state.player.item = { kind: activeItem.kind, ammo: activeItem.kind === 'gatling' ? 30 : activeItem.kind === 'mine' ? 3 : 1 };
  }
  const itemCue = itemCues.find(cue => pulseAt(time, cue.at));
  if (itemCue) {
    input.firePressed = true;
    if (itemCue.kind === 'fragRemote') state.promoDetonateCue = true;
  }
  if (activeItem?.kind === 'gatling' && time < activeItem.at + activeItem.hold) input.fire = true;

  for (const cue of shot.terrainCues || []) {
    if (!pulseAt(time, cue.at)) continue;
    const region = cue.type === 'fireHit' ? state.terrain.firePits[0] : state.terrain.acidPools[0];
    if (region) {
      state.player.x = region.x + region.w / 2;
      state.player.y = region.y + region.h / 2;
      input.x = 0;
      input.y = 0;
    }
  }

  if (shot.portalLaunchAt !== undefined && pulseAt(time, shot.portalLaunchAt) && !state.promoPortalLaunched) {
    const pair = state.portals[0];
    const dx = pair.b.x - pair.a.x;
    const dy = pair.b.y - pair.a.y;
    const length = Math.hypot(dx, dy) || 1;
    const vx = dx / length * 520;
    const vy = dy / length * 520;
    state.bullets.push({
      x: pair.a.x - dx / length * 54, y: pair.a.y - dy / length * 54,
      vx, vy, type: 'standard', radius: 4, damage: 0, team: 'player', ownerId: state.player.id,
      bounces: 1, ttl: 2.2, portalLock: 0,
    });
    state.promoPortalLaunched = true;
  }

  if (shot.reflectionShotAt !== undefined && pulseAt(time, shot.reflectionShotAt) && !state.promoReflectionShot) {
    const source = target || state.ally;
    const angleToPlayer = Math.atan2(state.player.y - source.y, state.player.x - source.x);
    const x = state.player.x - Math.cos(angleToPlayer) * 64;
    const y = state.player.y - Math.sin(angleToPlayer) * 64;
    state.bullets.push({
      x, y, vx: Math.cos(angleToPlayer) * 500, vy: Math.sin(angleToPlayer) * 500,
      type: 'standard', radius: 4, damage: 12, team: 'enemy', ownerId: source.id,
      bounces: 1, ttl: 1.1, portalLock: 0,
    });
    state.promoReflectionShot = true;
  }

  return input;
}

function makeMatch(shotIndex) {
  const shot = shots[shotIndex];
  game = createMatch({ mapId: shot.map, role: shot.role, difficulty: 'hard', seed: 417 + shotIndex * 97,
    skills: shot.skills });
  if (shot.promoDamage) game.player.hp = Math.max(1, game.player.maxHp - shot.promoDamage);
  const aspect = game.width / game.height;
  const battleHeight = Math.min(1080, 1800 / aspect);
  const battleWidth = battleHeight * aspect;
  battleCanvas.parentElement.style.width = `${battleWidth}px`;
  battleCanvas.parentElement.style.height = `${battleHeight}px`;
  battleCanvas.parentElement.style.left = `${(1920 - battleWidth) / 2}px`;
  battleCanvas.parentElement.style.top = `${(1080 - battleHeight) / 2}px`;
  elapsed = 0;
  fired = false;
}

function transitionProgress(time, shot) {
  const fade = .24;
  const fromStart = Math.min(1, Math.max(0, (time - shot.start) / fade));
  const toEnd = Math.min(1, Math.max(0, (shot.end - time) / fade));
  return Math.min(fromStart, toEnd);
}

function smoothstep(value) {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped * clamped * (3 - 2 * clamped);
}

function impactPulse(localTime, events) {
  let pulse = 0;
  for (const [index, eventTime] of events.entries()) {
    const distance = Math.abs(localTime - eventTime);
    const reach = index === 0 ? .18 : .13;
    if (distance < reach) pulse = Math.max(pulse, (1 - distance / reach) ** 2);
  }
  return pulse;
}

function activeCue(localTime, shot) {
  const skillCue = (shot.skillCues || []).find(cue => localTime >= cue.at - .34 && localTime <= cue.at + 1.3);
  if (skillCue) return skillCue;
  if (shot.portalCueAt !== undefined && localTime >= shot.portalCueAt - .34 && localTime <= shot.portalCueAt + 1.3) {
    return { at: shot.portalCueAt, title: '传送门改写弹道', copy: '炮弹穿过入口，从另一端出现', focus: 'portal' };
  }
  const itemCue = (shot.itemCues || []).find(cue => cue.kind !== 'fragRemote' &&
    localTime >= cue.at - .24 && localTime <= cue.at + (cue.hold || 0) + .72);
  if (itemCue) return itemCue;
  const terrainCue = (shot.terrainCues || []).find(cue => localTime >= cue.at - .24 && localTime <= cue.at + .9);
  if (terrainCue) return terrainCue;
  return null;
}

function cueEnvelope(localTime, cue) {
  if (!cue) return 0;
  const enter = smoothstep((localTime - cue.at + .34) / .34);
  const leave = smoothstep((cue.at + 1.38 - localTime) / .32);
  return Math.min(enter, leave);
}

function focusPoint(shot, cue, localTime, gameState) {
  if (shot.portalCueAt !== undefined && localTime >= shot.portalCueAt - .3 && localTime <= shot.portalCueAt + 1.5) {
    const portal = gameState.portals[0];
    const progress = smoothstep((localTime - shot.portalCueAt - .05) / .75);
    return { x: portal.a.x + (portal.b.x - portal.a.x) * progress, y: portal.a.y + (portal.b.y - portal.a.y) * progress };
  }
  if (!cue) return null;
  const shownEffect = cue.focus === 'effect'
    ? gameState.effects.find(effect => effect.type === 'frost')
    : null;
  if (shownEffect) return shownEffect;
  if (cue.focus === 'portal' && gameState.portals[0]) return gameState.portals[0].a;
  const target = targetFor(gameState);
  if (cue.focus === 'target' && target) return { x: (gameState.player.x + target.x) * .5, y: (gameState.player.y + target.y) * .5 };
  return gameState.player;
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
  while (elapsed < localTime + 1 / FPS - 1e-6) {
    stepMatch(game, inputAt(elapsed, game), 1 / FPS);
    elapsed += 1 / FPS;
  }
  const target = targetFor(game) || { x: game.player.x + 240, y: game.player.y - 160 };
  renderer.render(game, { aimX: target.x, aimY: target.y, hasAim: true, reducedMotion: false });

  const appear = transitionProgress(boundedTime, shot);
  const shotProgress = smoothstep(localTime / (shot.end - shot.start));
  const cue = activeCue(localTime, shot);
  const cueMix = cueEnvelope(localTime, cue);
  const pulse = impactPulse(localTime, shot.events);
  const cuePulse = cue ? Math.max(0, 1 - Math.abs(localTime - cue.at) * 1.5) : 0;
  const impactStrength = Math.max(pulse, cuePulse * .72);
  const push = .028 * Math.sin(Math.PI * Math.min(1, localTime / (shot.end - shot.start)));
  const scale = (shot.title ? 1.045 : 1.035 + push) + cueMix * .38 + pulse * (shot.title ? .04 : .065);
  const shakeX = Math.sin((localTime - (shot.events[0] || 0)) * 108) * pulse * 11;
  const shakeY = Math.cos((localTime - (shot.events[0] || 0)) * 121) * pulse * 6;
  const panX = shot.pan[0] * shotProgress * (1 - cueMix) + shakeX;
  const panY = shot.pan[1] * shotProgress * (1 - cueMix) + shakeY;
  const focus = focusPoint(shot, cue, localTime, game);
  if (focus && cueMix > 0) {
    const wrapWidth = Number.parseFloat(battleCanvas.parentElement.style.width) || 1800;
    const wrapHeight = Number.parseFloat(battleCanvas.parentElement.style.height) || 1080;
    const focusX = focus.x / game.width * wrapWidth;
    const focusY = focus.y / game.height * wrapHeight;
    battleCanvas.parentElement.style.transform = `translate(${((wrapWidth / 2 - focusX) * (scale - 1) + shakeX).toFixed(1)}px, ${((wrapHeight / 2 - focusY) * (scale - 1) + shakeY).toFixed(1)}px) scale(${scale.toFixed(4)}) rotate(${(pulse * .24).toFixed(3)}deg)`;
  } else {
    battleCanvas.parentElement.style.transform = `translate(${panX.toFixed(1)}px, ${panY.toFixed(1)}px) scale(${scale.toFixed(4)}) rotate(${(pulse * .28).toFixed(3)}deg)`;
  }
  stage.style.setProperty('--shot-rgb', SHOT_TONES[shotIndex] || SHOT_TONES[0]);
  impactBurst.style.opacity = String(impactStrength * (shot.title ? .34 : .64));
  impactBurst.style.transform = `scale(${(0.9 + impactStrength * .2).toFixed(3)})`;
  flareStreak.style.opacity = String(impactStrength * .82);
  flareStreak.style.transform = `translateY(${(localTime * 34 % 24 - 12).toFixed(1)}px) scaleX(${(0.7 + impactStrength * .8).toFixed(2)})`;

  if (cue) {
    featureTitle.textContent = cue.title;
    featureCopy.textContent = cue.copy;
    featureCard.style.opacity = String(cueMix * appear);
    featureCard.style.transform = `translateX(${(20 * (1 - cueMix)).toFixed(1)}px)`;
  } else {
    featureCard.style.opacity = '0';
    featureCard.style.transform = 'translateX(20px)';
  }

  const closingStart = shots[shots.length - 1].start;
  const closing = smoothstep((boundedTime - closingStart) / .42);
  copy.style.opacity = String(appear * (1 - closing));
  copy.style.transform = `translateY(${(1 - appear) * 20}px)`;
  const lockupProgress = smoothstep((boundedTime - closingStart - .26) / .55);
  titleLockup.style.opacity = String(lockupProgress);
  titleLockup.style.transform = `translateY(${18 * (1 - lockupProgress)}px)`;
  progressFill.style.width = `${boundedTime / DURATION * 100}%`;
  stage.dataset.shot = String(shotIndex + 1);
  stage.dataset.time = boundedTime.toFixed(3);
}

window.seek = renderAt;
window.duration = DURATION;
window.fps = FPS;
renderAt(0);
