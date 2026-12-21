import test from 'node:test';
import assert from 'node:assert/strict';
import { tanks, skills, maps, engineConstants, getTank } from '../src/content/catalog.mjs';
import { createMatch, stepMatch, getMatchSummary } from '../src/core/simulation.mjs';
import { createSave, parseSave, serializeSave, SAVE_SCHEMA_VERSION } from '../src/platform/save.mjs';

test('content catalog exposes eight tanks and fourteen skills', () => {
  assert.equal(Object.keys(tanks).length, 8);
  assert.equal(Object.keys(skills).length, 14);
  for (const tank of Object.values(tanks)) {
    assert.ok(tank.maxHp > 0);
    assert.ok(tank.mythicName);
    assert.equal(tank.historicalName, undefined);
    assert.ok(tank.signatureSkill);
    assert.equal(tank.recommendedSkills.length, 2);
    assert.ok(getTank(tank.id));
  }
});

test('content catalog exposes all map sizes through engine constants', () => {
  assert.deepEqual(Object.keys(maps), ['small', 'medium', 'large']);
  assert.equal(engineConstants.defaultMapId, 'medium');
  assert.equal(engineConstants.maps.large.width, 1280);
});

test('three skill slots keep the signature skill in slot E', () => {
  const game = createMatch({ role: 'fortress', skills: ['shield', 'shockwave', 'timeRewind'], seed: 42 });
  assert.deepEqual(game.player.skills.map(skill => skill.id), ['shield', 'shockwave', 'timeRewind']);
  assert.equal(game.player.maxHp, tanks.fortress.maxHp);
  assert.equal(game.player.cooldowns.length, 3);

  for (const enemy of game.enemies) enemy.active = false;
  game.ally.alive = false;
  stepMatch(game, { aimX: 500, aimY: 220, skill1: true, skill2: true, skill3: true });
  assert.ok(game.player.cooldowns.every(seconds => seconds > 0));
});

test('simulation adapter returns a deterministic match summary', () => {
  const first = getMatchSummary(createMatch({ role: 'rapid', seed: 7 }));
  const second = getMatchSummary(createMatch({ role: 'rapid', seed: 7 }));
  assert.deepEqual(first, second);
  assert.equal(first.player.maxHp, tanks.rapid.maxHp);
  assert.equal(first.score, 0);
});

test('save data is versioned and safely parsed', () => {
  const save = createSave({ selectedRole: 'rail', selectedSkills: ['rail', 'emp', 'mirror'], difficulty: 'hard', mapId: 'large' });
  assert.equal(save.schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(save.mapId, 'large');
  assert.deepEqual(parseSave(serializeSave(save)), save);
  assert.equal(parseSave('{broken').schemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(parseSave('{"selectedSkills":[1,2]}').selectedSkills.length, 0);
});
