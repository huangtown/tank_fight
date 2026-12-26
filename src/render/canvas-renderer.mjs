import engine from '../core/game-engine.mjs';
import { drawArena, drawTerrainMotion } from './arena.mjs';
import { bevel, circle, drawCornerMarks, paint, polygon, ring, rgba, TAU } from './paint.mjs';
import { EFFECT_COLORS, drawEffect as drawCinematicEffect, drawDamage } from './effects.mjs';

const renderer = (() => {
  'use strict';

  const BLUE = { light: '#efffff', main: '#08efff', mid: '#097bff', dark: '#142f69', label: '#9df8ff' };
  const GREEN = { light: '#eefff6', main: '#30ffac', mid: '#00ae81', dark: '#0a4546', label: '#94ffce' };
  const ROLE_PALETTES = {
    warrior: BLUE,
    mage: GREEN,
    swift: { light: '#d4fffc', main: '#00ffdd', mid: '#00a2bd', dark: '#143a63', label: '#9dfff4' },
    fortress: { light: '#ffffff', main: '#b0cdff', mid: '#6079e3', dark: '#253566', label: '#dfedff' },
    arsenal: { light: '#fffbd5', main: '#ffe625', mid: '#e38612', dark: '#753810', label: '#ffed90' },
    rail: { light: '#fff0ff', main: '#e984ff', mid: '#962cff', dark: '#421869', label: '#f1bbff' },
    loader: { light: '#f7ffe1', main: '#c2ff17', mid: '#6aaf16', dark: '#2c4837', label: '#deff9c' },
    rapid: { light: '#fff2fb', main: '#ff50b6', mid: '#dd1773', dark: '#661653', label: '#ffb9dd' },
  };
  const ENEMY_PALETTES = {
    scout: { light: '#fff3bb', main: '#ffab21', mid: '#db5014', dark: '#68212a', label: '#ffce80' },
    guard: { light: '#ffe4d7', main: '#ff502a', mid: '#c02030', dark: '#691531', label: '#ffac98' },
    heavy: { light: '#ffe6d8', main: '#ff2449', mid: '#b50939', dark: '#551333', label: '#ff8b98' },
  };
  const GOLD = '#ffce70';
  const INK = '#0c0b12';
  const SPRITE_X = 36;
  const SPRITE_Y = 24;
  const BULLET_ITEMS = { gatling: 'gatling', missile: 'missile', frag: 'frag', shard: 'frag', reflected: 'reflect' };
  const ITEM_COLORS = {
    laser: '#ff38e8', gatling: '#ffd000', missile: '#ff492c', frag: '#b14cff',
    mine: '#18ff96', reflect: '#00efff', infinite: '#ff8212',
  };
  function itemSpec(kind) {
    return engine.ITEMS?.[kind];
  }

  function itemColor(kind) {
    return ITEM_COLORS[kind] || itemSpec(kind)?.color || GOLD;
  }

  function teamPalette(team, game) {
    const participant = game.players?.find(tank => tank.team === team);
    if (participant) return tankPalette(participant);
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
    itemAtlas.src = new URL('../../items.png', import.meta.url).href;
    let cachedWidth = 0;
    let cachedHeight = 0;
    let cachedObstacles;
    let cachedTerrain;
    let cachedPortals;
    let cachedMapId;
    let cachedScale;
    let canopies;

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

      const terrainScale = pixelWidth > width * 1.15 ? 2 : 1;
      if (width !== cachedWidth || height !== cachedHeight || terrainScale !== cachedScale || obstacles !== cachedObstacles ||
          game.terrain !== cachedTerrain || game.portals !== cachedPortals || game.mapId !== cachedMapId) {
        terrain.width = width * terrainScale;
        terrain.height = height * terrainScale;
        const surface = terrain.getContext('2d', { alpha: false });
        surface.scale(terrainScale, terrainScale);
        canopies = drawArena(surface, game, terrainScale);
        cachedScale = terrainScale;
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
      // Cover exposed edges during recoil so a previous frame never bleeds through.
      if (shake) paint(context, -10, -10, width + 20, height + 20, INK);
      context.imageSmoothingEnabled = true;
      context.drawImage(terrain, 0, 0, width, height);
      drawTerrainMotion(context, game, ui.reducedMotion);

      for (const effect of game.effects) {
        if (effect.type === 'frost' || effect.type === 'dash') {
          drawCinematicEffect(context, effect, teamPalette(effect.team, game), ui.reducedMotion, itemColor, drawLaser);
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

      for (const bullet of game.bullets) drawBullet(context, bullet, teamPalette(bullet.team, game), ui.reducedMotion, game.time);
      for (const effect of game.effects) {
        if (effect.type === 'damage') continue;
        if (effect.type === 'frost' || effect.type === 'dash') continue;
        drawCinematicEffect(context, effect, teamPalette(effect.team, game), ui.reducedMotion, itemColor, drawLaser);
      }

      for (const { tile, x, y, w, h } of canopies) context.drawImage(tile, x, y, w, h);

      const labelScale = Math.min(1.6, Math.max(1, 710 / clientWidth));
      for (const effect of game.effects) if (effect.type === 'damage') drawDamage(context, effect, ui.reducedMotion);
      for (const tank of tanks) drawTankStatus(context, tank, game, labelScale);
      if (game.status === 'running' && game.mode !== 'campaign') {
        for (const aim of ui.playerAims || []) {
          const tank = game.players.find(player => player.id === aim.playerId);
          if (!tank?.alive || !aim.active) continue;
          const targets = game.players.filter(player => player !== tank && player.alive);
          drawAim(context, aim.x, aim.y, targets, tankPalette(tank));
        }
      } else if (ui.hasAim && game.status === 'running' && game.player.alive) {
        drawAim(context, ui.aimX, ui.aimY, game.enemies.filter(enemy => enemy.visibleToPlayer !== false), tankPalette(game.player));
      }
    }

    return { render };
  }

  function createSprites(document) {
    const designs = {
      warrior: { palette: BLUE, length: 17, wide: 10, barrel: 'cannon', hull: 'lance' },
      mage: { palette: GREEN, length: 17, wide: 9, barrel: 'prong', hull: 'fins' },
      swift: { palette: ROLE_PALETTES.swift, length: 17, wide: 7, barrel: 'needle', hull: 'wedge' },
      fortress: { palette: ROLE_PALETTES.fortress, length: 18, wide: 12, barrel: 'siege', hull: 'plates' },
      arsenal: { palette: ROLE_PALETTES.arsenal, length: 17, wide: 11, barrel: 'cannon', hull: 'racks' },
      rail: { palette: ROLE_PALETTES.rail, length: 16, wide: 9, barrel: 'rail', hull: 'coil' },
      loader: { palette: ROLE_PALETTES.loader, length: 15, wide: 10, barrel: 'compact', hull: 'loader' },
      rapid: { palette: ROLE_PALETTES.rapid, length: 16, wide: 11, barrel: 'twin', hull: 'vents' },
      scout: { palette: ENEMY_PALETTES.scout, length: 16, wide: 8, barrel: 'needle', hull: 'scout' },
      guard: { palette: ENEMY_PALETTES.guard, length: 17, wide: 10, barrel: 'cannon', hull: 'guard' },
      heavy: { palette: ENEMY_PALETTES.heavy, length: 17, wide: 11, barrel: 'heavy', hull: 'heavy' },
    };
    // Bake the fine bevels and light spill once, independent of the two rotation axes.
    const sprite = (draw, design) => {
      const canvas = document.createElement('canvas');
      const detail = 3;
      canvas.width = SPRITE_X * 2 * detail;
      canvas.height = SPRITE_Y * 2 * detail;
      const ctx = canvas.getContext('2d');
      ctx.scale(detail, detail);
      ctx.translate(SPRITE_X, SPRITE_Y);
      draw(ctx, design);
      return canvas;
    };
    return Object.fromEntries(Object.entries(designs).map(([name, design]) => {
      const spec = { ...design, hostile: Object.hasOwn(ENEMY_PALETTES, name) };
      return [name, {
        body: sprite(drawBodySprite, spec), turret: sprite(drawTurretSprite, spec),
        length: spec.length, wide: spec.wide,
      }];
    }));
  }

  function drawBodySprite(ctx, { palette: p, length, wide, hull, hostile }) {
    const swept = hull === 'wedge' || hull === 'scout';
    const armored = hull === 'plates' || hull === 'heavy';
    const spill = ctx.createRadialGradient(0, 0, 11, 0, 0, SPRITE_Y);
    spill.addColorStop(0, rgba(p.main, hostile ? .36 : .6));
    spill.addColorStop(1, rgba(p.main, 0));
    circle(ctx, 0, 0, SPRITE_Y, spill);
    const deck = ctx.createLinearGradient(0, -wide, 0, wide);
    deck.addColorStop(0, p.mid);
    deck.addColorStop(.24, '#28334b');
    deck.addColorStop(.7, '#111422');
    deck.addColorStop(1, p.dark);
    bevel(ctx, 0, 0, length, wide, 6, '#050711');
    bevel(ctx, 0, 0, length - 1, wide - 1, 5, deck);
    bevel(ctx, length - 4, 0, 4, wide - 4, 2, p.dark);
    bevel(ctx, length - 3, 0, 2, wide - 5, 1, p.mid);
    for (let x = -length + 1; x < -8; x += 2) {
      paint(ctx, x, -4, 1, 8, '#5e6980');
      paint(ctx, x, -3, 1, 6, p.dark);
    }
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(1, side);
      ctx.translate(0, wide);
      const steel = side < 0 ? '#eaf5ff' : '#9aacc8';
      const edge = side < 0 ? p.light : p.main;
      const face = side < 0 ? p.main : p.mid;
      const nose = swept ? length - 4 : length;
      const tail = -length;
      // Track links show through the gap between the two independent armor pods.
      bevel(ctx, (tail + nose) / 2, 0, (nose - tail) / 2 + 1, 5, 3, '#050711');
      for (let x = tail + 2; x < nose - 1; x += 3) {
        paint(ctx, x, -4, 2, 8, '#344259');
        paint(ctx, x, 3, 2, 1, '#7c90a8');
      }
      bevel(ctx, 0, -2, length - 4, 2, 1, p.dark);
      paint(ctx, -10, -3, 19, 1, p.main);

      // Rear turbine housings and role-specific gear.
      const fin = swept ? 8 : hull === 'fins' ? 7 : 4;
      polygon(ctx, [[tail - 2, fin], [tail, -3], [-6, -5], [-2, 0], [-4, 4], [tail + 6, fin]], INK);
      polygon(ctx, [[tail, fin - 1], [tail + 1, -2], [-7, -4], [-3, 0], [-5, 3], [tail + 6, fin - 1]], p.dark);
      polygon(ctx, [[tail, fin - 1], [tail + 2, 0], [-7, -3], [-5, 0], [tail + 6, fin - 1]], face);
      polygon(ctx, [[tail, fin - 1], [tail + 2, 0], [-7, -3], [tail + 4, 1]], edge);
      if (hull === 'racks' || hull === 'loader') {
        bevel(ctx, -9, 0, 7, 5, 2, INK);
        bevel(ctx, -9, 0, 6, 4, 1, '#546176');
        for (const x of [-13, -9, -5]) {
          if (hull === 'racks') {
            for (const y of [-1.8, 1.8]) {
              circle(ctx, x, y, 1.8, INK);
              circle(ctx, x, y, 1.1, p.main);
              circle(ctx, x - .3, y - .3, .5, '#ffffff');
            }
          } else {
            bevel(ctx, x, 0, 1.5, 3.8, .8, p.mid);
            paint(ctx, x - 1.5, -2, 1, 5, p.light);
            paint(ctx, x - 1.5, 1, 3, 1, p.main);
          }
        }
      } else if (hull === 'fins' || swept) {
        polygon(ctx, [[tail - 1, fin], [tail + 4, 3], [-4, 0], [tail + 5, fin - 1]], edge);
        polygon(ctx, [[tail, fin], [tail + 6, fin - 1], [-4, 0], [-6, 4]], p.mid);
      } else {
        bevel(ctx, -10, .5, 5, 2.7, 1, INK);
        for (let x = -14; x < -6; x += 3) {
          polygon(ctx, [[x, 2.5], [x + 1, -1.5], [x + 3, -1.5], [x + 2, 2.5]],
            hull === 'coil' ? '#fffaff' : hull === 'vents' ? p.main : '#8698af');
        }
      }
      paint(ctx, tail - 1, -2, 3, 5, INK);
      paint(ctx, tail - 1, -1.5, 1.8, 4, p.main);
      paint(ctx, tail - 1, -.5, .9, 2, '#fff');

      // Interlocking front pauldrons. The heavy chassis has a second slab outside the tread.
      const tip = swept ? length + 2 : length + 1;
      const lift = swept ? -wide + 2 : armored ? 0 : -2;
      const shoulder = armored ? 6 : 4;
      polygon(ctx, [[-3, 1], [2, -5], [tip - 4, lift - 4], [tip + 1, lift], [tip - 3, shoulder], [1, shoulder + 1]], INK);
      polygon(ctx, [[-1, 1], [3, -4], [tip - 4, lift - 3], [tip, lift], [tip - 4, shoulder - 1], [2, shoulder]], p.dark);
      polygon(ctx, [[-1, 1], [3, -4], [tip - 4, lift - 3], [tip, lift], [6, 2]], face);
      polygon(ctx, [[1, 0], [3, -4], [tip - 4, lift - 3], [tip - 7, lift - 1]], edge);
      polygon(ctx, [[4, shoulder], [6, 2], [tip, lift], [tip - 4, shoulder - 1]], p.mid);
      polygon(ctx, [[tip - 8, lift], [tip - 4, lift - 3], [tip, lift], [tip - 4, lift + 2]], hostile ? p.main : steel);
      polygon(ctx, [[tip - 5, lift + 2], [tip, lift], [tip - 4, lift + 3]], '#ffffff');
      if (armored) {
        bevel(ctx, 6, 3, 7, 3, 2, INK);
        bevel(ctx, 6, 3, 6, 2, 1, hostile ? p.mid : steel);
        for (const x of [3, 6, 9]) polygon(ctx, [[x, 5], [x + 1, 2], [x + 3, 2], [x + 2, 5]], p.dark);
      }
      ctx.restore();
    }
  }

  function drawTurretSprite(ctx, { palette: p, barrel, hostile }) {
    const twin = barrel === 'siege' || barrel === 'twin';
    const rail = barrel === 'rail';
    const heavy = barrel === 'heavy' || barrel === 'siege';
    const slim = barrel === 'needle';
    const reach = rail ? 33 : barrel === 'compact' ? 19 : heavy ? 25 : slim ? 24 : 23;
    const tube = twin ? (heavy ? 3 : 2) : slim ? 2 : heavy || rail ? 4 : 3;
    for (const y of twin ? [-5, 5] : [0]) {
      ctx.save();
      ctx.translate(0, y);
      const steel = ctx.createLinearGradient(0, -tube, 0, tube);
      steel.addColorStop(0, '#f2fbff');
      steel.addColorStop(.24, '#7b90ad');
      steel.addColorStop(.46, '#354258');
      steel.addColorStop(1, '#141827');
      paint(ctx, 4, -tube - 1, reach - 3, tube * 2 + 2, '#050713');
      paint(ctx, 5, -tube, reach - 5, tube * 2, steel);
      paint(ctx, 8, -.8, reach - 9, 1.6, p.main);
      if (rail || barrel === 'prong') {
        paint(ctx, 12, -2, reach - 10, 4, INK);
        paint(ctx, 12, -.75, reach - 12, 1.5, p.main);
        for (const side of [-1, 1]) {
          const y = side * 4;
          bevel(ctx, (reach + 11) / 2, y, (reach - 9) / 2, 1.6, 1.2, p.mid);
          paint(ctx, 13, y - 1, reach - 13, 1, p.light);
          if (rail) for (const x of [13, 18, 23]) paint(ctx, x, y - 2, 2, 4, p.main);
          paint(ctx, reach - 3, y - 1.5, 3, 3, p.light);
        }
      } else {
        paint(ctx, 11, -tube - 1, 2, tube * 2 + 2, p.dark);
        paint(ctx, 11, -tube, 1, tube * 2, p.main);
        const block = heavy ? 8 : slim ? 4 : 6;
        bevel(ctx, reach - block / 2, 0, block / 2 + 1, tube + 1.5, 1.5, INK);
        paint(ctx, reach - block, -tube - .5, block - 1, tube * 2 + 1, p.mid);
        paint(ctx, reach - block, -tube - .5, block - 1, 1.5, p.light);
        paint(ctx, reach - 3, -tube, 1.5, tube * 2, p.main);
        paint(ctx, reach, 1 - tube, 1, tube * 2 - 2, p.light);
      }
      ctx.restore();
    }

    // A ceramic shell wraps the exposed reactor. Enemy optics use a narrow slit.
    const w = heavy ? 11 : slim ? 8 : 10;
    const h = heavy ? 10 : slim ? 6 : 8;
    bevel(ctx, -.5, 1, w + 1, h + 1, 4, '#030611');
    bevel(ctx, -.5, 0, w, h, 4, p.dark);
    bevel(ctx, -.5, -1, w - .5, h - 1, 4, p.mid);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(1, side);
      polygon(ctx, [[-w, 0], [-w + 4, h - 1], [w - 4, h - 1], [w, 3], [w - 3, 1], [0, 4]], side < 0 ? p.main : p.dark);
      polygon(ctx, [[-w + 4, h - 1], [w - 4, h - 1], [w, 3], [w - 3, 3], [3, h - 3]], side < 0 ? p.light : p.main);
      polygon(ctx, [[-w, 0], [-w + 4, h - 1], [-w + 5, 3], [-w + 3, 0]], hostile ? p.main : '#d6e4f3');
      ctx.restore();
    }
    if (hostile) {
      bevel(ctx, 1, 0, w - 3, h - 3, 2, INK);
      bevel(ctx, 2, 0, w - 5, h - 4, 1, p.dark);
      paint(ctx, 2, 2 - h, 2.8, h * 2 - 4, p.main);
      paint(ctx, 2.5, 4 - h, 1.4, h * 2 - 8, '#fffadc');
      paint(ctx, -4, -1, 4, 2, p.main);
    } else {
      circle(ctx, -1, 0, h * .75, INK);
      circle(ctx, -1, 0, h * .58, p.dark);
      const light = ctx.createRadialGradient(-1, 0, 1, -1, 0, h * .68);
      light.addColorStop(0, '#ffffff');
      light.addColorStop(.38, p.main);
      light.addColorStop(1, p.mid);
      circle(ctx, -1, 0, h * .44, light);
      ctx.translate(-1, 0);
      ring(ctx, h * .61, p.light, 1.1, [5, 2]);
      paint(ctx, 6, -1.8, 1.5, 3.6, '#ffffff');
    }
  }

  function drawTank(ctx, tank, sprites, time) {
    const { x, y, role, kind, team, radius, angle } = tank;
    const palette = tankPalette(tank);
    const sprite = sprites[kind || role] || sprites.warrior;
    const scale = radius / 16;
    ctx.save();
    const recoil = time ? tank.recoil || 0 : 0;
    ctx.translate(Math.round(x - Math.cos(angle) * recoil * 2), Math.round(y - Math.sin(angle) * recoil * 2));

    ctx.globalAlpha = team === 'enemy' ? .43 : .56;
    ctx.save();
    ctx.translate(2, 5);
    ctx.rotate(tank.bodyAngle ?? angle);
    bevel(ctx, 0, 0, radius + 4, radius * .73 + 4, 6, '#02040b');
    ctx.restore();
    ctx.globalAlpha = 1;

    if (team === 'player') {
      drawCornerMarks(ctx, 0, 0, radius + 6, radius + 6, 8, INK, 3);
      drawCornerMarks(ctx, 0, 0, radius + 6, radius + 6, 8, GOLD, 1.6);
      ctx.save();
      ctx.rotate(angle);
      const tip = radius + 20;
      polygon(ctx, [[tip - 4, -5], [tip + 4, 0], [tip - 4, 5], [tip - 2, 0]], INK);
      polygon(ctx, [[tip - 3, -4], [tip + 3, 0], [tip - 3, 4], [tip, 0]], palette.light);
      paint(ctx, tip + 6, -1, 3, 2, GOLD);
      ctx.restore();
    } else if (tank.participantIndex !== undefined && tank.participantIndex > 0) {
      ctx.globalAlpha = .9;
      ring(ctx, radius + 7, palette.light, 1.7, tank.participantIndex === 1 ? [8, 3] : tank.participantIndex === 2 ? [3, 3] : [1, 3]);
      ctx.globalAlpha = 1;
    }
    if (tank.shield > 0 || tank.slow > 0) {
      const shielding = tank.shield > 0;
      const auraColor = shielding ? '#41cfff' : tank.stun > 0 ? '#c28aff' : '#8ceaff';
      const auraRadius = radius + 8;
      ctx.globalAlpha = shielding ? 0.12 : 0.20;
      bevel(ctx, 0, 0, auraRadius, auraRadius, 7, auraColor);
      ctx.globalAlpha = 0.74 + Math.sin(time * 10) * 0.14;
      ring(ctx, auraRadius, auraColor, shielding ? 2 : 1, shielding ? [8, 4] : [2, 4]);
      if (shielding) {
        ctx.save();
        ctx.rotate(time * .65);
        for (let side = 0; side < 6; side++) {
          ctx.rotate(TAU / 6);
          const r = auraRadius;
          polygon(ctx, [[r - 3, -7], [r + 3, -4], [r + 3, 4], [r - 3, 7]], '#1373f3');
          polygon(ctx, [[r + 1, -5], [r + 3, -4], [r + 3, 4], [r + 1, 5]], '#eeffff');
        }
        ctx.restore();
      }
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
    if (time && tank.movedThisFrame && !tank.stun) {
      const boost = tank.dash > 0 || tank.overdrive > 0;
      const thrust = boost ? 24 : team === 'enemy' ? 8 : 13;
      const fuel = tank.overdrive > 0 ? EFFECT_COLORS.overdrive : palette.main;
      const nozzle = -sprite.length;
      for (const y of [-sprite.wide, sprite.wide]) {
        const jet = nozzle - thrust * (.88 + .12 * Math.sin(time * 28 + y));
        ctx.globalAlpha = .36;
        polygon(ctx, [[nozzle, y - 4], [jet - 4, y], [nozzle, y + 4]], fuel);
        ctx.globalAlpha = .94;
        polygon(ctx, [[nozzle, y - 2], [jet, y], [nozzle, y + 2]], fuel);
        polygon(ctx, [[nozzle, y - 1], [(nozzle + jet) / 2, y], [nozzle, y + 1]], '#ffffff');
      }
    }
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sprite.body, -SPRITE_X, -SPRITE_Y, SPRITE_X * 2, SPRITE_Y * 2);
    ctx.restore();

    ctx.save();
    ctx.rotate(angle);
    ring(ctx, 9, INK, 3);
    ring(ctx, 9, palette.main, 1.2, [6, 4]);
    ctx.imageSmoothingEnabled = true;
    ctx.translate(-recoil * 2, 0);
    ctx.drawImage(sprite.turret, -SPRITE_X, -SPRITE_Y, SPRITE_X * 2, SPRITE_Y * 2);
    ctx.restore();
    if (tank.stun > 0) {
      ctx.globalAlpha = .85 + .15 * Math.cos(time * 19);
      for (const sign of [-1, 1]) {
        const x = sign * 18;
        polygon(ctx, [[x, -8], [x + 5, -8], [x + 1, -1], [x + 5, -1], [x - 3, 8], [x, 1], [x - 4, 1]], '#ebceff');
      }
    }
    if (tank.flash > 0) {
      ctx.globalAlpha = Math.min(time ? .72 : .34, tank.flash * 5);
      ctx.rotate(tank.bodyAngle ?? angle);
      bevel(ctx, 0, 0, sprite.length - 1, sprite.wide + 2, 6, '#fff6db');
      drawCornerMarks(ctx, 0, 0, sprite.length + 2, sprite.wide + 5, 7, '#ffffff', 2);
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
    const aboveTank = tank.y - tank.radius - halfHeight - 6;
    const belowTank = tank.y + tank.radius + halfHeight + 6;
    const labelBelow = aboveTank < halfHeight + 5 || (belowTank < game.height - halfHeight - 5 && game.obstacles.some(wall =>
      labelX + halfWidth > wall.x && labelX - halfWidth < wall.x + wall.w && aboveTank + halfHeight > wall.y && aboveTank - halfHeight < wall.y + wall.h));
    const labelY = Math.round(labelBelow ? belowTank : aboveTank);
    const player = tank.team === 'player';
    const accent = player ? GOLD : palette.main;
    bevel(ctx, labelX, labelY, halfWidth + 2, halfHeight + 1, 4, '#070b15ec');
    paint(ctx, labelX - halfWidth + 2, labelY + halfHeight, halfWidth * 2 - 4, 1, player ? GOLD : palette.dark);
    paint(ctx, labelX - halfWidth - 2, labelY - 3, 2, 6, accent);
    if (player) {
      paint(ctx, labelX + halfWidth, labelY - 3, 2, 6, accent);
      polygon(ctx, [[labelX - halfWidth - 9, labelY - 5], [labelX - halfWidth - 4, labelY], [labelX - halfWidth - 9, labelY + 5]], GOLD);
    }
    ctx.font = `700 ${Math.round((enemy ? 12 : 13) * scale)}px "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.label;
    ctx.fillText(tank.label, labelX, labelY + 0.5);

    if (game.status === 'running' && (!enemy || tank.hp < tank.maxHp)) {
      const width = enemy ? 20 : 30;
      const x = Math.round(tank.x - width / 2);
      const y = Math.round(tank.y + (labelBelow ? -1 : 1) * (tank.radius + 6));
      const filled = Math.round(width * Math.max(0, tank.hp / tank.maxHp));
      paint(ctx, x - 1, y - 1, width + 2, 4, INK);
      paint(ctx, x, y, width, 2, '#383e58');
      paint(ctx, x, y, filled, 2, !enemy && tank.hp < tank.maxHp * .25 ? '#ff4747' : palette.main);
      if (filled) paint(ctx, x + filled - 1, y, 1, 2, '#fff');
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

    if (game.winnerIds?.includes(tank.id) || (!enemy && game.status === 'won' && game.mode === 'campaign')) {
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

    const phase = reducedMotion ? 0 : game.time + x * .017;
    const bob = Math.sin(phase * 3) * 2;
    const flicker = !reducedMotion && ttl < 2 ? 0.83 + Math.sin(phase * TAU * 2) * 0.17 : 1;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(scale, scale);
    const aura = ctx.createRadialGradient(0, bob, 6, 0, bob, 41);
    aura.addColorStop(0, rgba(pickupColor, .78));
    aura.addColorStop(.4, rgba(pickupColor, .38));
    aura.addColorStop(1, rgba(pickupColor, 0));
    ctx.globalAlpha = flicker;
    circle(ctx, 0, bob, 41, aura);
    // A projector foot stays on the floor while the cartridge rises above it.
    bevel(ctx, 0, 14, 18, 5, 5, INK);
    bevel(ctx, 0, 13, 16, 4, 4, pickupColor);
    bevel(ctx, 0, 13, 13, 3, 3, '#132037');
    paint(ctx, -8, 15, 16, 1, '#ffffff');
    const beam = ctx.createLinearGradient(0, 14, 0, -32);
    beam.addColorStop(0, rgba(pickupColor, .6));
    beam.addColorStop(1, rgba(pickupColor, 0));
    polygon(ctx, [[-14, 14], [-19, -32], [19, -32], [14, 14]], beam);
    for (let i = 0; i < 6; i++) {
      const progress = (phase * .76 + i * .38) % 1;
      ctx.globalAlpha = Math.sin(progress * Math.PI) * flicker;
      paint(ctx, (i % 2 ? 1 : -1) * (16 + i % 3 * 3), 14 - progress * 43, 1.3, 3 + i % 3, pickupColor);
    }
    ctx.globalAlpha = flicker;
    ctx.translate(0, Math.round(bob) - 2);
    const cut = item.ammo ? 4 : 9;
    bevel(ctx, 0, 1, 16, 14, cut, INK);
    bevel(ctx, 0, 0, 15, 13, cut, pickupColor);
    bevel(ctx, 0, 0, 13, 11, cut - 2, '#0b1020');
    paint(ctx, -6, -13, 12, 1, '#f3ffff');
    for (const side of [-1, 1]) {
      bevel(ctx, side * 14, 0, 3, 6, 2, '#27354a');
      paint(ctx, side * 14 - 1, -4, 2, 8, pickupColor);
      paint(ctx, side * 14 - 1, -4, 2, 2, '#fff');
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

    const offset = Math.round(24 * scale);
    const candidates = [[x, y - offset], [x, y + offset], [x - offset, y], [x + offset, y]];
    const marker = candidates.find(([markerX, markerY]) => markerX > 8 && markerX < game.width - 8 &&
      markerY > 8 && markerY < game.height - 8 && !game.obstacles.some(wall => markerX + 4 > wall.x &&
        markerX - 4 < wall.x + wall.w && markerY + 4 > wall.y && markerY - 4 < wall.y + wall.h));
    if (marker) {
      const [markerX, markerY] = marker.map(Math.round);
      ctx.globalAlpha = flicker;
      if (item.ammo) {
        ctx.save();
        ctx.translate(markerX, markerY);
        ctx.rotate(Math.atan2(y - markerY, x - markerX));
        polygon(ctx, [[-3, -6], [3, 0], [-3, 6], [-1, 0]], pickupColor);
        paint(ctx, 0, -1, 2, 2, '#fff');
        ctx.restore();
      } else {
        bevel(ctx, markerX, markerY, 5, 5, 5, pickupColor);
        bevel(ctx, markerX, markerY, 2, 2, 2, '#fff');
      }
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
    const radius = 22; // Trigger distance from the edge of an enemy hull.
    const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, radius * 1.55);
    glow.addColorStop(0, rgba(signal, armed ? .62 : .26));
    glow.addColorStop(.36, rgba(signal, armed ? .31 : .12));
    glow.addColorStop(1, rgba(signal, 0));
    ctx.globalAlpha = pulse;
    circle(ctx, 0, 0, radius * 1.55, glow);
    ring(ctx, radius, signal, armed ? 1.7 : 1, armed ? [8, 3, 1, 3] : [3, 5]);
    if (armed) {
      ctx.save();
      ctx.rotate(reducedMotion ? 0 : time * 3);
      ctx.globalAlpha = .38;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, -.86, 0);
      ctx.fillStyle = signal;
      ctx.fill();
      ctx.globalAlpha = .9;
      paint(ctx, 0, -1, radius, 1.5, '#d7fff1');
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (let arm = 0; arm < 3; arm++) {
      ctx.rotate(TAU / 3);
      polygon(ctx, [[-7, 0], [-4, -14], [0, -17], [4, -14], [7, 0]], INK);
      polygon(ctx, [[-4, -5], [-2, -13], [2, -13], [4, -5]], '#7c93ad');
      paint(ctx, -2, -13, 4, 3, signal);
      polygon(ctx, [[-5, -24], [0, -20], [5, -24], [0, -23]], signal);
    }
    bevel(ctx, 0, 0, 9, 9, 5, INK);
    bevel(ctx, 0, 0, 8, 8, 5, '#506179');
    bevel(ctx, 0, 0, 7, 7, 4, '#09111a');
    ctx.globalAlpha = pulse;
    polygon(ctx, [[0, -6], [6, 4], [-6, 4]], signal);
    paint(ctx, -1, -2, 2, 3, INK);
    paint(ctx, -1, 2, 2, 1, INK);
    ctx.restore();
  }

  function drawInfiniteMark(ctx, x, y, time) {
    const color = itemColor('infinite');
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = .36 + Math.sin(time * 8) * .1;
    bevel(ctx, 0, 0, 15, 9, 6, color);
    ctx.globalAlpha = 1;
    bevel(ctx, 0, 0, 11, 6, 3, INK);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(10, -12, 10, 12, 0, 0);
    ctx.bezierCurveTo(-10, -12, -10, 12, 0, 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.7;
    ctx.stroke();
    ctx.strokeStyle = '#fff6db';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([6, 13]);
    ctx.lineDashOffset = -time * 18;
    ctx.stroke();
    ctx.restore();
  }

  function drawLaser(ctx, segments, life, reducedMotion, preview) {
    if (!segments?.length) return;
    const color = itemColor('laser');
    const fade = 1 - life;
    ctx.save();
    ctx.beginPath();
    for (const { from, to } of segments) {
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
    }
    if (preview) {
      ctx.setLineDash([6, 6]);
      ctx.globalAlpha = .68;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.65;
      ctx.stroke();
      for (const { to } of segments) bevel(ctx, to.x, to.y, 3, 3, 3, '#ffd4fc');
      ctx.restore();
      return;
    }

    // Keep the damaging path white-hot. The prismatic rails split off as it cools.
    for (const [width, tint, opacity] of [
      [reducedMotion ? 14 : 38, '#b014ff', .15],
      [10 + 12 * fade, color, .3],
      [4 + 8 * fade, color, .96],
      [2 + 3.5 * fade, '#fffaff', 1],
    ]) {
      ctx.globalAlpha = opacity * fade;
      ctx.strokeStyle = tint;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    for (const { from, to } of segments) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy);
      ctx.save();
      ctx.translate(to.x, to.y);
      ctx.rotate(Math.atan2(dy, dx));
      if (!reducedMotion) {
        ctx.globalAlpha = .84 * fade;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([22, 5, 6, 15]);
        ctx.lineDashOffset = -life * 92;
        for (const side of [-1, 1]) {
          const offset = side * (8 + life * 10);
          ctx.beginPath();
          ctx.moveTo(-length, 0);
          ctx.lineTo(-length * .85, offset);
          ctx.lineTo(-length * .12, offset);
          ctx.lineTo(0, 0);
          ctx.strokeStyle = side < 0 ? '#6dffff' : '#ff95fa';
          ctx.stroke();
        }
      }
      const reach = reducedMotion ? 8 : 13 + 19 * fade;
      ctx.globalAlpha = fade;
      bevel(ctx, 0, 0, reach * .48, reach * .48, reach * .48, color);
      polygon(ctx, [[0, -reach], [5, 0], [0, reach], [-5, 0]], '#ffe8ff');
      polygon(ctx, [[-reach, 0], [0, 4], [reach * .6, 0], [0, -4]], '#fff');
      ctx.restore();
    }
    ctx.restore();
  }

  // Reuse two-times-resolution emission strips. A burst of fragments only builds one.
  const tracerSheets = new WeakMap();

  function getTracer(ctx, tint, length, size) {
    let cache = tracerSheets.get(ctx);
    if (!cache) {
      cache = new Map();
      tracerSheets.set(ctx, cache);
    }
    const key = `${tint}/${length}/${size}`;
    if (cache.has(key)) return cache.get(key);
    const sprite = ctx.canvas.ownerDocument.createElement('canvas');
    const radius = size * 3;
    const origin = Math.max(radius, length);
    sprite.width = (origin + radius) * 2;
    sprite.height = radius * 4;
    const ink = sprite.getContext('2d');
    ink.setTransform(2, 0, 0, 2, origin * 2, radius * 2);

    const falloff = ink.createRadialGradient(0, 0, 1, 0, 0, radius);
    falloff.addColorStop(0, tint);
    falloff.addColorStop(.38, rgba(tint, .58));
    falloff.addColorStop(1, rgba(tint, 0));
    circle(ink, 0, 0, radius, falloff);
    const plasma = ink.createLinearGradient(-length, 0, 0, 0);
    plasma.addColorStop(0, rgba(tint, 0));
    plasma.addColorStop(.58, tint);
    plasma.addColorStop(1, '#fff');
    ink.globalAlpha = .32;
    polygon(ink, [[-length, 0], [-4, -size * 1.65], [2, 0], [-4, size * 1.65]], plasma);
    ink.globalAlpha = 1;
    polygon(ink, [[-length, 0], [0, -size * .72], [0, size * .72]], plasma);
    polygon(ink, [[-length * .7, 0], [0, -1.6], [0, 1.6]], '#fffbe7');
    if (length > 24) {
      for (const side of [-1, 1]) {
        const offset = side * size;
        polygon(ink, [[-length * (side < 0 ? .93 : .66), offset * 1.3],
          [-6, offset * .74], [-15, offset * 1.2]], plasma);
      }
    }
    const tracer = { sprite, origin, radius };
    cache.set(key, tracer);
    return tracer;
  }

  function drawBullet(ctx, bullet, palette, reducedMotion, time) {
    const { x, y, vx, vy, type } = bullet;
    const enemy = bullet.team === 'enemy';
    const heavy = type === 'orb' || type === 'frag' || type === 'missile';
    const small = type === 'gatling' || type === 'shard' || type === 'volley';
    const tint = ITEM_COLORS[BULLET_ITEMS[type]] || EFFECT_COLORS[type] || palette.main;
    const length = reducedMotion ? 13 : heavy ? 67 : small ? 36 : enemy ? 32 : 52;
    const size = heavy ? 8 : small ? 4 : enemy ? 5 : 6;
    const { sprite, origin, radius } = getTracer(ctx, tint, length, size);
    const phase = reducedMotion ? 0 : time;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(vy, vx));
    ctx.drawImage(sprite, -origin, -radius, sprite.width / 2, sprite.height / 2);

    if (type === 'missile') {
      const plume = reducedMotion ? 16 : 30 + 7 * Math.sin(phase * 41);
      polygon(ctx, [[-plume * 1.4, 0], [-8, -5], [-8, 5]], '#ff8b19');
      polygon(ctx, [[-plume, 0], [-7, -3], [-7, 3]], '#fff8ae');
      for (const side of [-1, 1]) {
        polygon(ctx, [[-11, 0], [-13, side * 8], [-8, side * 8], [0, 0]], INK);
        polygon(ctx, [[-10, 0], [-11, side * 7], [-8, side * 7], [-2, 0]], tint);
      }
      polygon(ctx, [[-10, -5], [5, -5], [13, 0], [5, 5], [-10, 5]], INK);
      polygon(ctx, [[-7, -4], [4, -4], [11, 0], [4, 4], [-7, 4]], '#91abc9');
      paint(ctx, -7, -3, 10, 3, '#fff');
      paint(ctx, -4, -4, 3, 8, tint);
      polygon(ctx, [[4, -4], [12, 0], [4, 4]], tint);
      paint(ctx, 4, -2, 3, 2, '#fff');
    } else if (type === 'frag') {
      ctx.rotate(phase * 4);
      bevel(ctx, 0, 0, 9, 9, 5, INK);
      bevel(ctx, 0, 0, 7, 7, 4, tint);
      bevel(ctx, 0, 0, 5, 5, 5, '#fff6ff');
      for (let i = 0; i < 4; i++) {
        ctx.rotate(TAU / 4);
        polygon(ctx, [[-5, -9], [0, -14], [5, -9], [0, -11]], '#ffcaff');
      }
    } else if (type === 'orb' || type === 'arcane') {
      ctx.rotate(phase * 3);
      circle(ctx, 0, 0, size * 1.3, palette.dark);
      ring(ctx, size * 1.55, tint, 2, [size, 3]);
      bevel(ctx, 0, 0, size, size, size, tint);
      polygon(ctx, [[-2, -2], [0, -size], [2, -2], [size, 0], [2, 2],
        [0, size], [-2, 2], [-size, 0]], '#fff');
    } else if (enemy) {
      // The short red barb stays distinct from a friendly round at any heading.
      polygon(ctx, [[-8, -6], [3, -5], [8, 0], [3, 5], [-8, 6], [-4, 0]], '#70102b');
      polygon(ctx, [[-7, -5], [2, -4], [7, 0], [2, 4], [-7, 5], [-3, 0]], tint);
      polygon(ctx, [[-3, -3], [5, 0], [-3, 3], [-1, 0]], '#fffac1');
    } else {
      const tip = type === 'gatling' ? 8 : size + 2;
      polygon(ctx, [[-size, -size], [tip, 0], [-size, size], [-size * .5, 0]], tint);
      polygon(ctx, [[-tip, 0], [-2, -size * .55], [tip, 0], [-2, size * .55]], '#fff');
      if (type === 'reflected' || type === 'volley') {
        for (const side of [-1, 1]) {
          polygon(ctx, [[-13, side * size * 1.6], [-7, side * size * .5], [4, 0]], '#fff');
        }
      }
    }
    ctx.restore();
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

  return { create, roleColor: role => ROLE_PALETTES[role].main };
})();

export const { create, roleColor } = renderer;
if (typeof window === 'object') window.TankRenderer = renderer;
export default renderer;
