// The drawings: every section of every kind of vehicle, as vector shapes. Pure geometry, no rules; vehicle-parts.js decides which ones a vehicle gets.
// A section is { key, group, label, marks, view, labels, note, ghost, parts, detail }:
//   parts   [[name, ...shapes]], drawn in order. An empty name is scenery: a hollow or a neighbour that can't be tapped.
//   ghost   outlines drawn behind everything, detail  fine lines drawn on top
//   marks   what can be wrong with these parts
// `p` is a profile from classify() in vehicle-expert.js.

// ---------- the kit ----------
const n = v => Math.round(v * 10) / 10;
const rad = deg => deg * Math.PI / 180;
// A closed shape with rounded corners.
const poly = (points, r = 5) => points.map((p, i) => {
  const towards = q => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, t = Math.min(r, d / 2) / d;
    return `${n(p[0] + (q[0] - p[0]) * t)} ${n(p[1] + (q[1] - p[1]) * t)}`;
  };
  return `${i ? 'L' : 'M'}${towards(points.at(i - 1))}Q${n(p[0])} ${n(p[1])} ${towards(points[(i + 1) % points.length])}`;
}).join('') + 'Z';
const box = (x, y, w, h, r = 4) => poly([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], r);
const circle = (x, y, r) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const ring = (x, y, outer, inner) => circle(x, y, outer) + circle(x, y, inner); // the apps fill with the even-odd rule, so the middle stays open
const rod = (x1, y1, x2, y2, w) => {
  const d = Math.hypot(x2 - x1, y2 - y1) || 1, px = (y2 - y1) / d * w / 2, py = (x1 - x2) / d * w / 2;
  return poly([[x1 + px, y1 + py], [x2 + px, y2 + py], [x2 - px, y2 - py], [x1 - px, y1 - py]], w / 2);
};
const line = (...points) => 'M' + points.map(p => p.map(n).join(' ')).join('L');
const outline = points => line(...points) + 'Z';
const around = (count, f) => Array.from({ length: count }, (_, i) => f(360 / count * i, i));
const polar = (x, y, r, deg) => [x + r * Math.sin(rad(deg)), y - r * Math.cos(rad(deg))]; // 0 is up, clockwise
const gear = (x, y, r, teeth = 16, depth = 4) => outline(around(teeth, (a, i) => [[r - depth, -0.3], [r, -0.16], [r, 0.16], [r - depth, 0.3]].map(([d, k]) => polar(x, y, d, a + k * 360 / teeth))).flat());
// A coil spring between two points: the body to tap, and the wire to see.
const coil = (x1, y1, x2, y2, w, turns = 6) => {
  const d = Math.hypot(x2 - x1, y2 - y1), px = (y2 - y1) / d * w / 2, py = (x1 - x2) / d * w / 2;
  return line(...Array.from({ length: turns * 2 + 1 }, (_, i) => { const t = i / turns / 2, s = i % 2 ? 1 : -1; return [x1 + (x2 - x1) * t + s * px, y1 + (y2 - y1) * t + s * py]; }));
};
const every = (from, to, step, f) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => f(from + i * step));
// The same part on both sides: draw(-1) is the left one, draw(1) the right one.
const both = (name, draw) => [[`Left ${name}`, draw(-1)], [`Right ${name}`, draw(1)]].map(([label, d]) => [label, ...[d].flat()]);
const sides = f => [-1, 1].flatMap(f);

const BODY = ['scratch', 'dent', 'crack', 'rust', 'missing'], MACHINE = ['leak', 'noise', 'worn', 'loose', 'not working'], CABIN = ['stain', 'torn', 'broken', 'missing', 'not working'];
const WHEEL = /(front|rear|Spare) wheel$/;
const diesel = p => p.ignition === 'compression', electric = p => p.power === 'motor', hybrid = p => p.power === 'hybrid', plugIn = p => ['Electric', 'Plug-in hybrid'].includes(p.fuel);
const vee = p => ['v6', 'v8', 'v12'].includes(p.engine), flat = p => ['f4', 'f6'].includes(p.engine);
const behind = p => ['rear', 'middle'].includes(p.layout);

// ---------- what each kind of vehicle looks like ----------
// Along the vehicle (0 = nose, 400 = tail): cowl = foot of the windscreen, top and end = front and back of the roof, doors = front door start,
// where the doors meet, back door end. Down the side (0 = roof): belt = foot of the windows, hood = height of the nose, ground.
const SHAPE = {
  car: { cowl: 112, top: 158, end: 252, doors: [122, 204, 284], wheels: [74, 316], r: 27, belt: 34, hood: 44, ground: 92 },
  coupe: { cowl: 128, top: 176, end: 246, doors: [138, 250, 250], wheels: [72, 314], r: 28, belt: 30, hood: 40, ground: 84 },
  hatch: { cowl: 96, top: 142, end: 362, doors: [108, 194, 282], wheels: [68, 328], r: 26, belt: 37, hood: 46, ground: 97 },
  suv: { cowl: 104, top: 146, end: 380, doors: [118, 198, 280], wheels: [74, 318], r: 31, belt: 40, hood: 47, ground: 108 },
  minivan: { cowl: 74, top: 128, end: 380, doors: [102, 182, 284], wheels: [62, 322], r: 27, belt: 42, hood: 54, ground: 114 },
  van: { cowl: 32, top: 66, end: 384, doors: [62, 140, 238], wheels: [84, 306], r: 26, belt: 48, hood: 56, ground: 122 },
  pickup: { cowl: 102, top: 142, end: 240, doors: [114, 184, 248], wheels: [72, 320], r: 31, belt: 40, hood: 47, ground: 106 },
};
const shapeOf = p => SHAPE[p.body === 'car' ? (p.rows === 1 ? 'coupe' : p.tail === 'hatch' ? 'hatch' : 'car') : p.body];

