import test from 'node:test';
import assert from 'node:assert/strict';
import Engine from '../src/core/game-engine.mjs';
import { createMatch, stepMatch } from '../src/core/simulation.mjs';

function quiet(game) {
  for (const tank of game.tanks) {
    tank.weapon = 1000;
    tank.speed = 0;
  }
  game.pickups = [];
}

function dealHit(game, attacker, target, damage = target.maxHp + 10) {
  target.hp = Math.min(target.hp, 1);
  game.bullets.push({
    x: target.x, y: target.y, vx: 30, vy: 0, team: attacker.team, ownerId: attacker.id,
    type: 'shell', radius: 3, damage, ttl: 0.1, bounces: 0,
  });
  stepMatch(game, {}, 1 / 60);
}

test('duel creates two independently controlled, respawning competitors and no AI army', () => {
  const game = createMatch({ mode: 'duel', mapId: 'small', seed: 411 });
  assert.equal(game.mode, 'duel');
  assert.equal(game.modeTimeLimit, 120);
  assert.equal(game.players.length, 2);
  assert.equal(game.enemies.length, 0);
  assert.equal(game.players[0], game.player);
  assert.notEqual(game.players[0].team, game.players[1].team);

  quiet(game);
  const [first, second] = game.players;
  first.speed = 200;
  second.speed = 200;
  first.x = 110;
  first.y = 230;
  second.x = 380;
  second.y = 230;
  const firstStart = first.x;
  const secondStart = second.x;
  stepMatch(game, { players: [{ x: 1 }, { x: -1 }] }, 0.1);
  assert.ok(first.x > firstStart, 'player one receives the first input slot');
  assert.ok(second.x < secondStart, 'player two receives the second input slot');

  dealHit(game, first, second);
  assert.equal(second.alive, false);
  assert.ok(second.respawnTimer > 0, 'a knockout starts a brief respawn countdown');
  assert.equal(first.kills, 1, 'the damaging competitor receives the knockout');
  assert.equal(second.deaths, 1);
  for (let frame = 0; frame < 180; frame += 1) stepMatch(game, {}, 1 / 60);
  assert.equal(second.alive, true, 'duel competitors return after being destroyed');
  assert.equal(second.deaths, 1, 'a respawn does not erase the round record');
});

test('duel timeout compares knockout totals and reports a tie explicitly', () => {
  const game = createMatch({ mode: 'duel', mapId: 'small', seed: 412 });
  quiet(game);
  game.modeTimeLimit = 0.05;
  game.players[0].kills = 3;
  game.players[1].kills = 1;
  stepMatch(game, {}, 0.1);
  assert.equal(game.status, 'won');

  const tied = createMatch({ mode: 'duel', mapId: 'small', seed: 413 });
  quiet(tied);
  tied.modeTimeLimit = 0.05;
  tied.players[0].kills = 2;
  tied.players[1].kills = 2;
  stepMatch(tied, {}, 0.1);
  assert.equal(tied.status, 'draw');
});

test('brawl supports two through four local competitors and keeps player records distinct', () => {
  for (const playerCount of [2, 3, 4]) {
    const game = createMatch({ mode: 'brawl', playerCount, mapId: 'large', seed: 500 + playerCount });
    assert.equal(game.mode, 'brawl');
    assert.equal(game.players.length, playerCount);
    assert.equal(new Set(game.players.map(tank => tank.id)).size, playerCount);
    assert.equal(new Set(game.players.map(tank => tank.team)).size, playerCount);
    assert.equal(game.enemies.length, 0);
    assert.ok(game.players.every(tank => tank.alive && tank.kills === 0 && tank.deaths === 0));
  }
});

test('all map sizes provide separated, collision-free multiplayer spawn points', () => {
  for (const mapId of ['small', 'medium', 'large']) {
    const game = createMatch({ mode: 'brawl', playerCount: 4, mapId, seed: 530 });
    for (let i = 0; i < game.players.length; i += 1) {
      const tank = game.players[i];
      assert.ok(tank.x >= tank.radius && tank.x <= game.width - tank.radius);
      assert.ok(tank.y >= tank.radius && tank.y <= game.height - tank.radius);
      for (const other of game.players.slice(i + 1)) {
        assert.ok(Math.hypot(tank.x - other.x, tank.y - other.y) >= tank.radius + other.radius,
          `${mapId} spawn points do not overlap`);
      }
    }
  }
});

test('brawl projectiles credit the attacker and ignore their own firing tank', () => {
  const game = createMatch({ mode: 'brawl', playerCount: 3, mapId: 'large', seed: 521 });
  quiet(game);
  const [attacker, target, bystander] = game.players;
  attacker.x = 100;
  attacker.y = 100;
  target.x = 300;
  target.y = 100;
  bystander.x = 500;
  bystander.y = 100;
  const attackerHp = attacker.hp;
  target.hp = 1;
  game.bullets.push({
    x: attacker.x, y: attacker.y, vx: 0, vy: 0, team: attacker.team, ownerId: attacker.id,
    type: 'shell', radius: 3, damage: 100, ttl: 0.1, bounces: 0,
  });
  stepMatch(game, {}, 1 / 60);
  assert.equal(attacker.alive, true, 'a tank is excluded from its own projectile collision');
  assert.equal(attacker.hp, attackerHp);

  dealHit(game, attacker, target, 100);
  assert.equal(target.alive, false);
  assert.equal(attacker.kills, 1);
  assert.equal(target.deaths, 1);
  assert.equal(bystander.kills, 0);
});

