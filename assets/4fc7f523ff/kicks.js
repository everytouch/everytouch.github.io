// The settings of the free kick page: what each slider can do, how it reads, and the kicks to start from.
import { kmh } from './physics.js';
/** id: [label, unit in words, lowest, highest, step] */
export const DIALS = {
  speed: ['Speed', 'm/s', 16, 38, 0.5],
  up: ['Angle up', 'degrees', 2, 35, 0.5],
  aim: ['Aim', 'degrees', -25, 25, 0.5],
  spin: ['Sidespin', 'turns a second', -12, 12, 0.5],
  top: ['Topspin and backspin', 'turns a second', -12, 12, 0.5],
  far: ['Distance to goal', 'meters', 16.5, 35, 0.5],
  side: ['Left or right of the middle', 'meters', -18, 18, 0.5],
};
const start = { speed: 25, up: 18, aim: 0, spin: 0, top: 0, far: 22, side: 0, place: 'sea', wall: true };
export const KICKS = {
  bend: {
    name: 'Bend it',
    kick: { ...start, far: 23, side: -4, speed: 26, spin: 8, up: 17, aim: -18 },
    note: 'The ball sets off outside the right post. Switch the Magnus force off and it stays there.',
  },
  dip: {
    name: 'Dip it',
    kick: { ...start, far: 25, side: 0, speed: 28, top: 7, up: 27.5, aim: -6 },
    note: 'Topspin pushes the ball down, so it clears the wall and still drops under the bar. Try it with no spin.',
  },
  drive: {
    name: 'Drive it',
    kick: { ...start, far: 20, side: 3, speed: 33, top: -2, up: 4, aim: 8 },
    note: 'Low and hard, past the wall. A little backspin holds the ball up. Without it, this one hits the grass first.',
  },
  far: {
    name: 'From 35 m',
    kick: { ...start, far: 35, side: 1, speed: 37, spin: 8, up: 11.5, aim: -21.5 },
    note: 'A swerving kick from as far out as Roberto Carlos’s for Brazil in 1997. Nobody measured his speed or spin, so these are our own settings.',
  },
  moon: {
    name: 'On the Moon',
    kick: { ...start, far: 23, side: -4, speed: 26, spin: 8, up: 17, aim: -18, place: 'moon' },
    note: 'The first kick again, with no air and a sixth of the gravity. The ball still spins, but there is nothing for the spin to push on.',
  },
};
const n = (v) => String(Math.abs(v)).replace(/\.0$/, ''),
  turns = (v) => `${n(v)} ${Math.abs(v) === 1 ? 'turn' : 'turns'} a second`;
/** A slider's value in words. */
export function saySetting(id, s) {
  const v = s[id];
  if (id === 'speed') return `${kmh(v)}\u00a0km/h (${v.toFixed(1)}\u00a0m/s)`;
  if (id === 'up') return `${n(v)}°`;
  if (id === 'far') return `${n(v)}\u00a0m`;
  if (id === 'aim') return v ? `${n(v)}° ${v > 0 ? 'left' : 'right'} of the goal’s middle` : 'The goal’s middle';
  if (id === 'side') return v ? `${n(v)}\u00a0m ${v < 0 ? 'left' : 'right'}` : 'Straight in front';
  if (id === 'spin') return v ? `${turns(v)}, bends ${v > 0 ? 'left' : 'right'}` : 'None';
  return v ? `${turns(v)}, ${v > 0 ? 'topspin' : 'backspin'}` : 'None';
}