// ---------- outside: top, both sides, front and back folded out flat ----------
export function body(p) {
  const type = p.body, shape = shapeOf(p), { cowl, top, end, doors: [d0, d1, d2], wheels, r, belt, hood, ground } = shape;
  const coupe = shape === SHAPE.coupe, sill = ground - 17, pickup = type === 'pickup', boxy = !pickup && shape !== SHAPE.car && !coupe;
  const side = (s, points, round) => poly(points.map(([along, down]) => [s * (82 + down), along]), round);
  const tail = boxy ? 462 : 420; // where the back bumper starts
  const slides = s => p.slide === 'both' || (p.slide === 'left' && s < 0);
  const backDoor = s => (slides(s) ? 'sliding door' : type === 'van' ? 'side panel' : 'rear door');
  const wheelAt = (s, w) => [s * (82 + ground - r), w];

  const half = s => {
    const name = s < 0 ? 'Left' : 'Right';
    return [
      [`${name} front wing`, side(s, [[22, hood + 3], [cowl, belt + 1], [d0 - 2, belt + 1], [d0 - 2, sill], [22, sill]], 7)],
      [`${name} front door`, side(s, [[d0, belt + 1], [d1 - 1, belt + 1], [d1 - 1, sill], [d0, sill]])],
      ...(coupe ? [] : [[`${name} ${backDoor(s)}`, side(s, [[d1 + 1, belt + 1], [d2 - 1, belt + 1], [d2 - 1, sill], [d1 + 1, sill]])]]),
      pickup ? [`${name} bed side`, side(s, [[d2 + 8, belt + 1], [392, belt + 1], [394, sill], [d2 + 8, sill]])]
        : [`${name} rear wing`, side(s, [[d2 + 1, belt + 1], [380, belt + 3], [387, belt + 18], [387, sill], [d2 + 1, sill]], 7)],
      [`${name} sill`, side(s, [[wheels[0] + r + 7, sill + 2], [wheels[1] - r - 7, sill + 2], [wheels[1] - r - 7, sill + 11], [wheels[0] + r + 7, sill + 11]], 3)],
      [`${name} front window`, side(s, [[d0 + 6, belt - 3], [Math.max(top + 4, d0 + 14), 5], [d1 - 2, 5], [d1 - 2, belt - 3]])],
      ...(coupe ? [] : [[`${name} rear window`, side(s, [[d1 + 2, 5], [shape === SHAPE.car ? end - 4 : d2 - 2, 5], [d2 - 2, belt - 3], [d1 + 2, belt - 3]])]]),
      ...(boxy ? [[`${name} quarter window`, side(s, [[d2 + 3, 5], [end - 16, 6], [end - 6, belt - 3], [d2 + 3, belt - 3]])]] : []),
      [`${name} mirror`, poly([[s * 62, cowl + 11], [s * 79, cowl + 5], [s * 79, cowl + 23], [s * 62, cowl + 23]])],
      [`${name} headlight`, poly([[s * 37, -24], [s * 65, -24], [s * 62, -5], [s * 39, -7]])],
      [`${name} fog light`, circle(s * 46, -38, 4)],
      [`${name} tail light`, boxy ? poly([[s * 50, 428], [s * 66, 428], [s * 66, 458], [s * 50, 458]]) : poly([[s * 40, 400], [s * 66, 400], [s * 66, 416], [s * 40, 416]])],
    ];
  };
  const profile = s => side(s, [[4, hood + 6], [18, hood], [cowl, belt - 2], [top, 0], [end, 0],
    ...(boxy ? [[394, belt - 4]] : pickup ? [[d2 + 2, 2], [d2 + 6, belt - 2], [396, belt - 2]] : [[312, belt - 2], [388, belt + 2]]), [398, belt + 16], [398, sill + 4], [4, sill + 4]], 9);
  const plateAt = boxy ? 445 : 408;

  return {
    key: 'body', group: 'Outside', label: 'Body',
    marks: part => (WHEEL.test(part) ? ['scratch', 'dent', 'worn', 'punctured', 'missing'] : /light$/.test(part) ? ['scratch', 'crack', 'missing', 'not working'] : part === 'Wipers' ? ['worn', 'missing', 'not working'] : /window|glass|Windscreen/.test(part) ? ['scratch', 'crack', 'missing'] : BODY),
    view: [-210, -72, 420, tail + 100], labels: [['Front', 0, -58], ['Left', -(82 + ground / 2), -8], ['Right', 82 + ground / 2, -8]],
    ghost: sides(s => [profile(s)]),
    parts: [
      ['Front bumper', poly([[-63, -28], [63, -28], [56, -50], [-56, -50]], 8), ...[-1, 1].map(s => side(s, [[5, hood + 7], [19, hood + 4], [19, sill + 3], [7, sill + 2]], 4))],
      ['Front number plate', box(0, -38, 44, 10, 2)],
      ['Grille', box(0, -15, 64, 17)],
      ['Bonnet', poly([[-62, 2], [62, 2], [58, cowl - 4], [-58, cowl - 4]], 10)],
      ['Windscreen', poly([[-58, cowl], [58, cowl], [50, top], [-50, top]], 7)],
      ['Wipers', rod(-40, cowl + 6, 2, cowl + 14, 4), rod(6, cowl + 6, 46, cowl + 14, 4)],
      ['Roof', poly([[-50, top + 4], [50, top + 4], [50, end - 4], [-50, end - 4]], 8)],
      ...(boxy ? [['Rear glass', poly([[-50, 388], [50, 388], [56, 422], [-56, 422]], 7)], ['Tailgate', poly([[-46, 428], [46, 428], [46, 458], [-46, 458]])]]
        : pickup ? [['Rear glass', box(0, 246, 92, 12)], ['Load bed', box(0, 324, 124, 132, 6)], ['Tailgate', box(0, 408, 72, 18)]]
          : [['Rear glass', poly([[-50, end], [50, end], [58, 312], [-58, 312]], 7)], ['Boot', poly([[-58, 317], [58, 317], [62, 394], [-62, 394]], 10)]]),
      ['Rear number plate', box(0, plateAt, 44, 10, 2)],
      ['Rear bumper', poly([[-63, tail], [63, tail], [56, tail + 22], [-56, tail + 22]], 8), ...[-1, 1].map(s => side(s, [[389, belt + 20], [397, belt + 20], [397, sill + 3], [389, sill + 3]], 3))],
      ...(type === 'suv' ? [['Roof rails', box(-57, 262, 7, 190, 3), box(57, 262, 7, 190, 3)]] : []),
      ...half(-1), ...half(1),
      ...(electric(p) && !p.cell ? [] : [['Fuel flap', side(-1, [[wheels[1] - 34, belt + 7], [wheels[1] - 20, belt + 7], [wheels[1] - 20, belt + 19], [wheels[1] - 34, belt + 19]], 3)]]),
      // The same wheels as under Brakes & wheels, so a scraped rim can be marked from either drawing.
      ...[['front', wheels[0]], ['rear', wheels[1]]].flatMap(([at, w]) => both(`${at} wheel`, s => circle(...wheelAt(s, w), r))),
    ],
    detail: [
      ...sides(s => wheels.flatMap(w => { const [x, y] = wheelAt(s, w); return [circle(x, y, n(r * 0.62)), circle(x, y, n(r * 0.16)), ...around(5, a => line(polar(x, y, r * 0.16, a), polar(x, y, r * 0.62, a)))]; })),
      line([-38, 12], [-34, cowl - 12]), line([38, 12], [34, cowl - 12]),
      ...every(-24, 24, 8, x => line([x, -21], [x, -9])), // grille bars
      ...sides(s => [d1 - 18, ...(coupe ? [] : [slides(s) ? d1 + 12 : d2 - 18])].map(y => line([s * (82 + belt + 11), y], [s * (82 + belt + 11), y + 10]))), // handles
      ...sides(s => [circle(s * 51, -15, 5), circle(s * 60, -17, 3)]), // headlight lamps
      ...(pickup ? [-40, -20, 0, 20, 40].map(x => line([x, 268], [x, 380])) : []),
      ...sides(s => (slides(s) ? [line([s * (82 + belt + 22), d1 + 8], [s * (82 + belt + 22), 370])] : [])), // sliding door rail
    ],
  };
}

// ---------- power: the engine, cut open ----------
const crossHatch = (x1, x2, y1, y2, step) => every(x1, x2, step, x => line([x, y1], [x, y2]));
const ROWS = { i3: [0, 240, 120], i4: [0, 180, 180, 0], i5: [0, 144, 216, 288, 72], i6: [0, 120, 240, 240, 120, 0] }; // crank angle of each cylinder

// Cylinders in a row, seen from the side. The belt end is on the left, the gearbox end on the right.
function inlineEngine(p) {
  const angles = ROWS[p.engine], count = angles.length, pitch = { 3: 50, 4: 44, 5: 38, 6: 34 }[count], half = count * pitch / 2 + 8, bore = pitch - 12, oil = diesel(p);
  const row = angles.map((a, i) => { const pin = 44 - 18 * Math.cos(rad(a)); return { x: (i - (count - 1) / 2) * pitch, pin, top: pin - 78, lobe: a }; });
  const front = -half - 13, belt = -half - 37, valve = bore / 4 + 1;
  return {
    view: [belt - 22, -190, 2 * half + 88, 320], labels: [['Gearbox end', half - 20, 122], ['Belt end', belt + 16, 122]],
    parts: [
      ['Timing cover', box(front, -30, 26, 206, 9)],
      ['Timing chain', box(front, -36, 10, 172, 4)],
      ['Cam cover', box(0, -139, 2 * half, 26, 10)],
      ['Cylinder head', box(0, -102, 2 * half, 46)],
      ['Head gasket', box(0, -76, 2 * half + 8, 5, 2)],
      ['Cylinder block', box(0, -4, 2 * half, 138)],
      ['', ...row.map(c => box(c.x, -26, bore, 92, 2)), box(0, 40, 2 * half - 12, 42, 6)],
      ['Camshaft', rod(front - 4, -113, half - 8, -113, 7), ...row.flatMap(c => [-1, 1].map(s => box(c.x + s * valve, -113 + 4 * Math.cos(rad(c.lobe / 2 + s * 50)), 7, 19, 3)))],
      ['Valves', ...row.flatMap(c => [-1, 1].flatMap(s => [box(c.x + s * valve, -92, 3, 22, 1), poly([[c.x + s * valve - valve + 2, -78.5], [c.x + s * valve + valve - 2, -78.5], [c.x + s * valve + 2, -84], [c.x + s * valve - 2, -84]], 1)]))],
      ...(oil ? [
        ['Glow plugs', ...row.map(c => rod(c.x + bore / 2 + 4, -118, c.x + bore / 2 - 4, -80, 5))],
        ['Fuel injectors', ...row.flatMap(c => [box(c.x, -112, 6, 66, 2), box(c.x, -152, 13, 24, 3)])],
        ['Fuel rail', rod(-half + 6, -174, half - 6, -174, 11)],
        ['High-pressure fuel pump', box(belt + 4, -96, 20, 40, 5)],
      ] : [
        ['Spark plugs', ...row.flatMap(c => [box(c.x, -96, 5, 32, 1), box(c.x, -114, 9, 8, 2)])],
        ['Ignition coils', ...row.flatMap(c => [box(c.x, -134, 7, 32, 2), box(c.x, -159, bore * 0.72, 18, 4)])],
      ]),
      ['Crankshaft', box((belt - half) / 2 - 2, 44, half + belt < 0 ? -half - belt + 20 : 30, 12, 3), box(half + 2, 44, 24, 12, 3),
        ...row.slice(1).map((c, i) => box((c.x + row[i].x) / 2, 44, pitch - 20, 13, 2)),
        ...row.flatMap(c => [box(c.x, c.pin, 14, 12, 2), ...[-1, 1].map(s => { const up = c.pin < 44 ? 1 : -1, a = c.pin - up * 8, b = 44 + up * 17; return box(c.x + s * 9, (a + b) / 2, 6, Math.abs(b - a), 3); })])],
      ['Connecting rods', ...row.flatMap(c => [rod(c.x, c.top, c.x, c.pin, 8), circle(c.x, c.pin, 8)])],
      ['Pistons', ...row.map(c => box(c.x, c.top - 2, bore - 2, 26, 4))],
      ['Sump', poly([[-half + 2, 68], [half - 42, 68], [half - 52, 110], [-half + 20, 110]], 8)],
      ['Oil pump', box(-half + 26, 78, 26, 15, 4), rod(-half + 36, 84, -half + 58, 98, 5), box(-half + 62, 100, 20, 6, 2)],
      ['Oil filter', box(half - 19, 88, 30, 40, 8)],
      ['Flywheel', box(half + 15, 44, 13, 116, 3)],
      ['Water pump', box(belt, -28, 15, 40, 3), box((belt + front) / 2 - 1, -28, 16, 20, 3)],
      ['Crank pulley', box(belt, 44, 15, 50, 3)],
    ],
    detail: [
      ...every(-116, 44, 8, y => line([front - 4, y], [front + 4, y])), // chain links
      ...row.flatMap(c => [[-10, -6, -2].map(y => line([c.x - bore / 2 + 2, c.top + y], [c.x + bore / 2 - 2, c.top + y])), circle(c.x, c.top + 4, 3), circle(c.x, c.pin, 3.5)].flat()), // rings and pins
      ...row.slice(1).flatMap((c, i) => every(-64, 4, 10, y => line([(c.x + row[i].x) / 2 - 3, y], [(c.x + row[i].x) / 2 + 3, y + 5]))), // water jacket
      line([-half + 16, 92], [half - 48, 92]), // oil level
      ...every(50, 100, 5, y => line([half + 9, y], [half + 21, y])).slice(0, 10), ...every(-10, 38, 5, y => line([half + 9, y], [half + 21, y])),
      ...[-44, -36, -28, -20, -12].map(y => line([belt - 7, y], [belt + 7, y])), ...[26, 35, 44, 53, 62].map(y => line([belt - 7, y], [belt + 7, y])), // pulley grooves
      ...crossHatch(half - 28, half - 10, 76, 102, 6),
      ...(oil ? row.map(c => line([c.x, -168], [c.x, -164])) : []),
    ],
  };
}

