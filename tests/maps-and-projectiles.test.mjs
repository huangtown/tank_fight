import test from 'node:test';
import assert from 'node:assert/strict';
import { maps } from '../src/content/catalog.mjs';
import { createMatch, stepMatch } from '../src/core/simulation.mjs';

function distanceToRect(point, rect) {
  const x = Math.max(rect.x, Math.min(point.x, rect.x + rect.w));
  const y = Math.max(rect.y, Math.min(point.y, rect.y + rect.h));
  return Math.hypot(point.x - x, point.y - y);
}

function disableCombatants(game, keepEnemy) {
  game.ally.alive = false;
  for (const enemy of game.enemies) {
    if (enemy === keepEnemy) continue;
    enemy.alive = false;
    enemy.active = false;
  }
}

test('small, medium, and large maps create safe reachable battlefields', () => {
  assert.deepEqual(Object.keys(maps), ['small', 'medium', 'large']);

  for (const [mapId, expected] of Object.entries(maps)) {
    const game = createMatch({ mapId, seed: 1234 });
    const repeat = createMatch({ mapId, seed: 1234 });
    assert.equal(game.width, expected.width);
    assert.equal(game.height, expected.height);
    assert.equal(game.mapName, expected.name);
    assert.equal(game.enemies.length, 15);
    assert.equal(game.pickups.length, 5);
    assert.equal(game.portals.length, 1);
    assert.ok(game.terrain.water.length > 0);
    assert.ok(game.terrain.bushes.length > 0);
    assert.ok(game.terrain.speedBumps.length > 0);
    assert.ok(game.terrain.firePits.length > 0);
    assert.ok(game.terrain.mud.length > 0);
    assert.ok(game.terrain.ice.length > 0);
    assert.ok(game.terrain.acidPools.length > 0);
    assert.ok(game.terrain.wind.length > 0);
    assert.deepEqual(game.tanks.map(({ x, y }) => [x, y]), repeat.tanks.map(({ x, y }) => [x, y]));

    for (const kind of ['mud', 'ice', 'acidPools', 'wind']) {
      for (const [index, zone] of game.terrain[kind].entries()) {
        assert.ok(zone.x >= 0 && zone.y >= 0, `${mapId} ${kind}[${index}] starts inside map bounds`);
        assert.ok(zone.x + zone.w <= game.width && zone.y + zone.h <= game.height,
          `${mapId} ${kind}[${index}] ends inside map bounds`);
        assert.ok(!game.obstacles.some(obstacle =>
          zone.x < obstacle.x + obstacle.w && zone.x + zone.w > obstacle.x &&
          zone.y < obstacle.y + obstacle.h && zone.y + zone.h > obstacle.y),
        `${mapId} ${kind}[${index}] does not cover a wall`);
        assert.ok(!game.tanks.some(tank => {
          const nearestX = Math.max(zone.x, Math.min(tank.x, zone.x + zone.w));
          const nearestY = Math.max(zone.y, Math.min(tank.y, zone.y + zone.h));
          return Math.hypot(tank.x - nearestX, tank.y - nearestY) < tank.radius;
        }), `${mapId} ${kind}[${index}] does not cover a spawn`);
      }
    }

    for (const tank of game.tanks) {
      assert.ok(tank.x >= tank.radius && tank.x <= game.width - tank.radius);
      assert.ok(tank.y >= tank.radius && tank.y <= game.height - tank.radius);
      assert.ok(game.obstacles.every(wall => distanceToRect(tank, wall) >= tank.radius));
    }
    for (let first = 0; first < game.tanks.length; first += 1) {
      for (let second = first + 1; second < game.tanks.length; second += 1) {
        const a = game.tanks[first];
        const b = game.tanks[second];
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius);
      }
    }

    const target = Math.floor(game.player.y / game.tileSize) * game.columns + Math.floor(game.player.x / game.tileSize);
    for (const enemy of game.enemies) {
      const origin = Math.floor(enemy.y / game.tileSize) * game.columns + Math.floor(enemy.x / game.tileSize);
      assert.notEqual(game.routes[target][origin], -1, `${mapId} enemy ${enemy.id} needs a route to the player`);
    }

    for (let frame = 0; frame < 60; frame += 1) stepMatch(game, {}, 1 / 60);
    assert.ok(game.tanks.every(tank => Number.isFinite(tank.x) && Number.isFinite(tank.y)));
  }
});

