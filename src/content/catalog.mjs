import engine from '../core/game-engine.mjs';

const copy = value => JSON.parse(JSON.stringify(value));

export const tanks = Object.fromEntries(Object.entries(engine.ROLES).map(([id, tank]) => [id, {
  id,
  name: tank.name,
  mythicName: tank.mythicName,
  label: tank.label,
  maxHp: tank.maxHp,
  speed: tank.speed,
  bulletSpeed: tank.bulletSpeed,
  fireInterval: tank.fireInterval,
  damage: tank.damage,
  magazine: copy(tank.magazine),
  signatureSkill: tank.signatureSkill.id,
  recommendedSkills: tank.skills.map(skill => skill.id),
  description: tank.description,
}]));

export const skills = Object.fromEntries(Object.entries(engine.SKILLS).map(([id, skill]) => [id, copy(skill)]));
export const items = Object.fromEntries(Object.entries(engine.ITEMS).map(([id, item]) => [id, copy(item)]));
export const maps = Object.fromEntries(Object.entries(engine.MAPS).map(([id, map]) => [id, {
  id,
  name: map.name,
  sizeName: map.sizeName,
  width: map.columns * map.tileSize,
  height: map.rows * map.tileSize,
}]));
export const engineConstants = {
  defaultMapId: 'medium',
  width: engine.WIDTH,
  height: engine.HEIGHT,
  magazine: copy(engine.MAGAZINE),
  maps: copy(maps),
};

export function getTank(id) {
  return tanks[id] ?? null;
}

export function getSkill(id) {
  return skills[id] ?? null;
}