// Two banks of cylinders around one crankshaft, seen from the front: 60° apart in a V6, 90° in a V8, lying flat in a boxer.
function bankEngine(p) {
  const A = flat(p) ? 90 : p.engine === 'v6' ? 30 : 45, sin = Math.sin(rad(A)), cos = Math.cos(rad(A)), lying = A === 90, oil = diesel(p);
  // A point on a bank: across the cylinder, and out along it from the crankshaft at 0, 40.
  const at = s => (across, out) => [s * (out * sin + across * cos), 40 - out * cos + across * sin];
  const slab = (s, w, from, to, r = 3, narrow = w) => poly([at(s)(-w, from), at(s)(w, from), at(s)(narrow, to), at(s)(-narrow, to)], r);
  const bar = (s, a, b, w) => rod(...at(s)(...a), ...at(s)(...b), w);
  // In a boxer both pistons move out together, so each has its own crank pin.
  const turn = s => (lying ? s * 62 : 25);
  const pin = s => [18 * Math.sin(rad(turn(s))), 40 - 18 * Math.cos(rad(turn(s)))];
  const reach = s => { const a = rad(turn(s) - s * A); return 18 * Math.cos(a) + Math.sqrt(66 ** 2 - (18 * Math.sin(a)) ** 2); };
  const valley = 40 - 27 / Math.tan(rad(A)) * cos - 27 * sin;
  const [portX, portY] = at(1)(-29, 133), [outX, outY] = at(1)(29, 133), plenumY = lying ? -38 : portY - 30, plenumW = lying ? 130 : Math.min(portX * 1.5, 100);
  const pipe = lying ? [[-4, 30], [-58, 44]] : [[16, 26], [8, 92]];
  const half = s => [at(s)(27, lying ? 112 : 44), ...(lying ? [] : [at(s)(27, 112)]), at(s)(-27, 112)];
  const left = half(-1), right = half(1);
  return {
    view: lying ? [-206, -72, 412, 222] : [-(at(1)(0, 200)[0] + 42), -(at(1)(-12, 196)[1] * -1) - 14, 2 * (at(1)(0, 200)[0] + 42), at(1)(-12, 196)[1] * -1 + 158],
    labels: [],
    parts: [
      ['Cylinder block', poly([[34, 90], [46, 68], ...(lying ? [] : [[47, 42]]), ...right, ...(lying ? [] : [[0, valley]]), ...left.reverse(), ...(lying ? [] : [[-47, 42]]), [-46, 68], [-34, 90]], 5)],
      ['', slab(-1, 19, 22, 112, 2), slab(1, 19, 22, 112, 2), circle(0, 40, 36)],
      ...both('head gasket', s => slab(s, 31, 112, 117, 1)),
      ...both('cylinder head', s => slab(s, 29, 117, 150)),
      ...both('cam cover', s => slab(s, 29, 150, 174, 8, 24)),
      ...both('valves', s => [-1, 1].flatMap(v => [bar(s, [v * 9, 119], [v * 15, 146], 3.5), poly([at(s)(v * 9 - 7, 117.5), at(s)(v * 9 + 7, 117.5), at(s)(v * 9 + 2, 123), at(s)(v * 9 - 2, 123)], 1)])),
      ...both('camshafts', s => [-1, 1].map(v => circle(...at(s)(v * 15, 157), 7))),
      ...(oil ? [
        ...both('glow plugs', s => bar(s, [-18, 117], [-26, 144], 4.5)),
        ...both('fuel injectors', s => [bar(s, [0, 116], [0, 176], 6), slab(s, 7, 172, 192, 2)]),
        ['High-pressure fuel pump', circle(0, valley - 15, 12)],
      ] : [
        ...both('spark plugs', s => bar(s, [0, 114], [0, 148], 5)),
        ...both('ignition coils', s => [bar(s, [0, 148], [0, 176], 7), slab(s, 10, 174, 190, 3)]),
      ]),
      ['Crankshaft', ...[-1, 1].map(s => rod(0, 40, ...pin(s), 27)), rod(0, 40, ...(lying ? [0, 40.1] : [-15 * Math.sin(rad(25)), 40 + 15 * Math.cos(rad(25))]), 40), circle(0, 40, 11)],
      ['Connecting rods', ...[-1, 1].flatMap(s => [rod(...pin(s), ...at(s)(0, reach(s)), 9), circle(...pin(s), 8)])],
      ['Pistons', ...[-1, 1].map(s => slab(s, 18, reach(s) - 11, reach(s) + 13, 3))],
      ['Intake manifold', box(0, plenumY, plenumW, 26, 11), ...[-1, 1].map(s => rod(s * (plenumW / 2 - 12), plenumY + 8, s * portX, portY, 13))],
      ...both('exhaust manifold', s => [rod(s * outX, outY, s * (outX + pipe[0][0]), outY + pipe[0][1], 15), rod(s * (outX + pipe[0][0]), outY + pipe[0][1], s * (outX + pipe[1][0]), outY + pipe[1][1], 15)]),
      ['Sump', poly([[-40, 93], [40, 93], [30, 128], [-30, 128]], 8)],
      ['Oil pump', circle(0, 104, 9)],
      ['Oil filter', lying ? box(0, -6, 30, 30, 8) : box(-62, 104, 28, 38, 8)],
    ],
    detail: [
      ...sides(s => [3, 6.5, 10].map(y => line(at(s)(-18, reach(s) + y), at(s)(18, reach(s) + y)))), // piston rings
      ...sides(s => [circle(...at(s)(0, reach(s)), 3), circle(...pin(s), 3.5), ...[-1, 1].map(v => circle(...at(s)(v * 15, 157), 2.5))]),
      ...sides(s => [-1, 1].flatMap(w => every(50, 106, 9, d => line(at(s)(w * 21, d), at(s)(w * 25, d + 4))))), // water jacket
      line([-34, 112], [34, 112]), ...crossHatch(lying ? -9 : -71, lying ? 9 : -53, lying ? -15 : 92, lying ? 3 : 116, 6),
      ...every(-plenumW / 2 + 16, plenumW / 2 - 16, 12, x => line([x, plenumY - 7], [x, plenumY + 7])),
    ],
  };
}

// A Wankel engine, seen from the front: a three-sided rotor turning inside a housing with a waist.
function rotaryEngine() {
  const e = 12, R = 84, turn = 26, across = t => [e * Math.sin(rad(3 * t)) + R * Math.sin(rad(t)), e * Math.cos(rad(3 * t)) + R * Math.cos(rad(t))];
  const hub = [e * Math.sin(rad(3 * turn)), e * Math.cos(rad(3 * turn))], from = (r, t) => [hub[0] + r * Math.sin(rad(t)), hub[1] + r * Math.cos(rad(t))].map(n);
  const tips = [0, 120, 240].map(k => turn + k), flanks = tips.map(t => `Q${from(70, t + 60).join(' ')} ${from(R - 3, t + 120).join(' ')}`).join('');
  return {
    view: [-166, -146, 332, 312], labels: [], note: 'There are two of these, one behind the other.',
    parts: [
      ['Rotor housing', box(0, 0, 196, 244, 84) + outline(around(90, across))],
      ['Rotor', `M${from(R - 3, tips[0]).join(' ')}${flanks}Z${circle(hub[0], hub[1], 36)}`],
      ['Apex seals', ...tips.map(t => rod(...from(R - 10, t), ...from(R, t), 7))],
      ['Eccentric shaft', circle(hub[0], hub[1], 33)],
      ['Stationary gear', gear(0, 0, 23, 20, 3) + circle(0, 0, 13)],
      ['Trailing spark plug', rod(70, -24, 116, -28, 9)],
      ['Leading spark plug', rod(70, 24, 116, 28, 9)],
      ['Ignition coils', box(134, 0, 24, 82, 6)],
      ['Intake port', rod(-76, -36, -124, -52, 26)],
      ['Exhaust port', rod(-76, 36, -124, 52, 22)],
      ['Oil metering pump', box(-62, 118, 30, 20, 5)],
      ['Sump', poly([[-44, 124], [84, 124], [70, 154], [-30, 154]], 8)],
      ['Oil filter', box(118, 92, 28, 40, 8)],
    ],
    detail: [
      ...around(30, a => line([hub[0] + 33 * Math.sin(rad(a)), hub[1] + 33 * Math.cos(rad(a))], [hub[0] + 36 * Math.sin(rad(a)), hub[1] + 36 * Math.cos(rad(a))])),
      ...[-62, -30, 30, 62].flatMap(y => sides(s => circle(s * 88, y * 1.2, 4))), ...[-46, 0, 46].flatMap(x => sides(s => circle(x, s * 110, 4))), // water passages
      circle(0, 0, 5), line([-34, 140], [74, 140]), ...crossHatch(109, 127, 80, 106, 6),
      ...tips.map(t => line(from(52, t + 42), from(54, t + 78))), // pockets in the rotor faces
    ],
  };
}

