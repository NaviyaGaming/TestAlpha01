import test from 'node:test';
import assert from 'node:assert/strict';
import { CHECKS, DRIVES, ENGINES, FAULTS, SHOWN_FROM, checksFor, classify, diagnose, engineText, infer } from './vehicle-expert.js';
import { GROUPS, marksFor, namesOn, partsOf, sectionsFor } from './vehicle-parts.js';
import { fuels, vehicleTypes } from './catalogue.js';
import { CONCERNS, RATINGS, SKILLS } from './workshop-rules.js';

const profile = (make, model, year, type, fuel = 'Petrol', set) => classify({ make, model, year, type, fuel }, set).profile;
const parts = p => [...partsOf(sectionsFor(p)).keys()];

// Every shape the rules can produce: real models for the rare ones, then every engine and drive on every type and fuel.
const REAL = [['Mazda', 'RX-8', 2006, 'car'], ['Porsche', '911', 2018, 'car'], ['Porsche', 'Boxster', 2018, 'car'], ['Mazda', 'MX-5', 2015, 'car'], ['Suzuki', 'Every', 2018, 'van'], ['Suzuki', 'Alto', 2014, 'car'],
  ['Toyota', 'Prado', 2018, 'suv', 'Diesel'], ['Nissan', 'Navara', 2018, 'pickup', 'Diesel'], ['Ford', 'Maverick', 2022, 'pickup'], ['Toyota', 'Mirai', 2020, 'car', 'Hydrogen'], ['BMW', '320', 2016, 'car', 'Diesel'], ['Subaru', 'Forester', 2015, 'suv']].map(v => profile(...v));
const EVERY = [...REAL, ...vehicleTypes.flatMap(type => [...fuels, undefined].flatMap(fuel => Object.keys(ENGINES).flatMap(engine => Object.keys(DRIVES).map(drive => classify({ type, fuel }, { engine, drive }).profile))))];

test('the first rule that fits wins, later ones only fill in what is missing, and each fact keeps its reason', () => {
  const rules = [
    { then: { legs: 2 }, when: f => f.kind === 'bird', why: 'birds have two legs' },
    { then: { legs: 4, tail: true }, when: f => f.kind, why: 'most animals do' },
    { then: { fast: true }, when: f => f.legs === 4, why: 'four legs run' },
  ];
  assert.deepEqual(infer(rules, { kind: 'bird' }), { facts: { kind: 'bird', legs: 2, tail: true }, why: { legs: 'birds have two legs', tail: 'most animals do' } });
  assert.equal(infer(rules, { kind: 'cat' }).facts.fast, true, 'a new fact sets off further rules');
});

test('well-known vehicles are classified the way they are built', () => {
  const is = (p, want) => assert.deepEqual(Object.fromEntries(Object.keys(want).map(k => [k, p[k]])), want);
  is(profile('Toyota', 'Corolla', 2016, 'car'), { engine: 'i4', layout: 'across', drive: 'front', rear: 'beam', tail: 'boot' });
  is(profile('Suzuki', 'Alto', 2014, 'car'), { engine: 'i3', tail: 'hatch', brakes: 'drum' });
  is(profile('Mitsubishi', 'Montero', 2012, 'suv'), { engine: 'v6', layout: 'lengthways', drive: 'all', rows: 3 });
  is(profile('Mitsubishi', 'Montero', 2012, 'suv', 'Diesel'), { engine: 'i4', turbo: true });
  is(profile('Subaru', 'Forester', 2015, 'suv'), { engine: 'f4', drive: 'all' });
  is(profile('Subaru', 'BRZ', 2015, 'car'), { engine: 'f4', drive: 'rear' });
  is(profile('Mazda', 'RX-8', 2006, 'car'), { engine: 'r2', drive: 'rear' });
  is(profile('Toyota', 'Land Cruiser', 2000, 'suv'), { engine: 'i6' });
  is(profile('Toyota', 'Land Cruiser', 2015, 'suv'), { engine: 'v8', frame: true, rear: 'coil' });
  is(profile('Toyota', 'Hilux', 2018, 'pickup', 'Diesel'), { engine: 'i4', frame: true, rear: 'leaf', ignition: 'compression' });
  is(profile('Toyota', 'Hiace', 2016, 'van', 'Diesel'), { layout: 'seats', drive: 'rear', rear: 'leaf', slide: 'left', rows: 4 });
  is(profile('Toyota', 'Noah', 2016, 'van', 'Hybrid'), { body: 'minivan', slide: 'both', power: 'hybrid' });
  is(profile('Porsche', '911', 2018, 'car'), { engine: 'f6', layout: 'rear' });
  is(profile('Nissan', 'Leaf', 2018, 'car', 'Electric'), { engine: 'motor', rear: 'beam' });
  // Staff know better than the rules, except that an electric car can't be given an engine.
  const { profile: fixed, why } = classify({ make: 'Toyota', model: 'Corolla', year: 2016, type: 'car', fuel: 'Petrol' }, { engine: 'v6', drive: 'rear' });
  assert.deepEqual([fixed.engine, fixed.drive, why.engine], ['v6', 'rear', 'Staff set the engine.']);
  assert.equal(profile('Nissan', 'Leaf', 2018, 'car', 'Electric', { engine: 'v8' }).engine, 'motor');
  for (const odd of [null, undefined, {}, { type: 'tractor', make: null }]) assert.match(engineText(classify(odd).profile), /^Inline 4 petrol/);
});

