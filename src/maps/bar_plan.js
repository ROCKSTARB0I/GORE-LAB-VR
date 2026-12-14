// Where everything in the LOW GEAR stands: shared by the room (bar.js), the people (bar_people.js) and the band
// (bar_band.js). Metres; +z is the road, -z the yard behind. A yaw of 0 faces +z, PI/2 faces +x.
const PI = Math.PI, HP = PI / 2;
export const P = {
  H: 2.85,                                   // the ceiling: low
  stage: { x0: -8, x1: -2, z0: -9, z1: -6, y: 0.3 },
  bar: { x0: -0.6, x1: 7.3, z0: -6.5, z1: -5.9, top: 1.07 },
  stoolZ: -5.52, stools: [-0.05, 0.75, 1.55, 2.35, 3.15, 3.95, 4.75, 5.55, 6.35], stoolH: 0.76,
  booths: [0, 1, 2, 3].map(i => ({ x0: -7.85 + i * 1.9, x1: -7.85 + (i + 1) * 1.9, z0: 2.55, z1: 3.9 })), seatH: 0.46,
  pool: { x: 5.9, z: -0.7, L: 2.24, W: 1.12, top: 0.79 },
  dart: { x: 8.9, y: 1.73, z: 2.75, oche: 6.5 },
  biker: { x: 0.95, z: -2.05, r: 0.62, top: 0.75 },          // the bikers' round table
  chairs: [0.45, 1.85, 3.55, -1.2].map((a, i) => ({ x: 0.95 + Math.sin(a) * (i === 3 ? 1.02 : 0.86), z: -2.05 + Math.cos(a) * (i === 3 ? 1.02 : 0.86), yaw: a + PI + (i === 3 ? 0.5 : 0) })), chairH: 0.45,
  high: [[-2.35, 0.2], [-5.5, -0.1], [-0.7, 0.75]], highTop: 1.06,
  dance: { x0: -7.4, x1: -2, z0: -5.6, z1: -2.6 },
  juke: { x: 3.55, z: 3.62 },
  door: { x: 1.9, z: 4 },
  bikes: [[-2.9, 8.1, 0.28], [-1.75, 8.2, 0.24], [-0.6, 8.2, 0.3], [-4.1, 8.25, 0.2], [5.0, 8.3, -0.2]],
  drums: [-5.05, -8.3], gtrL: [-6.75, -6.85], gtrR: [-3.75, -6.8], bass: [-2.95, -7.75], mic: [-4.95, -6.32],
};