// An electric motor, cut across, with its gears and inverter.
function motorUnit(p) {
  const coilAt = (a, w) => poly([polar(0, 0, 54, a - w), polar(0, 0, 54, a + w), polar(0, 0, 77, a + w), polar(0, 0, 77, a - w)], 3);
  return {
    label: 'Motor', marks: MACHINE, view: [-136, -168, 340, 282], labels: [],
    note: p.drive === 'all' ? 'Each axle has a motor like this.' : '',
    ghost: [poly([[78, -58], [140, -58], [198, -10], [198, 66], [160, 88], [70, 70]], 24)],
    parts: [
      ['Motor mounts', box(-84, 84, 34, 20, 6), box(66, 92, 34, 20, 6)],
      ['Motor housing', gear(0, 0, 97, 44, 5) + circle(0, 0, 80)],
      ['Stator windings', ...around(24, a => coilAt(a, 5))],
      ['Rotor and magnets', ring(0, 0, 50, 20)],
      ['Motor bearing', ring(0, 0, 19, 11)],
      ['Motor shaft', circle(0, 0, 10)],
      ['Reduction gear', gear(122, -18, 27, 18), gear(154, 32, 37, 26)],
      ['Phase cables', ...[-26, 0, 26].map(x => rod(x, -114, x, -88, 9))],
      ['Inverter', box(0, -135, 168, 40, 7)],
      ['Inverter coolant pump', circle(-106, -92, 15), rod(-98, -106, -84, -124, 7)],
    ],
    detail: [
      ...around(8, a => [line(polar(0, 0, 45, a - 15), polar(0, 0, 30, a - 3)), line(polar(0, 0, 45, a + 15), polar(0, 0, 30, a + 3))]).flat(), // magnets, set in a V
      ...around(24, a => [60, 66, 72].map(r => line(polar(0, 0, r, a - 3.5), polar(0, 0, r, a + 3.5)))).flat(), // wire
      ...around(8, a => circle(...polar(0, 0, 15, a), 2.5)),
      circle(122, -18, 7), circle(154, 32, 11), ...around(5, a => circle(...polar(154, 32, 21, a), 4)),
      ...every(-72, 72, 12, x => line([x, -148], [x, -124])), circle(-106, -92, 5), ...around(5, a => line(polar(-106, -92, 5, a), polar(-106, -92, 11, a + 30))),
    ],
  };
}

export function engine(p) {
  const made = electric(p) ? motorUnit(p) : p.engine === 'r2' ? rotaryEngine() : vee(p) || flat(p) ? bankEngine(p) : inlineEngine(p);
  return { key: 'engine', group: 'Power', label: 'Engine', marks: part => (/gasket|Cylinder (head|block)|housing/.test(part) ? ['leak', 'crack', 'worn'] : MACHINE), ghost: [], note: '', ...made };
}

// ---------- power: what sits around it, from above ----------
export function bay(p) {
  const turbo = p.turbo, along = p.layout !== 'across', belt = p.power === 'engine', back = behind(p), low = back ? 24 : 0; // room between the radiator and an engine at the back
  const cool = [
    ['AC condenser', box(0, 17, 162, 8, 2)],
    ['Radiator', box(0, 31, 156, 15, 3)],
    ...(turbo && !electric(p) ? [['Intercooler', box(0, 5, 110, 10, 3)]] : []),
    ['Coolant tank', box(90, 62, 28, 24)],
    ['Battery', box(-88, 88, 34, 36)],
    ['Fuse box', box(-88, 56, 34, 18)],
    ['Washer tank', box(90, 206, 28, 28)],
  ];
  const fan = (x, y, r = 14) => around(6, a => line(polar(x, y, 4, a), polar(x, y, r - 2, a + 34)));
  const shared = {
    key: 'bay', group: 'Power', marks: MACHINE, view: [-130, -14, 260, 258], labels: [['Front', 0, -3]],
    ghost: [poly([[-106, 8], [106, 8], [118, 60], [112, 234], [-112, 234], [-118, 60]], 14)],
    note: { seats: 'The engine is under the front seats.', rear: 'The engine is at the back. The radiator is at the front.', middle: 'The engine is behind the seats. The radiator is at the front.' }[p.layout] || '',
  };
  const fins = [...every(-72, 72, 6, x => line([x, 25], [x, 37])), line([-97, 76], [-91, 76]), line([-85, 76], [-79, 76]), ...[50, 56, 62].map(y => line([-100, y], [-76, y]))];
  if (electric(p)) {
    return {
      ...shared, label: 'Under the bonnet', note: '',
      parts: [
        ...cool,
        ['Cooling fan', circle(-32, 56, 15), circle(32, 56, 15)],
        ['Coolant hoses', rod(60, 42, 64, 110, 7), rod(64, 110, 52, 124, 7)],
        ['Power control unit', box(0, 116, 104, 62, 8)],
        ['AC compressor', circle(90, 124, 16)],
        ['Cabin heater', box(0, 212, 76, 26, 6)],
        ['Brake booster', circle(68, 176, 16)],
      ],
      detail: [...fins, ...fan(-32, 56), ...fan(32, 56), ...every(-40, 40, 10, x => line([x, 94], [x, 138])), circle(90, 124, 7), circle(68, 176, 7), ...every(-30, 30, 6, x => line([x, 204], [x, 220]))],
    };
  }
  // The engine from above: its outline, and where the cylinders are.
  const two = vee(p) || flat(p), count = { i3: 3, i4: 4, i5: 5, i6: 6, v6: 3, v8: 4, v12: 6, f4: 2, f6: 3, r2: 2 }[p.engine], gap = count > 4 ? 17 : count === 4 ? 23 : 27, long = count * gap + 14;
  const c = along ? [0, 128 + low] : [2, 126], rows = two ? [-(flat(p) ? 30 : 20), flat(p) ? 30 : 20] : [0], wide = two ? (flat(p) ? 100 : 76) : 46;
  const place = (a, b) => (along ? [c[0] + a, c[1] + b] : [c[0] + b, c[1] + a]); // a = across the engine, b = along it
  const slab = (a, b, w, l, r) => { const [x, y] = place(a, b); return along ? box(x, y, w, l, r) : box(x, y, l, w, r); };
  const holes = Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * gap), nose = along ? -long / 2 - 7 : long / 2 + 7;
  const inlet = -wide / 2 - 10, outlet = wide / 2 + 9; // the two sides of the engine
  return {
    ...shared, label: back ? 'Engine bay and front' : 'Engine bay',
    parts: [
      ...cool,
      ['Cooling fan', circle(-32, 55, 15), circle(32, 55, 15)],
      ['', slab(0, 0, wide, long, 7)],
      ['Radiator hoses', rod(62, 42, 66, 84, 8), rod(-62, 42, -60, 72, 8)],
      ...(two ? [] : [
        ['Intake manifold', slab(inlet, 0, 17, long - 8, 6), ...holes.map(h => slab(inlet + 11, h, 9, 9, 2))],
        ['Exhaust manifold', slab(outlet, 0, 15, long - 14, 6), ...holes.map(h => slab(outlet - 10, h, 9, 8, 2))],
      ]),
      ...(diesel(p) || p.engine === 'r2' ? [] : two ? [['Fuel rails', ...rows.map(a => slab(a, 0, 7, long - 16, 3))], ['Fuel injectors', ...rows.flatMap(a => holes.map(h => circle(...place(a + Math.sign(a) * 10, h), 4)))]]
        : [['Fuel rail', slab(inlet + 11, 0, 5, long - 12, 2)], ['Fuel injectors', ...holes.map(h => circle(...place(inlet + 18, h), 4))]]),
      ['Throttle body', along ? circle(-44, 74 + low, 10) : circle(-56, 84, 10)],
      ['Air filter', box(-88, 142, 34, 46)],
      ...(two || p.engine === 'r2' ? [['Timing cover', slab(0, nose, wide - 6, 12, 4)], ['Water pump', circle(...place(20, nose), 9)]] : []),
      ...(belt ? [
        ['Drive belt', slab(0, nose + (along ? (two ? -11 : -4) : two ? 11 : 4), 62, 8, 3)],
        ['Alternator', along ? circle(-42, 88 + low, 12) : circle(90, 98, 13)],
        ['Starter motor', along ? box(40, 196 + low / 3, 18, 34, 7) : box(-30, 196, 46, 18, 7)],
      ] : []),
      ['AC compressor', along ? circle(56, 92 + low, 13) : circle(90, 134, 15)],
      ...(turbo ? [['Turbocharger', along ? circle(66, 128 + low, 15) : circle(-60, 172, 15)]] : []),
      ...(hybrid(p) ? [['Power control unit', along ? box(88, 160, 32, 46, 5) : box(-88, 198, 34, 40, 5)]] : []),
      ['Brake booster', along ? circle(62, 212, 13) : circle(54, 208, 15)],
      ['Engine mounts', ...(along ? [box(-wide / 2 - 14, 186 + low / 2, 18, 16), box(wide / 2 + 14, 172 + low / 2, 14, 14)] : [box(10, 210, 20, 16), box(-42, 76, 18, 14)])],
      ...(p.gas ? [['Gas regulator', box(90, 176, 28, 22)]] : []),
    ],
    detail: [
      ...fins, ...fan(-32, 55), ...fan(32, 55), ...every(126, 158, 6, y => line([-102, y], [-74, y])),
      ...rows.flatMap(a => holes.map(h => circle(...place(a, h), gap / 2 - 3.5))),
      along ? line([-44, 84 + low], [-60, 112 + low], [-71, 130]) : line([-64, 92], [-71, 124]), // air pipe
      along ? circle(62, 212, 6) : circle(54, 208, 6),
      ...(turbo ? [along ? circle(66, 128 + low, 7) : circle(-60, 172, 7)] : []),
      ...(back ? [line([-112, 76], [-60, 84], [0, 74], [60, 84], [112, 76])] : []), // a break line: the cabin is between the two halves
    ],
  };
}