test('tanks and swept projectiles pass through paired portals without looping', () => {
  const game = createMatch({ mapId: 'small', seed: 9 });
  disableCombatants(game);
  const [pair] = game.portals;
  game.player.x = pair.a.x - 52;
  game.player.y = pair.a.y;

  stepMatch(game, { x: 1, y: 0 }, 0.12);

  assert.ok(Math.hypot(game.player.x - pair.b.x, game.player.y - pair.b.y) < 60);
  assert.ok(Math.hypot(game.player.x - pair.b.x, game.player.y - pair.b.y) > pair.b.radius + game.player.radius);
  assert.ok(game.player.portalCooldown > 0);

  const shot = createMatch({ mapId: 'small', seed: 10 });
  disableCombatants(shot);
  const [shotPair] = shot.portals;
  shot.bullets.push({
    x: shotPair.a.x - 60, y: shotPair.a.y, vx: 600, vy: 0,
    team: 'player', type: 'shell', radius: 5, damage: 15, ttl: 1, bounces: 1,
  });
  stepMatch(shot, {}, 0.12);
  assert.equal(shot.bullets.length, 1);
  assert.ok(shot.bullets[0].x > shotPair.b.x + 50);
  assert.equal(shot.bullets[0].vy, 0);
  assert.ok(shot.bullets[0].portalLock > 0);
});

test('water and speed bumps reduce tank movement by their terrain factors', () => {
  const game = createMatch({ mapId: 'small', seed: 12 });
  disableCombatants(game);
  const water = game.terrain.water[0];
  game.player.x = water.x + water.w / 2;
  game.player.y = water.y + water.h / 2;
  const waterStart = game.player.x;
  stepMatch(game, { x: 1, y: 0 }, 0.1);
  const waterDistance = game.player.x - waterStart;

  const bumpGame = createMatch({ mapId: 'small', seed: 13 });
  disableCombatants(bumpGame);
  const bump = bumpGame.terrain.speedBumps[0];
  bumpGame.player.x = bump.x + bump.w / 2;
  bumpGame.player.y = bump.y + bump.h / 2;
  const bumpStart = bumpGame.player.x;
  stepMatch(bumpGame, { x: 1, y: 0 }, 0.1);
  const bumpDistance = bumpGame.player.x - bumpStart;

  assert.ok(Math.abs(waterDistance - 204 * 0.72 * 0.1) < 0.5);
  assert.ok(Math.abs(bumpDistance - 204 * 0.54 * 0.1) < 0.5);
  assert.ok(bumpDistance < waterDistance);
});

test('fire pits continuously damage tanks and create heat feedback', () => {
  const game = createMatch({ mapId: 'small', seed: 14 });
  disableCombatants(game);
  const pit = game.terrain.firePits[0];
  game.player.x = pit.x + pit.w / 2;
  game.player.y = pit.y + pit.h / 2;
  const startHp = game.player.hp;
  for (let frame = 0; frame < 40; frame += 1) stepMatch(game, {}, 1 / 60);
  assert.ok(game.player.hp < startHp);
  assert.ok(game.effects.some(effect => effect.type === 'fireHit'));
});

