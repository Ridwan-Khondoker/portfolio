// What the dots in the hero share, so the lettering and the current behind the robot move alike.

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

// read off a table: the dots ask for tens of thousands of these a frame
const SINE = Float32Array.from({ length: 4096 }, (_, i) => Math.sin((i / 4096) * 2 * Math.PI));
/** A sine wave, in full turns. */
export const wave = (turns: number) => SINE[(turns * 4096) & 4095];

/** The same scattered numbers every time, from 0 to 1. */
export const chance = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

const INK = [11, 7, 18], VIOLET = [176, 38, 255];
/** Eight steps from ink to violet. */
export const SHADES = Array.from({ length: 8 }, (_, i) => `rgb(${INK.map((c, k) => Math.round(c + (VIOLET[k] - c) * (i / 7))).join()})`);