// ---------- power: the electric side of a hybrid ----------
export function hybridSystem(p) {
  const windings = (x, y, outer, inner, count) => around(count, a => line(polar(x, y, inner, a), polar(x, y, outer, a)));
  return {
    key: 'hybrid', group: 'Power', label: 'Hybrid system', marks: MACHINE, view: [-164, -112, 352, 212], labels: [],
    note: 'Orange cables carry high voltage. Take out the service plug before touching them.',
    ghost: [poly([[-154, -38], [60, -38], [64, 64], [-148, 70]], 26)],
    parts: [
      ['High-voltage cables', rod(-112, -62, -112, -18, 7), rod(10, -62, 10, -22, 7), rod(24, -76, 96, -76, 7), rod(96, -76, 96, -36, 7)],
      ['Generator', ring(-112, 16, 35, 15)],
      ['Power split gears', gear(-50, 16, 27, 24, 3) + circle(-50, 16, 20), ...around(3, a => gear(...polar(-50, 16, 13, a), 7, 9, 2)), gear(-50, 16, 7, 9, 2)],
      ['Drive motor', ring(18, 16, 39, 17)],
      ['Hybrid inverter', box(-50, -76, 152, 32, 6)],
      ['Inverter coolant pump', circle(-144, -76, 11)],
      ['Hybrid battery', box(134, 4, 92, 78, 7)],
      ['Service plug', box(146, -52, 24, 16, 4)],
      ['Battery cooling fan', circle(134, 70, 20)],
      ...(plugIn(p) ? [['On-board charger', box(146, -86, 58, 24, 5)], ['Charging port', circle(104, -94, 10)]] : []),
    ],
    detail: [
      ...windings(-112, 16, 32, 22, 18), circle(-112, 16, 20), circle(-112, 16, 8), ...windings(18, 16, 36, 24, 24), circle(18, 16, 22), circle(18, 16, 9), line([-97, 16], [-77, 16]), line([-23, 16], [1, 16]),
      ...every(98, 170, 9, x => line([x, -28], [x, 36])), line([94, -28], [174, -28]), ...every(-116, 16, 12, x => line([x, -86], [x, -66])),
      circle(134, 70, 5), ...around(7, a => line(polar(134, 70, 5, a), polar(134, 70, 16, a + 30))), circle(-144, -76, 4),
      ...(plugIn(p) ? around(5, a => circle(...polar(104, -94, 5, a), 1.2)) : []),
    ],
  };
}

// ---------- from underneath ----------
const FLOOR = poly([[-72, 6], [72, 6], [88, 40], [88, 360], [72, 396], [-72, 396], [-88, 360], [-88, 40]], 18);
const tyres = ([front, rear]) => ['', ...[-76, 76].flatMap(x => [front, rear].map(y => box(x, y, 24, 58, 7)))];
const treads = wheels => [-76, 76].flatMap(x => wheels.flatMap(y => [-20, -12, -4, 4, 12, 20].map(t => line([x - 8, y + t], [x + 8, y + t]))));
const underside = { view: [-104, -18, 208, 424], labels: [['Front', 0, -4]], ghost: [FLOOR], note: '' };
const ENGINE_AT = { across: f => [0, f - 22, 84, 32], lengthways: f => [0, f - 24, 44, 66], seats: f => [0, f + 22, 44, 66], middle: (f, r) => [0, r - 54, 60, 50], rear: (f, r) => [0, r + 46, 66, 44] };

export function drivetrain(p) {
  const { wheels } = shapeOf(p), [f, r] = wheels, all = p.drive === 'all', front = p.drive !== 'rear', rear = p.drive !== 'front', solid = ['leaf', 'coil'].includes(p.rear);
  const shared = { ...underside, key: 'drivetrain', group: 'Power', marks: MACHINE };
  const shaft = (at, s, from = 22) => [rod(s * from, at, s * 62, at, 7), rod(s * (from + 2), at, s * (from + 12), at, 14), rod(s * 51, at, s * 61, at, 14)]; // with its rubber boots
  const boots = at => sides(s => [26, 30, 54, 58].map(x => line([s * x, at - 6], [s * x, at + 6])));
  if (electric(p)) return battery(p, shared, shaft, boots);

  const [ex, ey, ew, eh] = ENGINE_AT[p.layout](f, r), engineBox = ['', box(ex, ey, ew, eh, 7)], across = p.layout === 'across', back = behind(p);
  const label = all ? 'Gearbox and 4WD' : 'Gearbox';
  const axleShafts = solid ? [['Rear axle', rod(-62, r, -17, r, 13), rod(17, r, 62, r, 13)]] : both('rear drive shaft', s => shaft(r, s));
  const cogs = (x, y, w, h) => every(y - h / 2 + 7, y + h / 2 - 7, 8, c => line([x - w / 2 + 5, c], [x + w / 2 - 5, c]));
  const joint = (x, y) => [line([x - 5, y - 4], [x + 5, y + 4]), line([x + 5, y - 4], [x - 5, y + 4])];
  if (across) {
    const engineAt = ['', box(26, f - 22, 62, 32, 7)], start = f + 46, end = r - 30, mid = (start + end) / 2;
    return {
      ...shared, label,
      parts: [
        tyres(wheels), engineAt,
        ['Gearbox', box(-31, f - 21, 34, 42, 8)], ['Clutch or torque converter', box(-9, f - 21, 8, 40, 3)],
        ['Gear linkage', rod(-34, f + 32, -20, f + 88, 6)],
        ...both('drive shaft', s => (s < 0 ? [rod(-24, f + 8, -62, f, 7), rod(-28, f + 7, -37, f + 5, 14), rod(-51, f + 2, -61, f, 14)] : [rod(-16, f + 8, 62, f, 7), rod(-12, f + 8, -2, f + 7, 14), rod(51, f + 2, 61, f, 14)])),
        ...(all ? [
          ['Transfer case', box(8, f + 24, 30, 22, 6)],
          ['Propeller shaft', rod(8, start, 4, mid - 8, 9), rod(4, mid + 8, 0, end, 9)], ['Centre bearing', box(4, mid, 26, 13, 4)],
          ['Rear coupling', box(0, r - 24, 24, 16, 5)], ['Rear differential', circle(0, r, 18)], ...both('rear drive shaft', s => shaft(r, s)),
        ] : []),
      ],
      detail: [...treads(wheels), ...cogs(-31, f - 21, 34, 42), circle(-31, f + 6, 5), ...[0, 1, 2, 3].map(i => circle(6 + i * 14, f - 22, 5)),
        ...(all ? [...joint(8, start + 2), ...joint(0, end - 2), circle(0, r, 9), ...boots(r)] : [])],
    };
  }
  if (back) {
    const g = p.layout === 'rear' ? r + 2 : r - 2;
    return {
      ...shared, label, note: 'The gearbox is next to the engine, between the back wheels.',
      parts: [
        tyres(wheels), engineBox, ['Clutch or torque converter', p.layout === 'rear' ? box(0, r + 19, 46, 8, 3) : box(0, r - 24, 46, 8, 3)],
        ['Gearbox', p.layout === 'rear' ? poly([[-22, r + 12], [22, r + 12], [14, r - 60], [-14, r - 60]], 7) : poly([[-22, r - 18], [22, r - 18], [14, r + 56], [-14, r + 56]], 7)],
        ['Gear linkage', rod(0, r - 96, 0, r - 190, 6)], ...both('rear drive shaft', s => shaft(g, s, 20)),
        ...(all ? [['Front propeller shaft', rod(18, r - 70, 6, f + 26, 8)], ['Front differential', circle(0, f, 15)], ...both('drive shaft', s => shaft(f, s))] : []),
      ],
      detail: [...treads(wheels), ...boots(g), ...cogs(0, p.layout === 'rear' ? r - 26 : r + 18, 34, 62)],
    };
  }
  const bell = ey + eh / 2, gear0 = bell + 10, gear1 = gear0 + 62, off = all ? 27 : 0, start = gear1 + off + 6, split = r - start > 150, mid = (start + r) / 2;
  return {
    ...shared, label,
    parts: [
      tyres(wheels), engineBox,
      ['Clutch or torque converter', poly([[-25, bell + 1], [25, bell + 1], [20, gear0], [-20, gear0]], 3)],
      ['Gearbox', poly([[-20, gear0 + 2], [20, gear0 + 2], [12, gear1], [-12, gear1]], 6)],
      ...(all ? [['Transfer case', poly([[-34, gear1 + 2], [14, gear1 + 2], [14, gear1 + 27], [-34, gear1 + 27]], 7)],
        ['Front propeller shaft', rod(-27, gear1, -27, f + 20, 8)], ['Front differential', circle(-27, f + 4, 15)],
        ...both('drive shaft', s => (s < 0 ? [rod(-42, f + 4, -62, f, 7), rod(-50, f + 3, -60, f, 14)] : [rod(-12, f + 4, 62, f, 7), rod(-9, f + 4, 1, f + 4, 14), rod(50, f + 1, 60, f, 14)]))] : []),
      ...(split ? [['Propeller shaft', rod(0, start, 0, mid - 9, 10), rod(0, mid + 9, 0, r - 21, 10)], ['Centre bearing', box(0, mid, 30, 14, 4)]] : [['Propeller shaft', rod(0, start, 0, r - 21, 10)]]),
      ...axleShafts, ['Rear differential', circle(0, r, 19)],
    ],
    detail: [...treads(wheels), ...cogs(0, (gear0 + gear1) / 2, 30, 56), ...joint(0, start + 4), ...joint(0, r - 26), circle(0, r, 10), ...(solid ? [] : boots(r)), ...(all ? [circle(-27, f + 4, 7), circle(-27, gear1 + 15, 7)] : [])],
  };
}

