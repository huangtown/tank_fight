export const SAVE_SCHEMA_VERSION = 1;

const defaultSave = () => ({
  schemaVersion: SAVE_SCHEMA_VERSION,
  selectedRole: 'warrior',
  selectedSkills: [],
  difficulty: 'normal',
});

export function createSave(data = {}) {
  const save = defaultSave();
  if (typeof data.selectedRole === 'string') save.selectedRole = data.selectedRole;
  if (Array.isArray(data.selectedSkills)) save.selectedSkills = data.selectedSkills.filter(skill => typeof skill === 'string').slice(0, 3);
  if (data.difficulty === 'hard' || data.difficulty === 'normal') save.difficulty = data.difficulty;
  return save;
}

export function serializeSave(data) {
  return JSON.stringify(createSave(data));
}

export function parseSave(serialized) {
  try {
    const value = JSON.parse(serialized);
    return createSave(value && typeof value === 'object' ? value : {});
  } catch {
    return defaultSave();
  }
}