test('player two can use the complete weapon path with an independent team identity', () => {
  const game = createMatch({ mode: 'duel', mapId: 'large', seed: 522 });
  quiet(game);
  const second = game.players[1];
  second.weapon = 0;
  stepMatch(game, { players: [{}, {
    aimX: second.x + 160, aimY: second.y, fire: true, firePressed: true,
  }] }, 1 / 60);
  const shot = game.bullets.find(bullet => bullet.ownerId === second.id);
  assert.ok(shot, 'player two fires through the regular weapon system');
  assert.equal(shot.team, second.team);
  assert.equal(shot.type, 'arcane', 'the second player keeps their selected tank behavior');
});

test('multiplayer edge cases keep pickups valid and credit laser and mirror damage', () => {
  const supplies = createMatch({ mode: 'brawl', playerCount: 4, mapId: 'large', seed: 523 });
  for (const [index, kind] of ['laser', 'gatling', 'missile', 'frag'].entries()) {
    supplies.players[index].item = { kind, ammo: 1 };
  }
  supplies.pickups = [
    { kind: 'mine', x: 10, y: 10, radius: 13, ttl: 20 },
    { kind: 'reflect', x: 20, y: 10, radius: 13, ttl: 20 },
    { kind: 'infinite', x: 30, y: 10, radius: 13, ttl: 20 },
  ];
  supplies.nextInfiniteAt = 20;
  supplies.nextPickupAt = 0;
  stepMatch(supplies, {}, 1 / 60);
  assert.ok(supplies.pickups.every(pickup => pickup.kind && Object.hasOwn(Engine.ITEMS, pickup.kind)));
  assert.doesNotThrow(() => stepMatch(supplies, {}, 1 / 60));

  const laser = createMatch({ mode: 'brawl', playerCount: 3, mapId: 'small', seed: 524 });
  const [first, second, target] = laser.players;
  for (const tank of laser.tanks) { tank.speed = 0; tank.weapon = 1000; }
  first.x = 520; first.y = 400;
  second.x = 150; second.y = 280;
  target.x = 300; target.y = 280; target.hp = 1;
  second.item = { kind: 'laser', ammo: 1 };
  stepMatch(laser, { players: [{}, { aimX: target.x, aimY: target.y, fire: true, firePressed: true }, {}] }, 1 / 60);
  assert.equal(second.kills, 1);
  assert.equal(first.kills, 0);

  const mirror = createMatch({ mode: 'brawl', playerCount: 3, mapId: 'large', seed: 525 });
  const [defender, , attacker] = mirror.players;
  for (const tank of mirror.tanks) { tank.speed = 0; tank.weapon = 1000; }
  defender.x = 300; defender.y = 300;
  attacker.x = 220; attacker.y = 300;
  defender.mirror = 2;
  const attackerHp = attacker.hp;
  mirror.bullets.push({ x: 280, y: 300, vx: 1200, vy: 0, team: attacker.team, ownerId: attacker.id,
    type: 'shell', radius: 4, damage: 20, ttl: .5, bounces: 0 });
  for (let frame = 0; frame < 8; frame += 1) stepMatch(mirror, {}, 1 / 60);
  assert.ok(attacker.hp < attackerHp);
  assert.ok(mirror.effects.some(effect => effect.type === 'reflect'));
});

test('brawl timeout ranks by knockouts, then deaths, and preserves exact ties', () => {
  const game = createMatch({ mode: 'brawl', playerCount: 3, mapId: 'large', seed: 522 });
  quiet(game);
  assert.equal(game.modeTimeLimit, 180);
  game.modeTimeLimit = 0.05;
  game.players[0].kills = 4;
  game.players[0].deaths = 2;
  game.players[1].kills = 4;
  game.players[1].deaths = 3;
  game.players[2].kills = 3;
  stepMatch(game, {}, 0.1);
  assert.equal(game.status, 'won', 'fewer deaths break a knockout tie in favor of player one');

  const tied = createMatch({ mode: 'brawl', playerCount: 3, mapId: 'large', seed: 523 });
  quiet(tied);
  tied.modeTimeLimit = 0.05;
  tied.players[0].kills = tied.players[1].kills = 4;
  tied.players[0].deaths = tied.players[1].deaths = 2;
  tied.players[2].kills = 3;
  stepMatch(tied, {}, 0.1);
  assert.equal(tied.status, 'draw');
});

test('the default campaign remains a player plus an AI ally against fifteen enemies', () => {
  const game = createMatch({ mapId: 'small', seed: 612 });
  assert.equal(game.mode, 'campaign');
  assert.equal(game.players.length, 1);
  assert.equal(game.player.team, 'player');
  assert.equal(game.ally.team, 'ally');
  assert.equal(game.enemies.length, 15);
});
