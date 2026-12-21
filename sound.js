'use strict';

if (typeof module === 'object' && module.exports) {
  module.exports = require('./src/audio/web-audio.mjs').default;
} else if (typeof window === 'object') {
  import('./src/audio/web-audio.mjs').then(({ default: sound }) => {
    window.ArcadeSound = sound;
  });
}
