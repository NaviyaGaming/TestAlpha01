// A small expert system, in the classic shape: knowledge written as rules, and an engine that applies them and keeps the reasons.
//   classify()  works out what a vehicle has (engine, drive, suspension...) from its make, model, year, type and fuel.
//   diagnose()  works out what may be wrong from what the customer reports, the parts marked at check-in and the inspection.
//   checksFor() picks the inspection points that vehicle needs.
// Pure: the API and the staff app both load this file. To teach it something, add a rule; nothing else needs to change.

// ---------- the engine ----------
// Forward chaining. The first rule that applies and can still teach something fires, then the search starts again from the top,
// so an exact rule always beats a general one further down. A fact is only learned once.
export function infer(rules, given) {
  const facts = { ...given }, why = {};
  for (;;) {
    const rule = rules.find(r => Object.keys(r.then).some(k => facts[k] === undefined) && r.when(facts));
    if (!rule) return { facts, why };
    for (const [k, v] of Object.entries(rule.then)) if (facts[k] === undefined) { facts[k] = v; why[k] = rule.why; }
  }
}

// ---------- knowledge: what each vehicle has ----------
export const ENGINES = {
  i3: 'Inline 3', i4: 'Inline 4', i5: 'Inline 5', i6: 'Inline 6', v6: 'V6', v8: 'V8', v12: 'V12', f4: 'Flat 4', f6: 'Flat 6', r2: 'Rotary', motor: 'Electric motor',
};
export const DRIVES = { front: 'Front-wheel drive', rear: 'Rear-wheel drive', all: 'Four-wheel drive' };
export const LAYOUTS = { across: 'sideways in the front', lengthways: 'lengthways in the front', seats: 'under the front seats', middle: 'behind the seats', rear: 'at the back' };
export const REARS = { beam: 'Torsion beam', links: 'Independent links', coil: 'Solid axle on coil springs', leaf: 'Solid axle on leaf springs' };

const name = pattern => f => new RegExp(`^(${pattern})`).test(f.name);
const since = year => f => f.year >= year;
const both = (...tests) => f => tests.every(t => t(f));
const diesel = f => ['Diesel', 'Biodiesel'].includes(f.fuel);
const rule = (then, when, why) => ({ then, when, why });

// Groups of models that several rules share. Names are "make model" in lower case.
const KEI = 'suzuki (every|carry|super-carry)|daihatsu hijet|dfsk (c35|k01)|tata magic';
const FRAME_SUV = 'toyota (land cruiser|prado|fortuner|hilux surf|4-runner|fj|sequoia)|nissan (patrol|terrano|armada)|suzuki (jimny|sj samurai|lj)|ford (everest|bronco)|mahindra (scorpio|bolero|thar)|lexus (gx|lx)|jeep wrangler|mitsubishi galloper|daihatsu (rocky/fourtrak|feroza)';
const LONG_SUV = 'mitsubishi (montero|pajero)|land rover (range rover|discovery|velar|defender)|jeep grand cherokee|bmw x[3-7]|audi (q5|q7|q8|sq5|sq7|sq8)|mercedes-benz (g|ml|gl|r)\\b|mercedes-benz (glc|gle|gls)|jaguar f-pace|porsche (cayenne|macan)|toyota rush|daihatsu terios|ford explorer|suzuki grand vitara';
const PORSCHE_REAR = 'porsche (356|911|912|930|959|964|991|992|993|996|997)', PORSCHE_MID = 'porsche (914|918|boxster|cayman|carrera gt)';

