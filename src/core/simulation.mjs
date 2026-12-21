import engine from './game-engine.mjs';

export function createMatch(options = {}) {
  const game = engine.create(options);
  engine.start(game);
  return game;
}

export function stepMatch(game, input = {}, dt = 1 / 60) {
  return engine.update(game, dt, input);
}

export function runMatch(options = {}, input = {}, maxSteps = 3600) {
  const game = createMatch(options);
  for (let step = 0; step < maxSteps && game.status === 'running'; step += 1) {
    stepMatch(game, input, 1 / 60);
  }
  return game;
}

export function getMatchSummary(game) {
  return {
    status: game.status,
    time: game.time,
    kills: game.kills,
    score: game.score,
    playerKills: game.playerKills,
    allyKills: game.allyKills,
    player: {
      role: game.player.role,
      hp: game.player.hp,
      maxHp: game.player.maxHp,
      skills: game.player.skills.map(skill => skill.id),
      ammo: game.player.ammo,
    },
  };
}