// The pack under the floor of an electric car, or the tanks and fuel cell of a hydrogen one.
function battery(p, shared, shaft, boots) {
  const { wheels } = shapeOf(p), [f, r] = wheels, top = f + 52, end = r - 44, tall = end - top, rows = 6, step = (tall - 14) / rows;
  const front = p.drive !== 'rear', rear = p.drive !== 'front';
  const drive = [
    ...(front ? both('drive shaft', s => shaft(f, s)) : []), ...(rear ? both('rear drive shaft', s => shaft(r, s)) : []),
    ['', ...(front ? [box(0, f, 42, 38, 10)] : []), ...(rear ? [box(0, r, 42, 38, 10)] : [])],
  ];
  if (p.cell) {
    return {
      ...shared, label: 'Fuel cell and tanks',
      parts: [tyres(wheels), ...drive, ['High-voltage cables', rod(-34, f + 26, -34, r - 20, 6)], ['Fuel cell stack', box(4, f + 50, 64, 44, 6)], ['Hydrogen tanks', box(6, (f + r) / 2 + 14, 40, 112, 19), rod(-54, r - 48, 54, r - 48, 30), rod(-46, r + 44, 46, r + 44, 28)],
        ['Battery modules', box(0, r + 72, 84, 16, 4)], ['Hydrogen filler', circle(70, r - 66, 9)]],
      detail: [...treads(wheels), ...boots(front ? f : r), ...every(-20, 28, 6, x => line([x, f + 34], [x, f + 66])), line([-10, (f + r) / 2 - 32], [22, (f + r) / 2 - 32])],
    };
  }
  return {
    ...shared, label: 'Battery and charging',
    parts: [
      tyres(wheels), ...drive,
      ['Battery case', box(0, (top + end) / 2, 148, tall, 12)],
      ['Battery cooling pipes', box(0, (top + end) / 2, 9, tall - 16, 4), ...Array.from({ length: rows - 1 }, (_, i) => box(0, top + 7 + step * (i + 1), 128, 4, 2))],
      ['Battery modules', ...Array.from({ length: rows }, (_, i) => [-1, 1].map(s => box(s * 36, top + 7 + step * (i + 0.5), 58, step - 7, 4))).flat()],
      ['Battery control unit', box(-28, f + 36, 46, 20, 4)],
      ['High-voltage cables', rod(10, f + 20, 10, top + 2, 7), ...(rear ? [rod(10, end - 2, 10, r - 18, 7)] : [])],
      ['Service plug', box(38, f + 38, 22, 15, 4)],
      ['On-board charger', box(0, r + 42, 76, 30, 6)],
      ['Charging port', circle(-76, r - 44 > end - 10 ? r + 46 : r - 44, 11)],
    ],
    detail: [...treads(wheels), ...(front ? boots(f) : []), ...(rear ? boots(r) : []),
      ...Array.from({ length: rows }, (_, i) => [-1, 1].flatMap(s => every(-22, 22, 11, x => line([s * 36 + x, top + 13 + step * i], [s * 36 + x, top + step * (i + 1)])))).flat(),
      ...around(5, a => circle(...polar(-76, r + 46, 5, a), 1.3)), ...every(-30, 30, 10, x => line([x, r + 32], [x, r + 52]))],
  };
}

export function exhaust(p) {
  const { wheels } = shapeOf(p), [f, r] = wheels, [, ey, ew, eh] = ENGINE_AT[p.layout](f, r), twin = (vee(p) || flat(p)) && p.layout !== 'across';
  const back = behind(p), down = ey + eh / 2 + (p.layout === 'across' ? 4 : -18), xs = twin && !back ? [-36, 36] : [36], filter = diesel(p);
  const cat = back ? r + 50 : Math.max(down + 44, f + 30), after = cat + (filter ? 64 : 26), muffler = r + 54;
  const tank = back ? f + 60 : Math.min(r - 64, 270);
  return {
    ...underside, key: 'exhaust', group: 'Underneath', label: p.power === 'engine' || hybrid(p) ? 'Exhaust and fuel' : 'Exhaust', marks: ['leak', 'noise', 'rust', 'loose', 'not working'],
    parts: [
      tyres(wheels), ['', box(0, ey, ew, eh, 7)],
      ...(back ? [
        ['Catalytic converter', ...[-1, 1].map(s => box(s * 48, r + 42, 18, 30, 8))], ['Exhaust pipe', ...[-1, 1].map(s => rod(s * 48, r + 58, s * 40, r + 74, 7))],
        ['Oxygen sensors', circle(-48, r + 22, 5), circle(48, r + 22, 5)], ['Silencer', box(0, r + 80, 96, 16, 7)],
      ] : [
        ['Front pipe', ...xs.map(x => rod(x * 0.72, down, x, cat - 18, 9))],
        ['Oxygen sensors', ...xs.flatMap(x => [circle(x + 9, cat - 27, 5), circle(x + 11, cat + 24, 5)])],
        ['Catalytic converter', ...xs.map(x => box(x, cat, 20, 36, 9))],
        ...(filter ? [['Particulate filter', ...xs.map(x => box(x, cat + 42, 22, 38, 9))]] : []),
        ['Exhaust pipe', ...(twin ? [rod(-36, after, 0, after + 44, 9), rod(36, after, 4, after + 40, 9), rod(2, after + 44, 30, r - 24, 9), rod(30, r - 24, 36, muffler - 22, 9)] : [rod(36, after, 36, muffler - 22, 9)])],
        ['Heat shield', box(twin ? 58 : 60, cat + 8, 10, 54, 4)],
        ['Silencer', box(36, muffler, 34, 46, 11)],
        ['Tailpipe', rod(44, muffler + 24, 46, 399, 9)],
      ]),
      ['Fuel tank', poly([[-66, tank - 34], [twin || back ? 20 : 16, tank - 34], [twin || back ? 20 : 16, tank + 26], [-52, tank + 34], [-66, tank + 20]], 12)],
      ['Fuel pump', circle(-26, tank - 4, 12)],
      ['Fuel lines', back ? rod(-50, tank + 40, -50, r - 40, 5) : rod(-50, tank - 38, -50, f + 44, 5)],
      ...(filter ? [['Fuel filter', box(-50, (tank + f) / 2 + 6, 17, 30, 7)]] : []),
      ...(p.gas ? [['Gas cylinder', rod(-52, r + 54, 8, r + 54, 32)]] : []),
    ],
    detail: [...treads(wheels), ...(back ? [] : xs.flatMap(x => [...every(cat - 10, cat + 10, 5, y => line([x - 7, y], [x + 7, y]))])), ...(filter && !back ? xs.flatMap(x => every(-7, 7, 4.5, c => line([x + c, cat + 28], [x + c, cat + 56]))) : []),
      circle(-26, tank - 4, 5), line([-56, tank + 12], [8, tank + 12]), ...(back ? [] : [line([24, muffler - 8], [48, muffler - 8]), line([24, muffler + 8], [48, muffler + 8])]), ...(p.gas ? [line([-34, r + 39], [-34, r + 69]), line([-10, r + 39], [-10, r + 69])] : [])],
  };
}

