// The parts of a vehicle, in classified sections, for marking its condition at check-in.
// vehicle-expert.js works out what a vehicle has, vehicle-drawings.js draws it, and this file joins them.
// Pure: used by the API (to check what is saved) and the staff app (to show it).
import { classify } from './vehicle-expert.js';
import { body, engine, bay, hybridSystem, drivetrain, frame, suspension, exhaust, brakes, cabin, dashboard } from './vehicle-drawings.js';

export const GROUPS = ['Outside', 'Power', 'Underneath', 'Inside'];

// The sections this vehicle has, from its profile: an electric car has no exhaust, only some vehicles have a separate frame.
export const sectionsFor = profile => [
  body(profile),
  engine(profile), bay(profile), ...(profile.power === 'hybrid' ? [hybridSystem(profile)] : []), drivetrain(profile),
  ...(profile.frame ? [frame(profile)] : []), suspension(profile), brakes(profile), ...(profile.power === 'motor' ? [] : [exhaust(profile)]),
  cabin(profile), dashboard(profile),
];

// Each part of these sections and the section it belongs to. Wheels are in two drawings; they count under the later one.
export const partsOf = sections => new Map(sections.flatMap(s => s.parts.filter(([part]) => part).map(([part]) => [part, s])));
export const marksFor = (section, part) => (typeof section.marks === 'function' ? section.marks(part) : section.marks);

// What is marked: { 'Left front door': ['scratch', 'dent'] }. Check-ins from before there were sections have one word instead of a list.
export const marksOf = (damage, part) => (Object.hasOwn(damage, part) ? [damage[part]].flat() : []);
// Leaves out parts this vehicle doesn't have, and marks that don't exist.
export function cleanMarks(damage, profile = classify().profile) {
  const given = damage && typeof damage === 'object' ? damage : {}, has = partsOf(sectionsFor(profile));
  return Object.fromEntries(Object.keys(given).filter(part => has.has(part))
    .map(part => [part, marksFor(has.get(part), part).filter(m => marksOf(given, part).includes(m))]).filter(([, marks]) => marks.length));
}
// Cosmetic or wear, shown in yellow. Everything else is shown in red.
export const LIGHT_MARKS = ['scratch', 'stain', 'worn', 'noise', 'loose'];

// How much space a shape takes, as [x, y, width, height] around its middle, and how much of it can hold a name:
// a circle has no corners, a ring has a hole, and a slanted shape leaves most of its square empty.
function sizeOf(d) {
  const v = d.match(/-?[\d.]+/g).map(Number), circles = d.split('a').length >> 1;
  if (circles && d.indexOf('a') < 20) return [v[0] + v[2], v[1], v[2] * 2, v[2] * 2, circles > 1 ? 0 : 0.75];
  const xs = v.filter((_, i) => i % 2 === 0), ys = v.filter((_, i) => i % 2), [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const area = Math.abs(xs.reduce((sum, x, i) => sum + x * ys[(i + 1) % ys.length] - xs[(i + 1) % xs.length] * ys[i], 0)) / 2;
  return [(x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1, circles || area < 0.72 * (x2 - x1) * (y2 - y1) ? 0 : 1];
}
// Names to print on the drawing at a text size: only where the whole name fits inside its shape, upright or turned, and no other part lies over it.
export function namesOn(section, size) {
  const shapes = section.parts.flatMap(([part, ...ds]) => ds.map(d => ({ part, room: sizeOf(d) }))), done = new Set(['']);
  return shapes.flatMap(({ part, room: [x, y, w, h, usable] }, i) => {
    if (done.has(part) || / (wheel|window)$/.test(part)) return []; // plain to see, and the slanted ones are too tight
    const name = part.replace(/^(Left|Right) (.)/, (_, side, c) => c.toUpperCase()); // the side is plain to see
    for (const turned of [false, true]) {
      const [wide, high] = (turned ? [h, w] : [w, h]).map(v => v * usable), lines = [];
      for (const word of name.split(' ')) {
        const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
        if (lines.length && longer.length * size * 0.52 <= wide - 4) lines[lines.length - 1] = longer; else lines.push(word);
      }
      const across = Math.max(...lines.map(l => l.length)) * size * 0.52, down = lines.length * size * 1.1;
      if (across > wide - 4 || down > high - 2) continue;
      const [tw, th] = turned ? [down, across] : [across, down];
      if (shapes.slice(i + 1).some(({ room: [ox, oy, ow, oh] }) => Math.abs(ox - x) < (ow + tw) / 2 && Math.abs(oy - y) < (oh + th) / 2)) continue;
      done.add(part);
      return [{ part, lines, x, y, turned }];
    }
    return [];
  });
}
