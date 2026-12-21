'use strict';

if (typeof module === 'object' && module.exports) {
  module.exports = require('./src/core/game-engine.mjs').default;
} else if (typeof window === 'object') {
  import('./src/core/game-engine.mjs').then(({ default: engine }) => {
    window.TankEngine = engine;
  });
}