test('mud slows movement while ice preserves sliding momentum', () => {
  const mudGame = createMatch({ mapId: 'small', seed: 15 });
  disableCombatants(mudGame);
  const mud = mudGame.terrain.mud[0];
  mudGame.player.x = mud.x + mud.w / 2;
  mudGame.player.y = mud.y + mud.h / 2;
  const mudStart = mudGame.player.x;
  stepMatch(mudGame, { x: 1, y: 0 }, 0.1);
  const mudDistance = mudGame.player.x - mudStart;
  assert.ok(Math.abs(mudDistance - 204 * 0.46 * 0.1) < 0.5);

  const iceGame = createMatch({ mapId: 'small', seed: 16 });
  disableCombatants(iceGame);
  const ice = iceGame.terrain.ice[0];
  iceGame.player.x = ice.x + ice.w / 2;
  iceGame.player.y = ice.y + ice.h / 2;
  for (let frame = 0; frame < 15; frame += 1) stepMatch(iceGame, { x: 1, y: 0 }, 1 / 60);
  const beforeRelease = iceGame.player.x;
  for (let frame = 0; frame < 6; frame += 1) stepMatch(iceGame, {}, 1 / 60);
  assert.ok(iceGame.player.x > beforeRelease + 1);
});

test('acid pools poison tanks and wind currents push them', () => {
  const acidGame = createMatch({ mapId: 'small', seed: 17 });
  disableCombatants(acidGame);
  const pool = acidGame.terrain.acidPools[0];
  acidGame.player.x = pool.x + pool.w / 2;
  acidGame.player.y = pool.y + pool.h / 2;
  const startHp = acidGame.player.hp;
  for (let frame = 0; frame < 40; frame += 1) stepMatch(acidGame, {}, 1 / 60);
  assert.ok(acidGame.player.hp < startHp);
  assert.ok(acidGame.effects.some(effect => effect.type === 'acidHit'));

  const windGame = createMatch({ mapId: 'small', seed: 18 });
  disableCombatants(windGame);
  const wind = windGame.terrain.wind[0];
  windGame.player.x = wind.x + wind.w / 2;
  windGame.player.y = wind.y + wind.h / 2;
  const startX = windGame.player.x;
  stepMatch(windGame, {}, 0.1);
  assert.ok(windGame.player.x > startX + 2);
});

test('bushes hide targets while solid walls still stop fast projectiles', () => {
  const game = createMatch({ mapId: 'small', seed: 21 });
  disableCombatants(game);
  const bush = game.terrain.bushes[0];
  const enemy = game.enemies[0];
  game.player.x = 32;
  game.player.y = bush.y + bush.h / 2;
  enemy.alive = true;
  enemy.active = true;
  enemy.x = bush.x + bush.w + 28;
  enemy.y = game.player.y;
  enemy.speed = 0;
  enemy.weapon = 100;
  stepMatch(game, {}, 1 / 60);
  assert.equal(enemy.visibleToPlayer, false);

  const wallGame = createMatch({ mapId: 'small', seed: 22 });
  disableCombatants(wallGame);
  const wall = wallGame.obstacles.find(box => box.h > box.w);
  assert.ok(wall);
  wallGame.bullets.push({
    x: wall.x - 35, y: wall.y + wall.h / 2, vx: 1600, vy: 0,
    team: 'player', type: 'shell', radius: 5, damage: 15, ttl: 1, bounces: 1,
  });
  stepMatch(wallGame, {}, 0.05);
  assert.equal(wallGame.bullets.length, 1);
  assert.ok(wallGame.bullets[0].vx < 0);
  assert.ok(wallGame.bullets[0].x < wall.x);
});

test('rail and laser beams continue along the exit side of a portal', () => {
  const railGame = createMatch({ role: 'rail', mapId: 'small', seed: 31 });
  const [pair] = railGame.portals;
  const target = railGame.enemies[0];
  disableCombatants(railGame, target);
  railGame.player.x = pair.a.x - 60;
  railGame.player.y = pair.a.y;
  target.x = 620;
  target.y = pair.b.y;
  target.speed = 0;
  target.weapon = 100;
  const railHp = target.hp;
  stepMatch(railGame, { aimX: 700, aimY: pair.a.y, skill1: true }, 1 / 60);
  assert.ok(target.hp < railHp);
  assert.ok(railGame.effects.some(effect => effect.type === 'railshot' && effect.segments.length >= 2));

  const laserGame = createMatch({ mapId: 'small', seed: 32 });
  const laserPair = laserGame.portals[0];
  const laserTarget = laserGame.enemies[0];
  disableCombatants(laserGame, laserTarget);
  laserGame.player.x = laserPair.a.x - 60;
  laserGame.player.y = laserPair.a.y;
  laserGame.player.item = { kind: 'laser', ammo: 1 };
  laserTarget.x = 620;
  laserTarget.y = laserPair.b.y;
  laserTarget.speed = 0;
  laserTarget.weapon = 100;
  const laserHp = laserTarget.hp;
  stepMatch(laserGame, { aimX: 700, aimY: laserPair.a.y, firePressed: true }, 1 / 60);
  assert.ok(laserTarget.hp < laserHp);
  assert.ok(laserGame.effects.some(effect => effect.type === 'laser' && effect.segments.length >= 2));
});