test('every vehicle the rules can describe has its own sections, each part drawn, named once and markable', () => {
  const drawn = new Set();
  for (const p of EVERY) {
    const sections = sectionsFor(p), at = JSON.stringify(p), home = partsOf(sections), key = JSON.stringify(sections.map(s => [s.key, s.label, s.view, s.parts.length]));
    assert.ok(GROUPS.every(g => sections.some(s => s.group === g)), at);
    for (const s of sections) {
      const names = s.parts.map(([name]) => name).filter(Boolean);
      assert.equal(new Set(names).size, names.length, `${s.key} names a part twice: ${at}`);
      for (const [name, ...shapes] of s.parts) {
        assert.ok(shapes.every(d => /^M/.test(d)) && (shapes.length || !name), `${name} isn’t drawn: ${at}`);
        if (!name) continue;
        assert.ok(marksFor(s, name).length);
        // A part may only be in two sections if it is a wheel; otherwise one drawing would show the other's marks.
        assert.ok(home.get(name) === s || / wheel$/.test(name), `${name} is in two sections: ${at}`);
      }
      assert.doesNotMatch(JSON.stringify([s.parts, s.ghost, s.detail, s.view, s.labels]), /NaN|undefined|null|Infinity/, `${s.key} has a broken shape: ${at}`);
    }
    drawn.add(key);
  }
  assert.ok(drawn.size > 50, 'vehicles really differ');
  const engineOf = (...v) => sectionsFor(profile(...v)).find(s => s.key === 'engine').parts.map(([name]) => name);
  assert.ok(engineOf('Mazda', 'RX-8', 2006, 'car').includes('Apex seals') && !engineOf('Mazda', 'RX-8', 2006, 'car').includes('Pistons'));
  assert.ok(engineOf('Mitsubishi', 'Montero', 2012, 'suv').includes('Left cylinder head'));
  assert.ok(engineOf('Toyota', 'Hilux', 2018, 'pickup', 'Diesel').includes('Glow plugs') && !engineOf('Toyota', 'Hilux', 2018, 'pickup', 'Diesel').includes('Spark plugs'));
  assert.ok(!parts(profile('Nissan', 'Leaf', 2018, 'car', 'Electric')).some(x => /^(Oil|Spark|Exhaust|Fuel|Silencer|Pistons)/.test(x)));
  assert.ok(parts(profile('Toyota', 'Hiace', 2016, 'van')).includes('Left sliding door') && !parts(profile('Toyota', 'Corolla', 2016, 'car')).includes('Left sliding door'));
  const printed = namesOn(sectionsFor(profile('Toyota', 'Corolla', 2016, 'car')).find(s => s.key === 'bay'), 6).map(x => x.part);
  assert.ok(printed.includes('Radiator') && !printed.includes('Cooling fan'), 'names are printed where they fit');
});

