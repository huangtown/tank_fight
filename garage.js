'use strict';

if (typeof module === 'object' && module.exports) {
  module.exports = require('./src/ui/tank-garage.mjs').default;
} else if (typeof window === 'object') {
  import('./src/ui/tank-garage.mjs').then(({ default: garage }) => {
    window.TankGarage = garage;
  });
}