const PROFILE = [
  // What it runs on
  rule({ power: 'motor', engine: 'motor', ignition: 'none', turbo: false }, f => f.fuel === 'Electric', 'It is electric, so it has a motor and a battery pack instead of an engine.'),
  rule({ power: 'motor', engine: 'motor', ignition: 'none', turbo: false, cell: true }, f => f.fuel === 'Hydrogen', 'Hydrogen makes electricity in a fuel cell, and that drives a motor.'),
  rule({ power: 'hybrid' }, f => ['Hybrid', 'Plug-in hybrid'].includes(f.fuel), 'A hybrid has an engine as well as an electric motor and battery.'),
  rule({ power: 'engine' }, () => true, 'It runs on fuel alone.'),
  rule({ ignition: 'compression', turbo: true }, diesel, 'Diesel engines have injectors, glow plugs and a turbo instead of spark plugs.'),
  rule({ ignition: 'spark' }, () => true, 'Everything but diesel needs spark plugs.'),
  rule({ gas: true }, f => ['LPG', 'CNG'].includes(f.fuel), 'Gas is stored in a cylinder and passes a regulator.'),

  // What kind of body it really has. The booking form files some people carriers under vans, and some SUVs under cars.
  rule({ body: 'minivan' }, both(f => f.type !== 'suv', name('toyota (noah|voxy|estima|alphard|vellfire|sienna|previa|picnic)|honda (freed|stepwgn|odyssey|stream)|nissan (serena|elgrand|quest)|mitsubishi grandis|kia carnival|hyundai staria|volkswagen multivan|mercedes-benz v-class|mazda (mpv|premacy)|suzuki ertiga|maruti suzuki ertiga')), 'This model is a people carrier: sliding doors and three rows of seats.'),
  rule({ body: 'suv' }, both(f => f.type !== 'suv', name(`${FRAME_SUV}|${LONG_SUV}|toyota (raize|corolla cross|highlander|rav ?4|urban cruiser)|mazda cx-|nissan (murano|pathfinder|qashqai)|subaru (xv|tribeca|b9)|mitsubishi outlander|lexus (nx|rx|ux)`)), 'This model is an SUV, whatever it was filed under.'),
  rule({ body: 'pickup' }, both(f => f.type !== 'pickup', name('nissan (king cab|pickup|np 300|titan)|honda ridgeline|mitsubishi pick-up|subaru baja|mazda b series')), 'This model is a pickup, whatever it was filed under.'),
  ...['car', 'suv', 'van', 'minivan', 'pickup'].map(body => rule({ body }, f => f.type === body, 'That is the type of vehicle chosen.')),
  rule({ body: 'car' }, () => true, 'No type was saved, so it is treated as a car.'),

  // Engine
  rule({ engine: 'r2' }, name('mazda (rx-7|rx-8)'), 'The RX-7 and RX-8 have a rotary engine: rotors instead of pistons.'),
  rule({ engine: 'f6' }, name(`${PORSCHE_REAR.replace('356|', '').replace('912|', '')}|porsche (boxster|cayman)|subaru (tribeca|b9|svx)`), 'This model has a flat six.'),
  rule({ engine: 'f4' }, name('porsche (356|912|914)|toyota (gt86|gr86)|subaru (?!(justy|trezia|vivio|libero))'), 'Subaru builds its engines flat, with the cylinders lying on their sides. The Toyota 86 and the smallest Porsches use one too.'),
  rule({ engine: 'i3' }, name(`${KEI}|suzuki (alto|wagon r|spacia|hustler|celerio|s-presso|cappuccino)|maruti suzuki (alto|wagon r|celerio)|daihatsu (mira|move|tanto|cast|boon|cuore|sirion|rocky$)|honda (n-box|n-wgn)|toyota (passo|raize|aygo|wigo)|perodua (axia|viva|kancil|ativa)|mitsubishi (mirage|space star)|renault (kwid|triber)|datsun|tata (tiago|tigor|altroz|punch|nexon)|nissan magnite|mahindra (xuv300|xuv 3xo)|proton x50|geely coolray`), 'Small cars like this one have three cylinders.'),
  rule({ engine: 'i3' }, both(name('nissan (march|micra|note)'), since(2011)), 'From about 2011 this model has three cylinders.'),
  rule({ engine: 'i3' }, both(name('toyota (yaris|aqua)'), since(2020)), 'From 2020 this model has three cylinders.'),
  rule({ engine: 'v8' }, name('ferrari|ford mustang|chevrolet (camaro|corvette|silverado)|toyota (tundra|sequoia)|lexus (ls 4|lx|gx|is-f|gs f|rc f|lc 500$)|audi (r8|v8|rs6|rs7|s8)|porsche 928|bmw m5|ram|nissan (armada|titan)'), 'This model is best known with a V8.'),
  rule({ engine: 'v6' }, both(name('toyota land cruiser'), since(2021)), 'The Land Cruiser changed from a V8 to a V6 in 2021.'),
  rule({ engine: 'i4' }, name('toyota land cruiser 250'), 'The Land Cruiser 250 has four cylinders.'),
  rule({ engine: 'v8' }, both(name('toyota land cruiser'), since(2008)), 'The Land Cruiser of 2008 to 2021 has a V8.'),
  rule({ engine: 'i6' }, name('toyota (land cruiser|supra|cressida)'), 'Older Land Cruisers and the Supra have six cylinders in a row.'),
  rule({ engine: 'v8' }, both(name('nissan patrol'), since(2010)), 'The Patrol has had a V8 since 2010.'),
  rule({ engine: 'i6' }, name('nissan (patrol|laurel)'), 'The older Patrol has six cylinders in a row.'),
  rule({ engine: 'i4' }, both(diesel, name('mitsubishi|kia|hyundai|ford|isuzu|mahindra|nissan|toyota')), 'Diesels from this maker have four cylinders in a row.'),
  rule({ engine: 'i6' }, name('bmw ((5|6|7) series|m3|x[5-7]|(3|4|5|6|7)(23|25|28|30|35|40))'), 'BMW puts six cylinders in a row in this model.'),
  rule({ engine: 'v6' }, name('mitsubishi (montero|pajero(?! pinin)|diamante|3000)|nissan (350z|370z|300 zx|skyline|gt-r|murano|pathfinder|elgrand|maxima)|toyota (crown|avalon|highlander|4-runner|fj|tacoma)|lexus (es|gs|is (250|300|350)|rc 3|rx|lc)|honda (pilot|legend|nsx|ridgeline)|kia carnival|hyundai palisade|jeep (wrangler|grand cherokee)|audi (a6|a7|a8|q7|q8)|mercedes-benz (s-class|gle|gls|ml|g\\b)|land rover (range rover|discovery|velar)|porsche (cayenne|panamera|macan)|jaguar (xj|f-type|f-pace)|ford (explorer|f-150|bronco)'), 'This model is best known with a V6.'),
  rule({ engine: 'i4' }, () => true, 'Most vehicles have four cylinders in a row.'),

  // Where the engine sits
  rule({ layout: 'rear' }, name(`${PORSCHE_REAR}|tata nano|smart`), 'The engine is at the back in this model.'),
  rule({ layout: 'middle' }, name(`${PORSCHE_MID}|honda nsx|toyota mr ?2|audi r8|ferrari|lamborghini`), 'The engine sits behind the seats in this model.'),
  rule({ layout: 'seats' }, both(f => f.body === 'van', name(`${KEI}|toyota (hiace|kdh|townace|liteace)|nissan (caravan|vanette|urvan)|mitsubishi (delica|l300|l400)|mazda bongo|suzuki apv`)), 'Vans with a flat front carry the engine under the front seats.'),
  rule({ layout: 'lengthways' }, both(f => f.body === 'pickup', f => !name('ford maverick|honda ridgeline')(f)), 'Pickups carry the engine lengthways, in line with the gearbox.'),
  rule({ layout: 'lengthways' }, name(`${FRAME_SUV}|${LONG_SUV}`), 'This SUV is built like an off-roader, with the engine lengthways.'),
  rule({ layout: 'lengthways' }, name('subaru (?!(justy|trezia|vivio))|toyota (crown|supra|gt86|gr86|cressida)|nissan (350z|370z|300 zx|280 zx|240 sx|200 sx|silvia|skyline|gt-r|laurel|cabstar)|mazda (rx-|mx-5|929)|honda s2000|lexus (is|gs|ls|rc|lc|sc|lfa)|bmw (?!(1er|114|116|118|120|214|216|218|220|225|x1|x2|i3))|mercedes-benz (?!(a-class|a \\d|a\\d|b \\d|b electric|cla|gla|glb|citan))|audi (a4|a5|a6|a7|a8|s4|s5|s6|s7|s8|rs4|rs5|rs6|rs7|80|90|100|200)|jaguar (?!e-pace)|porsche (924|928|944|968|panamera)|genesis|ford (mustang|transit$)|chevrolet (camaro|corvette)|suzuki cappuccino|tesla'), 'This model carries the engine lengthways.'),
  rule({ layout: 'lengthways' }, f => ['v8', 'v12', 'r2'].includes(f.engine), 'An engine this long or this low is fitted lengthways.'),
  rule({ layout: 'across' }, () => true, 'Most cars turn the engine sideways to drive the front wheels.'),

  // Which wheels it drives
  rule({ drive: 'rear' }, name('subaru brz|toyota (gt86|gr86)'), 'This one is rear-wheel drive.'),
  rule({ drive: 'all' }, name(`${FRAME_SUV}|${LONG_SUV.replace('|toyota rush', '').replace('|daihatsu terios', '')}|subaru|nissan (x-trail|gt-r|murano)|toyota (rav ?4|highlander)|honda cr-v|mitsubishi outlander|hyundai (santa fe|palisade)|kia sorento|volvo xc|land rover|audi quattro`), 'This model is usually sold with four-wheel drive.'),
  rule({ drive: 'all' }, f => f.body === 'pickup', 'Pickups here usually have four-wheel drive.'),
  rule({ drive: 'rear' }, f => f.layout !== 'across', 'With the engine lengthways, under the seats or at the back, the rear wheels are driven.'),
  rule({ drive: 'front' }, () => true, 'With the engine sideways in front, the front wheels are driven.'),

  // Chassis
  rule({ frame: true }, both(f => f.body === 'pickup', f => f.layout === 'lengthways'), 'Pickups are built on a separate steel frame.'),
  rule({ frame: true }, both(name(FRAME_SUV), f => f.power !== 'motor'), 'This SUV is built on a separate steel frame.'),
  rule({ frame: false }, () => true, 'The body itself carries the load, so there is no separate frame.'),
  rule({ rear: 'coil' }, both(f => f.body === 'pickup', name('nissan navara'), since(2015)), 'The Navara changed from leaf to coil springs in 2015.'),
  rule({ rear: 'leaf' }, f => f.body === 'pickup' && f.frame, 'Pickups use leaf springs to carry a load.'),
  rule({ rear: 'coil' }, both(f => f.body === 'van', name(`${KEI}|suzuki apv`)), 'Small vans have a solid axle on coil springs.'),
  rule({ rear: 'leaf' }, f => f.body === 'van' && f.layout !== 'across', 'Load-carrying vans use leaf springs.'),
  rule({ rear: 'coil' }, f => f.frame, 'SUVs on a frame have a solid rear axle on coil springs.'),
  rule({ rear: 'links' }, f => f.layout !== 'across' || f.drive === 'all' || ['v6', 'motor'].includes(f.engine) && !/^nissan leaf/.test(f.name), 'Rear-wheel drive, four-wheel drive and larger models have independent rear suspension.'),
  rule({ rear: 'links' }, name('honda (civic|accord)|toyota camry|mazda (3|6|axela)|volkswagen (golf|passat)|volvo|mini'), 'This model has independent rear suspension.'),
  rule({ rear: 'beam' }, () => true, 'Small front-wheel drive cars have a simple beam at the back.'),
  rule({ front: 'wishbone' }, f => f.frame || f.layout === 'seats' || /^mitsubishi (montero|pajero)/.test(f.name), 'Heavy-duty front ends use two wishbones on each side.'),
  rule({ front: 'strut' }, () => true, 'Most cars have struts at the front.'),
  rule({ brakes: 'drum' }, f => f.rear === 'leaf' || f.engine === 'i3' || /^suzuki jimny/.test(f.name), 'Small cars and load carriers have drum brakes at the back.'),
  rule({ brakes: 'disc' }, () => true, 'Most vehicles have disc brakes all round.'),
  rule({ turbo: true }, both(name('audi|bmw|mercedes-benz|volkswagen|volvo|mini|skoda|peugeot|land rover|jaguar|porsche'), since(2012)), 'European engines from about 2012 on have a turbo.'),
  rule({ turbo: false }, () => true, 'No turbo is expected on this one.'),

  // Inside
  rule({ rows: 1 }, name('mazda (mx-5|rx-7)|honda (s2000|nsx)|nissan (350z|370z)|porsche (boxster|cayman|914|918|carrera gt)|toyota mr ?2|daihatsu copen|suzuki cappuccino|audi r8|smart'), 'This is a two-seater.'),
  rule({ rows: 3 }, name('toyota (land cruiser|prado|fortuner|highlander|sequoia|rush)|honda (pilot|br-v)|mitsubishi (montero|pajero(?! pinin))|hyundai (santa fe|palisade)|kia sorento|ford (everest|explorer)|nissan (patrol|pathfinder|armada)|bmw x7|audi q7|land rover discovery|lexus (gx|lx)|mahindra (scorpio|xuv700)|geely okavango|suzuki apv|toyota prius\\+'), 'This model has a third row of seats.'),
  rule({ rows: 2 }, both(f => f.body === 'van', name(KEI)), 'Small vans have two rows of seats.'),
  rule({ rows: 4 }, f => f.body === 'van', 'Passenger vans have four rows of seats.'),
  rule({ rows: 3 }, f => f.body === 'minivan', 'People carriers have three rows of seats.'),
  rule({ rows: 2 }, () => true, 'Most vehicles have two rows of seats.'),
  rule({ tail: 'hatch' }, both(f => f.body === 'car', f => f.rows === 2, name('toyota (aqua|vitz|yaris|passo|auris|iq|aygo|starlet|prius|matrix|wigo|verso|corolla verso|urban cruiser)|honda (fit|jazz|n-|shuttle|insight|jade|cr-z|logo|e$)|nissan (leaf|march|micra|note|tiida|cube|wingroad|pixo|pulsar|almera tino)|suzuki (?!(kizashi|dzire|liana))|maruti suzuki (?!dzire)|daihatsu (?!(applause|charmant))|mazda (2|demio|121|mx-30)|perodua (?!bezza)|mitsubishi (mirage|colt|i-miev|space)|hyundai (i10|i20|i30|eon|getz|grand i10|santro|ioniq 5|kona|exter)|kia (picanto|rio|morning|ev3|ev6|soul)|volkswagen (golf|polo|up|id.3)|tata (tiago|altroz|punch|nexon|nano|indica)|renault (kwid|clio)|datsun|micro (panda|trend)|mg (mg4|zs)|byd (dolphin|atto|seagull)|wuling|vinfast|bmw (1er|114|116|118|120|i3)|audi (a1|a2|a3|s1)|mercedes-benz a[ -]|peugeot (1|2|3)0|ford (fiesta|focus|ka)|fiat (?!linea)|mini|smart|tesla model (s|y|x)|subaru (impreza|trezia|levorg|justy)|lexus ct|proton (iriz|savvy)')), 'This model is a hatchback, with a tailgate instead of a boot.'),
  rule({ tail: 'boot' }, f => f.body === 'car', 'It has a separate boot.'),
  rule({ tail: 'door' }, () => true, 'It has a tailgate.'),
  rule({ slide: 'both' }, f => f.body === 'minivan' || (f.body === 'van' && name(KEI)(f)), 'It has a sliding door on each side.'),
  rule({ slide: 'left' }, f => f.body === 'van', 'Vans here have one sliding door, on the left.'),
  rule({ slide: 'none' }, () => true, 'It has ordinary doors.'),
];