// The ladder frame of a pickup or an off-roader.
export function frame(p) {
  const { wheels } = shapeOf(p), [f, r] = wheels;
  const rail = s => [poly([[s * 26, 14], [s * 34, 14], [s * 34, f + 34], [s * 46, f + 66], [s * 46, r - 58], [s * 37, r - 28], [s * 37, 390], [s * 29, 390], [s * 29, r - 30], [s * 38, r - 60], [s * 38, f + 68], [s * 26, f + 36]], 3)];
  const mounts = [[30, f - 34], [42, f + 82], [42, (f + r) / 2 + 8], [42, r - 72], [33, r + 34]];
  return {
    ...underside, key: 'frame', group: 'Underneath', label: 'Chassis frame', marks: ['rust', 'crack', 'bent', 'loose', 'missing'],
    parts: [
      tyres(wheels),
      ['Front crossmember', box(0, f - 4, 54, 16, 4)],
      ['Gearbox crossmember', box(0, f + 104, 78, 13, 4)],
      ['Middle crossmember', box(0, (f + r) / 2 + 34, 78, 12, 4)],
      ['Rear crossmember', box(0, r + 8, 60, 13, 4)],
      ['End crossmember', box(0, 382, 60, 12, 4)],
      ...both('frame rail', rail),
      ['Body mounts', ...mounts.flatMap(([x, y]) => [circle(-x, y, 5.5), circle(x, y, 5.5)])],
      ['Skid plate', poly([[-22, f + 14], [22, f + 14], [18, f + 56], [-18, f + 56]], 6)],
      ['Front tow hook', rod(-30, 12, -30, -2, 7)],
      ['Tow bar', poly([[-8, 388], [8, 388], [5, 402], [-5, 402]], 3)],
      ...(p.body === 'pickup' ? [['Spare wheel', circle(0, r + 42, 24)]] : []),
    ],
    detail: [...treads(wheels), ...mounts.flatMap(([x, y]) => [circle(-x, y, 2), circle(x, y, 2)]), ...sides(s => every(f + 78, r - 66, 22, y => circle(s * 42, y + 6, 1.6))), ...[f + 26, f + 34, f + 42].map(y => line([-14, y], [14, y])),
      ...(p.body === 'pickup' ? [circle(0, r + 42, 12), ...around(5, a => circle(...polar(0, r + 42, 6, a), 1.5))] : [])],
  };
}

// The axles seen from the front of the vehicle, so the springs can be seen standing up.
export function suspension(p) {
  const R = 196, wheel = y => sides(s => [box(s * 118, y, 30, 100, 9)]), marks = ['noise', 'worn', 'leak', 'loose', 'bent'];
  const tread = y => sides(s => every(y - 40, y + 40, 10, t => line([s * 118 - 11, t], [s * 118 + 11, t])));
  const damper = (x1, y1, x2, y2) => [rod(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2, 12), rod((x1 + x2) / 2, (y1 + y2) / 2, x2, y2, 5)];
  const wish = p.front === 'wishbone', leaf = p.rear === 'leaf', solid = leaf || p.rear === 'coil';
  const springs = [], spring = (x1, y1, x2, y2, w) => { springs.push(coil(x1, y1, x2, y2, w - 3)); return rod(x1, y1, x2, y2, w); };
  const parts = [
    ['', ...wheel(0), ...wheel(R), ...sides(s => [box(s * 97, 0, 10, 44, 4), ...(solid ? [] : [box(s * 97, R, 10, 44, 4)])])],
    ['Front subframe', poly([[-36, 28], [36, 28], [30, 48], [-30, 48]], 6)],
    ['Front stabiliser bar', rod(-62, 58, 62, 58, 7), ...[-1, 1].map(s => rod(s * 62, 58, s * 76, 40, 7))],
    ...(wish ? [
      ...both('upper arm', s => rod(s * 40, -38, s * 92, -24, 9)),
      ...both('lower arm', s => rod(s * 32, 36, s * 94, 26, 11)),
      ...both('front spring', s => spring(s * 68, 14, s * 60, -62, 32)),
      ...both('front shock absorber', s => damper(s * 72, 30, s * 58, -84)),
    ] : [
      ...both('lower arm', s => rod(s * 32, 38, s * 94, 30, 11)),
      ...both('front strut', s => damper(s * 88, 10, s * 72, -88)),
      ...both('front spring', s => spring(s * 82, -24, s * 72, -82, 32)),
      ...both('strut top mount', s => box(s * 71, -90, 42, 9, 4)),
    ]),
    ...both('lower ball joint', s => circle(s * 94, wish ? 26 : 30, 6.5)),
    ['Steering rack', rod(-46, 12, 46, 12, 12)],
    ...both('tie rod', s => rod(s * 48, 12, s * 92, 8, 7)),
    ['Steering column', rod(24, 2, 38, -58, 8)],
    [p.power === 'engine' && (p.frame || p.layout === 'seats') ? 'Power steering pump' : 'Power steering motor', circle(-22, -4, 11)],
  ];
  const detail = [...tread(0), ...tread(R), ...sides(s => every(38, 46, 4, x => line([s * x, 6], [s * x, 18]))), circle(-22, -4, 4)];
  const shocks = both('rear shock absorber', s => (solid ? damper(s * 66, R + 10, s * 48, R - 66) : damper(s * 88, R + 18, s * 78, R - 64)));
  if (solid) {
    parts.push(['Rear axle housing', rod(-98, R, -20, R, 15), rod(20, R, 98, R, 15)], ['', circle(0, R, 24)], ...shocks);
    detail.push(circle(0, R, 15), ...around(8, a => circle(...polar(0, R, 20, a), 1.6)));
  }
  if (leaf) {
    const y = R + 92, leaves = s => [0, 1, 2, 3].map(i => { const w = 62 - i * 14, x = s * 74; return `M${n(x - w)} ${n(y - 12 + i * 1.5 + (62 - w) * 0.24)}Q${x} ${n(y + 12 + i * 6)} ${n(x + w)} ${n(y - 12 + i * 1.5 + (62 - w) * 0.24)}L${n(x + w)} ${n(y - 7 + i * 1.5 + (62 - w) * 0.24)}Q${x} ${n(y + 18 + i * 6)} ${n(x - w)} ${n(y - 7 + i * 1.5 + (62 - w) * 0.24)}Z`; });
    parts.push(...both('rear leaf spring', leaves), ...both('spring shackle', s => rod(s * 74 + 62, y - 10, s * 74 + 66, y - 30, 7)), ...both('spring U-bolts', s => [box(s * 74 - 11, y + 9, 5, 40, 2), box(s * 74 + 11, y + 9, 5, 40, 2)]), ['', ...[-74, 74].map(x => circle(x, y - 9, 10))]);
  } else if (p.rear === 'coil') {
    parts.push(...both('rear spring', s => spring(s * 82, R - 10, s * 82, R - 66, 30)), ...both('rear arm', s => rod(s * 82, R + 12, s * 70, R + 42, 9)), ['Panhard rod', rod(-76, R - 14, 62, R - 34, 7)]);
  } else if (p.rear === 'links') {
    parts.push(['Rear subframe', poly([[-34, R - 22], [34, R - 22], [30, R + 34], [-30, R + 34]], 8)], ...both('rear upper arm', s => rod(s * 36, R - 18, s * 94, R - 20, 8)), ...both('rear arm', s => rod(s * 34, R + 26, s * 94, R + 20, 11)),
      ...both('rear spring', s => spring(s * 58, R + 18, s * 58, R - 54, 28)), ...shocks, ['Rear stabiliser bar', rod(-60, R + 50, 60, R + 50, 6), ...[-1, 1].map(s => rod(s * 60, R + 50, s * 74, R + 28, 6))]);
  } else {
    parts.push(['Rear axle beam', poly([[-90, R + 2], [90, R + 2], [84, R + 18], [-84, R + 18]], 7)], ...both('trailing arm', s => box(s * 82, R + 2, 15, 40, 6)), ...both('rear spring', s => spring(s * 56, R + 2, s * 56, R - 56, 30)), ...shocks);
  }
  return {
    key: 'suspension', group: 'Underneath', label: 'Suspension and steering', marks, note: '', ghost: [],
    view: [-152, -112, 304, leaf ? 452 : 380], labels: [['Front axle', 0, -98], ['Rear axle', 0, R - 82], ...(leaf ? [['Left spring, from the side', -74, R + 142], ['Right spring, from the side', 74, R + 142]] : [])],
    parts, detail: [...detail, ...springs],
  };
}

