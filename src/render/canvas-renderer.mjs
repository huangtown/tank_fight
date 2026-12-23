import engine from '../core/game-engine.mjs';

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

  function itemSpec(kind) {
    return engine.ITEMS?.[kind];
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
    itemAtlas.src = 'items.png';
    let cachedWidth = 0;
    let cachedHeight = 0;
    let cachedObstacles;
    let cachedTerrain;
    let cachedPortals;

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
          game.terrain !== cachedTerrain || game.portals !== cachedPortals) {
        terrain.width = width;
        terrain.height = height;
        drawTerrain(terrain.getContext('2d', { alpha: false }), width, height, obstacles, game.terrain, game.portals);
        cachedWidth = width;
        cachedHeight = height;
        cachedObstacles = obstacles;
        cachedTerrain = game.terrain;
        cachedPortals = game.portals;
      }

      const shake = Math.min(5, (game.shake || 0) * 5);
      const shakeX = shake ? Math.sin(game.time * 91) * shake : 0;
      const shakeY = shake ? Math.cos(game.time * 113) * shake : 0;
      context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, shakeX * pixelWidth / width, shakeY * pixelHeight / height);
      context.imageSmoothingEnabled = false;
      context.drawImage(terrain, 0, 0);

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

  function drawTerrain(ctx, width, height, obstacles, terrain, portals) {
    const panels = ['#171d39', '#191e3e', '#151a35', '#191d3d', '#161b37'];
    const tileSize = 32;
    for (let y = 0; y < height; y += tileSize) {
      for (let x = 0; x < width; x += tileSize) {
        const column = x / tileSize;
        const row = y / tileSize;
        const section = ((column * 17 + row * 31) ^ (column * row)) % panels.length;
        paint(ctx, x, y, tileSize, tileSize, '#11152c');
        paint(ctx, x + 1, y + 1, tileSize - 1, tileSize - 1, panels[section]);
        paint(ctx, x + 1, y + 1, tileSize - 2, 1, '#242a4a');
        paint(ctx, x + 1, y + 1, 1, tileSize - 2, '#212745');
        if ((column * 7 + row * 11) % 13 === 0) {
          paint(ctx, x + 6, y + 23, 2, 2, '#36416a');
          paint(ctx, x + 10, y + 23, 12, 1, '#2b345a');
          paint(ctx, x + 10, y + 26, 8, 1, '#11152c');
        }
      }
    }

    // Bounce violet light off the floor at the bottom of the arena.
    const glow = ctx.createRadialGradient(width * 0.53, height * 0.94, 12, width * 0.53, height * 0.94, width * 0.63);
    glow.addColorStop(0, 'rgba(129,45,135,.24)');
    glow.addColorStop(0.52, 'rgba(88,38,143,.11)');
    glow.addColorStop(1, 'rgba(79,39,141,0)');
    paint(ctx, 0, 0, width, height, glow);

    let seed = 52929;
    for (let i = 0; i < 1550; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const x = (seed & 65535) % width;
      const y = (seed >>> 20) % height;
      const texture = i % 4 === 0 ? '#343553' : i % 3 === 0 ? '#252748' : '#131a32';
      paint(ctx, x, y, i % 7 === 0 ? 3 : 1, 1, texture);
    }

    for (const water of terrain.water) {
      paint(ctx, water.x, water.y, water.w, water.h, '#103d59');
      paint(ctx, water.x + 2, water.y + 3, water.w - 4, water.h - 6, '#14506a');
      for (let x = water.x + 7; x < water.x + water.w - 5; x += 23) {
        const y = water.y + 7 + ((Math.floor(x) / 23) % 3) * 7;
        paint(ctx, x, y, 10, 1, '#59c7d5');
        paint(ctx, x + 3, y + 2, 6, 1, '#267d94');
      }
      paint(ctx, water.x, water.y, water.w, 2, '#6be2e2');
    }

    for (const mud of terrain.mud) {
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
      paint(ctx, ice.x, ice.y, ice.w, ice.h, '#17465d');
      paint(ctx, ice.x + 2, ice.y + 2, ice.w - 4, ice.h - 4, '#286987');
      for (let x = ice.x + 7; x < ice.x + ice.w - 6; x += 20) {
        const y = ice.y + 8 + ((Math.floor(x / 20) % 3) * 9);
        paint(ctx, x, y, 10, 1, '#a8f4ff');
        paint(ctx, x + 6, y + 2, 6, 1, '#65c6de');
      }
      paint(ctx, ice.x, ice.y, ice.w, 2, '#b2f6ff');
    }

    for (const pool of terrain.acidPools) drawAcidPool(ctx, pool);

    for (const current of terrain.wind) drawWindZone(ctx, current);

    for (const bump of terrain.speedBumps) {
      paint(ctx, bump.x, bump.y, bump.w, bump.h, '#8d6034');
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
    for (const wall of walls) drawMetalWall(ctx, wall);

    for (let i = 0; i < obstacles.length; i++) {
      if (i % 3 === 1) drawWallSignal(ctx, obstacles[i], i);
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
    ctx.globalAlpha = .96;
    for (let i = 0; i < 5; i += 1) {
      const angle = i * 1.7;
      const flameX = Math.cos(angle) * radius * 0.5;
      const flameY = Math.sin(angle) * radius * 0.38;
      bevel(ctx, flameX, flameY, 3 + (i % 2), 6 + (i % 3), 2, i % 2 ? '#ffbd3c' : '#ff6b2d');
      paint(ctx, flameX - 1, flameY - 3, 2, 4, '#fff1a3');
    }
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

  function drawMetalWall(ctx, { x, y, w, h }) {
    x = Math.round(x);
    y = Math.round(y);
    const horizontal = w >= h;
    const run = horizontal ? w : h;
    ctx.save();
    ctx.translate(horizontal ? x : x + w, y);
    if (!horizontal) ctx.rotate(Math.PI / 2);

    paint(ctx, 0, 0, run, 5, '#465a98');
    paint(ctx, 0, 0, run, 1, '#94a9e3');
    paint(ctx, 0, 3, run, 1, '#3b477d');
    paint(ctx, 0, 4, run, 1, '#232d59');
    for (let along = 6; along < run - 4; along += 16) {
      paint(ctx, along, 1, 1, 2, '#283761');
      paint(ctx, along + 1, 1, 1, 1, '#778dc8');
    }
    for (const edge of [1, run - 3]) {
      paint(ctx, edge, 0, 2, 4, '#6f84c5');
      paint(ctx, edge, 1, 1, 1, '#cad4fb');
      paint(ctx, edge, 3, 2, 1, '#394c81');
    }
    ctx.restore();
  }

  function drawWallSignal(ctx, { x, y, w, h }, index) {
    const horizontal = w >= h;
    const run = horizontal ? w : h;
    ctx.save();
    ctx.translate(Math.round(horizontal ? x : x + w), Math.round(y));
    if (!horizontal) ctx.rotate(Math.PI / 2);

    const side = index % 2 === 0 ? 4 : run - 17;
    const signal = index % 6 === 1 ? '#8ed1ff' : '#ff9f63';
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
  }

  function drawTank(ctx, tank, sprites, time) {
    const { x, y, role, kind, team, radius, angle } = tank;
    const palette = tankPalette(tank);
    const sprite = sprites[kind || role] || sprites.warrior;
    const scale = radius / 16;
    ctx.save();
    const recoil = tank.recoil || 0;
    ctx.translate(Math.round(x - Math.cos(angle) * recoil * 4), Math.round(y - Math.sin(angle) * recoil * 4));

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
      const mirror = itemSpec('reflect')?.color || BLUE.main;
      ctx.globalAlpha = 0.13;
      bevel(ctx, 0, 0, radius + 12, radius + 12, 9, mirror);
      ctx.globalAlpha = tank.reflect < 0.6 ? 0.35 + tank.reflect * 0.75 : 0.78;
      ring(ctx, radius + 12, mirror, 2, [9, 3]);
      drawCornerMarks(ctx, 0, 0, radius + 11, radius + 11, 6, '#eafcff', 1.75);
      ctx.globalAlpha = 1;
    }
    if (tank.infinite > 0) drawInfiniteMark(ctx, radius + 9, radius + 8, time);

    ctx.scale(scale, scale);
    ctx.save();
    ctx.rotate(tank.bodyAngle ?? tank.angle);
    ctx.globalAlpha = 0.58;
    bevel(ctx, 2, 4, 18, 13, 4, INK);
    ctx.globalAlpha = 1;
    ctx.drawImage(sprite.body, -SPRITE_X, -SPRITE_Y);
    ctx.restore();

    ctx.rotate(angle);
    ctx.drawImage(sprite.turret, -SPRITE_X, -SPRITE_Y);
    if (tank.flash > 0) {
      ctx.globalAlpha = Math.min(0.55, tank.flash * 4);
      paint(ctx, -5, -4, 11, 8, palette.light);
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

    const phase = game.time + x * 0.017;
    const bob = reducedMotion ? 0 : Math.round(Math.sin(phase * 3) * 1.4);
    const flicker = !reducedMotion && ttl < 2 ? 0.83 + Math.sin(phase * TAU * 2) * 0.17 : 1;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    ctx.globalAlpha = 0.55;
    bevel(ctx, 1, 3, 15, 12, 3, INK);
    ctx.globalAlpha = 0.16 * flicker;
    bevel(ctx, 0, bob, 17, 16, 6, item.color);
    ctx.globalAlpha = flicker;
    ctx.translate(0, bob);
    bevel(ctx, 0, 0, 14, 13, 3, INK);
    bevel(ctx, 0, 0, 13, 12, 3, '#3e456c');
    bevel(ctx, 0, -0.5, 11, 10, 2, '#1c203c');
    paint(ctx, -10, -11, 20, 1, item.color);
    paint(ctx, -10, 9, 20, 1, '#111429');
    for (const side of [-1, 1]) {
      paint(ctx, side * 11 - 1, -8, 2, 2, '#a3afd7');
      paint(ctx, side * 11 - 1, 6, 2, 2, item.color);
    }
    if (atlas.complete && atlas.naturalWidth >= 16 * (item.index + 1)) {
      ctx.drawImage(atlas, item.index * 16, 0, 16, 16, -8, -8, 16, 16);
    } else {
      ctx.font = '700 11px "Microsoft YaHei UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = item.color;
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
      paint(ctx, markerX - 1, markerY - 1, 2, 2, item.color);
      ctx.globalAlpha = 1;
    }
  }

  function drawMine(ctx, mine, time, reducedMotion) {
    const color = itemSpec('mine')?.color || GREEN.main;
    const armed = mine.arm <= 0;
    const signal = armed ? color : GOLD;
    const pulse = armed && !reducedMotion ? 0.78 + 0.22 * Math.sin(time * 7 + mine.x) : 1;
    ctx.save();
    ctx.translate(Math.round(mine.x), Math.round(mine.y));
    ctx.globalAlpha = (armed ? 0.53 : 0.33) * pulse;
    ring(ctx, 12, signal, 1.15, [4, 3]);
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
    const color = itemSpec('infinite')?.color || GOLD;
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
    const color = itemSpec('laser')?.color || '#ff80ec';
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
      ctx.globalAlpha = fade * (reducedMotion ? 0.12 : 0.22);
      ctx.lineWidth = 13;
      ctx.stroke();
      ctx.globalAlpha = fade * 0.86;
      ctx.lineWidth = 4 + 2 * fade;
      ctx.stroke();
      ctx.strokeStyle = '#fff0fc';
      ctx.lineWidth = 1 + 2.5 * fade;
      ctx.stroke();
    }
    for (const { to } of segments) {
      const { x, y } = to;
      const radius = preview ? 2 : 4 + 3 * fade;
      ctx.globalAlpha = preview ? 0.65 : fade * 0.85;
      bevel(ctx, Math.round(x), Math.round(y), radius, radius, radius - 1, color);
      if (!preview) paint(ctx, Math.round(x) - 1, Math.round(y) - 1, 3, 3, '#fff0fc');
    }
    ctx.restore();
  }

  function drawBullet(ctx, bullet, palette, reducedMotion) {
    const { x, y, vx, vy, type } = bullet;
    const ammoColor = itemSpec(BULLET_ITEMS[type])?.color;
    const main = ammoColor || palette.main;
    const light = ammoColor ? '#fff6f5' : palette.light;
    const orb = type === 'orb' || type === 'frag';
    const missile = type === 'missile';
    const small = type === 'gatling' || type === 'shard' || type === 'volley';
    const magnitude = Math.hypot(vx, vy) || 1;
    const length = reducedMotion ? 10 : missile ? 36 : small ? 14 : orb ? 38 : 24;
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
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = orb ? 10 : small ? 4 : 6;
    ctx.stroke();
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = orb ? 4 : small ? 1.5 : 2;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(Math.atan2(vy, vx));
    ctx.globalAlpha = .24;
    circle(ctx, 0, 0, orb ? 12 : 6, main);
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

  function drawEffect(ctx, effect, palette, reducedMotion) {
    const { x, y, type, age, duration } = effect;
    const life = Math.max(0, Math.min(1, age / duration || 0));
    if (type === 'laser') {
      drawLaser(ctx, effect.segments, life, reducedMotion, false);
      return;
    }
    const radius = effect.radius || 18;
    const color = effect.color || palette.main;
    ctx.save();
    ctx.translate(x, y);

    switch (type) {
      case 'repair': {
        const healColor = '#9affce';
        const spread = radius * (0.7 + life * 0.45);
        ctx.globalAlpha = (1 - life) * 0.19;
        circle(ctx, 0, 0, spread, healColor);
        ctx.globalAlpha = (1 - life) * 0.85;
        ring(ctx, spread, healColor, 2, [8, 4]);
        const rise = reducedMotion ? 0 : Math.round(life * 12);
        const iconX = Math.round(radius * 0.85);
        const iconY = -Math.round(radius * 0.85) - rise;
        paint(ctx, iconX - 5, iconY - 2, 10, 4, healColor);
        paint(ctx, iconX - 2, iconY - 5, 4, 10, healColor);
        ctx.font = '700 13px system-ui, sans-serif';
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
        ctx.globalAlpha = (1 - life) * 0.8;
        ctx.strokeStyle = palette.light;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const front = radius * (0.68 + life * 0.32);
        for (const spread of [-0.28, -0.14, 0, 0.14, 0.28]) {
          const dx = Math.cos(spread);
          const dy = Math.sin(spread);
          ctx.moveTo(dx * front * 0.62, dy * front * 0.62);
          ctx.lineTo(dx * front, dy * front);
        }
        ctx.stroke();
        ctx.globalAlpha = (1 - life) * 0.44;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, front * 1.06, -0.34, 0.34);
        ctx.stroke();
        break;
      }
      case 'pickup': {
        const itemColor = itemSpec(effect.kind)?.color || GOLD;
        ctx.globalAlpha = (1 - life) * 0.87;
        drawCornerMarks(ctx, 0, 0, radius * (0.62 + life * 0.7), radius * (0.62 + life * 0.7), 5, itemColor, 2);
        if (!reducedMotion) drawSparks(ctx, effect, 6, life, itemColor);
        break;
      }
      case 'detonate': {
        const itemColor = itemSpec(effect.kind)?.color || GOLD;
        const spread = radius * (0.35 + 0.65 * life);
        if (effect.kind === 'frag') {
          ctx.globalAlpha = (1 - life) * 0.22;
          bevel(ctx, 0, 0, spread, spread, 12, itemColor);
        } else {
          drawFireball(ctx, radius * 0.88, life, reducedMotion);
        }
        ctx.globalAlpha = (1 - life) * 0.84;
        ring(ctx, spread, itemColor, 2.5, [7, 3]);
        ring(ctx, spread * 0.82, '#fff0c3', 1.25);
        if (!reducedMotion) drawSparks(ctx, effect, 12, life, itemColor);
        break;
      }
      case 'reflect': {
        const itemColor = itemSpec('reflect')?.color || BLUE.main;
        ctx.globalAlpha = (1 - life) * 0.9;
        bevel(ctx, 0, 0, 3, 3, 2, '#fff');
        ring(ctx, radius * (0.4 + life * 0.6), itemColor, 2, [4, 2]);
        if (!reducedMotion) drawSparks(ctx, effect, 5, life, itemColor);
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
        ctx.globalAlpha = (1 - life) * 0.22;
        bevel(ctx, -7, 0, radius * 0.82, 10, 5, color);
        if (!reducedMotion) {
          ctx.globalAlpha = (1 - life) * 0.54;
          for (let line = -2; line <= 2; line++) {
            paint(ctx, -radius - life * 13 + Math.abs(line) * 4, line * 5, radius * 1.5, 2, Math.abs(line) === 2 ? color : palette.light);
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
        ctx.globalAlpha = (1 - life) * 0.56;
        ring(ctx, radius * (0.7 + life * 0.4), palette.light, 2.5, [9, 3]);
        ring(ctx, radius * (0.64 + life * 0.36), color, 1.3);
        break;
      case 'rewind': {
        const span = radius * (0.52 + life * 0.48);
        ctx.rotate(-life * 0.42);
        ctx.globalAlpha = (1 - life) * 0.2;
        circle(ctx, 0, 0, span, color);
        ctx.globalAlpha = (1 - life) * 0.8;
        ring(ctx, span, palette.light, 2, [5, 3, 1, 3]);
        ring(ctx, span * 0.68, color, 1.5, [2, 3]);
        if (!reducedMotion) {
          for (let i = 0; i < 4; i++) {
            const angle = i * Math.PI / 2 + life * 0.42;
            const distance = span * (0.48 + life * 0.3);
            const px = Math.round(Math.cos(angle) * distance);
            const py = Math.round(Math.sin(angle) * distance);
            ctx.globalAlpha = (1 - life) * 0.8;
            paint(ctx, px - 3, py - 2, 6, 1, palette.light);
            paint(ctx, px - 3, py, 3, 2, color);
          }
        }
        break;
      }
      case 'mirror': {
        const size = radius * (0.55 + life * 0.45);
        ctx.rotate(Math.PI / 4 + life * 0.08);
        ctx.globalAlpha = (1 - life) * 0.2;
        bevel(ctx, 0, 0, size, size, 4, color);
        ctx.globalAlpha = (1 - life) * 0.82;
        bevel(ctx, 0, 0, size * 0.78, size * 0.78, 4, palette.light);
        ctx.globalAlpha = (1 - life) * 0.52;
        bevel(ctx, 0, 0, size * 0.48, size * 0.48, 3, '#ffffff');
        paint(ctx, -1, -size * 0.66, 2, size * 1.32, '#ffffff');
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
        ctx.globalAlpha = (1 - life) * 0.2;
        circle(ctx, 0, 0, radius * 0.82, color);
        ctx.globalAlpha = (1 - life) * 0.88;
        ring(ctx, radius * (0.62 + life * 0.38), palette.light, 2, [8, 3]);
        ctx.strokeStyle = palette.light;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.82, -sweep, sweep);
        ctx.stroke();
        paint(ctx, radius * 0.45, -2, 5, 4, '#ffffff');
        break;
      }
      case 'quickload': {
        const arc = Math.PI * 1.5 * life;
        ctx.globalAlpha = (1 - life) * 0.2;
        circle(ctx, 0, 0, radius * 0.74, color);
        ctx.globalAlpha = (1 - life) * 0.9;
        ring(ctx, radius * 0.7, palette.light, 2, [4, 3]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.84, -Math.PI / 2, -Math.PI / 2 + arc);
        ctx.stroke();
        paint(ctx, -2, -radius * 0.9, 4, 6, palette.light);
        break;
      }
      case 'phase': {
        ctx.globalAlpha = (1 - life) * 0.15;
        bevel(ctx, 0, 0, radius * 0.62, radius * 0.8, 7, color);
        ctx.globalAlpha = (1 - life) * 0.84;
        bevel(ctx, 0, 0, radius * 0.8, radius * 0.8, 7, palette.light);
        bevel(ctx, 0, 0, radius * 0.47, radius * 0.53, 6, color);
        paint(ctx, -radius * 0.5, -1, radius, 2, '#ffffff');
        break;
      }
      case 'emp': {
        const pulse = radius * (0.35 + life * 0.65);
        ctx.globalAlpha = (1 - life) * 0.14;
        circle(ctx, 0, 0, pulse, '#9e8cff');
        ctx.globalAlpha = (1 - life) * 0.85;
        ring(ctx, pulse, palette.light, 2, [2, 4, 8, 4]);
        ring(ctx, pulse * 0.64, '#aa96ff', 1.5, [7, 3]);
        if (!reducedMotion) {
          for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3 + life * 0.25;
            const r = pulse * 0.76;
            paint(ctx, Math.cos(a) * r - 2, Math.sin(a) * r - 2, 4, 4, palette.light);
          }
        }
        break;
      }
      case 'impact':
        ctx.globalAlpha = (1 - life) * 0.8;
        bevel(ctx, 0, 0, radius * 0.28 * (1 - life), radius * 0.28 * (1 - life), 2, palette.light);
        if (!reducedMotion) drawSparks(ctx, effect, 7, life, palette.light);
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
        const heat = '#ff8d38';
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
        const poison = '#b4ec50';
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
        ring(ctx, radius * (0.42 + life * 0.58), GOLD, 1.4);
        paint(ctx, -1, -1, 3, 2, '#fff2ca');
        if (!reducedMotion) drawSparks(ctx, effect, 5, life, GOLD);
        break;
      case 'explosion':
        drawFireball(ctx, radius, life, reducedMotion);
        ctx.globalAlpha = (1 - life) * 0.86;
        ring(ctx, radius * (0.22 + life * 0.62), GOLD, 3 - life);
        ctx.globalAlpha = (1 - life) * 0.51;
        ring(ctx, radius * (0.15 + life * 0.50), '#fff0b6', 1.5, [6, 2]);
        if (!reducedMotion) {
          const core = radius * 0.22 * Math.max(0, 1 - life * 3);
          if (core > 1) bevel(ctx, 0, 0, core, core, 3, '#fff4c9');
          drawSparks(ctx, effect, 16, life, '#ffe299');
        }
        break;
      case 'blast':
        ctx.globalAlpha = (1 - life) * 0.19;
        circle(ctx, 0, 0, radius * (0.48 + life * 0.52), color);
        ctx.globalAlpha = (1 - life) * 0.93;
        ring(ctx, radius * (0.33 + life * 0.67), palette.light, 2.5, [17, 3]);
        ring(ctx, radius * (0.26 + life * 0.56), color, 2);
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
    glow.addColorStop(0, '#ffd166');
    glow.addColorStop(.42, '#ff713999');
    glow.addColorStop(1, '#ff391400');
    ctx.globalAlpha = flash * .75;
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
      bevel(ctx, x, y, r, r, Math.floor(r / 2), '#f3532e');
      bevel(ctx, x, y - 1, r - 1, r - 1, Math.floor(r / 3), '#ffad32');
      if (r > 4) bevel(ctx, x, y - 2, r - 3, r - 3, 2, '#fff3a4');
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