// What a vehicle has, and why. `set` holds what staff corrected by hand ({ engine, drive }); the other facts follow from it.
const FACTS = ['body', 'power', 'engine', 'ignition', 'turbo', 'layout', 'drive', 'frame', 'front', 'rear', 'brakes', 'rows', 'slide', 'tail', 'gas', 'cell', 'fuel'];
export function classify(vehicle, set = {}) {
  const v = vehicle || {}, fixed = {};
  const electric = ['Electric', 'Hydrogen'].includes(v.fuel);
  if (!electric && Object.hasOwn(ENGINES, set?.engine ?? '') && set.engine !== 'motor') fixed.engine = set.engine;
  if (Object.hasOwn(DRIVES, set?.drive ?? '')) fixed.drive = set.drive;
  const given = { type: v.type || '', fuel: v.fuel || 'Petrol', year: Number(v.year) || 0, name: `${v.make || ''} ${v.model || ''}`.trim().toLowerCase(), ...fixed };
  const { facts, why } = infer(PROFILE, given);
  if (fixed.engine) why.engine = 'Staff set the engine.';
  if (fixed.drive) why.drive = 'Staff set the driven wheels.';
  return { profile: { ...Object.fromEntries(FACTS.filter(k => facts[k] !== undefined).map(k => [k, facts[k]])), set: fixed }, why };
}

