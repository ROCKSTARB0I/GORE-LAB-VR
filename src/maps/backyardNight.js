// The Backyard at night: the same garden (backyard.js) under the moon and stars. The porch light
// over the shed door, string lights zigzagging over the deck, a lantern on the table, the kitchen
// light on and the lamp in the living room, one bedroom lit upstairs, and fireflies over the lawn.
import base, { buildYard } from './backyard.js?v=58';

export default {
  ...base,
  key: 'backyardNight', name: 'Backyard (Night)', short: 'Yard Night',
  blurb: 'The back garden after dark. String lights over the deck, the shed porch light, fireflies.',
  bg: 0x0a0f1e, fog: [0x0a0f1e, 18, 80],
  hemi: [0x6a7cb0, 0x10180e, 0.95], sun: [0xa8b8ff, 0.55],
  amb: 'crickets',
  shot: { pos: [-3.4, 1.85, 6.0], look: [4.5, 0.9, -9.5] },
  build(k) { buildYard(k, this, true); },
};