test('every clue a fault looks for is something staff can really enter, and every fault can be found', () => {
  const marks = new Map(), bare = s => s.replace(/^(Left|Right) /, '').toLowerCase();
  for (const p of EVERY) for (const [part, s] of partsOf(sectionsFor(p))) marks.set(bare(part), new Set([...(marks.get(bare(part)) || []), ...marksFor(s, part)]));
  const concerns = new Set(CONCERNS.map(c => c.name.toLowerCase())), points = new Set(CHECKS.map(c => c.name.toLowerCase()));
  for (const f of FAULTS) {
    assert.ok(SKILLS.includes(f.skill), f.skill);
    assert.ok(EVERY.some(p => !f.only || f.only(p)), `${f.fault} fits no vehicle`);
    assert.ok(Object.values(f.signs).some(w => w >= SHOWN_FROM), `${f.fault} can never be shown`);
    for (const [sign, weight] of Object.entries(f.signs)) {
      assert.ok(weight > 0 && weight < 1, sign);
      const [part, mark] = sign.split(':'), [point, rating] = sign.split('=');
      assert.ok(concerns.has(sign) || (rating ? points.has(point) && RATINGS.some(r => r.value === rating) : mark ? marks.get(part)?.has(mark) : marks.has(part)), `${f.fault}: nothing can set “${sign}”`);
    }
  }
});

test('clues add up to ranked faults with reasons, and only ones the vehicle can have', () => {
  const petrol = profile('Toyota', 'Corolla', 2016, 'car'), boxer = profile('Subaru', 'Forester', 2015, 'suv'), ev = profile('Nissan', 'Leaf', 2018, 'car', 'Electric');
  const find = (job, p) => diagnose(job, p).map(f => f.fault);
  assert.deepEqual(diagnose({}, petrol), []);

  const [leak, ...rest] = diagnose({ concerns: ['Overheating'], damage: { Radiator: ['leak'] }, inspection: { Coolant: 'now', Lights: 'ok' } }, petrol);
  assert.deepEqual([leak.fault, leak.likely, leak.because.length], ['Coolant leak', 'Very likely', 3]);
  assert.ok(Math.abs(leak.certainty - (1 - 0.55 * 0.25 * 0.45)) < 1e-9, 'each clue removes part of the doubt');
  assert.ok(!rest.some(f => f.fault === 'Lights need attention'), 'a point rated good is no clue');

  const gasket = p => diagnose({ concerns: ['Overheating'], damage: { 'Cylinder head': ['crack'], 'Left cylinder head': ['crack'] } }, p).find(f => f.fault === 'Head gasket failing');
  assert.ok(gasket(boxer).certainty > gasket(petrol).certainty, 'the kind of engine counts');
  assert.ok(find({ concerns: ['Hard to start'] }, petrol).includes('Worn spark plugs or coils') && !find({ concerns: ['Hard to start'] }, ev).includes('Worn spark plugs or coils'));
  assert.equal(find({ concerns: ['Warning light on'], damage: { 'Left front brake caliper': ['leak'] } }, petrol)[0], 'Brake fluid leak', 'dangerous faults come first');
  // Marks saved by the older check-in screen, as one word, still count.
  assert.ok(find({ damage: { Battery: 'not working' } }, petrol).includes('Weak 12 V battery'));
});

test('the inspection fits the vehicle', () => {
  const names = p => checksFor(p).map(c => c.name);
  assert.ok(names(profile('Toyota', 'Hilux', 2018, 'pickup', 'Diesel')).includes('Chassis frame rust'));
  assert.ok(names(profile('Toyota', 'Aqua', 2015, 'car', 'Hybrid')).includes('Hybrid battery and fan') && !names(profile('Toyota', 'Aqua', 2015, 'car', 'Hybrid')).includes('Drive belt'));
  assert.equal(new Set(CHECKS.map(c => c.name)).size, CHECKS.length);
  for (const p of EVERY) assert.ok(checksFor(p).length >= 11);
});
