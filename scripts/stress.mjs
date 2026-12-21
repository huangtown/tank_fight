import { createMatch, stepMatch } from '../src/core/simulation.mjs';

const maps = ['small', 'medium', 'large'];
const roles = ['warrior', 'mage', 'rail', 'rapid'];
let games = 0;

for (const mapId of maps) {
  for (let seed = 0; seed < 24; seed += 1) {
    const game = createMatch({
      mapId,
      seed,
      role: roles[seed % roles.length],
      difficulty: seed % 3 === 0 ? 'hard' : 'normal',
    });
    for (let frame = 0; frame < 3600 && game.status === 'running'; frame += 1) {
      const angle = seed * 0.31 + frame * 0.017;
      stepMatch(game, {
        x: Math.cos(angle),
        y: Math.sin(angle),
        aimX: game.player.x + Math.cos(angle) * 420,
        aimY: game.player.y + Math.sin(angle) * 420,
        fire: frame % 3 !== 0,
        firePressed: frame % 3 === 1,
        skill1: frame % 89 === 0,
        skill2: frame % 127 === 0,
        skill3: frame % 173 === 0,
      }, 1 / 60);

      const finiteTankState = game.tanks.every(tank => [tank.x, tank.y, tank.hp].every(Number.isFinite));
      const finiteBulletState = game.bullets.every(bullet =>
        [bullet.x, bullet.y, bullet.vx, bullet.vy, bullet.ttl].every(Number.isFinite));
      if (!Number.isFinite(game.score) || !finiteTankState || !finiteBulletState) {
        throw new Error(`Non-finite state in ${mapId} seed ${seed} frame ${frame}`);
      }
    }
    games += 1;
  }
}

console.log(`Stress check passed for ${games} deterministic matches.`);