// The four wheels seen face on, with the brake inside each.
export function brakes(p) {
  const at = { front: 44, rear: 316 }, X = 98, drum = p.brakes === 'drum', spare = p.body !== 'pickup' && !electric(p);
  const arc = (x, y, r, w, from, to) => { const steps = Array.from({ length: 9 }, (_, i) => from + (to - from) * i / 8); return outline([...steps.map(a => polar(x, y, r + w / 2, a)), ...steps.reverse().map(a => polar(x, y, r - w / 2, a))]); };
  const corner = end => {
    const y = at[end], drums = drum && end === 'rear';
    return [
      ...both(`${end} wheel`, s => ring(s * X, y, 62, 47)),
      ...(drums ? [
        ...both(`${end} brake drum`, s => ring(s * X, y, 41, 34)),
        ...both(`${end} brake shoes`, s => [arc(s * X, y, 28, 9, 18, 162), arc(s * X, y, 28, 9, 198, 342)]),
        ...both(`${end} wheel cylinder`, s => box(s * X, y - 27, 18, 9, 3)),
      ] : [
        ...both(`${end} brake disc`, s => ring(s * X, y, 39, 17)),
        ...both(`${end} brake pads`, s => arc(s * X, y, 30, 12, s * 62, s * 118)),
        ...both(`${end} brake caliper`, s => arc(s * X, y, 41, 9, s * 54, s * 126)),
      ]),
      ...both(`${end} wheel bearing`, s => ring(s * X, y, 15, 6)),
    ];
  };
  const corners = ['front', 'rear'].flatMap(end => [-X, X].map(x => [x, at[end], drum && end === 'rear']));
  return {
    key: 'brakes', group: 'Underneath', label: 'Brakes and wheels', marks: part => (WHEEL.test(part) ? ['scratch', 'dent', 'worn', 'punctured', 'missing'] : ['worn', 'noise', 'leak', 'not working']), note: '',
    view: [-170, -44, 340, 434], labels: [['Front', 0, -26], ['Left', -X, 180], ['Right', X, 180]], ghost: [],
    parts: [
      ['Front brake pipes', rod(-22, 84, -48, 68, 6), rod(22, 84, 48, 68, 6)],
      ['Rear brake pipes', rod(0, 122, 0, 262, 6), rod(0, 262, -50, 290, 6), rod(0, 262, 50, 290, 6)],
      ['Brake master cylinder', box(20, 62, 30, 20, 5), circle(20, 42, 14)],
      ['ABS unit', box(0, 102, 46, 34, 5)],
      ['Parking brake', box(18, 190, 11, 58, 5), box(18, 222, 20, 12, 4)],
      ...corner('front'), ...corner('rear'),
      ...(spare ? [['Spare wheel', ring(0, 346, 34, 20)]] : []),
    ],
    detail: [
      ...corners.flatMap(([x, y, drums]) => [...around(24, a => line(polar(x, y, 56, a), polar(x, y, 62, a + 4))), circle(x, y, 51), ...around(5, a => circle(...polar(x, y, 10.5, a), 1.6)),
        ...(drums ? [line([x - 17, y - 8], [x + 17, y - 8]), line([x - 15, y + 10], [x + 15, y + 10])] : around(18, a => circle(...polar(x, y, a % 40 ? 23 : 35, a), 1.2)))]),
      ...every(-16, 16, 8, x => circle(x, 94, 1.8)), ...(spare ? [...around(5, a => line(polar(0, 346, 5, a), polar(0, 346, 20, a))), circle(0, 346, 5)] : []),
    ],
  };
}

// ---------- inside ----------
export function cabin(p) {
  const van = p.body === 'van' && p.rows > 2, captain = p.body === 'minivan', back = p.rows - 1, word = ['Second', 'Third', 'Fourth'], load = p.body !== 'pickup';
  const rowAt = i => 196 + i * 62, floor = back ? rowAt(back - 1) + 38 : 172, bottom = floor + (load ? 54 : 6);
  const seat = (x, y, w = 44) => [box(x, y - 6, w, 34, 8), box(x, y + 17, w - 2, 13, 6), box(x, y + 25, Math.min(w - 16, 24), 8, 4)]; // cushion, backrest, headrest
  const bench = (x, y, w, heads) => [box(x, y - 6, w, 34, 8), box(x, y + 17, w - 2, 13, 6), ...heads.map(h => box(x + h, y + 25, 22, 8, 4))];
  const row = i => (back === 1 ? ['Rear seats', ...bench(0, rowAt(0), 130, [-42, 0, 42])]
    : captain && i === 0 ? ['Second row seats', ...seat(-38, rowAt(0), 50), ...seat(38, rowAt(0), 50)]
      : [`${word[i]} row seats`, ...(van && i < back - 1 ? bench(16, rowAt(i), 98, [-30, 0, 30]) : bench(0, rowAt(i), 130, [-42, 0, 42]))]);
  const all = Array.from({ length: back }, (_, i) => i), belts = y => [-75, 75].map(x => box(x, y, 9, 34, 3));
  return {
    key: 'interior', group: 'Inside', label: 'Cabin', marks: CABIN, note: '',
    view: [-104, -16, 208, bottom + 30], labels: [['Front', 0, -2]],
    ghost: [poly([[-78, 6], [78, 6], [92, 40], [90, bottom + 6], [-90, bottom + 6], [-92, 40]], 16)],
    parts: [
      ['', poly([[-74, 14], [74, 14], [78, 46], [-78, 46]], 8), circle(40, 62, 17)],
      ['Centre console', box(0, 104, 24, 96, 7)],
      ['Passenger footwell mat', box(-42, 76, 42, 38)], ['Driver footwell mat', box(42, 92, 42, 22)],
      ['Passenger seat', ...seat(-42, 134)], ['Driver seat', ...seat(42, 134)],
      ['Front seat belts', ...belts(138)],
      ...both('door trim', s => box(s * 83, 88, 9, 60, 3)),
      ...all.map(row),
      ...(back ? [['Rear seat belts', ...all.flatMap(i => belts(rowAt(i)))], ...(p.body === 'car' && p.rows === 1 ? [] : both(p.slide === 'both' ? 'sliding door trim' : 'rear door trim', s => box(s * 84, rowAt(0) - 2, 7, 22, 3)))] : []),
      ['Roof lining and lights', box(0, 34, 30, 10, 3)],
      ...(load ? [[p.body === 'car' ? 'Boot floor' : 'Load area', box(0, floor + 26, 142, 40, 7)]] : []),
    ],
    detail: [
      circle(40, 62, 11), line([29, 62], [51, 62]), circle(0, 78, 6), line([0, 78], [0, 92]), line([-7, 120], [7, 120]),
      ...[-42, 42].flatMap(x => [line([x - 12, 114], [x - 12, 140]), line([x + 12, 114], [x + 12, 140])]), // stitching
      ...all.flatMap(i => (captain && i === 0 ? [-38, 38] : van && i < back - 1 ? [-17, 16, 49] : [-42, 0, 42]).map(x => line([x - 9, rowAt(i) - 14], [x - 9, rowAt(i) + 6]))),
      ...(load ? every(-56, 56, 16, x => line([x, floor + 14], [x, floor + 38])) : []),
    ],
  };
}

// The dashboard, as the driver sees it. The wheel is on the right.
export function dashboard(p) {
  const W = 78, manual = p.power === 'engine';
  return {
    key: 'dashboard', group: 'Inside', label: 'Dashboard', marks: part => (/belt|Pedals/.test(part) ? CABIN : ['scratch', 'crack', 'broken', 'missing', 'not working']), note: '',
    view: [-172, -94, 344, 216], labels: [],
    ghost: [poly([[-164, -62], [164, -62], [168, 30], [120, 62], [38, 62], [34, 112], [-34, 112], [-38, 62], [-120, 62], [-168, 30]], 16)],
    parts: [
      ['Dashboard top', poly([[-160, -70], [160, -70], [164, -46], [-164, -46]], 9)],
      ['Instrument cluster', poly([[W - 46, -40], [W - 34, -66], [W + 34, -66], [W + 46, -40], [W + 40, -16], [W - 40, -16]], 9)],
      ['Passenger airbag', box(-92, -30, 84, 18, 5)],
      ['Glove box', poly([[-136, -6], [-48, -6], [-52, 38], [-126, 38]], 7)],
      ['Screen and radio', box(0, -20, 62, 42, 5)],
      ['Air vents', box(-148, -28, 20, 24, 4), box(-22, -52, 30, 11, 3), box(18, -52, 26, 11, 3), box(148, -28, 20, 24, 4)],
      ['AC controls', box(0, 22, 62, 22, 5)],
      ['Gear lever', box(0, 78, 26, 42, 8), circle(0, 64, 10)],
      ['Indicator stalk', rod(W + 30, 0, W + 62, -12, 7)],
      ['Wiper stalk', rod(W - 30, 0, W - 62, -12, 7)],
      ['Steering wheel', ring(W, 14, 47, 37), rod(W - 38, 14, W - 16, 14, 10), rod(W + 16, 14, W + 38, 14, 10), rod(W, 30, W, 52, 10)],
      ['Horn and driver airbag', circle(W, 14, 19)],
      [electric(p) || hybrid(p) ? 'Start button' : 'Ignition switch', circle(W + 62, 22, 8)],
      ['Window switches', box(156, 22, 18, 30, 4)],
      ['Pedals', ...(manual ? [box(W - 30, 88, 15, 20, 3)] : []), box(W - 4, 88, 20, 20, 3), box(W + 26, 86, 12, 30, 3)],
    ],
    detail: [
      circle(W - 20, -44, 13), circle(W + 20, -44, 13), line([W - 20, -44], [W - 28, -51]), line([W + 20, -44], [W + 24, -54]), ...around(8, a => line(polar(W - 20, -44, 10, a), polar(W - 20, -44, 13, a))), ...around(8, a => line(polar(W + 20, -44, 10, a), polar(W + 20, -44, 13, a))),
      ...[-18, 0, 18].map(x => circle(x, 22, 6)), box(0, -23, 50, 28, 2), ...[-18, -9, 0, 9, 18].map(x => circle(x, -4, 1.5)),
      ...[-148, 148].flatMap(x => [-35, -28, -21].map(y => line([x - 7, y], [x + 7, y]))), ...[-32, -22, -12, 10, 18, 26].map(x => line([x, -55], [x, -49])),
      line([-98, 2], [-82, 2]), ...[14, 22, 30].map(y => line([150, y], [162, y])), line([0, 76], [0, 94]), ...[82, 88, 94].map(y => line([W - 11, y], [W + 3, y])),
    ],
  };
}