// "V6 petrol, lengthways in the front"
export const engineText = p => (p.engine === 'motor' ? (p.cell ? 'Fuel cell and electric motor' : 'Electric motor')
  : `${ENGINES[p.engine]} ${p.power === 'hybrid' ? 'hybrid' : p.fuel === 'Other' ? 'engine' : /^(LPG|CNG)$/.test(p.fuel) ? p.fuel : p.fuel.toLowerCase()}${p.turbo ? ' with turbo' : ''}, ${LAYOUTS[p.layout]}`);

// ---------- knowledge: inspection points ----------
// `fix` names the services offered with one tap when a point needs attention. `only` limits a point to vehicles that have it.
const burns = p => p.power !== 'motor';
export const CHECKS = [
  { name: 'Engine oil', only: burns, fix: ['Oil & Filter Change', 'Oil Change'] },
  { name: 'Coolant', fix: ['Radiator Flush'] },
  { name: 'Brake fluid', fix: ['Brake Fluid Change'] },
  { name: 'Battery', fix: ['Battery & Electrical Check', 'Battery Load Test'] },
  { name: 'Front brakes', fix: ['Brake Inspection & Service', 'Brake Service'] },
  { name: 'Rear brakes', fix: ['Brake Inspection & Service', 'Brake Service'] },
  { name: 'Tyres', fix: ['Tire Replacement (Set of 4)'] },
  { name: 'Suspension', fix: ['Suspension Check'] },
  { name: 'Lights', fix: ['Lighting & Signal Check'] },
  { name: 'Wipers', fix: ['Wiper & Washer Service'] },
  { name: 'Air filter', only: burns, fix: ['Engine Air Filter Service'] },
  { name: 'AC cooling', fix: ['AC Service'] },
  { name: 'Drive belt', only: p => p.power === 'engine', fix: ['Drive Belt Inspection'] },
  { name: 'Leaks underneath', fix: ['Engine Oil Leak Check', 'Chassis Inspection'] },
  { name: 'Spark plugs', only: p => p.ignition === 'spark', extra: true, fix: ['Spark Plug Inspection'] },
  { name: 'Fuel filter and water trap', only: p => p.ignition === 'compression', extra: true, fix: ['Diesel Fuel Filter Service'] },
  { name: 'Turbo', only: p => p.turbo, extra: true, fix: ['Engine Diagnostic'] },
  { name: 'Hybrid battery and fan', only: p => p.power === 'hybrid', extra: true, fix: ['Hybrid System Service', 'Hybrid Battery Fan Cleaning'] },
  { name: 'Drive battery health', only: p => p.power === 'motor', extra: true, fix: ['EV Battery Health Report'] },
  { name: 'Charging port', only: p => ['Electric', 'Plug-in hybrid'].includes(p.fuel), extra: true, fix: ['Charging Port Diagnostic'] },
  { name: 'High-voltage cables', only: p => p.power !== 'engine', extra: true, fix: ['Electric Drive Diagnostic', 'Hybrid System Service'] },
  { name: 'Transfer case and axles', only: p => p.drive === 'all' && p.power !== 'motor', extra: true, fix: ['Transfer Case Inspection', 'Differential Service'] },
  { name: 'Propeller shaft', only: p => p.drive === 'rear' && ['lengthways', 'seats'].includes(p.layout) && p.power !== 'motor', extra: true, fix: ['Differential Service'] },
  { name: 'Leaf springs', only: p => p.rear === 'leaf', extra: true, fix: ['Suspension Check'] },
  { name: 'Chassis frame rust', only: p => p.frame, extra: true, fix: ['Chassis Inspection'] },
  { name: 'Sliding doors', only: p => p.slide !== 'none', extra: true, fix: [] },
  { name: 'Gas cylinder and regulator', only: p => p.gas, extra: true, fix: [] },
];
// Jobs checked in before vehicles were classified have no profile: they keep the 14 points everyone had.
export const checksFor = profile => CHECKS.filter(c => (profile ? !c.only || c.only(profile) : !c.extra));

