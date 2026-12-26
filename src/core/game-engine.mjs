import { MAPS as MAP_CATALOG, getMap } from '../content/maps.mjs';

const api = (() => {
  'use strict';

  const DEFAULT_MAP = MAP_CATALOG.medium;
  const WIDTH = DEFAULT_MAP.columns * DEFAULT_MAP.tileSize;
  const HEIGHT = DEFAULT_MAP.rows * DEFAULT_MAP.tileSize;
  const EDGE = 2.5;
  const WALL = 5;
  const TAU = Math.PI * 2;
  const CONTACT_EPSILON = 0.000001;
  const MAX_PROJECTILE_CONTACTS = 12;
  const MAGAZINE = { capacity: 6, delay: 0.75, interval: 0.45 };
  const ITEMS = {
    laser: {
      index: 0, color: '#ff80ec', name: '折射激光', ammo: 1,
      hint: '沿虚线射击', description: '按射击键瞬发，沿虚线反弹 5 次，贯穿沿途敌人。',
    },
    gatling: {
      index: 1, color: '#ffcf4d', name: '加特林', ammo: 30,
      hint: '按住射击扫射', description: '按住射击键，快速扫射 30 发短程子弹。',
    },
    missile: {
      index: 2, color: '#ff845f', name: '追踪导弹', ammo: 1,
      hint: '射击后自动追踪', description: '发射一枚自动追敌的导弹，命中后造成范围伤害。',
    },
    frag: {
      index: 3, color: '#bb94ff', name: '遥爆弹', ammo: 1,
      hint: '射出后再按引爆', description: '按一次射击键发射，再按引爆。碰到敌人或到时也会炸出弹片。',
    },
    mine: {
      index: 4, color: '#75efae', name: '感应地雷', ammo: 3,
      hint: '点射在车尾布雷', description: '点按射击键在车尾布雷，共 3 枚。敌人靠近时爆炸。',
    },
    reflect: {
      index: 5, color: '#68e8ff', name: '反射护盾', duration: 4,
      description: '拾取后自动开启，4 秒内将敌方炮弹反射回去。',
    },
    infinite: {
      index: 6, color: '#ff9e38', name: '无限弹药', duration: 6,
      description: '立即装满弹仓，6 秒内普通射击不消耗弹药。',
    },
  };
  const SKILLS = {
    dash: { id: 'dash', name: '冲锋', cooldown: 6, description: '朝准星突进，撞击前方敌人。' },
    shield: { id: 'shield', name: '护盾', cooldown: 9, description: '为自己与附近队友抵挡大部分伤害。' },
    blast: { id: 'blast', name: '奥术爆裂', cooldown: 5, description: '发射奥术弹，爆炸会伤及附近敌人。' },
    frost: { id: 'frost', name: '冰霜领域', cooldown: 8, description: '在准星附近减速敌人并持续造成伤害。' },
    repair: { id: 'repair', name: '战地维修', cooldown: 12, description: '立即恢复最多 35 点耐久，满耐久时保留技能。' },
    volley: { id: 'volley', name: '扇形齐射', cooldown: 7, description: '向准星发射 5 枚短程弹丸，不消耗弹仓。' },
    timeRewind: { id: 'timeRewind', name: '时光回溯', cooldown: 18, description: '回到 2.5 秒前的位置与状态，并治疗期间受到的伤害。' },
    mirror: { id: 'mirror', name: '镜面反射', cooldown: 12, description: '展开镜面护盾 2.4 秒，反弹命中的敌方炮弹。' },
    shockwave: { id: 'shockwave', name: '震荡冲击', cooldown: 10, description: '释放冲击波，击退并伤害附近敌军。' },
    rail: { id: 'rail', name: '电磁贯穿', cooldown: 9, description: '沿准星发射高速穿透炮，贯穿多辆敌军坦克。' },
    overdrive: { id: 'overdrive', name: '超频引擎', cooldown: 16, description: '提升移速与射速 4 秒，不消耗持续期间的炮弹。' },
    quickload: { id: 'quickload', name: '快速装填', cooldown: 13, description: '立刻补满弹仓，并在 3 秒内加快射击。' },
    phase: { id: 'phase', name: '相位跃迁', cooldown: 11, description: '朝准星瞬移，跃迁期间免疫伤害。' },
    emp: { id: 'emp', name: '电磁脉冲', cooldown: 15, description: '释放全场脉冲，短暂瘫痪敌军并造成伤害。' },
  };
  const ROLES = {
    warrior: {
      name: '战士', mythicName: '哪吒', label: 'GPT', maxHp: 150, speed: 204, radius: 16,
      bulletSpeed: 590, fireInterval: 0.29, damage: 23, magazine: MAGAZINE,
      get description() { return `耐久 ${this.maxHp}，单发 ${this.damage}，稳步推进。`; },
      signatureSkill: SKILLS.dash, skills: [SKILLS.dash, SKILLS.shield],
    },
    mage: {
      name: '法师', mythicName: '女娲', label: 'Claude', maxHp: 115, speed: 224, radius: 15,
      bulletSpeed: 520, fireInterval: 0.21, damage: 16, magazine: MAGAZINE,
      get description() { return `移速 ${this.speed}，单发 ${this.damage}，适合游击。`; },
      signatureSkill: SKILLS.blast, skills: [SKILLS.blast, SKILLS.frost],
    },
    swift: {
      name: '疾风', mythicName: '孙悟空', label: '疾风', maxHp: 95, speed: 270, radius: 14,
      bulletSpeed: 560, fireInterval: 0.24, damage: 15, magazine: { capacity: 5, delay: 0.82, interval: 0.48 },
      get description() { return `移速 ${this.speed}，机动性最强，耐久仅 ${this.maxHp}。`; },
      signatureSkill: SKILLS.dash, skills: [SKILLS.dash, SKILLS.frost],
    },
    fortress: {
      name: '重装', mythicName: '牛魔王', label: '重装', maxHp: 205, speed: 154, radius: 19,
      bulletSpeed: 480, fireInterval: 0.4, damage: 28, magazine: { capacity: 5, delay: 0.99, interval: 0.59 },
      get description() { return `耐久高达 ${this.maxHp}，移动和射击较慢。`; },
      signatureSkill: SKILLS.shield, skills: [SKILLS.shield, SKILLS.repair],
    },
    arsenal: {
      name: '弹库', mythicName: '托塔天王', label: '弹库', maxHp: 132, speed: 182, radius: 17,
      bulletSpeed: 550, fireInterval: 0.31, damage: 17, magazine: { capacity: 12, delay: 1.04, interval: 0.6 },
      get description() { return `${this.magazine.capacity} 发大弹仓，适合持续压制，补弹较慢。`; },
      signatureSkill: SKILLS.volley, skills: [SKILLS.volley, SKILLS.frost],
    },
    rail: {
      name: '电磁', mythicName: '雷震子', label: '电磁', maxHp: 110, speed: 192, radius: 15,
      bulletSpeed: 965, fireInterval: 0.42, damage: 31, magazine: { capacity: 5, delay: 0.96, interval: 0.57 },
      get description() { return `弹速 ${this.bulletSpeed}，单发伤害 ${this.damage}，开火间隔长。`; },
      signatureSkill: SKILLS.rail, skills: [SKILLS.rail, SKILLS.shield],
    },
    loader: {
      name: '快装', mythicName: '太上老君', label: '快装', maxHp: 125, speed: 213, radius: 16,
      bulletSpeed: 570, fireInterval: 0.28, damage: 16, magazine: { capacity: 5, delay: 0.46, interval: 0.29 },
      get description() { return `停火 ${this.magazine.delay} 秒补首发，之后每 ${this.magazine.interval} 秒补一发。`; },
      signatureSkill: SKILLS.quickload, skills: [SKILLS.quickload, SKILLS.repair],
    },
    rapid: {
      name: '速射', mythicName: '金翅大鹏', label: '速射', maxHp: 106, speed: 210, radius: 15,
      bulletSpeed: 535, fireInterval: 0.125, damage: 10, magazine: { capacity: 8, delay: 0.88, interval: 0.51 },
      get description() { return `每秒连射 ${1 / this.fireInterval} 发，单发伤害仅 ${this.damage}。`; },
      signatureSkill: SKILLS.overdrive, skills: [SKILLS.overdrive, SKILLS.volley],
    },
  };

  const ENEMY_TYPES = {
    scout: { radius: 12, maxHp: 42, speed: 115, range: 137, delay: 1.65, damage: 8 },
    guard: { radius: 15, maxHp: 62, speed: 83, range: 203, delay: 2.05, damage: 11 },
    heavy: { radius: 19, maxHp: 86, speed: 59, range: 241, delay: 2.4, damage: 15 },
  };

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function direction(a, b) {
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  function turn(a, b, step) {
    const delta = b - a;
    const short = delta - TAU * Math.round(delta / TAU);
    return a + clamp(short, -step, step);
  }

  function random(game) {
    game.seed = (Math.imul(1664525, game.seed) + 1013904223) >>> 0;
    return game.seed / 4294967296;
  }

  function makeTank(id, role, team, [column, row, kind], hard, world) {
    const stats = team === 'enemy' && ENEMY_TYPES[kind] ? ENEMY_TYPES[kind] : ROLES[role];
    const x = column * world.tileSize;
    const y = row * world.tileSize;
    const maxHp = Math.round(stats.maxHp * (team === 'enemy' && hard ? 1.1 : 1));
    const angle = team === 'enemy' ? Math.atan2(world.height / 2 - y, world.width / 2 - x) : -Math.PI / 2;
    const magazine = stats.magazine || MAGAZINE;
    return {
      id, label: stats.label || `豆${id.slice(6)}`, role, team, x, y, kind, angle, bodyAngle: angle,
      radius: stats.radius, hp: maxHp, maxHp, speed: stats.speed, damage: stats.damage,
      bulletSpeed: stats.bulletSpeed, fireInterval: stats.fireInterval, magazine,
      alive: true, active: true, skills: stats.signatureSkill ? [stats.signatureSkill] : [], cooldowns: [0, 0, 0],
      skillSlots: stats.signatureSkill ? [stats.signatureSkill, null, null] : [], signatureSkill: stats.signatureSkill?.id,
      history: [], rewindTimer: 0, mirror: 0, overdrive: 0, quickload: 0, phase: 0, stun: 0,
      weapon: 0, fireRemainder: 0,
      ammo: magazine.capacity, reload: 0, reloadDuration: magazine.delay, infinite: 0, reflect: 0,
      shield: 0, slow: 0, flash: 0, dash: 0, dashAngle: 0, dashHits: new Set(),
      trail: 0, aimWarning: 0, portalCooldown: 0, visibleToPlayer: true, recoil: 0,
      terrainDamageCooldown: 0, toxinDamageCooldown: 0, iceVx: 0, iceVy: 0, movedThisFrame: false,
    };
  }

  function chooseSkills(ids, spec) {
    const signature = spec.signatureSkill;
    const options = Array.isArray(ids) ? ids : spec.skills;
    const selected = [signature];
    for (const id of options.slice(1, 3)) {
      const skill = typeof id === 'string' ? SKILLS[id] : id;
      if (skill && skill.id !== signature.id && !selected.some(current => current?.id === skill.id)) selected.push(skill);
    }
    for (const skill of spec.skills) {
      if (selected.length >= 3) break;
      if (!selected.some(current => current.id === skill.id)) selected.push(skill);
    }
    for (const skill of Object.values(SKILLS)) {
      if (selected.length >= 3) break;
      if (!selected.some(current => current.id === skill.id)) selected.push(skill);
    }
    return selected;
  }

  function opponents(game, tank) {
    if (game.mode !== 'campaign') return game.players.filter(other => other !== tank && other.alive);
    return tank.team === 'enemy' ? game.players.filter(other => other.alive) : game.enemies;
  }

  function isContender(game, tank) {
    return game.mode !== 'campaign' && game.players.includes(tank);
  }

  function updateLeader(game) {
    if (!game.players?.length) return;
    const ranked = [...game.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.participantIndex - b.participantIndex);
    game.leaderId = ranked[0]?.id || null;
  }

  function create({ role = 'warrior', difficulty = 'normal', mapId = 'medium', seed = Date.now(), skills,
    mode = 'campaign', playerCount = 2 } = {}) {
    role = typeof role === 'string' && Object.hasOwn(ROLES, role) ? role : 'warrior';
    mode = ['duel', 'brawl'].includes(mode) ? mode : 'campaign';
    const allyRole = role === 'mage' ? 'warrior' : 'mage';
    const world = createMapWorld(getMap(mapId));
    const occupied = [];
    const spawnAt = (tank, spawn) => {
      tank.spawnX = tank.x;
      tank.spawnY = tank.y;
      tank.kills = 0;
      tank.deaths = 0;
      tank.respawnTimer = 0;
      tank.item = null;
      tank.firing = false;
      tank.participantIndex = mode === 'campaign' ? 0 : occupied.length;
      return tank;
    };
    const playerSpawnTarget = mode === 'campaign'
      ? world.playerSpawns[role] || world.playerSpawns.warrior
      : [1.5, 1.5];
    const playerSpawn = resolveSpawn(world, playerSpawnTarget,
      ROLES[role].radius, occupied);
    const player = spawnAt(makeTank('player', role, 'player', playerSpawn, false, world), playerSpawn);
    occupied.push(player);
    player.skills = chooseSkills(skills, ROLES[role]);
    player.signatureSkill = player.skills[0].id;
    player.skillSlots = [...player.skills];
    const players = [player];
    let ally;
    if (mode === 'campaign') {
      const allySpawn = resolveSpawn(world, world.playerSpawns[allyRole], ROLES[allyRole].radius, occupied);
      ally = spawnAt(makeTank('ally', allyRole, 'ally', allySpawn, false, world), allySpawn);
      occupied.push(ally);
      ally.skills = chooseSkills(undefined, ROLES[allyRole]);
      ally.signatureSkill = ally.skills[0].id;
      ally.skillSlots = [...ally.skills];
    } else {
      const count = mode === 'duel' ? 2 : Math.max(2, Math.min(4, Math.round(Number(playerCount) || 2)));
      const anchors = [
        [1.5, 1.5], [world.columns - 1.5, world.rows - 1.5],
        [world.columns - 1.5, 1.5], [1.5, world.rows - 1.5],
      ];
      const playerRoles = [role, allyRole, 'swift', 'fortress'];
      const teams = ['player', 'enemy', 'ally', 'rival'];
      for (let index = 1; index < count; index += 1) {
        const playerRole = playerRoles[index];
        const spec = ROLES[playerRole];
        const position = resolveSpawn(world, anchors[index], spec.radius, occupied);
        const contender = spawnAt(makeTank(`player-${index + 1}`, playerRole, teams[index], position, false, world), position);
        contender.skills = chooseSkills(undefined, spec);
        contender.signatureSkill = contender.skills[0].id;
        contender.skillSlots = [...contender.skills];
        players.push(contender);
        occupied.push(contender);
      }
      ally = players[1];
    }
    const enemies = (mode === 'campaign' ? world.enemySpawns : []).map((spawn, index) => {
      const stats = ENEMY_TYPES[spawn[2]];
      const position = resolveSpawn(world, spawn, stats.radius, occupied, spawn[2]);
      const enemy = makeTank(`enemy-${index + 1}`, 'enemy', 'enemy', position, difficulty === 'hard', world);
      occupied.push(enemy);
      return enemy;
    });

    return {
      width: world.width, height: world.height, mapId: world.id, mapName: world.name, mapSizeName: world.sizeName,
      columns: world.columns, rows: world.rows, tileSize: world.tileSize, status: 'ready', time: 0, seed: seed >>> 0,
      difficulty: difficulty === 'hard' ? 'hard' : 'normal', mode,
      modeTimeLimit: mode === 'duel' ? 120 : mode === 'brawl' ? 180 : null,
      playerCount: players.length, players, player, ally,
      enemies, tanks: [...players, ...(mode === 'campaign' ? [ally] : []), ...enemies],
      obstacles: world.obstacles, walls: [...world.obstacles, ...world.bounds], terrain: world.terrain,
      portals: world.portals, centers: world.centers, routes: world.routes, pickupSpawns: world.pickupSpawns,
      bullets: [], effects: [], events: [],
      pickups: [], mines: [], laserPath: null, nextPickupAt: 0, nextInfiniteAt: 0,
      kills: 0, playerKills: 0, allyKills: 0, score: 0, shake: 0, totalEnemies: enemies.length, wave: 1,
      leaderId: null, winnerId: null, winnerIds: [],
    };
  }

  function start(game) {
    if (game.status !== 'ready') return game;
    game.status = 'running';
    for (const enemy of game.enemies) enemy.weapon = 0.8 + random(game) * 1.1;
    for (const [index, center] of game.pickupSpawns.entries()) {
      const kind = index === 0 ? 'infinite' : pickKind(game, index < 3);
      spawnPickup(game, kind, center);
    }
    spawnPickup(game, pickKind(game));
    spawnPickup(game, pickKind(game));
    game.nextPickupAt = 2;
    game.events.push({ type: 'wave', wave: 1 });
    return game;
  }

  function effect(game, type, tank, duration, radius, extra) {
    if (['impact', 'ricochet', 'detonate', 'explosion'].includes(type)) {
      game.shake = Math.max(game.shake || 0, type === 'explosion' || type === 'detonate' ? 0.9 : 0.42);
    }
    game.effects.push({
      type, team: tank.team, x: tank.x, y: tank.y, angle: tank.angle, age: 0, duration, radius, ...extra,
    });
  }

  function pickKind(game, weaponsOnly = false) {
    const choices = Object.keys(ITEMS).filter(kind =>
      kind !== 'infinite' && (!weaponsOnly || ITEMS[kind].ammo) &&
      !game.pickups.some(pickup => pickup.kind === kind) && !game.players.some(player => player.item?.kind === kind));
    if (!choices.length) return null;
    return choices[Math.floor(random(game) * choices.length)];
  }

  function spawnPickup(game, kind, center) {
    if (!kind || !ITEMS[kind]) return;
    const blocked = center && (!isPositionFree(game, center.x, center.y, 13) ||
      game.tanks.some(tank => tank.alive && distance(center, tank) < tank.radius + 13 + 8) ||
      game.pickups.some(other => distance(center, other) < 42) ||
      game.mines.some(mine => distance(center, mine) < 44));
    if (!center || blocked) {
      const candidates = game.centers.filter(tile =>
        isPositionFree(game, tile.x, tile.y, 13) &&
        game.tanks.every(tank => !tank.alive || distance(tile, tank) >= 54) &&
        game.pickups.every(other => distance(tile, other) >= 95) &&
        game.mines.every(mine => distance(tile, mine) >= 44));
      if (!candidates.length) return;
      const nearestPlayers = game.players.filter(tank => tank.alive);
      const nearby = candidates.filter(tile => nearestPlayers.length && Math.min(...nearestPlayers.map(tank => distance(tile, tank))) < Math.min(game.width, game.height) * 0.55);
      const tiles = nearby.length ? nearby : candidates;
      center = tiles[Math.floor(random(game) * tiles.length)];
    }
    game.pickups.push({ kind, x: center.x, y: center.y, radius: 13, ttl: 10 + random(game) * 5 });
  }

  function collect(game, tank, pickup) {
    const kind = pickup.kind;
    const spec = ITEMS[kind];
    if (spec.ammo) {
      tank.item = { kind, ammo: spec.ammo };
    } else {
      tank[kind] = spec.duration;
      if (kind === 'infinite') {
        tank.ammo = tank.magazine.capacity;
        tank.reload = 0;
        tank.reloadDuration = tank.magazine.delay;
        game.nextInfiniteAt = game.time + spec.duration + 3;
      }
      game.events.push({ type: 'item', kind, team: tank.team, playerId: tank.id });
    }
    effect(game, 'pickup', tank, 0.48, 37, { kind });
    game.events.push({ type: 'pickup', kind, team: tank.team, playerId: tank.id });
  }

  function updatePickups(game, dt) {
    for (let i = game.pickups.length - 1; i >= 0; i--) {
      const pickup = game.pickups[i];
      pickup.ttl -= dt;
      if (pickup.ttl <= 0) {
        game.pickups.splice(i, 1);
        continue;
      }
      const collector = game.players.find(player => player.alive &&
        (!player.item || !ITEMS[pickup.kind].ammo) && distance(player, pickup) <= player.radius + pickup.radius && canSee(game, player, pickup));
      if (!collector) continue;
      collect(game, collector, pickup);
      game.pickups.splice(i, 1);
    }
    if (game.time < game.nextPickupAt) return;
    game.nextPickupAt = game.time + 2;
    const needsAmmo = game.time >= game.nextInfiniteAt && !game.pickups.some(item => item.kind === 'infinite');
    // Keep a space free for the next unlimited-ammo pickup even if nothing else is collected.
    const supplyCount = game.pickups.filter(item => item.kind !== 'infinite').length;
    if (needsAmmo) spawnPickup(game, 'infinite');
    else if (supplyCount < 4) spawnPickup(game, pickKind(game));
  }

  function segmentBox(x, y, dx, dy, box, pad = 0) {
    let near = 0;
    let far = 1;
    if (dx === 0) {
      if (x < box.x - pad || x > box.x + box.w + pad) return Infinity;
    } else {
      const enter = (box.x - pad - x) / dx;
      const exit = (box.x + box.w + pad - x) / dx;
      near = Math.max(near, Math.min(enter, exit));
      far = Math.min(far, Math.max(enter, exit));
      if (near > far) return Infinity;
    }
    if (dy === 0) {
      if (y < box.y - pad || y > box.y + box.h + pad) return Infinity;
    } else {
      const enter = (box.y - pad - y) / dy;
      const exit = (box.y + box.h + pad - y) / dy;
      near = Math.max(near, Math.min(enter, exit));
      far = Math.min(far, Math.max(enter, exit));
    }
    return near <= far ? near : Infinity;
  }

  function findWallHit(game, x, y, dx, dy, radius) {
    let time = Infinity;
    let normalX = 0;
    let normalY = 0;
    for (const box of game.walls) {
      const contact = segmentBox(x, y, dx, dy, box, radius);
      if (contact === Infinity || contact > time + 0.00001) continue;
      if (contact < time - 0.00001) {
        normalX = 0;
        normalY = 0;
      }
      time = Math.min(time, contact);
      const faceX = dx > 0 ? box.x - radius : box.x + box.w + radius;
      const faceY = dy > 0 ? box.y - radius : box.y + box.h + radius;
      if (dx !== 0 && Math.abs(x + dx * contact - faceX) < 0.0001) normalX = -Math.sign(dx);
      if (dy !== 0 && Math.abs(y + dy * contact - faceY) < 0.0001) normalY = -Math.sign(dy);
    }
    return { time, normalX, normalY };
  }

  function segmentTank(x, y, dx, dy, tank, radius) {
    const tx = x - tank.x;
    const ty = y - tank.y;
    const gap = tx * tx + ty * ty - (tank.radius + radius) ** 2;
    if (gap <= 0) return 0;
    const squareLength = dx * dx + dy * dy;
    if (squareLength === 0) return Infinity;
    const projection = tx * dx + ty * dy;
    const discriminant = projection ** 2 - squareLength * gap;
    if (discriminant < 0) return Infinity;
    const hit = (-projection - Math.sqrt(discriminant)) / squareLength;
    return hit >= 0 && hit <= 1 ? hit : Infinity;
  }

  function segmentCircle(x, y, dx, dy, circle, pad = 0) {
    const offsetX = x - circle.x;
    const offsetY = y - circle.y;
    const radius = circle.radius + pad;
    const gap = offsetX * offsetX + offsetY * offsetY - radius * radius;
    if (gap <= 0) return 0;
    const squareLength = dx * dx + dy * dy;
    if (squareLength < CONTACT_EPSILON) return Infinity;
    const projection = offsetX * dx + offsetY * dy;
    const discriminant = projection * projection - squareLength * gap;
    if (discriminant < 0) return Infinity;
    const hit = (-projection - Math.sqrt(discriminant)) / squareLength;
    return hit >= 0 && hit <= 1 ? hit : Infinity;
  }

  function findPortalHit(game, x, y, dx, dy, radius, lock = 0) {
    if (typeof lock === 'number' && lock > 0) return null;
    let first;
    for (const pair of game.portals) {
      for (const [entry, exit] of [[pair.a, pair.b], [pair.b, pair.a]]) {
        if (lock?.id === pair.id && lock.entry === entry && distance({ x, y }, entry) < entry.radius + radius + 4) continue;
        const time = segmentCircle(x, y, dx, dy, entry, radius);
        if (time === Infinity || (first && time >= first.time - CONTACT_EPSILON)) continue;
        first = { time, entry, exit, id: pair.id };
      }
    }
    return first || null;
  }

  function traceBeam(game, origin, angle, range, radius, wallBounces) {
    const segments = [];
    let x = origin.x;
    let y = origin.y;
    let dx = Math.cos(angle);
    let dy = Math.sin(angle);
    let remaining = range;
    let bounces = wallBounces;
    let portalLock;

    for (let contactIndex = 0; contactIndex < MAX_PROJECTILE_CONTACTS && remaining > 1; contactIndex += 1) {
      const travelX = dx * remaining;
      const travelY = dy * remaining;
      const wall = findWallHit(game, x, y, travelX, travelY, radius);
      const portal = findPortalHit(game, x, y, travelX, travelY, radius, portalLock);
      if (portal && portal.time < wall.time - CONTACT_EPSILON) {
        const hitX = x + travelX * portal.time;
        const hitY = y + travelY * portal.time;
        segments.push({ from: { x, y }, to: { x: hitX, y: hitY } });
        remaining *= 1 - portal.time;
        const exit = portalDestination(game, { radius }, portal.exit, dx, dy);
        if (!exit) break;
        x = exit.x;
        y = exit.y;
        portalLock = { id: portal.id, entry: portal.exit };
        continue;
      }

      if (!Number.isFinite(wall.time)) {
        segments.push({ from: { x, y }, to: { x: x + travelX, y: y + travelY } });
        break;
      }

      const hitX = x + travelX * wall.time;
      const hitY = y + travelY * wall.time;
      segments.push({ from: { x, y }, to: { x: hitX, y: hitY } });
      remaining *= 1 - wall.time;
      if (bounces <= 0 || (!wall.normalX && !wall.normalY)) break;
      bounces -= 1;
      if (wall.normalX) dx *= -1;
      if (wall.normalY) dy *= -1;
      x = hitX + wall.normalX * 0.03;
      y = hitY + wall.normalY * 0.03;
    }
    return segments;
  }

  function pointInRect(point, rect) {
    return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h;
  }

  function bushOccludes(game, from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    for (const bush of game.terrain.bushes) {
      if (pointInRect(from, bush) && pointInRect(to, bush)) continue;
      if (segmentBox(from.x, from.y, dx, dy, bush) !== Infinity) return true;
    }
    return false;
  }

  function canSee(game, from, to, pad = 0) {
    const clearOfWalls = game.obstacles.every(box =>
      segmentBox(from.x, from.y, to.x - from.x, to.y - from.y, box, pad) === Infinity);
    return clearOfWalls && !bushOccludes(game, from, to);
  }

  function beamCanSee(game, segments, target, radius = 2) {
    return segments.some(({ from, to }) => {
      if (segmentTank(from.x, from.y, to.x - from.x, to.y - from.y, target, radius) === Infinity) return false;
      return canSee(game, from, target);
    });
  }

  function isPositionFree(world, x, y, radius, occupied = []) {
    const border = EDGE + radius;
    if (x < border || x > world.width - border || y < border || y > world.height - border) return false;
    for (const box of world.obstacles) {
      const dx = x - clamp(x, box.x, box.x + box.w);
      const dy = y - clamp(y, box.y, box.y + box.h);
      if (dx * dx + dy * dy < radius * radius) return false;
    }
    return occupied.every(other => Math.hypot(x - other.x, y - other.y) >= radius + other.radius + 8);
  }

  function canMove(game, tank, x, y) {
    const radius = tank.radius;
    const border = EDGE + radius;
    if (x < border || x > game.width - border || y < border || y > game.height - border) return false;
    for (const box of game.obstacles) {
      const dx = x - clamp(x, box.x, box.x + box.w);
      const dy = y - clamp(y, box.y, box.y + box.h);
      if (dx * dx + dy * dy < radius * radius) return false;
    }
    for (const other of game.tanks) {
      if (other === tank || !other.alive) continue;
      if (other.team === 'enemy' && !other.active) continue;
      const next = (x - other.x) ** 2 + (y - other.y) ** 2;
      const distance = (tank.x - other.x) ** 2 + (tank.y - other.y) ** 2;
      if (next < (radius + other.radius + 1) ** 2 && next < distance) return false;
    }
    return true;
  }

  function createMapWorld(mapSpec) {
    const { columns, rows, tileSize } = mapSpec;
    const width = columns * tileSize;
    const height = rows * tileSize;
    const horizontal = mapSpec.horizontalWalls.map(([row, left, right]) => ({
      x: left * tileSize - WALL / 2, y: row * tileSize - WALL / 2,
      w: (right - left) * tileSize + WALL, h: WALL,
    }));
    const vertical = mapSpec.verticalWalls.map(([column, top, bottom]) => ({
      x: column * tileSize - WALL / 2, y: top * tileSize - WALL / 2,
      w: WALL, h: (bottom - top) * tileSize + WALL,
    }));
    const obstacles = [...horizontal, ...vertical];
    const portals = mapSpec.portals.map(pair => ({
      id: pair.id,
      a: { x: pair.a[0] * tileSize, y: pair.a[1] * tileSize, radius: pair.radius },
      b: { x: pair.b[0] * tileSize, y: pair.b[1] * tileSize, radius: pair.radius },
    }));
    const zones = values => values.map(([x, y, w, h]) => ({
      x: x * tileSize, y: y * tileSize, w: w * tileSize, h: h * tileSize,
    }));
    const centers = Array.from({ length: rows * columns }, (_, index) => ({
      x: (index % columns + 0.5) * tileSize,
      y: (Math.floor(index / columns) + 0.5) * tileSize,
    }));
    const bounds = [
      { x: 0, y: 0, w: EDGE, h: height },
      { x: width - EDGE, y: 0, w: EDGE, h: height },
      { x: 0, y: 0, w: width, h: EDGE },
      { x: 0, y: height - EDGE, w: width, h: EDGE },
    ];

    const world = {
      id: mapSpec.id, name: mapSpec.name, sizeName: mapSpec.sizeName,
      columns, rows, tileSize, width, height, obstacles, bounds,
      terrain: {
        water: zones(mapSpec.water), bushes: zones(mapSpec.bushes), speedBumps: zones(mapSpec.speedBumps),
        firePits: zones(mapSpec.firePits), mud: zones(mapSpec.mud), ice: zones(mapSpec.ice),
        acidPools: zones(mapSpec.acidPools),
        wind: mapSpec.wind.map(([x, y, w, h, angle]) => ({
          x: x * tileSize, y: y * tileSize, w: w * tileSize, h: h * tileSize,
          vx: Math.cos(angle), vy: Math.sin(angle),
        })),
      },
      portals, centers, routes: [],
      playerSpawns: mapSpec.playerSpawns,
      enemySpawns: mapSpec.enemySpawns,
      pickupSpawns: mapSpec.pickupSpawns.map(([column, row]) => ({ x: column * tileSize, y: row * tileSize })),
    };

    const neighbors = centers.map((center, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const adjacent = [column > 0 ? index - 1 : -1, column + 1 < columns ? index + 1 : -1,
        row > 0 ? index - columns : -1, row + 1 < rows ? index + columns : -1];
      if (!isPositionFree(world, center.x, center.y, 17)) return [];
      return adjacent.filter(other => other >= 0 && isPositionFree(world, centers[other].x, centers[other].y, 17) &&
        obstacles.every(box => segmentBox(center.x, center.y,
          centers[other].x - center.x, centers[other].y - center.y, box, 17) === Infinity));
    });

    for (const pair of portals) {
      const first = nearestCenterIndex(centers, pair.a);
      const second = nearestCenterIndex(centers, pair.b);
      if (!neighbors[first].includes(second)) neighbors[first].push(second);
      if (!neighbors[second].includes(first)) neighbors[second].push(first);
    }

    world.routes = centers.map((_, goal) => {
      const next = new Int16Array(centers.length).fill(-1);
      const queue = [goal];
      next[goal] = goal;
      for (let index = 0; index < queue.length; index += 1) {
        for (const neighbor of neighbors[queue[index]]) {
          if (next[neighbor] !== -1) continue;
          next[neighbor] = queue[index];
          queue.push(neighbor);
        }
      }
      return next;
    });

    return world;
  }

  function nearestCenterIndex(centers, point) {
    let bestIndex = 0;
    let bestDistance = Infinity;
    for (let index = 0; index < centers.length; index += 1) {
      const gap = distance(centers[index], point);
      if (gap >= bestDistance) continue;
      bestIndex = index;
      bestDistance = gap;
    }
    return bestIndex;
  }

  function resolveSpawn(world, requested, radius, occupied, kind) {
    const target = { x: requested[0] * world.tileSize, y: requested[1] * world.tileSize };
    const candidates = [...world.centers].sort((first, second) => distance(first, target) - distance(second, target));
    const point = candidates.find(candidate => isPositionFree(world, candidate.x, candidate.y, radius, occupied));
    if (!point) throw new Error(`No safe spawn point found for ${world.id}`);
    return [point.x / world.tileSize, point.y / world.tileSize, kind];
  }

  function move(game, tank, dx, dy, dt = 1 / 60) {
    tank.movedThisFrame = true;
    const previousX = tank.x;
    const previousY = tank.y;
    const onIce = game.terrain.ice.some(rect => pointInRect(tank, rect) || pointInRect({ x: tank.x + dx * 0.5, y: tank.y + dy * 0.5 }, rect));
    if (onIce && dt > 0) {
      const response = Math.min(1, dt * (Math.hypot(dx, dy) > 0.01 ? 6 : 1.35));
      tank.iceVx += (dx / dt - tank.iceVx) * response;
      tank.iceVy += (dy / dt - tank.iceVy) * response;
      dx = tank.iceVx * dt;
      dy = tank.iceVy * dt;
    } else {
      tank.iceVx = 0;
      tank.iceVy = 0;
    }
    const scale = terrainSpeedScale(game, tank.x + dx * 0.5, tank.y + dy * 0.5);
    moveAxis(game, tank, 'x', dx * scale);
    moveAxis(game, tank, 'y', dy * scale);
    if (onIce && dt > 0) {
      if (Math.abs(tank.x - previousX - dx * scale) > 0.1) tank.iceVx = 0;
      if (Math.abs(tank.y - previousY - dy * scale) > 0.1) tank.iceVy = 0;
    }
    return Math.hypot(tank.x - previousX, tank.y - previousY);
  }

  function terrainSpeedScale(game, x, y) {
    let scale = 1;
    if (game.terrain.water.some(rect => pointInRect({ x, y }, rect))) scale = Math.min(scale, 0.72);
    if (game.terrain.speedBumps.some(rect => pointInRect({ x, y }, rect))) scale = Math.min(scale, 0.54);
    if (game.terrain.mud.some(rect => pointInRect({ x, y }, rect))) scale = Math.min(scale, 0.46);
    if (game.terrain.ice.some(rect => pointInRect({ x, y }, rect))) scale = Math.max(scale, 1.08);
    return scale;
  }

  function updateTerrainHazards(game, dt) {
    for (const tank of game.tanks) {
      if (!tank.alive || !tank.active) continue;
      tank.terrainDamageCooldown = Math.max(0, tank.terrainDamageCooldown - dt);
      const burning = game.terrain.firePits.some(rect => pointInRect(tank, rect));
      if (burning && tank.terrainDamageCooldown <= 0) {
        tank.terrainDamageCooldown = 0.42;
        damage(game, tank, 8, 'fire');
        effect(game, 'fireHit', tank, 0.34, tank.radius + 9, { value: 8 });
      }
      const poisoned = game.terrain.acidPools.some(rect => pointInRect(tank, rect));
      tank.toxinDamageCooldown = Math.max(0, tank.toxinDamageCooldown - dt);
      if (poisoned && tank.toxinDamageCooldown <= 0) {
        tank.toxinDamageCooldown = 0.62;
        damage(game, tank, 6, 'acid');
        effect(game, 'acidHit', tank, 0.42, tank.radius + 11, { value: 6 });
      }
    }
  }

  function applyWind(game, dt) {
    for (const tank of game.tanks) {
      if (!tank.alive || !tank.active) continue;
      let vx = 0;
      let vy = 0;
      for (const current of game.terrain.wind) {
        if (!pointInRect(tank, current)) continue;
        vx += current.vx;
        vy += current.vy;
      }
      const magnitude = Math.hypot(vx, vy);
      if (magnitude > 0.01) move(game, tank, vx / magnitude * 43 * dt, vy / magnitude * 43 * dt, dt);
    }
  }

  function applyIceDrift(game, dt) {
    for (const tank of game.tanks) {
      if (!tank.alive || !tank.active || tank.movedThisFrame) continue;
      const onIce = game.terrain.ice.some(rect => pointInRect(tank, rect));
      if (!onIce) {
        tank.iceVx = 0;
        tank.iceVy = 0;
        continue;
      }
      const dx = tank.iceVx * dt;
      const dy = tank.iceVy * dt;
      const scale = terrainSpeedScale(game, tank.x + dx * 0.5, tank.y + dy * 0.5);
      const startX = tank.x;
      const startY = tank.y;
      moveAxis(game, tank, 'x', dx * scale);
      moveAxis(game, tank, 'y', dy * scale);
      if (Math.abs(tank.x - startX - dx * scale) > 0.1) tank.iceVx = 0;
      if (Math.abs(tank.y - startY - dy * scale) > 0.1) tank.iceVy = 0;
      const friction = Math.exp(-1.35 * dt);
      tank.iceVx *= friction;
      tank.iceVy *= friction;
    }
  }

  function portalDestination(game, mover, exit, dx, dy, isTank = false) {
    const travelAngle = Math.hypot(dx, dy) > CONTACT_EPSILON ? Math.atan2(dy, dx) : 0;
    const offset = exit.radius + mover.radius + 2;
    const turns = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2, Math.PI * 0.75, -Math.PI * 0.75, Math.PI];
    for (const turnBy of turns) {
      const angle = travelAngle + turnBy;
      const x = exit.x + Math.cos(angle) * offset;
      const y = exit.y + Math.sin(angle) * offset;
      const clear = isTank ? canMove(game, mover, x, y) : isPositionFree(game, x, y, mover.radius);
      if (clear) return { x, y };
    }
    return null;
  }

  function moveAxis(game, tank, axis, delta) {
    if (Math.abs(delta) < CONTACT_EPSILON) return;
    const startX = tank.x;
    const startY = tank.y;
    const dx = axis === 'x' ? delta : 0;
    const dy = axis === 'y' ? delta : 0;
    const portal = findPortalHit(game, startX, startY, dx, dy, tank.radius, tank.portalCooldown);
    if (portal) {
      const destination = portalDestination(game, tank, portal.exit, dx, dy, true);
      if (destination) {
        tank.x = destination.x;
        tank.y = destination.y;
        tank.portalCooldown = 0.14;
        moveAxis(game, tank, axis, delta * (1 - portal.time));
        return;
      }
    }
    const nextX = startX + dx;
    const nextY = startY + dy;
    if (canMove(game, tank, nextX, nextY)) {
      tank.x = nextX;
      tank.y = nextY;
    }
  }

  function waypoint(game, tank, target) {
    const pad = tank.radius;
    if (game.obstacles.every(box => segmentBox(tank.x, tank.y, target.x - tank.x, target.y - tank.y, box, pad) === Infinity)) return target;
    const originColumn = clamp(Math.floor(tank.x / game.tileSize), 0, game.columns - 1);
    const originRow = clamp(Math.floor(tank.y / game.tileSize), 0, game.rows - 1);
    const goalColumn = clamp(Math.floor(target.x / game.tileSize), 0, game.columns - 1);
    const goalRow = clamp(Math.floor(target.y / game.tileSize), 0, game.rows - 1);
    const origin = originRow * game.columns + originColumn;
    const goal = goalRow * game.columns + goalColumn;
    const route = game.routes[goal];
    if (!route) return target;
    if (origin === goal || route[origin] === -1) return target;
    let next = game.centers[origin];
    let tile = route[origin];
    for (let lookAhead = 0; lookAhead < 4; lookAhead += 1) {
      const center = game.centers[tile];
      const clear = game.obstacles.every(box => segmentBox(tank.x, tank.y, center.x - tank.x, center.y - tank.y, box, pad) === Infinity);
      if (!clear) break;
      next = center;
      if (tile === goal) break;
      tile = route[tile];
    }
    return next;
  }

  function steer(game, tank, desired, amount, dt) {
    const side = tank.id.charCodeAt(tank.id.length - 1) % 2 ? 1 : -1;
    const step = amount * (tank.slow > 0 ? 0.53 : 1) * dt;
    for (const bend of [0, 0.55, -0.55, 1.1, -1.1, 1.65, -1.65]) {
      const angle = desired + bend * side;
      const dx = Math.cos(angle) * step;
      const dy = Math.sin(angle) * step;
      if (!canMove(game, tank, tank.x + dx, tank.y + dy)) continue;
      const moved = move(game, tank, dx, dy, dt);
      if (moved > 0.04) {
        tank.bodyAngle = turn(tank.bodyAngle, angle, dt * 8);
        return moved;
      }
    }
    return 0;
  }

  function fire(game, tank) {
    if (tank.infinite <= 0) {
      if (tank.ammo === 0) return;
      tank.ammo--;
      tank.reloadDuration = tank.magazine.delay;
      tank.reload = tank.magazine.delay;
    }
    const enemy = tank.team === 'enemy' && game.mode === 'campaign';
    const mage = tank.role === 'mage';
    const hard = game.difficulty === 'hard';
    const type = enemy ? 'enemy' : mage ? 'arcane' : 'shell';
    const speed = enemy ? (hard ? 267 : 230) : tank.bulletSpeed;
    const damage = tank.damage * (enemy && hard ? 1.2 : 1);
    const radius = mage || enemy ? 4 : 5;
    launch(game, tank, { type, speed, radius, damage, ttl: 2.45, bounces: 2 });
    const haste = tank.quickload > 0 || tank.overdrive > 0 ? 0.58 : 1;
    tank.weapon = enemy
      ? ENEMY_TYPES[tank.kind].delay * (0.85 + random(game) * 0.36) * (hard ? 0.79 : 1)
      : tank.fireInterval * haste - tank.fireRemainder;
    game.events.push({ type: 'fire', team: tank.team, kind: type });
  }

  function launch(game, tank, { type, speed, radius, damage, ttl, bounces, angle = tank.angle }) {
    const offset = tank.radius + 5;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const contact = findWallHit(game, tank.x, tank.y, dx * offset, dy * offset, radius).time;
    const muzzle = Math.min(offset, Math.max(0, offset * contact - 0.1));
    const x = tank.x + dx * muzzle;
    const y = tank.y + dy * muzzle;
    const bullet = { x, y, vx: dx * speed, vy: dy * speed, team: tank.team, ownerId: tank.id, type, radius, damage, ttl, bounces };
    tank.recoil = Math.max(tank.recoil, type === 'gatling' ? 0.35 : type === 'missile' || type === 'frag' ? 1 : 0.65);
    game.bullets.push(bullet);
    effect(game, 'muzzle', tank, 0.12, type === 'orb' ? 19 : 12, { x, y, angle });
    return bullet;
  }

  function traceLaser(game, tank) {
    return traceBeam(game, tank, tank.angle, 1200, 1, 5);
  }

  function fireLaser(game, tank) {
    const segments = traceLaser(game, tank);
    effect(game, 'laser', tank, 0.36, 3, { segments });
    for (const target of game.tanks) {
      if (!target.alive || !target.active || target.id === tank.id || !beamCanSee(game, segments, target)) continue;
      for (const { from, to } of segments) {
        if (segmentTank(from.x, from.y, to.x - from.x, to.y - from.y, target, 2) === Infinity) continue;
        damage(game, target, 98, tank.team);
        break;
      }
    }
    game.laserPath = null;
  }

  function layMine(game, tank) {
    const dx = -Math.cos(tank.bodyAngle) * 23;
    const dy = -Math.sin(tank.bodyAngle) * 23;
    const hit = findWallHit(game, tank.x, tank.y, dx, dy, 8);
    const fraction = Math.min(1, hit.time - 0.01);
    game.mines.push({
      x: tank.x + dx * fraction, y: tank.y + dy * fraction, team: tank.team, ownerId: tank.id, radius: 8,
      type: 'mine', arm: 0.32, ttl: 20, damage: 95,
    });
  }

  function useWeapon(game, tank, item) {
    const kind = item.kind;
    if (kind !== 'gatling' || item.ammo === ITEMS.gatling.ammo) {
      game.events.push({ type: 'item', kind, team: tank.team, playerId: tank.id });
    }
    switch (kind) {
      case 'laser':
        fireLaser(game, tank);
        break;
      case 'gatling':
        launch(game, tank, {
          type: kind, radius: 3, speed: 680, damage: 10, bounces: 1, ttl: 0.55,
          angle: tank.angle + (random(game) - 0.5) * 0.22,
        });
        game.events.push({ type: 'fire', kind, team: tank.team });
        break;
      case 'missile':
        launch(game, tank, { type: kind, radius: 5, speed: 290, damage: 105, bounces: 0, ttl: 4 });
        break;
      case 'frag':
        item.remote = launch(game, tank, { type: kind, radius: 6, speed: 310, damage: 70, bounces: 5, ttl: 2.5 });
        break;
      case 'mine':
        layMine(game, tank);
        break;
    }
    item.ammo--;
    if (!item.ammo && !item.remote) tank.item = null;
    tank.weapon = kind === 'gatling' ? 0.075 : 0.26;
  }

  function playerFire(game, input) {
    const tank = input.tank || game.player;
    const item = tank.item;
    const pressed = input.firePressed || (input.fire && !tank.firing);
    tank.firing = Boolean(input.fire);
    if (tank === game.player) game.laserPath = item?.kind === 'laser' ? traceLaser(game, tank) : null;
    if (!input.fire && !pressed) return;
    if (item?.remote) {
      if (pressed) item.remote.ttl = 0;
      return;
    }
    if (item && item.kind !== 'gatling' && pressed) {
      useWeapon(game, tank, item);
      return;
    }
    if (pressed && !item && !tank.ammo && !tank.infinite) {
      game.events.push({ type: 'empty', team: tank.team });
    }
    if (tank.weapon > 0) return;
    if (item?.kind === 'gatling') {
      useWeapon(game, tank, item);
    } else if (tank.ammo || tank.infinite > 0) {
      fire(game, tank);
    }
  }

  function damage(game, tank, amount, source, skipMirror = false) {
    if (!tank.alive) return;
    if (tank.team === 'enemy' && !tank.active) return;
    if (tank.phase > 0) return;
    if (tank.shield > 0) amount *= 0.16;
    if (tank.dash > 0) amount *= 0.4;
    tank.hp = Math.max(0, tank.hp - amount);
    tank.flash = 0.15;
    effect(game, 'damage', tank, 0.55, 0, {
      value: Math.max(1, Math.round(amount)),
      offsetX: ((tank.id.charCodeAt(0) || 0) % 7 - 3) * 2,
      offsetY: -tank.radius - 8,
    });
    game.events.push({ type: 'hit', team: tank.team, kind: tank.kind || tank.role });
    if (tank.hp > 0) {
      const hostileSource = game.mode === 'campaign' ? source === 'enemy' : source !== tank.team;
      if (!skipMirror && tank.mirror > 0 && hostileSource) {
        const sourceTank = [...game.enemies, ...game.players].find(enemy => enemy.alive && enemy.team === source && distance(tank, enemy) < 72);
        if (sourceTank) damage(game, sourceTank, amount * 0.72, tank.team, true);
        effect(game, 'mirror', tank, 0.32, tank.radius + 12);
      }
      return;
    }

    tank.alive = false;
    effect(game, 'explosion', tank, 0.65, tank.radius * 2.8);
    const killer = game.players.find(player => player.team === source);
    if (killer && isContender(game, tank) && killer !== tank) {
      killer.kills += 1;
      tank.deaths += 1;
      tank.respawnTimer = 2.7;
      game.kills += 1;
      if (killer === game.player) game.playerKills += 1;
      if (killer === game.players[1]) game.allyKills += 1;
      game.score += 100;
      updateLeader(game);
    } else if (isContender(game, tank)) {
      tank.deaths += 1;
      tank.respawnTimer = 2.7;
    }
    if (tank.team === 'enemy' && game.mode === 'campaign') {
      game.kills += 1;
      if (source === 'player') game.playerKills += 1;
      if (source === 'ally') game.allyKills += 1;
      const baseScore = tank.kind === 'heavy' ? 220 : tank.kind === 'guard' ? 150 : 100;
      game.score += baseScore + (source === 'player' ? 50 : 0);
    }
    game.events.push({ type: 'kill', team: tank.team, kind: tank.kind || tank.role, source,
      victimId: tank.id, killerId: killer?.id || null });
  }

  function cast(game, tank, index, target) {
    const skill = tank.skills[index];
    if (!skill) return;
    if (tank.team === 'enemy' && game.mode === 'campaign' && tank.stun > 0) return;
    if (tank.cooldowns[index] > 0) return;
    if (skill.id === 'repair' && tank.hp >= tank.maxHp) {
      game.events.push({ type: 'repairFull', team: tank.team });
      return;
    }
    tank.cooldowns[index] = skill.cooldown;
    game.events.push({ type: 'ability', skill: skill.id, team: tank.team, playerId: tank.id, kind: tank.role, name: skill.name, index });

    switch (skill.id) {
      case 'dash':
        tank.dash = 0.31;
        tank.dashAngle = tank.angle;
        tank.dashHits.clear();
        tank.trail = 0;
        break;
      case 'shield': {
        tank.shield = 2.8;
        effect(game, 'shield', tank, 0.55, tank.radius + 10);
        const teammates = game.mode === 'campaign'
          ? [tank.team === 'player' ? game.ally : game.player]
          : [];
        for (const teammate of teammates) {
          if (teammate.alive && distance(tank, teammate) < 145) {
            teammate.shield = Math.max(teammate.shield, 2.15);
            effect(game, 'shield', teammate, 0.55, teammate.radius + 10);
          }
        }
        break;
      }
      case 'blast':
        launch(game, tank, { type: 'orb', speed: 370, radius: 8, damage: 42, ttl: 1.05, bounces: 0 });
        game.events.push({ type: 'fire', team: tank.team, kind: 'orb' });
        break;
      case 'frost': {
        const range = Math.min(distance(tank, target), 330);
        const x = clamp(tank.x + Math.cos(tank.angle) * range, 40, game.width - 40);
        const y = clamp(tank.y + Math.sin(tank.angle) * range, 40, game.height - 40);
        effect(game, 'frost', tank, 3.45, 99, { x, y, pulse: 0, ownerId: tank.id });
        break;
      }
      case 'repair': {
    const value = Math.min(35, tank.maxHp - tank.hp);
        tank.hp += value;
        effect(game, 'repair', tank, 0.65, tank.radius + 14, { value });
        break;
      }
      case 'volley':
        for (const spread of [-0.28, -0.14, 0, 0.14, 0.28]) {
          launch(game, tank, {
            type: 'volley', speed: 510, radius: 3, damage: 11, ttl: 0.8, bounces: 1, angle: tank.angle + spread,
          });
        }
        effect(game, 'volley', tank, 0.24, 48);
        break;
      case 'timeRewind': {
        const snapshot = tank.history.findLast(state => game.time - state.time >= 2.5 && state.hp > 0) || tank.history[0];
        if (!snapshot) tank.history.push({ x: tank.x, y: tank.y, hp: tank.hp, angle: tank.angle, bodyAngle: tank.bodyAngle, time: game.time - 2.5 });
        const rewind = snapshot || tank.history[0];
        const fromX = tank.x;
        const fromY = tank.y;
        tank.x = rewind.x;
        tank.y = rewind.y;
        tank.angle = rewind.angle;
        tank.bodyAngle = rewind.bodyAngle;
        tank.hp = Math.max(tank.hp, Math.min(tank.maxHp, rewind.hp));
        tank.alive = true;
        tank.history = tank.history.filter(state => state.time <= rewind.time);
        effect(game, 'rewind', tank, 0.65, tank.radius + 22, { fromX, fromY, fromTime: game.time });
        break;
      }
      case 'mirror':
        tank.mirror = 2.4;
        effect(game, 'mirror', tank, 0.55, tank.radius + 15);
        break;
      case 'shockwave': {
        for (const enemy of opponents(game, tank)) {
          if (!enemy.alive || !enemy.active || distance(tank, enemy) > 190) continue;
          const angle = direction(tank, enemy);
          if (enemy.team === 'enemy' && game.mode === 'campaign') {
            enemy.stun = Math.max(enemy.stun, 0.72);
            enemy.slow = Math.max(enemy.slow, 1.1);
          }
          const push = 42;
          if (canMove(game, enemy, enemy.x + Math.cos(angle) * push, enemy.y + Math.sin(angle) * push)) {
            enemy.x += Math.cos(angle) * push;
            enemy.y += Math.sin(angle) * push;
          }
          damage(game, enemy, 18, tank.team);
        }
        effect(game, 'shockwave', tank, 0.55, 205);
        break;
      }
      case 'rail': {
        const segments = traceBeam(game, tank, tank.angle, 620, 1, 0);
        for (const target of game.tanks) {
          if (!target.alive || !target.active || target.id === tank.id || !beamCanSee(game, segments, target, target.radius + 8)) continue;
          if (segments.some(({ from, to }) => segmentTank(from.x, from.y,
            to.x - from.x, to.y - from.y, target, target.radius + 8) !== Infinity)) damage(game, target, 46, tank.team);
        }
        const length = segments.reduce((total, segment) => total + distance(segment.from, segment.to), 0);
        effect(game, 'railshot', tank, 0.32, length, { segments });
        break;
      }
      case 'overdrive':
        tank.overdrive = 4;
        tank.infinite = Math.max(tank.infinite, 4);
        effect(game, 'overdrive', tank, 0.6, tank.radius + 18);
        break;
      case 'quickload':
        tank.ammo = tank.magazine.capacity;
        tank.reload = 0;
        tank.reloadDuration = tank.magazine.delay;
        tank.weapon = Math.min(tank.weapon, 0.05);
        tank.quickload = 3;
        effect(game, 'quickload', tank, 0.5, tank.radius + 18);
        break;
      case 'phase': {
        const fromX = tank.x;
        const fromY = tank.y;
        for (let step = 1; step <= 18; step += 1) {
          const x = fromX + Math.cos(tank.angle) * step * 15;
          const y = fromY + Math.sin(tank.angle) * step * 15;
          if (!canMove(game, tank, x, y)) break;
          tank.x = x;
          tank.y = y;
        }
        tank.phase = 0.5;
        effect(game, 'phase', tank, 0.55, 30, { fromX, fromY });
        break;
      }
      case 'emp':
        for (const enemy of opponents(game, tank)) {
          if (!enemy.alive || !enemy.active) continue;
          if (enemy.team === 'enemy' && game.mode === 'campaign') {
            enemy.stun = Math.max(enemy.stun, 1.15);
            enemy.slow = Math.max(enemy.slow, 2);
          }
          damage(game, enemy, 14, tank.team);
        }
        effect(game, 'emp', tank, 0.8, 950);
        break;
    }
  }

  function dash(game, tank, dt) {
    const step = Math.min(tank.dash, dt) * 620;
    const dx = Math.cos(tank.dashAngle) * step;
    const dy = Math.sin(tank.dashAngle) * step;
    tank.bodyAngle = tank.dashAngle;
    tank.trail -= dt;
    if (tank.trail <= 0) {
      effect(game, 'dash', tank, 0.22, tank.radius * 1.9, { angle: tank.dashAngle });
      tank.trail = 0.032;
    }
    for (const enemy of opponents(game, tank)) {
      if (!enemy.alive || !enemy.active || tank.dashHits.has(enemy.id)) continue;
      if (segmentTank(tank.x, tank.y, dx, dy, enemy, tank.radius + 4) !== Infinity && canSee(game, tank, enemy)) {
        tank.dashHits.add(enemy.id);
        damage(game, enemy, enemy.slow > 0 ? 50 : 39, tank.team);
        effect(game, 'impact', enemy, 0.28, 21, { team: tank.team, angle: tank.dashAngle });
      }
    }
    move(game, tank, dx, dy, dt);
    tank.dash = Math.max(0, tank.dash - dt);
  }

  function drivePlayer(game, input, dt) {
    const tank = input.tank || game.player;
    const target = Number.isFinite(input.aimX) && Number.isFinite(input.aimY)
      ? { x: input.aimX, y: input.aimY }
      : { x: tank.x + Math.cos(tank.angle) * 230, y: tank.y + Math.sin(tank.angle) * 230 };
    if (distance(tank, target) > 2) tank.angle = direction(tank, target);
    if (input.skill1) cast(game, tank, 0, target);
    if (input.skill2) cast(game, tank, 1, target);
    if (input.skill3) cast(game, tank, 2, target);

    if (tank.dash > 0) {
      dash(game, tank, dt);
    } else {
      const x = Number.isFinite(input.x) ? input.x : 0;
      const y = Number.isFinite(input.y) ? input.y : 0;
      const magnitude = Math.hypot(x, y);
      if (magnitude > 0.02) {
        const step = tank.speed * dt / Math.max(1, magnitude);
        move(game, tank, x * step, y * step, dt);
        tank.bodyAngle = turn(tank.bodyAngle, Math.atan2(y, x), 13 * dt);
      }
    }

    playerFire(game, { ...input, tank });
  }

  function chooseTarget(game, tank, options) {
    let nearest;
    let best = Infinity;
    for (const option of options) {
      if (!option.alive || !option.active) continue;
      if (bushOccludes(game, tank, option)) continue;
      const score = distance(tank, option) + (canSee(game, tank, option) ? 0 : 110);
      if (score < best) {
        nearest = option;
        best = score;
      }
    }
    return nearest;
  }

  function updateVisibility(game) {
    for (const enemy of game.enemies) {
      enemy.visibleToPlayer = game.player.alive && !bushOccludes(game, game.player, enemy);
    }
  }

  function driveAlly(game, dt) {
    const tank = game.ally;
    const player = game.player;
    const target = chooseTarget(game, tank, game.enemies);
    if (tank.dash > 0) {
      dash(game, tank, dt);
      return;
    }

    const gap = target ? distance(tank, target) : Infinity;
    const partnerGap = distance(tank, player);
    const visible = target && canSee(game, tank, target, 5);
    const warrior = tank.role === 'warrior';
    const preferred = warrior ? 165 : 229;
    const targetAngle = target ? direction(tank, target) : tank.angle;
    tank.angle = turn(tank.angle, targetAngle, dt * 9);
    const clearShot = visible && Math.cos(tank.angle - targetAngle) > 0.985;
    if (clearShot && gap < 127 && warrior) cast(game, tank, 0, target);
    if (warrior && gap < 180 && (tank.hp < tank.maxHp * 0.85 || (partnerGap < 140 && player.hp < player.maxHp * 0.8))) {
      cast(game, tank, 1, target);
    }
    if (clearShot && gap < 285 && !warrior) cast(game, tank, 0, target);
    if (clearShot && gap < 310 && !warrior && game.enemies.some(enemy =>
      enemy !== target && enemy.active && enemy.alive && distance(enemy, target) < 105)) {
      cast(game, tank, 1, target);
    }

    if (partnerGap > 265 || (!target && partnerGap > 92)) {
      steer(game, tank, direction(tank, waypoint(game, tank, player)), tank.speed * 0.83, dt);
    } else if (target && (!visible || gap > preferred + 35)) {
      steer(game, tank, direction(tank, waypoint(game, tank, target)), tank.speed * 0.72, dt);
    } else if (target && gap < preferred - 36) {
      steer(game, tank, direction(target, tank) + 0.41, tank.speed * 0.6, dt);
    }

    if (clearShot && gap < 405 && tank.weapon <= 0) {
      fire(game, tank);
      tank.weapon *= 1.34;
    }
  }

  function driveEnemy(game, tank, dt) {
    const target = chooseTarget(game, tank, [game.player, game.ally]);
    if (!target) return;
    const stats = ENEMY_TYPES[tank.kind];
    if (tank.stun > 0) {
      tank.aimWarning = 0;
      tank.weapon = Math.max(tank.weapon, 0.15);
      return;
    }
    const gap = distance(tank, target);
    const visible = canSee(game, tank, target, 4);
    const targetAngle = direction(tank, target);
    const speed = stats.speed * (game.difficulty === 'hard' ? 1.13 : 1);
    const side = tank.id.charCodeAt(tank.id.length - 1) % 2 ? 1 : -1;
    tank.angle = turn(tank.angle, targetAngle, dt * 4.1);
    tank.aimWarning = visible && gap < stats.range + 75 && tank.weapon <= 0.25 ? 1 - tank.weapon / 0.25 : 0;

    if (!visible || gap > stats.range + 32) {
      const next = waypoint(game, tank, target);
      const spread = next === target ? Math.sin(game.time * 1.2 + tank.x / 63) * 0.32 : 0;
      steer(game, tank, direction(tank, next) + spread, speed, dt);
    } else if (gap < stats.range - 40) {
      steer(game, tank, targetAngle + Math.PI + side * 0.28, speed * 0.76, dt);
    } else {
      steer(game, tank, targetAngle + side * Math.PI / 2, speed * 0.44, dt);
    }

    if (visible && gap < stats.range + 75 && tank.weapon <= 0 && Math.cos(tank.angle - targetAngle) > 0.988) {
      const aimed = tank.angle;
      tank.angle += (random(game) - 0.5) * (game.difficulty === 'hard' ? 0.10 : 0.23);
      fire(game, tank);
      tank.angle = aimed;
    }
  }

  function burst(game, bullet) {
    effect(game, 'blast', bullet, 0.48, 105);
    for (const tank of game.tanks) {
      if (!tank.alive || !tank.active || tank.id === bullet.ownerId) continue;
      const gap = distance(bullet, tank);
      if (gap > 105 + tank.radius || !canSee(game, bullet, tank)) continue;
      damage(game, tank, bullet.damage * (1 - Math.min(0.58, gap / 158)), bullet.team);
    }
  }

  function detonate(game, source) {
    const kind = source.type;
    const radius = kind === 'frag' ? 62 : 92;
    effect(game, 'detonate', source, 0.43, radius, { kind });
    game.events.push({ type: 'detonate', team: source.team, kind });
    for (const tank of game.tanks) {
      if (!tank.alive || !tank.active || tank.id === source.ownerId || !canSee(game, source, tank)) continue;
      const gap = Math.max(0, distance(source, tank) - tank.radius);
      if (gap <= radius) damage(game, tank, source.damage * (1 - 0.55 * gap / radius), source.team);
    }
    if (kind !== 'frag') return;
    const owner = game.tanks.find(tank => tank.id === source.ownerId);
    if (owner?.item?.remote === source) owner.item = null;
    for (let i = 0; i < 16; i++) {
      const angle = i * TAU / 16;
      game.bullets.push({
        x: source.x, y: source.y, vx: Math.cos(angle) * 415, vy: Math.sin(angle) * 415,
        type: 'shard', radius: 3, damage: 24, team: source.team, ownerId: source.ownerId, bounces: 1, ttl: 0.55,
      });
    }
  }

  function updateMines(game, dt) {
    for (let i = game.mines.length - 1; i >= 0; i--) {
      const mine = game.mines[i];
      mine.arm = Math.max(0, mine.arm - dt);
      mine.ttl -= dt;
      const owner = game.tanks.find(tank => tank.id === mine.ownerId);
      const targets = owner ? opponents(game, owner) : game.enemies;
      const triggered = !mine.arm && targets.some(enemy =>
        enemy.alive && distance(mine, enemy) <= enemy.radius + 22 && canSee(game, mine, enemy));
      if (triggered) detonate(game, mine);
      if (triggered || mine.ttl <= 0) game.mines.splice(i, 1);
    }
  }

  function guideMissile(game, bullet, dt) {
    const owner = game.tanks.find(tank => tank.id === bullet.ownerId);
    const target = chooseTarget(game, bullet, owner ? opponents(game, owner) : game.enemies);
    if (!target) return;
    const next = waypoint(game, bullet, target);
    const angle = turn(Math.atan2(bullet.vy, bullet.vx), direction(bullet, next), 12 * dt);
    bullet.vx = Math.cos(angle) * 290;
    bullet.vy = Math.sin(angle) * 290;
  }

  function moveBullets(game, dt) {
    for (let index = game.bullets.length - 1; index >= 0; index -= 1) {
      const bullet = game.bullets[index];
      bullet.portalLock = Math.max(0, (bullet.portalLock || 0) - dt);
      if (bullet.type === 'missile' && bullet.ttl > 0) guideMissile(game, bullet, dt);
      const step = Math.min(dt, bullet.ttl);
      bullet.ttl -= dt;
      if (advanceBullet(game, bullet, step) && bullet.ttl > 0.000001) continue;
      if (bullet.type === 'orb') burst(game, bullet);
      if (bullet.type === 'frag' || bullet.type === 'missile') detonate(game, bullet);
      game.bullets.splice(index, 1);
    }
  }

  function advanceBullet(game, bullet, dt) {
    const targets = game.tanks;
    let remaining = dt;
    for (let contactIndex = 0; contactIndex < MAX_PROJECTILE_CONTACTS && remaining > CONTACT_EPSILON; contactIndex += 1) {
      const dx = bullet.vx * remaining;
      const dy = bullet.vy * remaining;
      const wall = findWallHit(game, bullet.x, bullet.y, dx, dy, bullet.radius);
      let hit;
      let contact = wall.time;
      let contactType = 'wall';
      for (const tank of targets) {
        if (!tank.alive || !tank.active || tank.id === bullet.ownerId) continue;
        const touch = segmentTank(bullet.x, bullet.y, dx, dy, tank, bullet.radius);
        if (touch < contact - CONTACT_EPSILON) {
          hit = tank;
          contact = touch;
          contactType = 'tank';
        }
      }
      const portal = findPortalHit(game, bullet.x, bullet.y, dx, dy, bullet.radius, bullet.portalLock);
      if (portal && portal.time < contact - CONTACT_EPSILON) {
        contact = portal.time;
        contactType = 'portal';
      }

      if (!Number.isFinite(contact)) {
        bullet.x += dx;
        bullet.y += dy;
        return true;
      }
      bullet.x += dx * contact;
      bullet.y += dy * contact;

      if (contactType === 'portal') {
        const destination = portalDestination(game, bullet, portal.exit, dx, dy);
        if (destination) {
          bullet.x = destination.x;
          bullet.y = destination.y;
        } else {
          const magnitude = Math.hypot(bullet.vx, bullet.vy) || 1;
          bullet.x += bullet.vx / magnitude * 0.05;
          bullet.y += bullet.vy / magnitude * 0.05;
        }
        bullet.portalLock = 0.12;
        remaining *= 1 - contact;
        continue;
      }
      if (bullet.type === 'orb') return false;

      if (contactType === 'tank' && hit) {
        if ((hit.mirror > 0 || hit.reflect > 0) &&
            (game.mode === 'campaign' ? bullet.team === 'enemy' : bullet.team !== hit.team)) {
          bullet.team = hit.team;
          bullet.ownerId = hit.id;
          bullet.type = 'reflected';
          bullet.damage *= 2;
          bullet.vx *= -1;
          bullet.vy *= -1;
          bullet.ttl = 1.8;
          effect(game, 'reflect', bullet, 0.28, 24);
          game.events.push({ type: 'reflect', team: hit.team });
          return true;
        }
        if (bullet.type === 'missile' || bullet.type === 'frag') return false;
        damage(game, hit, bullet.damage, bullet.team);
        effect(game, 'impact', bullet, 0.19, 14, { angle: Math.atan2(dy, dx) });
        return false;
      }
      if (bullet.bounces <= 0 || (!wall.normalX && !wall.normalY)) {
        effect(game, 'impact', bullet, 0.15, 10, { angle: Math.atan2(dy, dx) });
        return false;
      }

      bullet.bounces -= 1;
      if (wall.normalX) bullet.vx *= -1;
      if (wall.normalY) bullet.vy *= -1;
      effect(game, 'ricochet', bullet, 0.17, 10, { angle: Math.atan2(bullet.vy, bullet.vx) });
      bullet.x += wall.normalX * 0.03;
      bullet.y += wall.normalY * 0.03;
      remaining *= 1 - contact;
    }
    return remaining <= CONTACT_EPSILON;
  }

  function updateEffects(game, dt) {
    for (let index = game.effects.length - 1; index >= 0; index -= 1) {
      const item = game.effects[index];
      item.age += dt;
      if (item.age >= item.duration) {
        game.effects.splice(index, 1);
        continue;
      }
      if (item.type !== 'frost' || game.status !== 'running') continue;
      item.pulse -= dt;
      const pulse = item.pulse <= 0;
      const owner = game.tanks.find(tank => tank.id === item.ownerId);
      for (const enemy of owner ? opponents(game, owner) : game.enemies) {
        if (!enemy.alive || !enemy.active || distance(item, enemy) > item.radius + enemy.radius * 0.5) continue;
        if (enemy.team === 'enemy' && game.mode === 'campaign') enemy.slow = 0.28;
        if (pulse) damage(game, enemy, item.age < 0.08 ? 13 : 4, item.team);
      }
      if (pulse) item.pulse = 0.42;
    }
  }

  function recordTankState(game, tank, dt) {
    tank.rewindTimer -= dt;
    if (tank.rewindTimer <= 0) {
      tank.rewindTimer = 0.1;
      tank.history.push({ x: tank.x, y: tank.y, hp: tank.hp, angle: tank.angle, bodyAngle: tank.bodyAngle, time: game.time });
      while (tank.history.length > 1 && game.time - tank.history[0].time > 3) tank.history.shift();
    }
  }

  function respawn(game, tank) {
    const preferred = { x: tank.spawnX, y: tank.spawnY };
    const free = point => isPositionFree(game, point.x, point.y, tank.radius) &&
      game.tanks.every(other => other === tank || !other.alive || distance(point, other) >= tank.radius + other.radius + 4);
    const point = free(preferred) ? preferred : game.centers.find(free);
    if (!point) {
      tank.respawnTimer = 0.25;
      return;
    }
    tank.x = point.x;
    tank.y = point.y;
    tank.hp = tank.maxHp;
    tank.alive = true;
    tank.active = true;
    tank.angle = direction(tank, { x: game.width / 2, y: game.height / 2 });
    tank.bodyAngle = tank.angle;
    tank.ammo = tank.magazine.capacity;
    tank.reload = 0;
    tank.weapon = 0;
    tank.item = null;
    tank.firing = false;
    tank.shield = tank.mirror = tank.reflect = tank.overdrive = tank.quickload = 0;
    tank.dash = tank.phase = tank.slow = tank.stun = 0;
    tank.cooldowns.fill(0);
    tank.history.length = 0;
    tank.phase = 1.1;
    tank.respawnTimer = 0;
    game.events.push({ type: 'respawn', team: tank.team, playerId: tank.id });
  }

  function updateRespawns(game, dt) {
    if (game.mode === 'campaign') return;
    for (const tank of game.players) {
      if (tank.alive || tank.respawnTimer <= 0) continue;
      tank.respawnTimer = Math.max(0, tank.respawnTimer - dt);
      if (tank.respawnTimer <= 0) respawn(game, tank);
    }
  }

  function updateTanks(game, dt) {
    for (const tank of game.tanks) {
      tank.movedThisFrame = false;
      if (!tank.alive) continue;
      tank.infinite = tank.infinite <= dt + 0.000001 ? 0 : tank.infinite - dt;
      tank.reflect = tank.reflect <= dt + 0.000001 ? 0 : tank.reflect - dt;
      tank.mirror = tank.mirror <= dt + 0.000001 ? 0 : tank.mirror - dt;
      tank.overdrive = tank.overdrive <= dt + 0.000001 ? 0 : tank.overdrive - dt;
      tank.quickload = tank.quickload <= dt + 0.000001 ? 0 : tank.quickload - dt;
      tank.phase = tank.phase <= dt + 0.000001 ? 0 : tank.phase - dt;
      tank.stun = Math.max(0, tank.stun - dt);
      tank.portalCooldown = Math.max(0, tank.portalCooldown - dt);
      tank.recoil = Math.max(0, tank.recoil - dt * 7);
      game.shake = Math.max(0, (game.shake || 0) - dt * 5.5);
      const magazine = tank.magazine;
      if (tank.ammo < magazine.capacity) {
        tank.reload -= dt;
        if (tank.reload <= 0.000001) {
          tank.ammo++;
          tank.reloadDuration = magazine.interval;
          tank.reload = tank.ammo < magazine.capacity ? tank.reload + magazine.interval : 0;
        }
      }
      // Preserve fractional firing intervals while holding the trigger, even at low frame rates.
      tank.fireRemainder = tank.firing && tank.weapon > 0 ? Math.max(0, dt - tank.weapon) : 0;
      tank.weapon = tank.weapon <= dt + 0.000001 ? 0 : tank.weapon - dt;
      tank.shield = Math.max(0, tank.shield - dt);
      tank.slow = Math.max(0, tank.slow - dt);
      tank.flash = Math.max(0, tank.flash - dt);
      for (let index = 0; index < tank.cooldowns.length; index += 1) {
        tank.cooldowns[index] = Math.max(0, tank.cooldowns[index] - dt);
      }
    }
  }

  function finish(game) {
    if (game.mode !== 'campaign') {
      if (game.time < game.modeTimeLimit) return;
      const ranked = [...game.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.participantIndex - b.participantIndex);
      const first = ranked[0];
      const tied = ranked.filter(player => player.kills === first.kills && player.deaths === first.deaths);
      game.winnerIds = tied.map(player => player.id);
      game.winnerId = tied.length === 1 ? first.id : null;
      game.status = tied.length > 1 ? 'draw' : first === game.player ? 'won' : 'lost';
      game.events.push({ type: game.status === 'draw' ? 'draw' : 'win', winnerId: game.winnerId, winnerIds: game.winnerIds });
      return;
    }
    if (game.player.alive && game.kills < game.totalEnemies) return;
    game.status = game.player.alive ? 'won' : 'lost';
    game.events.push({ type: game.status === 'won' ? 'win' : 'lose' });
  }

  function update(game, dtSeconds, input = {}) {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0 || game.status === 'ready') return game;
    let remaining = Math.min(dtSeconds, 0.12);
    let first = true;
    while (remaining > 0.000001) {
      const dt = Math.min(remaining, 1 / 60);
      remaining -= dt;
      if (game.status === 'running') {
        game.time += dt;
        updateRespawns(game, dt);
        updateTanks(game, dt);
        if (game.player.alive) recordTankState(game, game.player, dt);
        const playerInputs = Array.isArray(input.players) ? input.players : [input];
        if (game.mode === 'campaign') {
          drivePlayer(game, first ? playerInputs[0] : { ...playerInputs[0], skill1: false, skill2: false, skill3: false, firePressed: false }, dt);
          if (game.ally.alive) driveAlly(game, dt);
          updatePickups(game, dt);
        } else {
          for (const [index, tank] of game.players.entries()) {
            if (!tank.alive) continue;
            const playerInput = playerInputs[index] || {};
            drivePlayer(game, first ? { ...playerInput, tank } : {
              ...playerInput, tank, skill1: false, skill2: false, skill3: false, firePressed: false,
            }, dt);
          }
          updatePickups(game, dt);
        }
        for (const enemy of game.enemies) {
          if (enemy.alive && enemy.active) driveEnemy(game, enemy, dt);
        }
        applyIceDrift(game, dt);
        applyWind(game, dt);
        updateVisibility(game);
        updateTerrainHazards(game, dt);
        updateMines(game, dt);
        moveBullets(game, dt);
        updateEffects(game, dt);
        finish(game);
      } else {
        updateEffects(game, dt);
      }
      first = false;
    }
    return game;
  }

  return { create, start, update, WIDTH, HEIGHT, MAPS: MAP_CATALOG, ROLES, SKILLS, ITEMS, MAGAZINE };
})();

export const { create, start, update, WIDTH, HEIGHT, MAPS, ROLES, SKILLS, ITEMS, MAGAZINE } = api;
if (typeof window === 'object') window.TankEngine = api;
export default api;
