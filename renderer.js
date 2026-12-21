'use strict';

if (typeof module === 'object' && module.exports) {
  module.exports = require('./src/render/canvas-renderer.mjs').default;
} else if (typeof window === 'object') {
  import('./src/render/canvas-renderer.mjs').then(({ default: renderer }) => {
    window.TankRenderer = renderer;
  });
}