// ---------- knowledge: faults ----------
// Each piece of evidence has a weight from 0 to 1: how strongly it alone points to the fault. Evidence is written as
//   'overheating'          something the customer reports (a name in CONCERNS, in lower case)
//   'radiator:leak'        a mark on a part, without Left or Right; 'radiator' alone means any mark on it
//   'battery=now'          an inspection rating
// `suits` adds weight when the kind of vehicle makes the fault more likely, but never raises it on its own.
const piston = p => !['r2', 'motor'].includes(p.engine), flat = p => ['f4', 'f6'].includes(p.engine);
export const FAULTS = [
  { fault: 'Coolant leak', skill: 'Engine', signs: { overheating: 0.45, 'radiator:leak': 0.75, 'radiator hoses:leak': 0.75, 'coolant tank:leak': 0.65, 'water pump:leak': 0.7, 'coolant=soon': 0.3, 'coolant=now': 0.55 },
    test: 'Pressure-test the cooling system and look for dried coolant.', fix: ['Cooling System Pressure Test', 'Radiator Flush'] },
  { fault: 'Cooling fan not running', skill: 'Electrical', signs: { overheating: 0.35, 'cooling fan': 0.75 }, test: 'Let it idle and see if the fan starts. Check its fuse first.', fix: ['Overheating Diagnostic'] },
  { fault: 'Worn water pump', skill: 'Engine', only: burns, signs: { overheating: 0.25, 'water pump:noise': 0.7, 'water pump:worn': 0.7, 'water pump:leak': 0.5 }, test: 'Feel the pulley for play and look for drips below it.', fix: ['Cooling System Pressure Test'] },
  { fault: 'Head gasket failing', skill: 'Engine', only: piston, signs: { overheating: 0.25, 'head gasket': 0.85, 'cylinder head': 0.5, 'coolant=now': 0.2, 'engine oil=now': 0.15 },
    suits: { when: flat, weight: 0.25, why: 'flat engines are known for this' }, test: 'Look for milky oil and test the coolant for exhaust gas.', fix: ['Engine Diagnostic', 'Overheating Diagnostic'] },
  { fault: 'Engine oil leak', skill: 'Engine', only: burns, signs: { 'oil leak': 0.55, 'sump:leak': 0.8, 'cam cover:leak': 0.8, 'timing cover:leak': 0.7, 'oil filter:leak': 0.75, 'engine oil=now': 0.25, 'leaks underneath=soon': 0.35, 'leaks underneath=now': 0.55 },
    suits: { when: flat, weight: 0.2, why: 'oil rests against the cam cover seals in a flat engine' }, test: 'Clean the engine, run it, and find the highest wet point.', fix: ['Engine Oil Leak Check'] },
  { fault: 'Worn timing chain or belt', skill: 'Engine', only: piston, signs: { 'timing chain': 0.8, 'warning light on': 0.1, 'hard to start': 0.1 }, test: 'Listen for a rattle in the first seconds after a cold start.', fix: ['Engine Diagnostic'] },
  { fault: 'Worn apex seals', skill: 'Engine', only: p => p.engine === 'r2', signs: { 'hard to start': 0.55, 'apex seals': 0.9, 'rotor': 0.5, 'warning light on': 0.1 }, test: 'Do a rotary compression test on each rotor face, with the engine warm.', fix: ['Engine Diagnostic'] },
  { fault: 'Worn spark plugs or coils', skill: 'Engine', only: p => p.ignition === 'spark', signs: { 'hard to start': 0.3, 'warning light on': 0.25, 'spark plugs': 0.75, 'leading spark plug': 0.75, 'trailing spark plug': 0.75, 'ignition coils': 0.75, 'spark plugs=soon': 0.45, 'spark plugs=now': 0.7 },
    test: 'Read the fault codes for misfires and swap a coil to see if the fault moves.', fix: ['Spark Plug Inspection', 'Engine Diagnostic'] },
  { fault: 'Diesel fuel or glow plug fault', skill: 'Engine', only: p => p.ignition === 'compression', signs: { 'hard to start': 0.45, 'glow plugs': 0.75, 'fuel injectors': 0.7, 'fuel rail': 0.7, 'high-pressure fuel pump': 0.75, 'fuel filter': 0.5, 'warning light on': 0.2, 'fuel filter and water trap=soon': 0.35, 'fuel filter and water trap=now': 0.6 },
    test: 'Drain the water trap, then test each glow plug.', fix: ['Diesel Fuel Filter Service', 'Engine Diagnostic'] },
  { fault: 'Turbo or boost leak', skill: 'Engine', only: p => p.turbo, signs: { turbocharger: 0.8, 'warning light on': 0.15, 'turbo=soon': 0.4, 'turbo=now': 0.7 }, test: 'Check the boost hoses for splits and the turbo shaft for play.', fix: ['Engine Diagnostic'] },
  { fault: 'Weak 12 V battery', skill: 'Electrical', signs: { 'hard to start': 0.45, 'battery:not working': 0.8, 'battery:leak': 0.6, 'battery:loose': 0.45, 'electrical fault': 0.3, 'battery=soon': 0.45, 'battery=now': 0.75 }, test: 'Load-test the battery and clean the terminals.', fix: ['Battery Load Test', 'Battery & Electrical Check'] },
  { fault: 'Alternator not charging', skill: 'Electrical', only: p => p.power === 'engine', signs: { 'hard to start': 0.2, 'electrical fault': 0.3, 'warning light on': 0.2, 'alternator': 0.8, 'drive belt': 0.35, 'drive belt=now': 0.3 }, test: 'Measure the voltage with the engine running. It should be about 14 V.', fix: ['Alternator Test'] },
  { fault: 'Starter motor failing', skill: 'Electrical', only: p => p.power === 'engine', signs: { 'hard to start': 0.3, 'starter motor': 0.8 }, test: 'Listen for a single click when the key is turned.', fix: ['Starter Motor Check'] },
  { fault: 'Worn brake pads or shoes', skill: 'Brakes', signs: { 'brake noise or weak brakes': 0.6, 'front brake pads': 0.8, 'rear brake pads': 0.8, 'rear brake shoes': 0.8, 'front brake disc': 0.5, 'rear brake disc': 0.5, 'rear brake drum': 0.5, 'front brakes=soon': 0.45, 'front brakes=now': 0.75, 'rear brakes=soon': 0.45, 'rear brakes=now': 0.75 },
    test: 'Measure the pads or shoes. Under 3 mm needs replacing.', fix: ['Brake Inspection & Service', 'Brake Pad Inspection', 'Brake Service'] },
  { fault: 'Brake fluid leak', skill: 'Brakes', signs: { 'brake noise or weak brakes': 0.25, 'front brake pipes': 0.85, 'rear brake pipes': 0.85, 'brake master cylinder': 0.8, 'front brake caliper:leak': 0.8, 'rear brake caliper:leak': 0.8, 'rear wheel cylinder:leak': 0.8, 'brake fluid=now': 0.5 },
    test: 'Do not drive it. Press the pedal and look for wet pipes and calipers.', fix: ['Brake Fluid Change', 'Brake Inspection & Service'], urgent: true },
  { fault: 'ABS fault', skill: 'Diagnostics', signs: { 'warning light on': 0.2, 'abs unit': 0.8 }, test: 'Read the ABS codes and check the wheel sensors.', fix: ['ABS Diagnostic'] },
  { fault: 'Worn shock absorbers', skill: 'Suspension', signs: { 'knocking over bumps': 0.45, 'front strut': 0.8, 'front shock absorber': 0.8, 'rear shock absorber': 0.8, 'suspension=soon': 0.3, 'suspension=now': 0.5 }, test: 'Look for oil on the shock body and bounce each corner.', fix: ['Shock Absorber Test', 'Suspension Check'] },
  { fault: 'Worn suspension joints or bushes', skill: 'Suspension', signs: { 'knocking over bumps': 0.45, 'lower arm': 0.75, 'upper arm': 0.75, 'front stabiliser bar': 0.65, 'rear arm': 0.7, 'trailing arm': 0.6, 'pulls to one side': 0.15, 'suspension=now': 0.35 }, test: 'Lever each joint with the wheels off the ground.', fix: ['Suspension Check'] },
  { fault: 'Broken or sagging leaf spring', skill: 'Suspension', only: p => p.rear === 'leaf', signs: { 'knocking over bumps': 0.3, 'rear leaf spring': 0.85, 'leaf springs=soon': 0.45, 'leaf springs=now': 0.8 }, test: 'Compare the ride height on both sides and look for a cracked leaf.', fix: ['Suspension Check'] },
  { fault: 'Steering wear', skill: 'Suspension', signs: { 'steering rack': 0.8, 'tie rod': 0.75, 'steering column': 0.6, 'pulls to one side': 0.25, 'knocking over bumps': 0.1 }, test: 'Rock the wheel side to side and watch the tie rods.', fix: ['Steering System Check'] },
  { fault: 'Wheels out of alignment', skill: 'Tyres & alignment', signs: { 'pulls to one side': 0.6, 'front wheel:worn': 0.5, 'rear wheel:worn': 0.35, 'tie rod:bent': 0.6, 'tyres=soon': 0.2, 'tyres=now': 0.3 }, test: 'Check tyre pressures first, then measure the alignment.', fix: ['Wheel Alignment & Balancing', 'Wheel Alignment'] },
  { fault: 'Damaged tyre', skill: 'Tyres & alignment', signs: { 'front wheel:punctured': 0.95, 'rear wheel:punctured': 0.95, 'tyres=now': 0.5 }, test: 'Find the damage. A cut in the side wall can’t be repaired.', fix: ['Puncture Repair', 'Tire Replacement (Set of 4)'] },
  { fault: 'Worn wheel bearing', skill: 'Suspension', signs: { 'front wheel bearing': 0.85, 'rear wheel bearing': 0.85 }, test: 'Spin the wheel by hand and feel for roughness.', fix: ['Wheel Bearing Inspection'] },
  { fault: 'Worn clutch or torque converter', skill: 'Transmission', only: burns, signs: { 'rough gear change': 0.45, 'clutch or torque converter': 0.85 }, test: 'Hold it on the brake in a high gear. A good clutch stalls the engine.', fix: ['Clutch Inspection', 'Automatic Transmission Diagnostic'] },
  { fault: 'Gearbox fault or low gearbox oil', skill: 'Transmission', only: burns, signs: { 'rough gear change': 0.5, gearbox: 0.75, 'warning light on': 0.1, 'leaks underneath=now': 0.15 }, test: 'Check the gearbox oil level, colour and smell before anything else.', fix: ['Automatic Transmission Diagnostic', 'Manual Gearbox Check'] },
  { fault: 'Transfer case or axle wear', skill: 'Transmission', only: p => p.drive !== 'front', signs: { 'transfer case': 0.8, 'rear coupling': 0.75, 'front differential': 0.75, 'rear differential': 0.75, 'propeller shaft': 0.7, 'front propeller shaft': 0.7, 'rough gear change': 0.15, 'transfer case and axles=soon': 0.4, 'transfer case and axles=now': 0.7, 'propeller shaft=now': 0.7 }, test: 'Check the oil in each casing and feel the shaft joints for play.', fix: ['Transfer Case Inspection', 'Differential Service'] },
  { fault: 'Worn drive shaft joint', skill: 'Transmission', signs: { 'drive shaft': 0.8, 'knocking over bumps': 0.1 }, test: 'Turn on full lock and listen for clicking. Look for split rubber boots.', fix: ['CV Joint Inspection'] },
  { fault: 'Low AC gas or a leak', skill: 'AC', signs: { 'ac not cooling': 0.6, 'ac condenser': 0.75, 'ac compressor:leak': 0.7, 'ac cooling=soon': 0.45, 'ac cooling=now': 0.65 }, test: 'Check the pressures and look for oily patches on the pipes.', fix: ['AC Leak Test', 'AC Service'] },
  { fault: 'AC compressor fault', skill: 'AC', signs: { 'ac not cooling': 0.35, 'ac compressor:noise': 0.8, 'ac compressor:not working': 0.85, 'ac compressor:worn': 0.7 }, test: 'See if the compressor clutch pulls in when the AC is switched on.', fix: ['AC Service'] },
  { fault: 'Exhaust leak', skill: 'Engine', only: burns, signs: { 'exhaust manifold': 0.7, 'exhaust pipe': 0.75, silencer: 0.75, 'catalytic converter': 0.6, 'particulate filter': 0.6, 'oxygen sensors': 0.4 }, test: 'Listen and feel along the joints with the engine cold.', fix: ['Exhaust System Inspection'] },
  { fault: 'Hybrid battery losing capacity', skill: 'Hybrid', only: p => p.power === 'hybrid', signs: { 'warning light on': 0.35, 'hybrid battery': 0.85, 'hybrid battery and fan=soon': 0.45, 'hybrid battery and fan=now': 0.75 }, test: 'Read the block voltages. One weak block is enough to light the warning.', fix: ['Hybrid System Service'] },
  { fault: 'Hybrid battery running hot', skill: 'Hybrid', only: p => p.power === 'hybrid', signs: { 'battery cooling fan': 0.85, overheating: 0.15, 'hybrid battery and fan=soon': 0.35, 'warning light on': 0.15 }, test: 'Clean the fan and its filter beside the rear seat.', fix: ['Hybrid Battery Fan Cleaning'] },
  { fault: 'Inverter or motor fault', skill: 'Hybrid', only: p => p.power !== 'engine', signs: { 'warning light on': 0.3, inverter: 0.8, 'hybrid inverter': 0.8, 'drive motor': 0.75, generator: 0.7, 'rotor and magnets': 0.75, 'stator windings': 0.8, 'phase cables': 0.7, 'inverter coolant pump': 0.7, 'electrical fault': 0.15 }, test: 'Isolate the high voltage first. Then read the drive system codes.', fix: ['Electric Drive Diagnostic', 'Hybrid System Service'] },
  { fault: 'Drive battery fault', skill: 'Hybrid', only: p => p.power === 'motor', signs: { 'warning light on': 0.3, 'battery modules': 0.85, 'battery control unit': 0.75, 'battery cooling pipes': 0.7, 'drive battery health=soon': 0.45, 'drive battery health=now': 0.8 }, test: 'Compare the cell voltages with the battery full and nearly empty.', fix: ['EV Battery Health Report'] },
  { fault: 'Charging fault', skill: 'Hybrid', only: p => ['Electric', 'Plug-in hybrid'].includes(p.fuel), signs: { 'charging port': 0.85, 'on-board charger': 0.8, 'electrical fault': 0.15, 'charging port=soon': 0.45, 'charging port=now': 0.75 }, test: 'Look for burnt pins in the port, then try another cable.', fix: ['Charging Port Diagnostic'] },
  { fault: 'Damaged high-voltage wiring', skill: 'Hybrid', only: p => p.power !== 'engine', signs: { 'high-voltage cables': 0.85, 'high-voltage cables=now': 0.8 }, test: 'Do not touch the orange cables until the service plug is out.', fix: ['Electric Drive Diagnostic', 'Hybrid System Service'], urgent: true },
  { fault: 'Hidden damage from a knock', skill: 'Body & paint', signs: { 'accident damage': 0.6, 'front bumper:crack': 0.3, 'front bumper:dent': 0.25, 'bonnet:dent': 0.2, 'rear bumper:crack': 0.25, 'frame rail': 0.8, 'front crossmember': 0.7, 'front subframe': 0.6 }, test: 'Measure the body and check behind the bumpers.', fix: ['Post-Accident Inspection', 'Vehicle Paint & Body'] },
  { fault: 'Rust in the chassis frame', skill: 'Body & paint', only: p => p.frame, signs: { 'frame rail:rust': 0.85, 'rear crossmember:rust': 0.75, 'front crossmember:rust': 0.75, 'chassis frame rust=soon': 0.45, 'chassis frame rust=now': 0.8 }, test: 'Tap the frame rails with a hammer. Thin metal sounds dull.', fix: ['Chassis Inspection'] },
  { fault: 'Gas leak', skill: 'Engine', only: p => p.gas, signs: { 'gas cylinder': 0.85, 'gas regulator': 0.8, 'gas cylinder and regulator=now': 0.85 }, test: 'Close the cylinder valve, open the doors and test the joints with soapy water.', fix: [], urgent: true },
  { fault: 'Lights need attention', skill: 'Electrical', signs: { headlight: 0.8, 'tail light': 0.8, 'electrical fault': 0.1, 'lights=soon': 0.5, 'lights=now': 0.8 }, test: 'Check the bulb, then the fuse.', fix: ['Lighting & Signal Check', 'Headlight Alignment'] },
];

