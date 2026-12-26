import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = [
  'engine.js', 'renderer.js', 'sound.js', 'garage.js', 'app.js',
  'src/core/game-engine.mjs', 'src/render/canvas-renderer.mjs', 'src/render/arena.mjs',
  'src/render/effects.mjs', 'src/render/paint.mjs', 'src/audio/web-audio.mjs',
  'src/ui/tank-garage.mjs', 'src/app/game-app.mjs', 'src/main.mjs', 'scripts/dev-server.mjs',
  'src/content/catalog.mjs', 'src/core/simulation.mjs', 'src/platform/save.mjs',
  'src/content/maps.mjs', 'scripts/stress.mjs',
  'tests/project.test.mjs', 'tests/maps-and-projectiles.test.mjs',
];

let failed = false;
for (const relative of files) {
  const file = path.join(root, relative);
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failed = true;
    process.stderr.write(`${relative}\n${result.stderr}`);
  }
}

if (failed) process.exitCode = 1;
else console.log(`Syntax check passed for ${files.length} project files.`);
