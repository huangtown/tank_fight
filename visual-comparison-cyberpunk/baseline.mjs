import engine from '../src/core/game-engine.mjs';

const renderer = (() => {
  'use strict';

  const TAU = Math.PI * 2;
  const BLUE = { light: '#d4fbff', main: '#66ddff', mid: '#3086ed', dark: '#20468e', label: '#a3f1ff' };
  const GREEN = { light: '#e4ffdd', main: '#6affbd', mid: '#28b895', dark: '#1a665f', label: '#adffe0' };
  const ROLE_PALETTES = {
    warrior: BLUE,
    mage: GREEN,
    swift: { light: '#d1fffa', main: '#42fff4', mid: '#26bdcc', dark: '#225377', label: '#9dfff4' },
    fortress: { light: '#f1f1ff', main: '#b1bdff', mid: '#717bb8', dark: '#414674', label: '#dae0ff' },
    arsenal: { light: '#fff2b6', main: '#ffd958', mid: '#c29b38', dark: '#705235', label: '#ffeaa0' },
    rail: { light: '#f9deff', main: '#d49aff', mid: '#984fd6', dark: '#542980', label: '#ebc2ff' },
    loader: { light: '#f3ffce', main: '#c2f769', mid: '#7ebd47', dark: '#406144', label: '#e4ffad' },
    rapid: { light: '#ffdef0', main: '#ff94c9', mid: '#ca519d', dark: '#752d69', label: '#ffc2e2' },
  };
  const ENEMY_PALETTES = {
    scout: { light: '#ffefae', main: '#ffb857', mid: '#ce7039', dark: '#813b43', label: '#ffcd89' },
    guard: { light: '#ffe5b1', main: '#ff9456', mid: '#d15c42', dark: '#87374f', label: '#ffba8d' },
    heavy: { light: '#ffd2bc', main: '#ff755d', mid: '#d34451', dark: '#803054', label: '#ffa894' },
  };
  const GOLD = '#ffce70';
  const INK = '#0b0b1d';
  const SPRITE_X = 36;
  const SPRITE_Y = 24;
  const BULLET_ITEMS = { gatling: 'gatling', missile: 'missile', frag: 'frag', shard: 'frag', reflected: 'reflect' };
  const EFFECT_COLORS = {
    repair: '#39ff9b', volley: '#ffb800', reflect: '#00eeff', frost: '#20cfff', dash: '#00ffd5',
    muzzle: '#fff3a3', shield: '#198cff', rewind: '#9b55ff', mirror: '#d6ffff', shockwave: '#6498ff',
    railshot: '#00f0ff', overdrive: '#ff7b22', quickload: '#a8ff00', phase: '#43bfff', emp: '#9045ff',
    impact: '#fff0a6', explosion: '#ff5a22', blast: '#ffae00', fireHit: '#ff5b16', acidHit: '#baff00', ricochet: '#ffe600',
  };
  const ITEM_COLORS = {
    laser: '#ff38e8', gatling: '#ffd000', missile: '#ff492c', frag: '#b14cff',
    mine: '#18ff96', reflect: '#00efff', infinite: '#ff8212',
  };
  const PERSISTENT_EFFECTS = new Set(['frost', 'shield', 'mirror', 'overdrive', 'quickload', 'emp']);
  const LARGE_EFFECTS = new Set(['blast', 'detonate', 'explosion', 'shockwave', 'emp', 'frost']);
  const MAP_MATERIALS = {
    small: {
      floor: '#151a29', tiles: ['#242b3b', '#20283a', '#252b38', '#1f2737', '#272b36'],
      seam: '#30384a', grain: '#a68b70', glow: '#ff874a', ambient: 'rgba(208,103,57,.19)', ambientMid: 'rgba(208,103,57,.08)',
      wallTop: '#92704d', wallFace: '#4d3b35', wallEdge: '#d5a66a',
    },
    medium: {
      floor: '#11152c', tiles: ['#171d39', '#191e3e', '#151a35', '#191d3d', '#161b37'],
      seam: '#242a4a', grain: '#343553', glow: '#67e6ff', ambient: 'rgba(129,45,135,.24)', ambientMid: 'rgba(88,38,143,.11)',
      wallTop: '#465a98', wallFace: '#25345e', wallEdge: '#94a9e3',
    },
    large: {
      floor: '#101c2a', tiles: ['#162637', '#17293a', '#192b3b', '#152536', '#1b2b3a'],
      seam: '#263d4e', grain: '#42606b', glow: '#39bdb5', ambient: 'rgba(43,154,153,.17)', ambientMid: 'rgba(34,116,125,.08)',
      wallTop: '#457b83', wallFace: '#23434f', wallEdge: '#9de8df',
    },
  };

  function itemSpec(kind) {
    return engine.ITEMS?.[kind];
  }

  function itemColor(kind) {
    return ITEM_COLORS[kind] || itemSpec(kind)?.color || GOLD;
  }

  function teamPalette(team, game) {
    if (team === 'enemy') return ENEMY_PALETTES.guard;
    return tankPalette(team === 'ally' ? game.ally : game.player);
  }

  function tankPalette(tank) {
    if (tank.team === 'enemy') return ENEMY_PALETTES[tank.kind] || ENEMY_PALETTES.guard;
    return ROLE_PALETTES[tank.role] || BLUE;
  }

  function create(canvas) {
    const context = canvas.getContext('2d', { alpha: false });
    const terrain = canvas.ownerDocument.createElement('canvas');
    const sprites = createSprites(canvas.ownerDocument);
    const itemAtlas = canvas.ownerDocument.createElement('img');
    itemAtlas.src = new URL('../items.png', import.meta.url).href;
    let cachedWidth = 0;
    let cachedHeight = 0;
    let cachedObstacles;
    let cachedTerrain;
    let cachedPortals;
    let cachedMapId;

    function render(game, ui = {}) {
      const { width, height, obstacles } = game;
      const clientWidth = canvas.clientWidth || width;
      const clientHeight = canvas.clientHeight || height;
      const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, width / clientWidth), 2);
      const pixelWidth = Math.round(clientWidth * pixelRatio);
      const pixelHeight = Math.round(clientHeight * pixelRatio);

      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }

      if (width !== cachedWidth || height !== cachedHeight || obstacles !== cachedObstacles ||
          game.terrain !== cachedTerrain || game.portals !== cachedPortals || game.mapId !== cachedMapId) {
        terrain.width = width;
        terrain.height = height;
        drawTerrain(terrain.getContext('2d', { alpha: false }), width, height, obstacles, game.terrain, game.portals, game.mapId);
        cachedWidth = width;
        cachedHeight = height;
        cachedObstacles = obstacles;
        cachedTerrain = game.terrain;
        cachedPortals = game.portals;
        cachedMapId = game.mapId;
      }

      const shake = ui.reducedMotion ? 0 : Math.min(10, (game.shake || 0) * 10);
      const shakeX = shake ? Math.sin(game.time * 91) * shake : 0;
      const shakeY = shake ? Math.cos(game.time * 113) * shake : 0;
      context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, shakeX * pixelWidth / width, shakeY * pixelHeight / height);
      context.imageSmoothingEnabled = false;
      context.drawImage(terrain, 0, 0);
      drawTerrainMotion(context, game, ui.reducedMotion);

      for (const effect of game.effects) {
        if (effect.type === 'frost' || effect.type === 'dash') {
          drawEffect(context, effect, teamPalette(effect.team, game), ui.reducedMotion);
        }
      }

      if (game.status === 'running' && game.player.item?.kind === 'laser') {
        drawLaser(context, game.laserPath, 0, ui.reducedMotion, true);
      }
      const itemScale = Math.min(1.25, Math.max(1, 600 / clientWidth));
      for (const pickup of game.pickups || []) drawPickup(context, pickup, game, itemAtlas, itemScale, ui.reducedMotion);
      for (const mine of game.mines || []) drawMine(context, mine, game.time, ui.reducedMotion);

      const tanks = game.tanks.filter(tank => tank.alive && (tank.team !== 'enemy' || tank.visibleToPlayer !== false));
      tanks.sort((first, second) => first.y - second.y);
      for (const tank of tanks) {
        drawTank(context, tank, sprites, ui.reducedMotion ? 0 : game.time);
      }

      for (const bullet of game.bullets) drawBullet(context, bullet, teamPalette(bullet.team, game), ui.reducedMotion);
      for (const effect of game.effects) {
        if (effect.type !== 'frost' && effect.type !== 'dash') {
          drawEffect(context, effect, teamPalette(effect.team, game), ui.reducedMotion);
        }
      }

      drawBushCanopy(context, game.terrain.bushes);

      const labelScale = Math.min(1.6, Math.max(1, 710 / clientWidth));
      for (const tank of tanks) drawTankStatus(context, tank, game, labelScale);
      if (ui.hasAim && game.status === 'running' && game.player.alive) {
        drawAim(context, ui.aimX, ui.aimY, game.enemies.filter(enemy => enemy.visibleToPlayer !== false), tankPalette(game.player));
      }
    }

    return { render };
  }

  function drawTerrain(ctx, width, height, obstacles, terrain, portals, mapId) {
    const material = MAP_MATERIALS[mapId] || MAP_MATERIALS.medium;
    const panels = material.tiles;
    const tileSize = 32;
    for (let y = 0; y < height; y += tileSize) {
      for (let x = 0; x < width; x += tileSize) {
        const column = x / tileSize;
        const row = y / tileSize;
        const section = ((column * 17 + row * 31) ^ (column * row)) % panels.length;
        paint(ctx, x, y, tileSize, tileSize, material.floor);
        paint(ctx, x + 1, y + 1, tileSize - 1, tileSize - 1, panels[section]);
        paint(ctx, x + 1, y + 1, tileSize - 2, 1, material.seam);
        paint(ctx, x + 1, y + 1, 1, tileSize - 2, material.seam);
        if ((column * 7 + row * 11) % 13 === 0) {
          paint(ctx, x + 6, y + 23, 2, 2, '#36416a');
          paint(ctx, x + 10, y + 23, 12, 1, '#2b345a');
          paint(ctx, x + 10, y + 26, 8, 1, '#11152c');
        }
      }
    }

    // Give each arena a low, map-specific wash of reflected light.
    const glow = ctx.createRadialGradient(width * 0.53, height * 0.94, 12, width * 0.53, height * 0.94, width * 0.63);
    glow.addColorStop(0, material.ambient);
    glow.addColorStop(0.52, material.ambientMid);
    glow.addColorStop(1, 'rgba(79,39,141,0)');
    paint(ctx, 0, 0, width, height, glow);

    let seed = 52929;
    for (let i = 0; i < 1550; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const x = (seed & 65535) % width;
      const y = (seed >>> 20) % height;
      const texture = i % 4 === 0 ? '#343553' : i % 3 === 0 ? '#252748' : '#131a32';
      paint(ctx, x, y, i % 7 === 0 ? 3 : 1, 1, i % 5 === 0 ? material.grain : texture);
    }

    for (const water of terrain.water) {
      paint(ctx, water.x + 2, water.y + 4, water.w, water.h, 'rgba(4,12,30,.48)');
      paint(ctx, water.x, water.y, water.w, water.h, '#103d59');
      paint(ctx, water.x + 2, water.y + 3, water.w - 4, water.h - 6, '#14506a');
      for (let x = water.x + 7; x < water.x + water.w - 5; x += 23) {
        const y = water.y + 7 + ((Math.floor(x) / 23) % 3) * 7;
        paint(ctx, x, y, 10, 1, '#59c7d5');
        paint(ctx, x + 3, y + 2, 6, 1, '#267d94');
      }
      paint(ctx, water.x + 2, water.y + water.h - 4, water.w - 4, 1, 'rgba(4,20,35,.72)');
      paint(ctx, water.x, water.y, water.w, 2, '#6be2e2');
    }

    for (const mud of terrain.mud) {
      paint(ctx, mud.x + 2, mud.y + 4, mud.w, mud.h, 'rgba(8,8,18,.42)');
      paint(ctx, mud.x, mud.y, mud.w, mud.h, '#46352d');
      paint(ctx, mud.x + 3, mud.y + 3, mud.w - 6, mud.h - 6, '#584235');
      for (let x = mud.x + 8; x < mud.x + mud.w - 7; x += 16) {
        const y = mud.y + 8 + ((Math.floor(x / 16) % 3) * 7);
        circle(ctx, x, y, 2, '#876448');
        paint(ctx, x + 3, y + 3, 5, 1, '#332925');
      }
      paint(ctx, mud.x, mud.y, mud.w, 2, '#a1805b');
    }

    for (const ice of terrain.ice) {
      paint(ctx, ice.x + 2, ice.y + 4, ice.w, ice.h, 'rgba(4,12,30,.44)');
      paint(ctx, ice.x, ice.y, ice.w, ice.h, '#17465d');
      paint(ctx, ice.x + 2, ice.y + 2, ice.w - 4, ice.h - 4, '#286987');
      for (let x = ice.x + 7; x < ice.x + ice.w - 6; x += 20) {
        const y = ice.y + 8 + ((Math.floor(x / 20) % 3) * 9);
        paint(ctx, x, y, 10, 1, '#a8f4ff');
        paint(ctx, x + 6, y + 2, 6, 1, '#65c6de');
      }
      paint(ctx, ice.x + 3, ice.y + ice.h - 4, ice.w - 6, 1, 'rgba(5,25,45,.65)');
      paint(ctx, ice.x, ice.y, ice.w, 2, '#b2f6ff');
    }

    for (const pool of terrain.acidPools) drawAcidPool(ctx, pool);

    for (const current of terrain.wind) drawWindZone(ctx, current);

    for (const bump of terrain.speedBumps) {
      paint(ctx, bump.x + 2, bump.y + 3, bump.w, bump.h, 'rgba(12,8,20,.5)');
      paint(ctx, bump.x, bump.y, bump.w, bump.h, '#8d6034');
      paint(ctx, bump.x, bump.y, bump.w, Math.min(2, bump.h), '#ffd77a');
      const horizontal = bump.w >= bump.h;
      const run = horizontal ? bump.w : bump.h;
      for (let offset = 4; offset < run - 2; offset += 12) {
        if (horizontal) paint(ctx, bump.x + offset, bump.y + 1, 4, Math.max(2, bump.h - 2), '#f5bd55');
        else paint(ctx, bump.x + 1, bump.y + offset, Math.max(2, bump.w - 2), 4, '#f5bd55');
      }
    }

    for (const pit of terrain.firePits) drawFirePit(ctx, pit);

    const border = [
      { x: 0, y: 0, w: width, h: 5 },
      { x: 0, y: height - 5, w: width, h: 5 },
      { x: 0, y: 0, w: 5, h: height },
      { x: width - 5, y: 0, w: 5, h: height },
    ];
    const walls = [...obstacles, ...border];
    for (const { x, y, w, h } of walls) {
      paint(ctx, x + 2, y + 4, w + 2, h + 2, 'rgba(6,8,25,.40)');
      paint(ctx, x + 1, y + 2, w + 1, h + 1, '#0c1025');
    }
    for (const wall of walls) drawMetalWall(ctx, wall, material);

    for (let i = 0; i < obstacles.length; i++) {
      if (i % 3 === 1) drawWallSignal(ctx, obstacles[i], i, material.glow);
    }

    for (const pair of portals) {
      drawPortalFloor(ctx, pair.a, '#67e6ff');
      drawPortalFloor(ctx, pair.b, '#ff9cda');
    }

    drawCornerMarks(ctx, width / 2, height / 2, width / 2 - 6, height / 2 - 6, 12, '#8c9fee', 2);
  }

  function drawPortalFloor(ctx, portal, color) {
    ctx.save();
    ctx.translate(portal.x, portal.y);
    circle(ctx, 0, 4, portal.radius + 9, 'rgba(6,8,25,.28)');
    ctx.globalAlpha = .28;
    circle(ctx, 0, 0, portal.radius + 8, color);
    ctx.globalAlpha = .96;
    ring(ctx, portal.radius, color, 3, [7, 3]);
    ring(ctx, portal.radius - 6, '#e9faff', 1, [2, 4]);
    ctx.globalAlpha = 1;
    bevel(ctx, 0, 0, 3, 3, 1, '#ffffff');
    ctx.restore();
  }

  function drawFirePit(ctx, pit) {
    const centerX = pit.x + pit.w / 2;
    const centerY = pit.y + pit.h / 2;
    const radius = Math.min(pit.w, pit.h) * 0.42;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.globalAlpha = .38;
    paint(ctx, -pit.w / 2, -pit.h / 2, pit.w, pit.h, '#5b1f25');
    ctx.globalAlpha = .9;
    ring(ctx, radius + 4, '#e4492f', 2, [5, 3]);
    ctx.globalAlpha = .8;
    circle(ctx, 0, 0, radius, '#8e291f');
    circle(ctx, 0, 0, radius * .67, '#c34223');
    ctx.globalAlpha = .96;
    for (let i = 0; i < 5; i += 1) {
      const angle = i * 1.7;
      const flameX = Math.cos(angle) * radius * 0.5;
      const flameY = Math.sin(angle) * radius * 0.38;
      bevel(ctx, flameX, flameY, 3 + (i % 2), 6 + (i % 3), 2, i % 2 ? '#ffbd3c' : '#ff6b2d');
      paint(ctx, flameX - 1, flameY - 3, 2, 4, '#fff1a3');
    }
    ring(ctx, radius - 3, 'rgba(255,194,74,.42)', 1);
    ctx.restore();
  }

  function drawAcidPool(ctx, pool) {
    const centerX = pool.x + pool.w / 2;
    const centerY = pool.y + pool.h / 2;
    const radius = Math.min(pool.w, pool.h) * .42;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.globalAlpha = .34;
    paint(ctx, -pool.w / 2, -pool.h / 2, pool.w, pool.h, '#254122');
    ctx.globalAlpha = .9;
    circle(ctx, 0, 0, radius, '#557526');
    circle(ctx, -radius * .12, -radius * .14, radius * .61, '#76952d');
    ctx.globalAlpha = .8;
    ring(ctx, radius + 3, '#adf044', 2, [4, 3]);
    for (let i = 0; i < 4; i += 1) {
      const x = Math.cos(i * 1.57 + .4) * radius * .54;
      const y = Math.sin(i * 1.57 + .4) * radius * .42;
      circle(ctx, x, y, 2 + (i % 2), '#d7ff76');
      circle(ctx, x - 1, y - 1, 1, '#f4ffc4');
    }
    ctx.restore();
  }

  function drawTerrainMotion(ctx, game, reducedMotion) {
    const time = reducedMotion ? 0 : game.time;
    for (const portalPair of game.portals) {
      for (const [index, portal] of [portalPair.a, portalPair.b].entries()) {
        const color = index === 0 ? '#67e6ff' : '#ff9cda';
        const phase = reducedMotion ? 0 : (time * 1.15 + index * 0.48) % 1;
        ctx.save();
        ctx.translate(portal.x, portal.y);
        ctx.globalAlpha = .15 + (1 - phase) * .18;
        ring(ctx, portal.radius * (.76 + phase * .34), color, 1.5, [5, 6]);
        ctx.globalAlpha = .9;
        for (let marker = 0; marker < 4; marker += 1) {
          const angle = marker * Math.PI / 2 + time * (reducedMotion ? 0 : 1.8);
          const orbit = portal.radius * .78;
          const markerX = Math.round(Math.cos(angle) * orbit);
          const markerY = Math.round(Math.sin(angle) * orbit);
          bevel(ctx, markerX, markerY, 2, 3, 1, marker % 2 ? color : '#e9faff');
        }
        ctx.restore();
      }
    }

    for (const water of game.terrain.water) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(water.x + 3, water.y + 3, water.w - 6, water.h - 6);
      ctx.clip();
      for (let streak = 0; streak < 5; streak += 1) {
        const travel = reducedMotion ? .5 : ((time * (27 + streak * 4) + streak * 31) % (water.w + 34)) - 17;
        const x = water.x + travel;
        const y = water.y + 10 + ((streak * 19) % Math.max(12, water.h - 16));
        ctx.globalAlpha = .42 + (streak % 2) * .18;
        paint(ctx, x, y, 15 + (streak % 3) * 5, 1, streak % 3 === 0 ? '#d3ffff' : '#5ed7e2');
        paint(ctx, x + 4, y + 2, 8, 1, '#2c9eb0');
      }
      ctx.restore();
    }

    for (const ice of game.terrain.ice) {
      const flash = reducedMotion ? .4 : .34 + .25 * (Math.sin(time * 3.2 + ice.x * .02) + 1);
      ctx.save();
      ctx.globalAlpha = flash;
      ctx.beginPath();
      ctx.moveTo(ice.x + ice.w * .12, ice.y + ice.h * .83);
      ctx.lineTo(ice.x + ice.w * .47, ice.y + ice.h * .17);
      ctx.lineTo(ice.x + ice.w * .61, ice.y + ice.h * .42);
      ctx.lineTo(ice.x + ice.w * .83, ice.y + ice.h * .19);
      ctx.strokeStyle = '#e6fdff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = flash * .48;
      paint(ctx, ice.x + ice.w * .12, ice.y + ice.h * .52, ice.w * .32, 2, '#b5f5ff');
      ctx.restore();
    }

    for (const pit of game.terrain.firePits) {
      const radius = Math.min(pit.w, pit.h) * .42;
      const pulse = reducedMotion ? .55 : .4 + .22 * (Math.sin(time * 7 + pit.x) + 1);
      ctx.save();
      ctx.translate(pit.x + pit.w / 2, pit.y + pit.h / 2);
      const glow = ctx.createRadialGradient(0, 0, radius * .08, 0, 0, radius * 1.34);
      glow.addColorStop(0, 'rgba(255,221,115,.58)');
      glow.addColorStop(.3, 'rgba(255,100,31,.34)');
      glow.addColorStop(.68, 'rgba(255,58,27,.12)');
      glow.addColorStop(1, 'rgba(255,58,27,0)');
      ctx.globalAlpha = pulse;
      circle(ctx, 0, 0, radius * 1.34, glow);
      ctx.globalAlpha = pulse * .88;
      for (let flame = 0; flame < 4; flame += 1) {
        const angle = flame * 1.57 + time * (reducedMotion ? 0 : 1.6);
        const reach = radius * (.36 + (flame % 2) * .14);
        const x = Math.cos(angle) * reach;
        const y = Math.sin(angle) * reach * .7;
        const height = 4 + Math.round((Math.sin(time * 11 + flame) + 1) * 2);
        bevel(ctx, x, y - height * .18, 2 + flame % 2, height, 2, flame % 2 ? '#ffad3d' : '#ed5427');
        bevel(ctx, x, y - height * .3, 1, Math.max(2, height * .54), 1, '#ffd15c');
        paint(ctx, x - 1, y - height + 2, 2, Math.max(2, height / 2), '#fff2a5');
      }
      ctx.restore();
    }

    for (const pool of game.terrain.acidPools) {
      const radius = Math.min(pool.w, pool.h) * .42;
      for (let bubble = 0; bubble < 4; bubble += 1) {
        const phase = reducedMotion ? .5 : (time * (.45 + bubble * .09) + bubble * .29) % 1;
        const angle = bubble * 2.399963;
        const orbit = radius * (.2 + (bubble % 2) * .3);
        const x = pool.x + pool.w / 2 + Math.cos(angle) * orbit;
        const y = pool.y + pool.h / 2 + Math.sin(angle) * orbit - phase * 5;
        ctx.globalAlpha = .5 + Math.sin(phase * Math.PI) * .32;
        circle(ctx, x, y, 1.5 + bubble % 2, bubble % 2 ? '#e3ff87' : '#a8df46');
        ctx.globalAlpha = 1;
      }
    }

    for (const zone of game.terrain.wind) {
      const angle = Math.atan2(zone.vy, zone.vx);
      ctx.save();
      ctx.beginPath();
      ctx.rect(zone.x, zone.y, zone.w, zone.h);
      ctx.clip();
      ctx.translate(zone.x + zone.w / 2, zone.y + zone.h / 2);
      ctx.rotate(angle);
      const span = Math.max(zone.w, zone.h);
      for (let streak = 0; streak < 4; streak += 1) {
        const cycle = reducedMotion ? .5 : (time * (68 + streak * 13) + streak * 29) % (span + 35);
        const x = cycle - span / 2 - 18;
        const y = (streak - 1.5) * zone.h * .16;
        ctx.globalAlpha = .42 + (streak % 2) * .15;
        paint(ctx, x, y, 13 + streak * 3, 1, streak % 2 ? '#a8f5ff' : '#e0ffff');
        polygon(ctx, [[x + 15 + streak * 3, y - 2], [x + 19 + streak * 3, y], [x + 15 + streak * 3, y + 2]], '#d8ffff');
      }
      ctx.restore();
    }
  }

  function drawWindZone(ctx, zone) {
    const centerX = zone.x + zone.w / 2;
    const centerY = zone.y + zone.h / 2;
    const angle = Math.atan2(zone.vy, zone.vx);
    ctx.save();
    ctx.globalAlpha = .28;
    paint(ctx, zone.x, zone.y, zone.w, zone.h, '#23404c');
    ctx.beginPath();
    ctx.rect(zone.x, zone.y, zone.w, zone.h);
    ctx.clip();
    ctx.translate(centerX, centerY);
    ctx.rotate(angle);
    ctx.globalAlpha = .84;
    ctx.strokeStyle = '#93e9f1';
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 6]);
    for (let y = -zone.h * .27; y <= zone.h * .27; y += 14) {
      ctx.beginPath();
      ctx.moveTo(-zone.w * .34, y);
      ctx.lineTo(zone.w * .28, y);
      ctx.stroke();
      polygon(ctx, [[zone.w * .28, y - 3], [zone.w * .28 + 7, y], [zone.w * .28, y + 3]], '#c8fdff');
    }
    ctx.restore();
  }

  function drawBushCanopy(ctx, bushes) {
    for (const bush of bushes) {
      ctx.save();
      ctx.globalAlpha = .84;
      paint(ctx, bush.x, bush.y, bush.w, bush.h, '#173a38');
      paint(ctx, bush.x + 2, bush.y + 2, bush.w - 4, bush.h - 4, '#255447');
      for (let y = bush.y + 4; y < bush.y + bush.h - 3; y += 8) {
        for (let x = bush.x + 4; x < bush.x + bush.w - 3; x += 9) {
          const tone = (Math.floor(x / 9) + Math.floor(y / 8)) % 3;
          paint(ctx, x, y, 4, 3, tone === 0 ? '#387958' : tone === 1 ? '#2e684e' : '#477e57');
          paint(ctx, x + 1, y + 1, 1, 1, '#a4c76b');
        }
      }
      ctx.restore();
    }
  }

  function drawMetalWall(ctx, { x, y, w, h }, material) {
    x = Math.round(x);
    y = Math.round(y);
    const horizontal = w >= h;
    const run = horizontal ? w : h;
    const thickness = horizontal ? h : w;
    ctx.save();
    ctx.translate(horizontal ? x : x + w, y);
    if (!horizontal) ctx.rotate(Math.PI / 2);

    paint(ctx, 0, 5, run, Math.max(1, thickness - 5), material.wallFace);
    paint(ctx, 1, 6, Math.max(0, run - 2), 1, 'rgba(10,14,28,.55)');
    paint(ctx, 0, 0, run, 5, material.wallTop);
    paint(ctx, 0, 0, run, 1, material.wallEdge);
    paint(ctx, 0, 3, run, 1, material.wallTop);
    paint(ctx, 0, 4, run, 1, material.wallFace);
    for (let along = 6; along < run - 4; along += 16) {
      paint(ctx, along, 1, 1, 2, material.wallFace);
      paint(ctx, along + 1, 1, 1, 1, material.wallEdge);
      paint(ctx, along + 2, 7, 4, Math.max(1, Math.min(2, thickness - 7)), 'rgba(174,205,231,.24)');
    }
    for (const edge of [1, run - 3]) {
      paint(ctx, edge, 0, 2, 4, material.wallTop);
      paint(ctx, edge, 1, 1, 1, material.wallEdge);
      paint(ctx, edge, 3, 2, 1, material.wallFace);
    }
    ctx.restore();
  }

  function drawWallSignal(ctx, { x, y, w, h }, index, mapGlow) {
    const horizontal = w >= h;
    const run = horizontal ? w : h;
    ctx.save();
    ctx.translate(Math.round(horizontal ? x : x + w), Math.round(y));
    if (!horizontal) ctx.rotate(Math.PI / 2);

    const side = index % 2 === 0 ? 4 : run - 17;
    const signal = index % 6 === 1 ? mapGlow : '#ff9f63';
    paint(ctx, side - 1, 4, 15, 2, 'rgba(8,11,26,.75)');
    paint(ctx, side, 4, 4, 1, signal);
    paint(ctx, side + 6, 4, 4, 1, signal);
    paint(ctx, side, 5, 4, 1, 'rgba(144,166,249,.21)');
    paint(ctx, side + 6, 5, 4, 1, 'rgba(144,166,249,.21)');
    if (index % 6 === 4) {
      for (let step = 0; step < 3; step++) {
        paint(ctx, side + step * 4, 8, 2, 1, '#975e58');
        paint(ctx, side + step * 4 - 1, 9, 2, 1, '#975e58');
      }
    }
    ctx.restore();
  }

  function createSprites(document) {
    const designs = {
      warrior: { palette: BLUE, length: 17, wide: 10, barrel: 'cannon' },
      mage: { palette: GREEN, length: 17, wide: 9, barrel: 'prong' },
      swift: { palette: ROLE_PALETTES.swift, length: 17, wide: 7, barrel: 'needle', hull: 'wedge' },
      fortress: { palette: ROLE_PALETTES.fortress, length: 19, wide: 12, barrel: 'siege', hull: 'plates' },
      arsenal: { palette: ROLE_PALETTES.arsenal, length: 17, wide: 11, barrel: 'cannon', hull: 'racks' },
      rail: { palette: ROLE_PALETTES.rail, length: 16, wide: 9, barrel: 'rail', hull: 'coil' },
      loader: { palette: ROLE_PALETTES.loader, length: 15, wide: 10, barrel: 'compact', hull: 'loader' },
      rapid: { palette: ROLE_PALETTES.rapid, length: 16, wide: 11, barrel: 'twin', hull: 'vents' },
      scout: { palette: ENEMY_PALETTES.scout, length: 16, wide: 9, barrel: 'cannon' },
      guard: { palette: ENEMY_PALETTES.guard, length: 17, wide: 10, barrel: 'cannon' },
      heavy: { palette: ENEMY_PALETTES.heavy, length: 17, wide: 11, barrel: 'heavy' },
    };
    const sprite = (draw, design) => {
      const canvas = document.createElement('canvas');
      canvas.width = SPRITE_X * 2;
      canvas.height = SPRITE_Y * 2;
      const ctx = canvas.getContext('2d');
      ctx.translate(SPRITE_X, SPRITE_Y);
      draw(ctx, design);
      return canvas;
    };
    return Object.fromEntries(Object.entries(designs).map(([name, design]) => [
      name, { body: sprite(drawBodySprite, design), turret: sprite(drawTurretSprite, design) },
    ]));
  }

  function drawBodySprite(ctx, { palette, length, wide, hull }) {
    for (const treadY of [-wide - 4, wide - 2]) {
      paint(ctx, -length, treadY, length * 2, 7, INK);
      paint(ctx, -length + 1, treadY + 1, length * 2 - 2, 5, '#344064');
      for (let x = -length + 3; x < length - 2; x += 4) {
        paint(ctx, x, treadY + 1, 2, 5, '#526389');
        paint(ctx, x, treadY + 1, 2, 1, '#8a9ac0');
      }
      paint(ctx, -length + 4, treadY + 3, 8, 2, palette.dark);
      paint(ctx, length - 9, treadY + 3, 6, 2, palette.mid);
    }
    if (hull === 'wedge') {
      polygon(ctx, [[-19, -13], [-13, -13], [-4, -7], [8, -6], [18, -2], [18, 2], [8, 6], [-4, 7], [-13, 13], [-19, 13], [-15, 5], [-15, -5]], INK);
      polygon(ctx, [[-17, -12], [-13, -12], [-5, -6], [8, -5], [16, -1], [16, 1], [8, 5], [-5, 6], [-13, 12], [-17, 12], [-13, 4], [-13, -4]], palette.dark);
      polygon(ctx, [[-17, -12], [-13, -12], [-5, -6], [8, -5], [15, -2], [12, 0], [-9, -2]], palette.main);
      paint(ctx, -18, -10, 4, 3, palette.light);
      paint(ctx, -18, 7, 4, 3, palette.main);
      return;
    }
    bevel(ctx, 0, 0, length, wide, 4, INK);
    bevel(ctx, 0, 0, length - 1, wide - 1, 3, palette.dark);
    bevel(ctx, -1, -1, length - 3, wide - 3, 3, palette.mid);
    paint(ctx, -length + 4, -wide + 2, length * 2 - 12, 2, palette.main);
    paint(ctx, 4, 4, length - 9, 2, palette.dark);

    polygon(ctx, [[-9, -wide + 2], [5, -wide + 1], [11, -wide + 4], [9, -3], [-8, -3], [-12, -5]], palette.dark);
    polygon(ctx, [[-8, -wide + 3], [4, -wide + 2], [8, -wide + 5], [6, -5], [-7, -5]], palette.mid);
    paint(ctx, -5, -wide + 4, 8, 1, palette.light);
    paint(ctx, -9, 1, 15, 1, palette.dark);
    paint(ctx, -8, 3, 12, 1, palette.main);
    paint(ctx, 11, -wide + 4, 2, 2, palette.light);
    paint(ctx, 11, wide - 6, 2, 2, palette.dark);

    paint(ctx, -length + 2, -4, 7, 8, INK);
    paint(ctx, -length + 3, -3, 5, 6, palette.dark);
    for (let offset = 0; offset < 3; offset++) paint(ctx, -length + 3, -3 + offset * 2, 5, 1, palette.mid);
    paint(ctx, length - 5, -wide + 3, 4, 2, palette.light);
    paint(ctx, length - 5, wide - 5, 4, 2, palette.main);

    switch (hull) {
      case 'plates':
        for (const side of [-1, 1]) {
          const y = side * (wide - 2);
          bevel(ctx, 10, y, 9, 5, 3, INK);
          bevel(ctx, 10, y, 8, 4, 2, palette.mid);
          paint(ctx, 4, y - 3, 12, 2, palette.main);
          paint(ctx, 15, y - 2, 2, 4, palette.light);
          paint(ctx, -14, y - 1, 6, 3, palette.main);
        }
        break;
      case 'racks':
        for (const y of [-11, 7]) {
          paint(ctx, -14, y - 1, 18, 7, INK);
          for (let x = -13; x < 4; x += 4) {
            paint(ctx, x, y, 3, 5, palette.mid);
            paint(ctx, x, y, 3, 2, palette.light);
          }
        }
        break;
      case 'coil':
        for (const y of [-7, 6]) {
          paint(ctx, -14, y, 10, 3, palette.dark);
          for (let x = -13; x < -5; x += 3) paint(ctx, x, y, 1, 3, palette.main);
        }
        break;
      case 'loader':
        bevel(ctx, -10, 0, 7, 7, 3, INK);
        bevel(ctx, -10, 0, 6, 6, 3, palette.dark);
        for (const x of [-15, -12, -9]) {
          paint(ctx, x, -3, 2, 2, palette.main);
          paint(ctx, x + 1, -1, 2, 2, palette.light);
          paint(ctx, x, 1, 2, 2, palette.main);
        }
        break;
      case 'vents':
        for (const y of [-10, 8]) {
          paint(ctx, -12, y - 1, 13, 4, INK);
          paint(ctx, -11, y, 11, 1, palette.light);
          for (let x = -11; x < 0; x += 3) paint(ctx, x, y + 1, 2, 1, palette.main);
        }
        break;
    }
  }

  function drawTurretSprite(ctx, { palette, barrel }) {
    const prong = barrel === 'prong';
    const heavy = barrel === 'heavy';
    const siege = barrel === 'siege';
    const needle = barrel === 'needle';
    if (siege || barrel === 'twin') {
      const reach = siege ? 24 : 22;
      const tube = siege ? 3 : 2;
      for (const y of [-5, 5]) {
        paint(ctx, 4, y - tube - 1, reach - 2, tube * 2 + 2, INK);
        paint(ctx, 6, y - tube, reach - 7, tube * 2, palette.dark);
        paint(ctx, 6, y - tube, reach - 8, 2, palette.main);
        paint(ctx, reach - 5, y - tube - 1, 6, tube * 2 + 2, palette.mid);
        paint(ctx, reach - 5, y - tube - 1, 6, 1, palette.light);
        paint(ctx, reach - 1, y - tube + 1, 2, tube * 2 - 1, INK);
      }
    } else if (barrel === 'rail') {
      paint(ctx, 3, -4, 30, 8, INK);
      paint(ctx, 5, -3, 27, 6, palette.dark);
      paint(ctx, 6, -2, 25, 1, palette.light);
      paint(ctx, 6, 1, 25, 1, palette.main);
      for (const x of [12, 17, 22]) {
        paint(ctx, x, -4, 3, 8, palette.mid);
        paint(ctx, x + 1, -3, 1, 6, palette.main);
      }
      paint(ctx, 29, -5, 4, 10, palette.mid);
      paint(ctx, 30, -5, 2, 2, palette.light);
      paint(ctx, 30, 3, 2, 2, palette.light);
    } else {
      const reach = heavy ? 23 : barrel === 'compact' ? 17 : 21;
      const tube = heavy ? 4 : needle ? 2 : 3;
      paint(ctx, 3, -tube - 1, reach - 1, tube * 2 + 2, INK);
      paint(ctx, 3, -tube, reach - 4, tube * 2, palette.dark);
      paint(ctx, 4, -tube, reach - 8, 1, palette.light);
      paint(ctx, 4, -tube + 1, reach - 8, 2, palette.main);
      if (prong) {
        paint(ctx, 12, -5, 11, 2, palette.main);
        paint(ctx, 12, 3, 11, 2, palette.mid);
        paint(ctx, 19, -5, 3, 2, palette.light);
        paint(ctx, 19, 3, 3, 2, palette.light);
        paint(ctx, 18, -2, 4, 4, INK);
      } else {
        paint(ctx, reach - 5, -tube - 1, 5, tube * 2 + 2, palette.mid);
        paint(ctx, reach - 5, -tube - 1, 5, 1, palette.light);
        paint(ctx, reach - 1, -tube + 1, 2, tube * 2 - 2, INK);
      }
    }

    const halfWidth = siege ? 11 : heavy ? 10 : needle ? 7 : 9;
    const halfHeight = siege ? 10 : heavy ? 9 : needle ? 6 : 8;
    bevel(ctx, 0, 0, halfWidth, halfHeight, 3, INK);
    bevel(ctx, 0, 0, halfWidth - 1, halfHeight - 1, 3, palette.mid);
    bevel(ctx, -1, -1, halfWidth - 3, halfHeight - 3, 2, palette.main);
    paint(ctx, -4, -halfHeight + 2, 7, 1, palette.light);
    if (prong) {
      bevel(ctx, 0, 0, 4, 4, 1, palette.dark);
      paint(ctx, -2, -2, 4, 4, palette.light);
      paint(ctx, -1, -1, 2, 2, '#ffffff');
    } else {
      paint(ctx, -5, -2, 6, 4, palette.dark);
      paint(ctx, -4, -2, 4, 1, palette.light);
      paint(ctx, 3, -2, 3, 4, palette.dark);
    }
    paint(ctx, -2, -halfHeight + 2, Math.max(4, halfWidth - 4), 1, palette.light);
    paint(ctx, -halfWidth + 3, halfHeight - 3, 3, 1, palette.dark);
    paint(ctx, halfWidth - 5, halfHeight - 3, 3, 1, palette.main);
  }

  function drawTank(ctx, tank, sprites, time) {
    const { x, y, role, kind, team, radius, angle } = tank;
    const palette = tankPalette(tank);
    const sprite = sprites[kind || role] || sprites.warrior;
    const scale = radius / 16;
    ctx.save();
    const recoil = tank.recoil || 0;
    ctx.translate(Math.round(x - Math.cos(angle) * recoil * 4), Math.round(y - Math.sin(angle) * recoil * 4));

    ctx.globalAlpha = team === 'enemy' ? .43 : .56;
    ctx.save();
    ctx.rotate(tank.bodyAngle ?? angle);
    bevel(ctx, 3, 8, radius + 8, radius * .73 + 5, 7, '#050711');
    ctx.restore();
    ctx.globalAlpha = 1;

    if (team !== 'enemy') {
      ctx.globalAlpha = 0.10;
      bevel(ctx, 0, 1, radius + 6, radius + 3, 6, palette.main);
      ctx.globalAlpha = 1;
    }
    if (team === 'player') {
      drawCornerMarks(ctx, 0, 0, radius + 5, radius + 5, 7, GOLD, 1.5);
      ctx.save();
      ctx.rotate(angle);
      paint(ctx, radius + 10, 0, 3, 1, GOLD);
      paint(ctx, radius + 16, 0, 4, 1, palette.main);
      paint(ctx, radius + 23, -1, 3, 3, palette.light);
      ctx.restore();
    }
    if (tank.shield > 0 || tank.slow > 0) {
      const shielding = tank.shield > 0;
      const auraColor = shielding ? palette.main : '#8ceaff';
      const auraRadius = radius + 8;
      ctx.globalAlpha = shielding ? 0.12 : 0.20;
      bevel(ctx, 0, 0, auraRadius, auraRadius, 7, auraColor);
      ctx.globalAlpha = 0.74 + Math.sin(time * 10) * 0.14;
      ring(ctx, auraRadius, auraColor, shielding ? 2 : 1, shielding ? [8, 4] : [2, 4]);
      ctx.globalAlpha = 1;
    }
    if (tank.reflect > 0) {
      const mirror = itemColor('reflect');
      ctx.globalAlpha = 0.13;
      bevel(ctx, 0, 0, radius + 12, radius + 12, 9, mirror);
      ctx.globalAlpha = tank.reflect < 0.6 ? 0.35 + tank.reflect * 0.75 : 0.78;
      ring(ctx, radius + 12, mirror, 2, [9, 3]);
      drawCornerMarks(ctx, 0, 0, radius + 11, radius + 11, 6, '#eafcff', 1.75);
      ctx.globalAlpha = 1;
    }
    if (tank.mirror > 0) {
      const mirrorColor = EFFECT_COLORS.mirror;
      const shell = radius + 15;
      const pulse = .68 + Math.sin(time * 14) * .18;
      ctx.globalAlpha = .16 * pulse;
      circle(ctx, 0, 0, shell, '#96dfff');
      ctx.globalAlpha = .42 * pulse;
      ring(ctx, shell + 2, '#5ce6ff', 5, [12, 6]);
      ctx.globalAlpha = .95 * pulse;
      ring(ctx, shell, mirrorColor, 2.6, [7, 3, 1, 3]);
      ring(ctx, shell - 7, '#ffffff', 1, [2, 5]);
      for (let shard = 0; shard < 6; shard += 1) {
        const arc = shard * TAU / 6 + time * 1.4;
        const px = Math.cos(arc) * shell;
        const py = Math.sin(arc) * shell;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(arc + Math.PI / 4);
        bevel(ctx, 0, 0, 3.5, 6, 2, shard % 2 ? '#8feeff' : '#ffffff');
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    if (tank.infinite > 0) drawInfiniteMark(ctx, radius + 9, radius + 8, time);

    ctx.scale(scale, scale);
    ctx.save();
    ctx.rotate(tank.bodyAngle ?? tank.angle);
    ctx.globalAlpha = 0.78;
    bevel(ctx, 1, 3, 20, 14, 4, INK);
    ctx.globalAlpha = 1;
    ctx.drawImage(sprite.body, -SPRITE_X, -SPRITE_Y);
    ctx.globalAlpha = .84;
    paint(ctx, -10, -9, 16, 1, palette.light);
    paint(ctx, 7, -5, 3, 2, palette.light);
    paint(ctx, 7, 5, 3, 2, palette.mid);
    if (tank.movedThisFrame && !tank.dash) {
      const teamOpacity = team === 'player' ? .4 : team === 'ally' ? .27 : .18;
      ctx.globalAlpha = teamOpacity * (.68 + Math.sin(time * 31) * .32);
      const treadOffset = Math.floor(time * 19) % 4;
      for (const treadY of [-12, 10]) {
        for (let tread = 0; tread < 4; tread += 1) {
          const treadX = -22 + ((tread * 9 + treadOffset) % 34);
          paint(ctx, treadX, treadY, 3, 1, tread % 2 ? palette.main : palette.light);
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.rotate(angle);
    ctx.globalAlpha = .92;
    ring(ctx, 11, INK, 3, []);
    ring(ctx, 9, palette.dark, 2, []);
    ring(ctx, 7, palette.main, .9, [7, 4]);
    ctx.drawImage(sprite.turret, -SPRITE_X, -SPRITE_Y);
    paint(ctx, -3, -7, 7, 1, palette.light);
    if (tank.flash > 0) {
      ctx.globalAlpha = Math.min(0.78, tank.flash * 5.2);
      paint(ctx, -5, -4, 11, 8, palette.light);
      ctx.globalAlpha *= .42;
      ring(ctx, radius + 4, '#fff1d0', 1.5, [3, 2]);
    }
    ctx.restore();
  }

  function drawTankStatus(ctx, tank, game, labelScale) {
    const enemy = tank.team === 'enemy';
    const palette = tankPalette(tank);
    const scale = enemy ? Math.min(labelScale, 1.35) : labelScale;
    const nameWidth = enemy ? (tank.label.length > 2 ? 15 : 12) : tank.label === 'Claude' ? 23 : 18;
    const halfWidth = Math.ceil(scale * nameWidth);
    const halfHeight = Math.round(7 * scale);
    const labelX = Math.round(Math.max(halfWidth + 10, Math.min(game.width - halfWidth - 10, tank.x)));
    const aboveTank = tank.y - tank.radius - halfHeight - 3;
    const belowTank = tank.y + tank.radius + halfHeight + 5;
    const labelBelow = aboveTank < halfHeight + 5 || (belowTank < game.height - halfHeight - 5 && game.obstacles.some(wall =>
      labelX + halfWidth > wall.x && labelX - halfWidth < wall.x + wall.w && aboveTank + halfHeight > wall.y && aboveTank - halfHeight < wall.y + wall.h));
    const labelY = Math.round(labelBelow ? belowTank : aboveTank);
    const player = tank.team === 'player';
    const plate = player ? '#282136' : '#111328';
    paint(ctx, labelX - halfWidth, labelY - halfHeight, halfWidth * 2, halfHeight * 2 + 1, plate);
    paint(ctx, labelX - halfWidth, labelY + halfHeight, halfWidth * 2, 1, player ? GOLD : palette.dark);
    if (player) {
      polygon(ctx, [[labelX - halfWidth - 5, labelY - 3], [labelX - halfWidth - 2, labelY], [labelX - halfWidth - 5, labelY + 3], [labelX - halfWidth - 8, labelY]], GOLD);
    }
    ctx.font = `700 ${Math.round((enemy ? 12 : 13) * scale)}px "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.label;
    ctx.fillText(tank.label, labelX, labelY + 0.5);

    if (game.status === 'running' && (!enemy || tank.hp < tank.maxHp)) {
      const width = enemy ? 20 : 26;
      const x = Math.round(tank.x - width / 2);
      const y = Math.round(tank.y + (labelBelow ? -1 : 1) * (tank.radius + 6));
      const filled = Math.round(width * Math.max(0, tank.hp / tank.maxHp));
      paint(ctx, x - 1, y - 1, width + 2, 4, INK);
      paint(ctx, x, y, width, 2, '#363657');
      paint(ctx, x, y, filled, 2, palette.main);
      if (player && !tank.infinite) {
        const { capacity } = tank.magazine;
        const step = Math.max(3, Math.min(6, Math.floor(40 / capacity)));
        const span = capacity * step - 1;
        const rowY = y + (labelBelow ? -4 : 4);
        const left = Math.round(tank.x - span / 2);
        paint(ctx, left - 1, rowY - 1, span + 2, 4, INK);
        for (let i = 0; i < capacity; i++) {
          paint(ctx, left + i * step, rowY, step - 1, 2, i < tank.ammo ? GOLD : '#414363');
        }
      }
    }

    if (!enemy && game.status === 'won') {
      const crownY = labelY + (labelBelow ? halfHeight + 7 : -halfHeight - 6);
      polygon(ctx, [[labelX - 6, crownY + 3], [labelX - 8, crownY - 4], [labelX - 3, crownY - 2], [labelX, crownY - 7], [labelX + 3, crownY - 2], [labelX + 8, crownY - 4], [labelX + 6, crownY + 3]], GOLD);
      paint(ctx, labelX - 5, crownY + 1, 10, 1, '#fff1bb');
    }
  }

  function drawPickup(ctx, pickup, game, atlas, scale, reducedMotion) {
    const { x, y, kind, ttl } = pickup;
    const item = itemSpec(kind);
    if (!item) return;
    const pickupColor = itemColor(kind);

    const phase = game.time + x * 0.017;
    const bob = reducedMotion ? 0 : Math.round(Math.sin(phase * 3) * 1.4);
    const flicker = !reducedMotion && ttl < 2 ? 0.83 + Math.sin(phase * TAU * 2) * 0.17 : 1;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    const auraRadius = 28 + (reducedMotion ? 0 : Math.sin(phase * 4) * 3);
    const aura = ctx.createRadialGradient(0, bob, 2, 0, bob, auraRadius * 1.55);
    aura.addColorStop(0, rgba(pickupColor, .62));
    aura.addColorStop(.42, rgba(pickupColor, .28));
    aura.addColorStop(1, rgba(pickupColor, 0));
    ctx.globalAlpha = .9 * flicker;
    circle(ctx, 0, bob, auraRadius * 1.55, aura);
    ctx.globalAlpha = (.58 + (reducedMotion ? 0 : Math.sin(phase * 3.5) * .2)) * flicker;
    ring(ctx, auraRadius, pickupColor, 2.6, [7, 4, 2, 4]);
    ctx.globalAlpha = .72 * flicker;
    ring(ctx, auraRadius - 7, '#fff4df', 1, [2, 5]);
    if (!reducedMotion) {
      for (let marker = 0; marker < 4; marker += 1) {
        const angle = marker * Math.PI / 2 + phase * .65;
        const markerX = Math.cos(angle) * auraRadius;
        const markerY = bob + Math.sin(angle) * auraRadius;
        ctx.save();
        ctx.translate(markerX, markerY);
        ctx.rotate(angle + Math.PI / 4);
        ctx.globalAlpha = .9 * flicker;
        polygon(ctx, [[-2, -2], [3, -1], [2, 2], [-2, 3]], marker % 2 ? pickupColor : '#ffffff');
        ctx.restore();
      }
    }
    ctx.globalAlpha = 0.55;
    bevel(ctx, 1, 3, 15, 12, 3, INK);
    ctx.globalAlpha = 0.16 * flicker;
    bevel(ctx, 0, bob, 17, 16, 6, pickupColor);
    ctx.globalAlpha = flicker;
    ctx.translate(0, bob);
    bevel(ctx, 0, 0, 14, 13, 3, INK);
    bevel(ctx, 0, 0, 13, 12, 3, '#3e456c');
    bevel(ctx, 0, -0.5, 11, 10, 2, '#1c203c');
    paint(ctx, -10, -11, 20, 1, pickupColor);
    paint(ctx, -10, 9, 20, 1, '#111429');
    for (const side of [-1, 1]) {
      paint(ctx, side * 11 - 1, -8, 2, 2, '#a3afd7');
      paint(ctx, side * 11 - 1, 6, 2, 2, pickupColor);
    }
    if (atlas.complete && atlas.naturalWidth >= 16 * (item.index + 1)) {
      ctx.drawImage(atlas, item.index * 16, 0, 16, 16, -8, -8, 16, 16);
    } else {
      ctx.font = '700 11px "Microsoft YaHei UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pickupColor;
      ctx.fillText(item.name.slice(0, 1), 0, 0);
    }
    ctx.restore();

    const offset = Math.round(21 * scale);
    const candidates = [[x, y - offset], [x, y + offset], [x - offset, y], [x + offset, y]];
    const marker = candidates.find(([markerX, markerY]) => markerX > 8 && markerX < game.width - 8 &&
      markerY > 8 && markerY < game.height - 8 && !game.obstacles.some(wall => markerX + 4 > wall.x &&
        markerX - 4 < wall.x + wall.w && markerY + 4 > wall.y && markerY - 4 < wall.y + wall.h));
    if (marker) {
      const [markerX, markerY] = marker.map(Math.round);
      ctx.globalAlpha = flicker;
      polygon(ctx, [[markerX, markerY - 4], [markerX + 4, markerY], [markerX, markerY + 4], [markerX - 4, markerY]], INK);
      paint(ctx, markerX - 1, markerY - 1, 2, 2, pickupColor);
      ctx.globalAlpha = 1;
    }
  }

  function drawMine(ctx, mine, time, reducedMotion) {
    const color = itemColor('mine');
    const armed = mine.arm <= 0;
    const signal = armed ? color : GOLD;
    const pulse = armed && !reducedMotion ? 0.78 + 0.22 * Math.sin(time * 7 + mine.x) : 1;
    ctx.save();
    ctx.translate(Math.round(mine.x), Math.round(mine.y));
    const auraRadius = armed ? 24 : 17;
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, auraRadius * 1.55);
    glow.addColorStop(0, rgba(signal, armed ? .46 : .18));
    glow.addColorStop(.36, rgba(signal, armed ? .2 : .08));
    glow.addColorStop(1, rgba(signal, 0));
    ctx.globalAlpha = pulse;
    circle(ctx, 0, 0, auraRadius * 1.55, glow);
    ctx.globalAlpha = (armed ? 0.53 : 0.33) * pulse;
    ring(ctx, 12, signal, 1.15, [4, 3]);
    ctx.globalAlpha = (armed ? .88 : .42) * pulse;
    ring(ctx, auraRadius, signal, armed ? 2.2 : 1.4, armed ? [8, 4, 2, 4] : [3, 5]);
    if (armed) {
      ctx.globalAlpha = .72 * pulse;
      ring(ctx, auraRadius - 7, '#f7fff2', 1, [2, 6]);
      for (let marker = 0; marker < 4; marker += 1) {
        const angle = marker * Math.PI / 2 + (reducedMotion ? 0 : time * 2.2);
        const markerX = Math.cos(angle) * auraRadius;
        const markerY = Math.sin(angle) * auraRadius;
        polygon(ctx, [[markerX, markerY - 3], [markerX + 4, markerY], [markerX, markerY + 3], [markerX - 4, markerY]], signal);
      }
    }
    ctx.globalAlpha = 1;
    bevel(ctx, 0, 0, 9, 7, 4, INK);
    bevel(ctx, 0, -1, 7, 5, 3, '#455477');
    paint(ctx, -4, -4, 8, 1, '#8fa1c4');
    paint(ctx, -4, 3, 8, 1, '#202740');
    paint(ctx, -5, 0, 2, 2, '#c2d4e9');
    paint(ctx, 3, 0, 2, 2, '#c2d4e9');
    ctx.globalAlpha = pulse;
    paint(ctx, -2, -2, 4, 4, signal);
    paint(ctx, -1, -2, 2, 1, '#effff5');
    ctx.restore();
  }

  function drawInfiniteMark(ctx, x, y, time) {
    const color = itemColor('infinite');
    ctx.globalAlpha = 0.26 + Math.sin(time * 8) * 0.08;
    bevel(ctx, x, y, 11, 7, 3, color);
    ctx.globalAlpha = 1;
    bevel(ctx, x, y, 8, 5, 2, INK);
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText('∞', x, y);
  }

  function drawLaser(ctx, segments, life, reducedMotion, preview) {
    if (!segments?.length) return;
    const color = itemColor('laser');
    const fade = 1 - life;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const { from, to } of segments) {
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
    ctx.strokeStyle = color;
    if (preview) {
      ctx.setLineDash([5, 7]);
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.48;
      ctx.stroke();
    } else {
      ctx.globalAlpha = fade * (reducedMotion ? .18 : .34);
      ctx.lineWidth = reducedMotion ? 15 : 24;
      ctx.stroke();
      ctx.strokeStyle = '#ffb2f1';
      ctx.globalAlpha = fade * .62;
      ctx.lineWidth = 11 + 5 * fade;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.globalAlpha = fade * .96;
      ctx.lineWidth = 5.5 + 2.5 * fade;
      ctx.stroke();
      ctx.strokeStyle = '#fff0fc';
      ctx.globalAlpha = fade * .98;
      ctx.lineWidth = 2.5 + 2.5 * fade;
      ctx.stroke();
    }
    for (const { to } of segments) {
      const { x, y } = to;
      const radius = preview ? 2 : 6 + 5 * fade;
      ctx.globalAlpha = preview ? 0.65 : fade * 0.85;
      bevel(ctx, Math.round(x), Math.round(y), radius, radius, radius - 1, color);
      if (!preview) {
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.globalAlpha = fade * .72;
        ring(ctx, radius * 1.55, '#ffe2fb', 1.7 + fade, [4, 3]);
        bevel(ctx, 0, 0, radius * .42, radius * .42, 2, '#fff0fc');
        paint(ctx, -1, -1, 3, 3, '#ffffff');
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawBullet(ctx, bullet, palette, reducedMotion) {
    const { x, y, vx, vy, type } = bullet;
    const ammoColor = ITEM_COLORS[BULLET_ITEMS[type]] || itemSpec(BULLET_ITEMS[type])?.color;
    const main = ammoColor || palette.main;
    const light = ammoColor ? '#fff6f5' : palette.light;
    const orb = type === 'orb' || type === 'frag';
    const missile = type === 'missile';
    const small = type === 'gatling' || type === 'shard' || type === 'volley';
    const magnitude = Math.hypot(vx, vy) || 1;
    const length = reducedMotion ? 10 : missile ? 48 : small ? 21 : orb ? 48 : 32;
    const tailX = x - vx / magnitude * length;
    const tailY = y - vy / magnitude * length;
    const gradient = ctx.createLinearGradient(tailX, tailY, x, y);
    gradient.addColorStop(0, 'transparent');
    gradient.addColorStop(0.45, ammoColor || palette.mid);
    gradient.addColorStop(1, light);
    ctx.strokeStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(x, y);
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = orb ? 16 : small ? 7 : 10;
    ctx.stroke();
    ctx.globalAlpha = 0.86;
    ctx.lineWidth = orb ? 6 : small ? 2.7 : 3.5;
    ctx.stroke();
    ctx.strokeStyle = '#fffdf3';
    ctx.globalAlpha = .88;
    ctx.lineWidth = orb ? 2.2 : small ? 1.5 : 1.8;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(Math.atan2(vy, vx));
    ctx.scale(1.18, 1.18);
    ctx.globalAlpha = .2;
    circle(ctx, 0, 0, orb ? 20 : missile ? 17 : 11, main);
    ctx.globalAlpha = .28;
    circle(ctx, 0, 0, orb ? 14 : missile ? 12 : 8, light);
    ctx.globalAlpha = 1;
    if (missile) {
      polygon(ctx, [[-9, -5], [-4, -3], [4, -3], [9, 0], [4, 3], [-4, 3], [-9, 5]], main);
      paint(ctx, -5, -2, 9, 2, light);
      paint(ctx, -13, -1, 5, 2, GOLD);
    } else {
      const core = orb ? 5 : small ? 2 : 3;
      bevel(ctx, 0, 0, core + 2, core, 1, main);
      paint(ctx, -core, -1, core * 2, 2, light);
      paint(ctx, core - 1, -1, 2, 2, '#ffffff');
      if (type === 'frag') paint(ctx, -2, -3, 4, 1, '#f9b5ff');
    }
    ctx.restore();
  }

  function rgba(color, alpha) {
    const hex = /^#([0-9a-f]{6})$/i.exec(color || '');
    if (!hex) return `rgba(226,238,255,${alpha})`;
    const value = Number.parseInt(hex[1], 16);
    return `rgba(${value >> 16},${(value >> 8) & 255},${value & 255},${alpha})`;
  }

  function drawEffectHalo(ctx, effect, palette, life, reducedMotion) {
    if (effect.type === 'damage') return;
    const radius = effect.radius || 18;
    const tint = effect.kind && ITEM_COLORS[effect.kind] || EFFECT_COLORS[effect.type] || effect.color || palette.main;
    const persistent = PERSISTENT_EFFECTS.has(effect.type);
    const decay = persistent ? .68 + .18 * Math.sin(life * TAU * 2) : Math.pow(1 - life, .72);
    const limit = effect.type === 'emp' ? 960 : effect.type === 'railshot' ? 60 : effect.type === 'laser' ? 30 : 230;
    const spread = Math.max(8, Math.min(limit, radius * (.35 + life * .62)));
    ctx.save();
    ctx.translate(effect.x, effect.y);

    const halo = ctx.createRadialGradient(0, 0, Math.max(1, spread * .04), 0, 0, spread);
    halo.addColorStop(0, rgba('#ffffff', persistent ? .68 : .88));
    halo.addColorStop(.12, rgba(tint, .78));
    halo.addColorStop(.4, rgba(tint, .43));
    halo.addColorStop(.76, rgba(tint, .16));
    halo.addColorStop(1, rgba(tint, 0));
    ctx.globalAlpha = decay * (reducedMotion ? .24 : .48);
    circle(ctx, 0, 0, spread, halo);

    ctx.globalAlpha = decay * (reducedMotion ? .84 : 1);
    ring(ctx, spread * (.7 + life * .27), tint, Math.min(6.5, Math.max(2.2, spread * .034)),
      effect.type === 'mirror' || effect.type === 'shield' ? [10, 4, 2, 4] : [12, 4]);
    if (LARGE_EFFECTS.has(effect.type) || effect.type === 'mirror' || effect.type === 'shield') {
      ctx.globalAlpha = decay * .84;
      ring(ctx, spread * .78, '#ffffff', Math.max(1.5, spread * .015), [3, 5]);
    }

    if (!reducedMotion) {
      const fragments = LARGE_EFFECTS.has(effect.type) ? 8 : 4;
      for (let index = 0; index < fragments; index += 1) {
        const angle = index * TAU / fragments + life * (persistent ? .35 : 1.15);
        const orbit = spread * (.66 + (index % 2) * .22);
        const x = Math.cos(angle) * orbit;
        const y = Math.sin(angle) * orbit;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle + Math.PI / 2);
        ctx.globalAlpha = decay * .96;
        polygon(ctx, [[-2, -1], [2, -3], [8, 0], [2, 3]], index % 3 === 0 ? '#ffffff' : tint);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawEffect(ctx, effect, palette, reducedMotion) {
    const { x, y, type, age, duration } = effect;
    const life = Math.max(0, Math.min(1, age / duration || 0));
    drawEffectHalo(ctx, effect, palette, life, reducedMotion);
    if (type === 'laser') {
      drawLaser(ctx, effect.segments, life, reducedMotion, false);
      return;
    }
    const radius = effect.radius || 18;
    const color = effect.color || EFFECT_COLORS[type] || palette.main;
    ctx.save();
    ctx.translate(x, y);

    switch (type) {
      case 'repair': {
        const healColor = '#9affce';
        const spread = radius * (0.7 + life * 0.45);
        ctx.globalAlpha = (1 - life) * 0.32;
        circle(ctx, 0, 0, spread, healColor);
        ctx.globalAlpha = (1 - life) * 0.96;
        ring(ctx, spread, healColor, 3.2, [9, 4]);
        ring(ctx, spread * .72, '#effff5', 1.4, [3, 4]);
        const rise = reducedMotion ? 0 : Math.round(life * 22);
        const iconX = Math.round(radius * 0.85);
        const iconY = -Math.round(radius * 0.85) - rise;
        paint(ctx, iconX - 8, iconY - 2, 16, 4, '#f3fff5');
        paint(ctx, iconX - 2, iconY - 8, 4, 16, '#f3fff5');
        paint(ctx, iconX - 6, iconY - 1, 12, 2, healColor);
        paint(ctx, iconX - 1, iconY - 6, 2, 12, healColor);
        ctx.font = '900 17px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.strokeText(String(Math.round(effect.value)), iconX + 8, iconY);
        ctx.fillStyle = '#ddffec';
        ctx.fillText(String(Math.round(effect.value)), iconX + 8, iconY);
        break;
      }
      case 'volley': {
        ctx.rotate(effect.angle || 0);
        ctx.globalAlpha = (1 - life) * 0.96;
        ctx.strokeStyle = palette.light;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        const front = radius * (0.68 + life * 0.32);
        for (const spread of [-0.28, -0.14, 0, 0.14, 0.28]) {
          const dx = Math.cos(spread);
          const dy = Math.sin(spread);
          ctx.moveTo(dx * front * 0.62, dy * front * 0.62);
          ctx.lineTo(dx * front, dy * front);
        }
        ctx.stroke();
        ctx.globalAlpha = (1 - life) * 0.62;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(front * .2, 0, front * 1.06, -0.42, 0.42);
        ctx.stroke();
        ctx.globalAlpha = (1 - life) * .72;
        for (const spread of [-.28, -.14, 0, .14, .28]) {
          const x = Math.cos(spread) * front;
          const y = Math.sin(spread) * front;
          bevel(ctx, x, y, 3, 3, 1, '#fff5d4');
        }
        break;
      }
      case 'pickup': {
        const pickupColor = itemColor(effect.kind);
        ctx.globalAlpha = (1 - life) * 0.87;
        drawCornerMarks(ctx, 0, 0, radius * (0.62 + life * 0.7), radius * (0.62 + life * 0.7), 5, pickupColor, 2.5);
        if (!reducedMotion) drawSparks(ctx, effect, 10, life, pickupColor);
        break;
      }
      case 'detonate': {
        const detonationColor = itemColor(effect.kind);
        const spread = radius * (0.35 + 0.65 * life);
        if (effect.kind === 'frag') {
          ctx.globalAlpha = (1 - life) * 0.22;
          bevel(ctx, 0, 0, spread, spread, 12, detonationColor);
        } else {
          drawFireball(ctx, radius * 0.88, life, reducedMotion);
        }
        ctx.globalAlpha = (1 - life) * .96;
        ring(ctx, spread, detonationColor, 4, [7, 3]);
        ring(ctx, spread * .82, '#fff0c3', 2);
        ring(ctx, spread * .56, detonationColor, 1.6, [3, 5]);
        if (!reducedMotion) {
          drawSparks(ctx, effect, 18, life, detonationColor);
          for (let shard = 0; shard < 10; shard += 1) {
            const angle = shard * TAU / 10 + (effect.angle || 0);
            const reach = spread * (.72 + (shard % 2) * .28);
            ctx.save();
            ctx.translate(Math.cos(angle) * reach, Math.sin(angle) * reach);
            ctx.rotate(angle);
            ctx.globalAlpha = (1 - life) * .94;
            polygon(ctx, [[-7, -2], [2, -4], [10, 0], [1, 3]], shard % 2 ? '#fff4cf' : detonationColor);
            ctx.restore();
          }
        }
        break;
      }
      case 'reflect': {
        const reflectionColor = itemColor('reflect');
        const spread = radius * (.5 + life * .75);
        ctx.globalAlpha = (1 - life) * .9;
        bevel(ctx, 0, 0, 6, 6, 3, '#fff');
        ring(ctx, spread, reflectionColor, 3, [4, 2]);
        ring(ctx, spread * .72, '#fff', 1.5, [2, 5]);
        if (!reducedMotion) {
          drawSparks(ctx, effect, 11, life, reflectionColor);
          for (let shard = 0; shard < 8; shard += 1) {
            const angle = shard * TAU / 8 + life * .4;
            const reach = spread * (.64 + (shard % 2) * .28);
            ctx.globalAlpha = (1 - life) * .84;
            ctx.save();
            ctx.translate(Math.cos(angle) * reach, Math.sin(angle) * reach);
            ctx.rotate(angle);
            polygon(ctx, [[-5, -3], [1, -5], [6, 0], [1, 5]], shard % 2 ? '#eaffff' : reflectionColor);
            ctx.restore();
          }
        }
        break;
      }
      case 'frost':
        ctx.globalAlpha = 0.18 * Math.min(1, (1 - life) * 8);
        circle(ctx, 0, 0, radius, '#8ae9ff');
        ctx.globalAlpha = 0.58 * Math.min(1, (1 - life) * 8);
        ring(ctx, radius, '#9ae5ff', 2, [15, 5, 2, 5]);
        ctx.globalAlpha *= 0.34;
        ring(ctx, radius - 6, palette.light, 1.5);
        if (!reducedMotion) {
          ctx.globalAlpha = 0.7;
          for (let i = 0; i < 18; i++) {
            const angle = i * 2.399963 + life * 0.52;
            const orbit = radius * (0.17 + (i * 0.71) % 0.78);
            const sparkX = Math.round(Math.cos(angle) * orbit);
            const sparkY = Math.round(Math.sin(angle) * orbit);
            paint(ctx, sparkX, sparkY, 2, 2, '#d0fcff');
            if (i % 3 === 0) paint(ctx, sparkX - 2, sparkY, 6, 1, '#9de4ff');
          }
        }
        break;
      case 'dash':
        ctx.rotate(effect.angle || 0);
        ctx.globalAlpha = (1 - life) * .38;
        bevel(ctx, -radius * .24, 0, radius * .98, 16, 7, color);
        if (!reducedMotion) {
          ctx.globalAlpha = (1 - life) * .78;
          for (let line = -4; line <= 4; line++) {
            const lineY = line * 6;
            const tail = -radius * (1.05 + (Math.abs(line) % 3) * .12) - life * 20;
            paint(ctx, tail, lineY, radius * (1.48 + (Math.abs(line) % 2) * .24), line % 2 ? 2 : 3,
              Math.abs(line) % 3 === 0 ? '#ffffff' : line % 2 ? palette.light : color);
            if (Math.abs(line) % 2 === 0) {
              polygon(ctx, [[tail + radius * 1.45, lineY - 3], [tail + radius * 1.58, lineY],
                [tail + radius * 1.45, lineY + 3]], palette.light);
            }
          }
        }
        break;
      case 'muzzle':
        ctx.rotate(effect.angle || 0);
        ctx.globalAlpha = (1 - life) * 0.66;
        polygon(ctx, [[-4, 0], [2, -5], [6, -3], [radius, 0], [6, 3], [2, 5]], color);
        ctx.globalAlpha = (1 - life) * 0.9;
        paint(ctx, -1, -1, radius * 0.62, 2, palette.light);
        paint(ctx, 2, -2, 3, 4, '#ffffff');
        break;
      case 'shield':
        ctx.globalAlpha = (1 - life) * .3;
        circle(ctx, 0, 0, radius * (0.74 + life * .26), color);
        ctx.globalAlpha = (1 - life) * .92;
        ring(ctx, radius * (0.7 + life * 0.4), palette.light, 4, [9, 3]);
        ring(ctx, radius * (0.64 + life * 0.36), color, 2.5);
        ring(ctx, radius * .48, '#f1ffff', 1.3, [3, 5]);
        break;
      case 'rewind': {
        const span = radius * (0.52 + life * 0.48);
        ctx.rotate(-life * 0.42);
        ctx.globalAlpha = (1 - life) * 0.2;
        circle(ctx, 0, 0, span, color);
        ctx.globalAlpha = (1 - life) * .94;
        ring(ctx, span, palette.light, 3.2, [5, 3, 1, 3]);
        ring(ctx, span * .86, '#f5efff', 1.2, [2, 5]);
        ring(ctx, span * .68, color, 2.2, [2, 3]);
        if (!reducedMotion) {
          for (let echo = 0; echo < 3; echo += 1) {
            const echoScale = 1 - echo * .19;
            ctx.globalAlpha = (1 - life) * (.84 - echo * .18);
            ring(ctx, span * echoScale, echo % 2 ? color : palette.light, 1.6, [4 + echo * 2, 5]);
            for (let i = 0; i < 6; i++) {
              const angle = i * TAU / 6 + life * .42 + echo * .22;
              const distance = span * echoScale * (.48 + life * .3);
              const px = Math.round(Math.cos(angle) * distance);
              const py = Math.round(Math.sin(angle) * distance);
              paint(ctx, px - 3, py - 2, 7, 2, palette.light);
              paint(ctx, px - 1, py, 4, 2, color);
            }
          }
        }
        break;
      }
      case 'mirror': {
        const size = radius * (0.55 + life * 0.45);
        const mirrorColor = EFFECT_COLORS.mirror;
        for (let layer = 0; layer < 3; layer += 1) {
          ctx.save();
          ctx.rotate(Math.PI / 4 + life * .12 + layer * Math.PI / 6);
          ctx.globalAlpha = (1 - life) * (.3 - layer * .055);
          bevel(ctx, 0, 0, size * (1.14 - layer * .2), size * (1.14 - layer * .2), 5, layer % 2 ? color : mirrorColor);
          ctx.globalAlpha = (1 - life) * (.88 - layer * .14);
          bevel(ctx, 0, 0, size * (.77 - layer * .15), size * (.77 - layer * .15), 4, layer === 0 ? palette.light : color);
          ctx.restore();
        }
        ctx.globalAlpha = (1 - life) * .86;
        bevel(ctx, 0, 0, size * .4, size * .4, 3, '#ffffff');
        paint(ctx, -2, -size * .78, 4, size * 1.56, '#ffffff');
        break;
      }
      case 'shockwave': {
        const spread = radius * (0.3 + life * 0.7);
        ctx.globalAlpha = (1 - life) * 0.18;
        circle(ctx, 0, 0, spread, color);
        ctx.globalAlpha = (1 - life) * 0.82;
        ring(ctx, spread, palette.light, 3 - life, [12, 4]);
        ring(ctx, spread * 0.78, color, 1.5, [3, 5]);
        if (!reducedMotion) drawSparks(ctx, effect, 12, life, palette.light);
        break;
      }
      case 'railshot': {
        if (effect.segments) {
          ctx.save();
          ctx.translate(-effect.x, -effect.y);
          ctx.globalAlpha = (1 - life) * 0.22;
          ctx.lineWidth = 8;
          ctx.strokeStyle = color;
          ctx.beginPath();
          for (const { from, to } of effect.segments) {
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
          }
          ctx.stroke();
          ctx.globalAlpha = (1 - life) * 0.88;
          ctx.lineWidth = 2;
          ctx.strokeStyle = palette.light;
          ctx.stroke();
          ctx.restore();
          break;
        }
        ctx.rotate(effect.angle || 0);
        const length = radius * (1.2 + life * 0.7);
        ctx.globalAlpha = (1 - life) * 0.22;
        paint(ctx, -length, -5, length * 2, 10, color);
        ctx.globalAlpha = (1 - life) * 0.88;
        paint(ctx, -length, -2, length * 2, 4, palette.light);
        paint(ctx, -length, -1, length * 2, 2, '#ffffff');
        for (const x of [-0.66, 0, 0.66]) {
          const offset = length * x;
          paint(ctx, offset - 2, -8, 4, 2, color);
          paint(ctx, offset - 2, 6, 4, 2, color);
        }
        break;
      }
      case 'overdrive': {
        const sweep = Math.PI * (0.65 + life * 1.25);
        ctx.globalAlpha = (1 - life) * .33;
        circle(ctx, 0, 0, radius * .94, color);
        ctx.globalAlpha = (1 - life) * .96;
        ring(ctx, radius * (0.62 + life * .38), palette.light, 3.4, [8, 3]);
        ring(ctx, radius * .78, GOLD, 1.4, [2, 4]);
        ctx.strokeStyle = palette.light;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.82, -sweep, sweep);
        ctx.stroke();
        paint(ctx, radius * 0.45, -2, 5, 4, '#ffffff');
        if (!reducedMotion) {
          for (let jet = 0; jet < 8; jet += 1) {
            const angle = jet * TAU / 8 + life * .7;
            const inner = radius * .55;
            const outer = radius * (1.05 + (jet % 2) * .28);
            ctx.globalAlpha = (1 - life) * .8;
            paint(ctx, Math.cos(angle) * inner - 2, Math.sin(angle) * inner - 1, outer - inner, 2, jet % 2 ? GOLD : palette.light);
          }
        }
        break;
      }
      case 'quickload': {
        const arc = Math.PI * 1.5 * life;
        ctx.globalAlpha = (1 - life) * .34;
        circle(ctx, 0, 0, radius * .9, color);
        ctx.globalAlpha = (1 - life) * .98;
        ring(ctx, radius * .7, palette.light, 3, [4, 3]);
        ring(ctx, radius * .86, color, 1.4, [2, 5]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.84, -Math.PI / 2, -Math.PI / 2 + arc);
        ctx.stroke();
        paint(ctx, -3, -radius * .92, 6, 9, '#ffffff');
        paint(ctx, -1, -radius * .82, 2, 7, palette.light);
        break;
      }
      case 'phase': {
        ctx.globalAlpha = (1 - life) * .32;
        bevel(ctx, 0, 0, radius * .92, radius * 1.12, 9, color);
        ctx.globalAlpha = (1 - life) * .96;
        bevel(ctx, 0, 0, radius * .8, radius * .8, 7, palette.light);
        bevel(ctx, 0, 0, radius * .47, radius * .53, 6, color);
        paint(ctx, -radius * .74, -2, radius * 1.48, 4, '#ffffff');
        if (!reducedMotion) {
          for (let shard = 0; shard < 10; shard += 1) {
            const angle = shard * TAU / 10 + life * .5;
            const reach = radius * (1 + (shard % 3) * .12);
            ctx.save();
            ctx.translate(Math.cos(angle) * reach, Math.sin(angle) * reach);
            ctx.rotate(angle);
            ctx.globalAlpha = (1 - life) * .86;
            polygon(ctx, [[-5, -2], [2, -4], [8, 0], [2, 3]], shard % 2 ? '#f4ffff' : color);
            ctx.restore();
          }
        }
        break;
      }
      case 'emp': {
        const pulse = radius * (0.3 + life * .7);
        ctx.globalAlpha = (1 - life) * .3;
        circle(ctx, 0, 0, pulse, '#9e8cff');
        ctx.globalAlpha = (1 - life) * .98;
        ring(ctx, pulse, palette.light, 3.6, [2, 4, 8, 4]);
        ring(ctx, pulse * .82, '#e5dcff', 1.8, [7, 3]);
        ring(ctx, pulse * .64, '#aa96ff', 2.4, [3, 5]);
        if (!reducedMotion) {
          for (let i = 0; i < 12; i++) {
            const a = i * TAU / 12 + life * .7;
            const r = pulse * 0.76;
            const x = Math.cos(a) * r;
            const y = Math.sin(a) * r;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(a);
            polygon(ctx, [[-5, -2], [2, -3], [8, 0], [2, 3]], i % 2 ? palette.light : '#ffffff');
            ctx.restore();
          }
        }
        break;
      }
      case 'impact':
        ctx.globalAlpha = (1 - life) * .88;
        ring(ctx, radius * (.22 + life * .62), palette.light, 2.8 - life * 1.5);
        ctx.globalAlpha = (1 - life) * .46;
        ring(ctx, radius * (.12 + life * .44), color, 2, [4, 2]);
        ctx.globalAlpha = (1 - life) * .94;
        bevel(ctx, 0, 0, Math.max(2, radius * .22 * (1 - life)), Math.max(2, radius * .22 * (1 - life)), 2, '#fff8d5');
        if (!reducedMotion) {
          const contact = Math.max(0, 1 - life * 2.8);
          if (contact > 0) {
            ctx.globalAlpha = contact * .92;
            ctx.save();
            ctx.rotate(effect.angle || 0);
            polygon(ctx, [[-2, -4], [radius * .31, -2], [radius * .48, 0], [radius * .31, 2], [-2, 4]], '#fff6cf');
            ctx.restore();
          }
          const sparkCount = radius >= 18 ? 12 : radius >= 13 ? 8 : 5;
          const shardCount = radius >= 18 ? 5 : radius >= 13 ? 3 : 0;
          drawSparks(ctx, effect, sparkCount, life, palette.light);
          for (let shard = 0; shard < shardCount; shard += 1) {
            const spread = shardCount === 1 ? 0 : (shard / (shardCount - 1) - .5) * 1.6;
            const angle = spread + (effect.angle || 0);
            const reach = radius * (.26 + life * .62);
            const x = Math.cos(angle) * reach;
            const y = Math.sin(angle) * reach;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(angle);
            ctx.globalAlpha = (1 - life) * .85;
            polygon(ctx, [[-5, -1], [2, -2], [7, 0], [1, 2]], shard % 2 ? GOLD : palette.light);
            ctx.restore();
          }
        }
        break;
      case 'damage': {
        const damageColor = effect.team === 'enemy' ? '#ff9b7a' : '#fff0a5';
        const rise = (reducedMotion ? 4 : 18) * life;
        ctx.translate(effect.offsetX || 0, effect.offsetY || 0);
        ctx.globalAlpha = Math.min(1, (1 - life) * 1.5);
        ctx.font = '900 13px "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#08091d';
        ctx.strokeText(String(effect.value), 0, -rise);
        ctx.fillStyle = damageColor;
        ctx.fillText(String(effect.value), 0, -rise);
        break;
      }
      case 'fireHit': {
        const heat = EFFECT_COLORS.fireHit;
        ctx.globalAlpha = (1 - life) * .8;
        ring(ctx, radius * (0.55 + life * .45), heat, 2, [4, 2]);
        ctx.globalAlpha = (1 - life) * .95;
        for (let i = 0; i < 4; i += 1) {
          const angle = i * 1.57 + life * 2;
          const x = Math.cos(angle) * radius * .72;
          const y = Math.sin(angle) * radius * .72 - life * 8;
          bevel(ctx, x, y, 2, 4, 2, i % 2 ? '#ffd34f' : heat);
        }
        break;
      }
      case 'acidHit': {
        const poison = EFFECT_COLORS.acidHit;
        ctx.globalAlpha = (1 - life) * .86;
        ring(ctx, radius * (0.5 + life * .5), poison, 2, [3, 3]);
        ctx.globalAlpha = (1 - life) * .7;
        for (let i = 0; i < 3; i += 1) {
          const x = Math.cos(i * 2.1 + life) * radius * .52;
          const y = Math.sin(i * 2.1 + life) * radius * .52 - life * 9;
          circle(ctx, x, y, 2 + i % 2, i % 2 ? '#d9ff72' : poison);
        }
        break;
      }
      case 'ricochet':
        ctx.globalAlpha = (1 - life) * 0.85;
        ring(ctx, radius * (0.42 + life * 0.58), EFFECT_COLORS.ricochet, 2.2);
        ring(ctx, radius * .58, '#ffffff', 1, [2, 3]);
        paint(ctx, -2, -1, 4, 3, '#fff7a1');
        if (!reducedMotion) drawSparks(ctx, effect, 9, life, EFFECT_COLORS.ricochet);
        break;
      case 'explosion':
        drawFireball(ctx, radius, life, reducedMotion);
        ctx.globalAlpha = (1 - life) * 0.86;
        ring(ctx, radius * (0.22 + life * 0.62), EFFECT_COLORS.explosion, 4 - life);
        ctx.globalAlpha = (1 - life) * .78;
        ring(ctx, radius * (0.15 + life * .50), '#fff3b0', 2, [6, 2]);
        ring(ctx, radius * (.4 + life * .4), '#ffca28', 1.5, [2, 5]);
        if (!reducedMotion) {
          const core = radius * 0.22 * Math.max(0, 1 - life * 3);
          if (core > 1) bevel(ctx, 0, 0, core, core, 3, '#fff4c9');
          drawSparks(ctx, effect, 16, life, '#ffe299');
        }
        break;
      case 'blast':
        ctx.globalAlpha = (1 - life) * .3;
        circle(ctx, 0, 0, radius * (0.48 + life * 0.52), color);
        ctx.globalAlpha = (1 - life) * 1;
        ring(ctx, radius * (0.33 + life * 0.67), '#fff3b0', 4, [17, 3]);
        ring(ctx, radius * (0.26 + life * 0.56), color, 3);
        ring(ctx, radius * (.18 + life * .4), '#ffffff', 1.6, [3, 5]);
        if (!reducedMotion) {
          const core = radius * 0.18 * (1 - life);
          ctx.globalAlpha = (1 - life) * 0.6;
          bevel(ctx, 0, 0, core, core, 5, palette.light);
          drawSparks(ctx, effect, 17, life, palette.light);
        }
        break;
      default:
        ctx.globalAlpha = (1 - life) * 0.68;
        ring(ctx, radius * (0.5 + life * 0.5), color, 1.4);
    }

    ctx.restore();
  }

  function drawFireball(ctx, radius, life, reducedMotion) {
    const flash = Math.max(0, 1 - life * 1.65);
    if (!flash) return;
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    glow.addColorStop(0, '#fff7a8');
    glow.addColorStop(.24, '#ffb000');
    glow.addColorStop(.58, '#ff3d16cc');
    glow.addColorStop(1, '#ff160000');
    ctx.globalAlpha = flash * .92;
    circle(ctx, 0, 0, radius, glow);
    if (reducedMotion) return;
    ctx.globalAlpha = Math.min(1, flash * 2);
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4;
      const d = radius * (.12 + life * .56);
      const x = Math.round(Math.cos(angle) * d);
      const y = Math.round(Math.sin(angle) * d);
      const r = Math.round(radius * (.14 + (i % 3) * .045) * Math.sqrt(flash));
      if (r < 2) continue;
      bevel(ctx, x, y, r, r, Math.floor(r / 2), '#ff351c');
      bevel(ctx, x, y - 1, r - 1, r - 1, Math.floor(r / 3), '#ff9c00');
      if (r > 4) bevel(ctx, x, y - 2, r - 3, r - 3, 2, '#fff7a8');
    }
  }

  function drawSparks(ctx, effect, count, life, color) {
    const radius = effect.radius || 18;
    ctx.globalAlpha = (1 - life) * 0.92;
    for (let i = 0; i < count; i++) {
      const angle = i * 2.399963 + (effect.x % 13) * 0.15;
      const distance = radius * (0.18 + life * (0.55 + (i * 0.37) % 0.53));
      const x = Math.round(Math.cos(angle) * distance);
      const y = Math.round(Math.sin(angle) * distance);
      const side = i % 3 === 0 ? 3 : 2;
      paint(ctx, x, y, side, side, color);
      if (side === 3) paint(ctx, x - 3, y + 1, 8, 1, color);
    }
  }

  function drawAim(ctx, x, y, enemies, palette) {
    const onEnemy = enemies.some(enemy => enemy.alive && Math.hypot(enemy.x - x, enemy.y - y) < enemy.radius + 4);
    const color = onEnemy ? '#ff997f' : palette.light;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    drawCornerMarks(ctx, 0, 0, 10, 10, 5, INK, 4);
    drawCornerMarks(ctx, 0, 0, 10, 10, 5, color, 1.6);
    paint(ctx, -2, -2, 4, 4, INK);
    paint(ctx, -1, -1, 2, 2, color);
    ctx.restore();
  }

  function drawCornerMarks(ctx, x, y, width, height, size, color, lineWidth) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    for (const horizontal of [-1, 1]) {
      for (const vertical of [-1, 1]) {
        const cornerX = x + width * horizontal;
        const cornerY = y + height * vertical;
        ctx.moveTo(cornerX - size * horizontal, cornerY);
        ctx.lineTo(cornerX, cornerY);
        ctx.lineTo(cornerX, cornerY - size * vertical);
      }
    }
    ctx.stroke();
  }

  function polygon(ctx, points, fill) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function bevel(ctx, x, y, width, height, cut, color) {
    const corner = Math.min(width, height, cut);
    polygon(ctx, [
      [x - width + corner, y - height], [x + width - corner, y - height],
      [x + width, y - height + corner], [x + width, y + height - corner],
      [x + width - corner, y + height], [x - width + corner, y + height],
      [x - width, y + height - corner], [x - width, y - height + corner],
    ], color);
  }

  function paint(ctx, x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  }

  function circle(ctx, x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.fill();
  }

  function ring(ctx, radius, color, lineWidth, dash = []) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  return { create, roleColor: role => ROLE_PALETTES[role].main };
})();

export const { create, roleColor } = renderer;
if (typeof window === 'object') window.TankRenderer = renderer;
export default renderer;