const LIKELY = [[0.75, 'Very likely'], [0.5, 'Likely'], [0, 'Possible']];
export const SHOWN_FROM = 0.3;
// job: { concerns, damage, inspection }. Returns the faults that fit, most certain first, each with its reasons.
export function diagnose({ concerns = [], damage = {}, inspection = {} }, profile) {
  const seen = new Map(); // evidence -> how to say it
  for (const c of concerns) seen.set(c.toLowerCase(), `the customer reports “${c.toLowerCase()}”`);
  for (const [part, marks] of Object.entries(damage)) for (const mark of [marks].flat()) {
    const bare = part.replace(/^(Left|Right) /, '').toLowerCase(), say = `${part.toLowerCase().replace(/\b(ac|abs)\b/g, x => x.toUpperCase())} marked “${mark}”`;
    seen.set(`${bare}:${mark}`, say);
    seen.set(bare, seen.get(bare) || say);
  }
  for (const [point, rating] of Object.entries(inspection)) if (rating !== 'ok') seen.set(`${point.toLowerCase()}=${rating}`, `${point.toLowerCase().replace(/\bac\b/, 'AC')} rated ${rating === 'now' ? 'urgent' : 'soon'}`);

  return FAULTS.filter(f => !f.only || f.only(profile)).flatMap(({ signs, suits, only, ...f }) => {
    const found = Object.entries(signs).filter(([sign]) => seen.has(sign));
    if (!found.length) return [];
    const because = [...new Set(found.sort((a, b) => b[1] - a[1]).map(([sign]) => seen.get(sign)))], weights = found.map(([, w]) => w);
    if (suits?.when(profile)) { weights.push(suits.weight); because.push(suits.why); }
    // Each piece of evidence removes part of the remaining doubt, so two weak signs together count for more than either alone.
    const certainty = 1 - weights.reduce((doubt, w) => doubt * (1 - w), 1);
    return certainty < SHOWN_FROM ? [] : [{ ...f, certainty, likely: LIKELY.find(([from]) => certainty >= from)[1], because }];
  }).sort((a, b) => !!b.urgent - !!a.urgent || b.certainty - a.certainty);
}
