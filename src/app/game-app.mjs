import Engine from '../core/game-engine.mjs';
import { create as createRenderer } from '../render/canvas-renderer.mjs';
import sound from '../audio/web-audio.mjs';
import { create as createGarage } from '../ui/tank-garage.mjs';
import { createSave, parseSave, serializeSave } from '../platform/save.mjs';

const gameApp = (() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const view = byId('battle-view');
  const canvas = byId('arena');
  const renderer = createRenderer(canvas);
  const help = byId('help-dialog');
  const catalog = byId('catalog');
  const pauseButton = byId('pause-button');
  const fullscreenButton = byId('fullscreen-button');
  const map = byId('battle-map');
  const announcement = byId('announcement');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const keyboard = new Set();
  const touchDirections = new Map();
  const skills = new Set();
  const aim = { x: 0, y: 0, active: false, firingPointer: null };
  const gamepad = { index: null, previousButtons: new Set() };
  const keys = {
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  };
  const battleKeys = new Set([...Object.values(keys).flat(), 'Space', 'KeyE', 'KeyQ', 'KeyR']);
  const statuses = { ready: '待部署', running: '交战中', paused: '已暂停', won: '任务完成', lost: '作战失败' };

  let game;
  let paused = false;
  let soundRequested = false;
  let announcementEnds = 0;
  let firePressed = false;
  let previousFrame;
  let lastHud = '';
  let progressSegments = [];
  let streak = 0;
  let lastKillAt = -Infinity;
  let lastPaint = '';
  let noticeTimeout;

  const hud = {
    killCount: byId('kill-count'), total: byId('enemy-total'), progress: byId('kill-progress'), score: byId('score-label'),
    wave: byId('wave-label'), time: byId('battle-time'), skillTitle: byId('skills-title'), map: byId('map-tag'),
    status: byId('status-tag'), statusLabel: byId('status-label'),
    player: { name: byId('player-role'), hp: byId('player-hp'), meter: byId('player-health') },
    ally: { name: byId('ally-role'), hp: byId('ally-hp'), meter: byId('ally-health') },
    skills: [byId('skill-1'), byId('skill-2'), byId('skill-3')].map((row, index) => ({
      row, name: row.querySelector('strong'), hint: row.querySelector('.skill-copy span'), time: row.querySelector('.skill-time'),
      touch: document.querySelector(`[data-skill="${index + 1}"]`),
    })),
  };

  const magazine = byId('magazine');
  const ammoCount = byId('ammo-count');
  const ammoTitle = byId('ammo-title');
  const ammoSlots = byId('ammo-slots');
  const shieldBuff = byId('shield-buff');
  const equipment = byId('equipment');
  const weaponIcon = equipment.querySelector('.item-icon');
  const garage = createGarage(setUpBattle);
  const settingsKey = 'tank-arena.settings';
  const savedSettings = (() => {
    try {
      return parseSave(localStorage.getItem(settingsKey) || '');
    } catch {
      return createSave();
    }
  })();
  let cartridges = [];

  function persistSettings() {
    try {
      localStorage.setItem(settingsKey, serializeSave({
        selectedRole: garage.options().role,
        selectedSkills: garage.options().skills,
        difficulty: document.querySelector('input[name="difficulty"]:checked')?.value,
        mapId: document.querySelector('input[name="map-size"]:checked')?.value,
      }));
    } catch {
      // Disabled storage should not block a match.
    }
  }

  function restoreSettings() {
    garage.restore(savedSettings);
    for (const [name, value] of [['difficulty', savedSettings.difficulty], ['map-size', savedSettings.mapId]]) {
      const input = document.querySelector(`input[name="${name}"][value="${value}"]`);
      if (input) input.checked = true;
    }
  }

  function configureMagazine(tank) {
    const { capacity, delay, interval } = tank.magazine;
    if (capacity !== cartridges.length) {
      cartridges = Array.from({ length: capacity }, () => document.createElement('i'));
      ammoSlots.setAttribute('aria-valuemax', capacity);
      ammoSlots.replaceChildren(...cartridges);
    }
    byId('ammo-rules').textContent = `${Engine.ROLES[tank.role].name}的弹仓可装 ${capacity} 发。停火 ${delay} 秒后补 1 发，之后每 ${interval} 秒再补 1 发。特殊武器使用独立弹药。`;
  }

  function setItemIcon(icon, item) {
    icon.style.setProperty('--sprite', item.index);
    icon.style.setProperty('--item-color', item.color);
  }

  function buildCatalog() {
    setItemIcon(shieldBuff.querySelector('i'), Engine.ITEMS.reflect);
    for (const item of Object.values(Engine.ITEMS)) {
      const icon = document.createElement('i');
      icon.className = 'item-icon';
      icon.setAttribute('aria-hidden', 'true');
      setItemIcon(icon, item);
      byId('catalog-icons').append(icon);
      const row = document.createElement('li');
      const name = document.createElement('strong');
      name.textContent = item.name;
      name.style.color = item.color;
      const description = document.createElement('span');
      description.textContent = item.description;
      row.append(icon.cloneNode(), name, description);
      byId('catalog-list').append(row);
    }
  }

  function updateSupplies(tank) {
    const unlimited = tank.infinite > 0;
    const empty = tank.ammo === 0;
    magazine.classList.toggle('unlimited', unlimited);
    magazine.classList.toggle('empty', empty);
    ammoTitle.textContent = unlimited ? '无限弹药' : empty ? '装填中' : '弹仓';
    ammoCount.textContent = unlimited ? `∞ ${Math.ceil(tank.infinite)}s` : `${tank.ammo} / ${cartridges.length}`;
    ammoSlots.setAttribute('aria-valuenow', tank.ammo);
    cartridges.forEach((slot, index) => {
      slot.classList.toggle('loaded', index < tank.ammo);
      slot.classList.toggle('loading', index === tank.ammo);
    });
    shieldBuff.hidden = tank.reflect <= 0;
    byId('shield-time').textContent = `${Math.ceil(tank.reflect)}s`;
    const held = tank.item;
    const item = held && Engine.ITEMS[held.kind];
    equipment.classList.toggle('equipped', Boolean(held));
    if (held) setItemIcon(weaponIcon, item);
    const quantity = held && item.ammo > 1 ? ` ×${held.ammo}` : '';
    byId('item-name').textContent = item ? item.name + quantity : '道具槽';
    byId('item-hint').textContent = held?.remote ? '再按射击引爆' : item?.hint || '驶过道具箱拾取';
  }

  function formatTime(seconds) {
    const whole = Math.floor(seconds);
    return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
  }

  function updateUnit(unit, tank) {
    const hp = Math.ceil(tank.hp);
    unit.name.textContent = Engine.ROLES[tank.role].name;
    unit.hp.textContent = hp;
    unit.meter.setAttribute('aria-valuemax', tank.maxHp);
    unit.meter.setAttribute('aria-valuenow', hp);
    unit.meter.firstElementChild.style.width = `${hp / tank.maxHp * 100}%`;
    const row = unit.meter.closest('.squad-unit');
    row.classList.toggle('is-down', !tank.alive);
    row.classList.toggle('is-critical', hp <= tank.maxHp * 0.25);
  }

  function updateHud() {
    const state = paused ? 'paused' : game.status;
    const player = game.player;
    if (player.reload > 0) {
      const progress = Math.floor((1 - player.reload / player.reloadDuration) * 100);
      ammoSlots.style.setProperty('--reload', `${progress}%`);
    }
    const cooldowns = game.player.cooldowns.map(seconds => Math.ceil(seconds));
    for (const [i, display] of hud.skills.entries()) {
      const remaining = player.cooldowns[i] / player.skills[i].cooldown;
      const progress = Math.ceil(remaining * 36);
      if (progress !== display.progress) {
        display.progress = progress;
        display.row.style.setProperty('--remaining', progress / 36);
      }
    }
    const clock = formatTime(game.time);
    const signature = [
      state, clock, game.kills, game.score, Math.ceil(player.hp), Math.ceil(game.ally.hp), ...cooldowns,
      player.ammo, player.item?.kind, player.item?.ammo, Math.ceil(player.infinite), Math.ceil(player.reflect),
    ].join('|');
    if (lastHud === signature) return;
    lastHud = signature;
    updateSupplies(player);

    hud.status.dataset.state = state;
    hud.statusLabel.textContent = statuses[state];
    hud.map.textContent = `${game.mapName} · ${game.mapSizeName}`;
    hud.wave.textContent = game.status === 'ready' ? '待命' : `豆包 ${game.totalEnemies - game.kills} / ${game.totalEnemies}`;
    hud.wave.classList.toggle('is-active', game.status !== 'ready');
    hud.time.textContent = clock;
    hud.time.dateTime = `PT${Math.floor(game.time)}S`;
    hud.killCount.textContent = String(game.kills).padStart(2, '0');
    hud.score.textContent = `得分 ${String(game.score).padStart(5, '0')}`;
    hud.total.textContent = game.totalEnemies;
    hud.progress.setAttribute('aria-valuenow', game.kills);
    for (let i = 0; i < progressSegments.length; i += 1) {
      progressSegments[i].classList.toggle('is-filled', i < game.kills);
    }

    updateUnit(hud.player, game.player);
    updateUnit(hud.ally, game.ally);
    map.classList.toggle('is-critical', game.player.hp <= game.player.maxHp * .25);
    const role = Engine.ROLES[game.player.role];
    hud.skillTitle.textContent = `${role.name}技能`;
    player.skills.forEach((skill, index) => {
      const display = hud.skills[index];
      const cooling = cooldowns[index] > 0;
      display.row.classList.toggle('is-cooling', cooling);
      display.name.textContent = skill.name;
      display.hint.textContent = skill.description;
      const skillStatus = game.status === 'running' ? '就绪' : `${skill.cooldown} 秒`;
      display.time.textContent = cooling ? `${cooldowns[index]} 秒` : skillStatus;
      const availableLabel = game.status === 'running' ? '技能就绪' : `冷却时间 ${skill.cooldown} 秒`;
      display.time.setAttribute('aria-label', cooling ? `剩余 ${cooldowns[index]} 秒` : availableLabel);
      display.touch.setAttribute('aria-label', `使用${skill.name}`);
      display.touch.querySelector('span').textContent = cooling ? `${cooldowns[index]}s` : skill.name;
      display.touch.disabled = cooling;
      if (index === 0) {
        display.row.querySelector('kbd').title = '本命技能 · 固定';
      display.row.classList.add('signature-skill');
      } else {
        display.row.classList.remove('signature-skill');
      }
    });
  }

  function showScreen(screen) {
    lastPaint = '';
    document.body.dataset.screen = screen;
    view.dataset.screen = screen;
    byId('game-layout').hidden = screen === 'deploy';
    byId('deploy-screen').hidden = screen !== 'deploy';
    byId('pause-screen').hidden = screen !== 'pause';
    byId('result-screen').hidden = screen !== 'result';
    byId('touch-controls').hidden = screen !== 'live';
    canvas.tabIndex = screen === 'live' ? 0 : -1;
    pauseButton.disabled = screen !== 'live' && screen !== 'pause';
    pauseButton.classList.toggle('is-paused', screen === 'pause');
    pauseButton.setAttribute('aria-label', screen === 'pause' ? '继续作战' : '暂停');
    pauseButton.title = screen === 'pause' ? '继续作战（Esc）' : '暂停（Esc）';
  }

  function clearInput() {
    keyboard.clear();
    touchDirections.clear();
    skills.clear();
    firePressed = false;
    aim.active = false;
    aim.firingPointer = null;
    gamepad.previousButtons.clear();
  }

  function setUpBattle() {
    const difficulty = document.querySelector('input[name="difficulty"]:checked').value;
    const mapId = document.querySelector('input[name="map-size"]:checked')?.value || 'medium';
    game = Engine.create({ ...garage.options(), difficulty, mapId });
    persistSettings();
    map.style.aspectRatio = `${game.width} / ${game.height}`;
    garage.display(game.player, game.ally);
    configureMagazine(game.player);
    lastKillAt = -Infinity;
    streak = 0;
    paused = false;
    lastHud = '';
    clearInput();
    announcement.hidden = true;
    map.classList.remove('is-hit');
    if (progressSegments.length !== game.totalEnemies) {
      progressSegments = Array.from({ length: game.totalEnemies }, () => document.createElement('i'));
      hud.progress.style.gridTemplateColumns = `repeat(${game.totalEnemies}, minmax(0, 1fr))`;
      hud.progress.setAttribute('aria-valuemax', game.totalEnemies);
      hud.progress.replaceChildren(...progressSegments);
    }
    updateHud();
  }

  function deploy() {
    setUpBattle();
    Engine.start(game);
    showScreen('live');
    sound.play('start');
    previousFrame = undefined;
    window.scrollTo(0, 0);
    updateHud();
    canvas.focus({ preventScroll: true });
  }

  function returnToDeploy() {
    setUpBattle();
    showScreen('deploy');
    sound.play('select');
    byId('start-button').focus({ preventScroll: true });
  }

  function setPaused(next) {
    if (game.status !== 'running' || paused === next) return;
    paused = next;
    sound.play(next ? 'pause' : 'resume');
    clearInput();
    showScreen(paused ? 'pause' : 'live');
    updateHud();
    (paused ? byId('resume-button') : canvas).focus({ preventScroll: true });
  }

  function showResult() {
    const victory = game.status === 'won';
    clearInput();
    announcement.hidden = true;
    byId('result-screen').dataset.outcome = game.status;
    byId('result-title').textContent = victory ? '作战胜利' : '坦克已被击毁';
    byId('result-summary').textContent = `${game.mapName} · 得分 ${game.score} · 击败 ${game.kills} / ${game.totalEnemies} 台敌军 · 用时 ${formatTime(game.time)}`;
    byId('result-kills').textContent = `你击败 ${game.playerKills} 台 · 队友击败 ${game.allyKills} 台`;
    showScreen('result');
    byId('retry-button').focus({ preventScroll: true });
  }

  function readyToFight() {
    return game.status === 'running' && !paused && !help.open && !catalog.open;
  }

  function directionHeld(options) {
    return options.some(key => keyboard.has(key)) || [...touchDirections.values()].some(key => options.includes(key));
  }

  function readGamepadInput() {
    if (!navigator.getGamepads) return { x: 0, y: 0, aimX: 0, aimY: 0, aimActive: false, fire: false, firePressed: false, skill1: false, skill2: false, skill3: false };
    const pads = navigator.getGamepads();
    const pad = gamepad.index === null ? [...pads].find(Boolean) : pads[gamepad.index];
    if (!pad) return { x: 0, y: 0, aimX: 0, aimY: 0, aimActive: false, fire: false, firePressed: false, skill1: false, skill2: false, skill3: false };
    const axis = value => {
      const deadZone = 0.16;
      const magnitude = Math.abs(value || 0);
      if (magnitude <= deadZone) return 0;
      return Math.sign(value) * (magnitude - deadZone) / (1 - deadZone);
    };
    const leftX = axis(pad.axes[0]);
    const leftY = axis(pad.axes[1]);
    const rightX = axis(pad.axes[2]);
    const rightY = axis(pad.axes[3]);
    const pressed = index => Boolean(pad.buttons[index]?.pressed);
    const newlyPressed = index => pressed(index) && !gamepad.previousButtons.has(index);
    const currentButtons = new Set([...pad.buttons].flatMap((button, index) => button.pressed ? [index] : []));
    gamepad.previousButtons = currentButtons;
    return {
      x: leftX, y: leftY,
      aimX: game.player.x + rightX * 420,
      aimY: game.player.y + rightY * 420,
      aimActive: Math.hypot(rightX, rightY) > 0,
      fire: pressed(7) || pressed(5),
      firePressed: newlyPressed(7) || newlyPressed(5),
      skill1: newlyPressed(0), skill2: newlyPressed(2), skill3: newlyPressed(3),
    };
  }

  function readInput() {
    let x = Number(directionHeld(keys.right)) - Number(directionHeld(keys.left));
    let y = Number(directionHeld(keys.down)) - Number(directionHeld(keys.up));
    const padInput = readGamepadInput();
    if (!x && !y) {
      x = padInput.x;
      y = padInput.y;
    }
    if (x && y) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    if (padInput.aimActive) {
      aim.x = Math.max(0, Math.min(game.width, padInput.aimX));
      aim.y = Math.max(0, Math.min(game.height, padInput.aimY));
      aim.active = true;
    }
    const input = {
      x, y,
      aimX: aim.active ? aim.x : game.player.x + Math.cos(game.player.angle) * 140,
      aimY: aim.active ? aim.y : game.player.y + Math.sin(game.player.angle) * 140,
      fire: firePressed || padInput.fire || aim.firingPointer !== null || keyboard.has('Space'),
      firePressed: firePressed || padInput.firePressed,
      skill1: skills.has(1) || padInput.skill1,
      skill2: skills.has(2) || padInput.skill2,
      skill3: skills.has(3) || padInput.skill3,
    };
    skills.clear();
    firePressed = false;
    return input;
  }

  function setAim(event) {
    const rect = canvas.getBoundingClientRect();
    aim.x = Math.max(0, Math.min(game.width, (event.clientX - rect.left) * game.width / rect.width));
    aim.y = Math.max(0, Math.min(game.height, (event.clientY - rect.top) * game.height / rect.height));
    aim.active = true;
  }

  function releaseAim(event) {
    if (aim.firingPointer !== event.pointerId) return;
    aim.firingPointer = null;
  }

  canvas.addEventListener('pointerenter', event => {
    if (readyToFight() && event.pointerType === 'mouse') setAim(event);
  });
  canvas.addEventListener('pointermove', event => {
    if (readyToFight() && (aim.firingPointer === event.pointerId || (aim.firingPointer === null && event.pointerType === 'mouse'))) setAim(event);
  });
  canvas.addEventListener('pointerdown', event => {
    if (!readyToFight() || event.button !== 0 || aim.firingPointer !== null) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    setAim(event);
    aim.firingPointer = event.pointerId;
    firePressed = true;
    canvas.setPointerCapture(event.pointerId);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, releaseAim);
  canvas.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && aim.firingPointer === null) aim.active = false;
  });
  canvas.addEventListener('contextmenu', event => event.preventDefault());

  window.addEventListener('gamepadconnected', event => {
    gamepad.index = event.gamepad.index;
    showNotice('手柄已连接 · 左摇杆移动 · 右摇杆瞄准');
  });
  window.addEventListener('gamepaddisconnected', event => {
    if (gamepad.index !== event.gamepad.index) return;
    gamepad.index = null;
    gamepad.previousButtons.clear();
  });

  document.addEventListener('keydown', event => {
    if (document.querySelector('dialog[open]') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (game.status === 'ready' && (event.code === 'ArrowLeft' || event.code === 'ArrowRight')) {
      const button = byId(event.code === 'ArrowLeft' ? 'tank-prev' : 'tank-next');
      button.click();
      event.preventDefault();
      return;
    }
    if (event.code === 'Escape' && game.status === 'running' && !event.repeat) {
      event.preventDefault();
      setPaused(!paused);
      return;
    }
    if (event.code === 'Enter' && game.status === 'ready' && !event.repeat && !event.target.closest?.('button')) {
      event.preventDefault();
      deploy();
      return;
    }
    if (!readyToFight() || !battleKeys.has(event.code) || event.target.closest?.('input, select, textarea')) return;
    if (event.code === 'Space' && event.target.closest?.('button')) return;
    event.preventDefault();
    keyboard.add(event.code);
    if (!event.repeat && event.code === 'Space') firePressed = true;
    if (!event.repeat && event.code === 'KeyE') skills.add(1);
    if (!event.repeat && event.code === 'KeyQ') skills.add(2);
    if (!event.repeat && event.code === 'KeyR') skills.add(3);
  });
  document.addEventListener('keyup', event => keyboard.delete(event.code));
  window.addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.status === 'running') setPaused(true);
  });

  for (const button of document.querySelectorAll('[data-hold]')) {
    button.addEventListener('pointerdown', event => {
      if (!readyToFight()) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      touchDirections.set(event.pointerId, button.dataset.hold);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => touchDirections.delete(event.pointerId));
    }
  }
  for (const button of document.querySelectorAll('[data-skill]')) {
    button.addEventListener('click', () => {
      if (readyToFight()) skills.add(Number(button.dataset.skill));
    });
  }

  function showAnnouncement(message) {
    announcement.textContent = message;
    announcement.hidden = false;
    announcementEnds = game.time + 1.1;
  }

  function showNotice(message) {
    const notice = byId('notice');
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(noticeTimeout);
    noticeTimeout = setTimeout(() => { notice.hidden = true; }, 2800);
  }

  function handleEvents() {
    for (const event of game.events.splice(0)) {
      sound.event(event);
      if (event.type === 'win' || event.type === 'lose') showResult();
      if (game.status !== 'running') continue;
      if (event.type === 'wave') showAnnouncement('作战开始');
      if (event.type === 'repairFull' && event.team === 'player') showAnnouncement('耐久已满 · 维修未消耗');
      if (event.type === 'pickup') {
        const item = Engine.ITEMS[event.kind];
        showAnnouncement(item.duration ? `${item.name} · ${item.duration} 秒` : `${item.name} · ${item.hint}`);
      }
      if (event.type === 'hit' && event.team === 'player' && !motion.matches) map.classList.add('is-hit');
      if (event.type === 'ability' && event.team === 'player') showAnnouncement(event.name);
      if (event.type === 'kill' && event.team === 'ally') showAnnouncement('队友被击毁');
      if (event.type === 'kill' && event.source === 'player' && event.team === 'enemy') {
        streak = game.time - lastKillAt <= 2 ? streak + 1 : 1;
        lastKillAt = game.time;
        if (streak > 1) showAnnouncement(`${streak} 连击！`);
      }
    }
    if (game.time >= announcementEnds) announcement.hidden = true;
  }

  map.addEventListener('animationend', event => {
    if (event.animationName === 'hit') map.classList.remove('is-hit');
  });

  byId('start-button').addEventListener('click', deploy);
  byId('retry-button').addEventListener('click', deploy);
  byId('pause-menu-button').addEventListener('click', returnToDeploy);
  byId('result-menu-button').addEventListener('click', returnToDeploy);
  byId('resume-button').addEventListener('click', () => setPaused(false));
  pauseButton.addEventListener('click', () => setPaused(!paused));
  byId('help-button').addEventListener('click', () => {
    if (game.status === 'running') setPaused(true);
    help.showModal();
  });
  for (const button of [byId('catalog-button'), byId('help-catalog'), equipment]) {
    button.addEventListener('click', () => {
      if (readyToFight()) setPaused(true);
      catalog.showModal();
    });
  }
  document.querySelectorAll('input[name="difficulty"], input[name="map-size"]').forEach(input => {
    input.addEventListener('change', () => {
      sound.play('select');
      setUpBattle();
    });
  });
  byId('sound-button').addEventListener('click', async event => {
    const button = event.currentTarget;
    const requested = !soundRequested;
    soundRequested = requested;
    const enabled = await sound.setEnabled(requested);
    if (requested !== soundRequested) return;
    soundRequested = enabled;
    button.setAttribute('aria-pressed', enabled);
    button.title = enabled ? '关闭音效' : '开启音效';
    if (requested && !enabled) showNotice('浏览器暂时无法播放音效，请重试');
    byId('sound-label').textContent = enabled ? '音效开' : '音效关';
    if (readyToFight()) canvas.focus({ preventScroll: true });
  });

  fullscreenButton.hidden = !document.fullscreenEnabled;
  fullscreenButton.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      const touch = matchMedia('(pointer: coarse)').matches;
      showNotice(touch ? '浏览器暂时无法切换全屏' : '浏览器未允许全屏，可按 F11 切换');
    }
    if (readyToFight()) canvas.focus({ preventScroll: true });
  });
  document.addEventListener('fullscreenchange', () => {
    const label = document.fullscreenElement ? '退出全屏' : '全屏';
    fullscreenButton.title = label;
    fullscreenButton.setAttribute('aria-label', label);
  });

  const embers = document.querySelector('.embers');
  for (let i = 0; i < 17; i += 1) {
    const mote = document.createElement('i');
    mote.style.left = `${(i * 37) % 97}%`;
    mote.style.animationDelay = `-${i * .93}s`;
    mote.style.animationDuration = `${3 + i % 5}s`;
    embers.append(mote);
  }

  function frame(now) {
    const delta = previousFrame === undefined ? 0 : Math.min((now - previousFrame) / 1000, .05);
    previousFrame = now;
    requestAnimationFrame(frame);
    if (game.status === 'ready') return;
    const paintSize = `${canvas.clientWidth}x${canvas.clientHeight}@${devicePixelRatio}`;
    const moving = !paused && (game.status === 'running' || game.effects.length > 0 || game.events.length > 0);
    if (!moving && lastPaint === paintSize) return;
    if (delta > 0 && moving) {
      Engine.update(game, delta, readyToFight() ? readInput() : {});
      handleEvents();
      updateHud();
    }
    renderer.render(game, {
      aimX: aim.x, aimY: aim.y, hasAim: aim.active && readyToFight(),
      reducedMotion: motion.matches,
    });
    lastPaint = paintSize;
  }

  buildCatalog();
  restoreSettings();
  setUpBattle();
  showScreen('deploy');
  requestAnimationFrame(frame);
})();

export default gameApp;