test('beam portals do not bounce a laser back and forth at the same exit', () => {
  const game = createMatch({ role: 'rail', mapId: 'medium', seed: 33 });
  const [pair] = game.portals;
  disableCombatants(game);
  game.player.x = pair.a.x - 60;
  game.player.y = pair.a.y;
  game.player.angle = 0;
  game.player.skills[0] = game.player.skills[0];
  stepMatch(game, { aimX: pair.a.x + 400, aimY: pair.a.y, skill1: true }, 1 / 60);
  const rail = game.effects.find(effect => effect.type === 'railshot');
  assert.ok(rail);
  assert.ok(rail.segments.length < 6);
});

test('phase movement has a bounded displacement', () => {
  const game = createMatch({ role: 'warrior', mapId: 'small', skills: ['dash', 'phase', 'mirror'], seed: 34 });
  disableCombatants(game);
  game.player.x = 60;
  game.player.y = 224;
  const startX = game.player.x;
  stepMatch(game, { aimX: 460, aimY: 224, skill2: true }, 1 / 60);
  assert.ok(game.player.x - startX <= 270.001);
  assert.ok(game.player.x >= game.player.radius);
  assert.ok(game.player.x <= game.width - game.player.radius);
});

test('time rewind keeps a full three second history window', () => {
  const game = createMatch({ role: 'warrior', skills: ['dash', 'timeRewind', 'mirror'], seed: 35 });
  disableCombatants(game);
  for (let frame = 0; frame < 270; frame += 1) stepMatch(game, {}, 1 / 60);
  assert.ok(game.time >= 4.4);
  const oldest = game.player.history[0].time;
  assert.ok(game.time - oldest <= 3.11);
  assert.ok(game.player.history.some(state => game.time - state.time >= 2.5));
});

test('damage creates readable combat feedback without changing damage totals', () => {
  const game = createMatch({ seed: 36 });
  disableCombatants(game, game.enemies[0]);
  const enemy = game.enemies[0];
  const hp = enemy.hp;
  enemy.x = game.player.x;
  enemy.y = game.player.y - 70;
  for (let frame = 0; frame < 20 && enemy.hp === hp; frame += 1) {
    stepMatch(game, { aimX: enemy.x, aimY: enemy.y, fire: true, firePressed: frame === 0 }, 1 / 60);
  }
  assert.ok(enemy.hp < hp);
  assert.equal(game.score, 0);
  assert.ok(game.effects.some(effect => effect.type === 'damage' && effect.value > 0));
});

test('projectiles damage allied tanks while excluding their firing tank', () => {
  const game = createMatch({ seed: 37 });
  disableCombatants(game);
  const ally = game.ally;
  ally.alive = true;
  ally.active = true;
  game.player.x = 200;
  game.player.y = 200;
  ally.x = 265;
  ally.y = 200;
  ally.hp = ally.maxHp;
  game.bullets.push({
    x: game.player.x + game.player.radius + 5, y: game.player.y, vx: 600, vy: 0,
    team: 'player', ownerId: 'player', type: 'shell', radius: 5, damage: 15, ttl: 1, bounces: 0,
  });
  stepMatch(game, {}, 0.08);
  assert.ok(ally.hp < ally.maxHp);
  assert.equal(game.player.hp, game.player.maxHp);
  assert.ok(game.shake > 0);
});
