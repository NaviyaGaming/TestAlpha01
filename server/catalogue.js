// Starter packages. Once imported, prices, times and descriptions live in Supabase.
// Each entry is [name, description, price in rupees, estimated minutes, optional scope].
const groups = {
  'Routine maintenance': [
    ['Full Vehicle Service', 'Inspect brakes, fluids, filters, lights, steering and tires.', 25000, 210, 'road'],
    ['Engine Air Filter Service', 'Inspect and clean the intake housing and check filter condition.', 2500, 30, 'engine'],
    ['Spark Plug Inspection', 'Check plug wear, gaps and ignition connections.', 3500, 45, 'engine'],
    ['Fuel Injector Cleaning', 'Clean injectors and check engine response.', 8500, 90, 'car-engine'],
    ['Throttle Body Cleaning', 'Remove intake deposits and check idle quality.', 5500, 60, 'car-engine'],
    ['Diesel Fuel Filter Service', 'Check the fuel filter and drain the water separator.', 4500, 45, 'car-diesel'],
    ['Drive Belt Inspection', 'Check belts, pulleys and tensioners for wear.', 2500, 30, 'car-engine'],
    ['Engine Oil Leak Check', 'Trace visible oil leaks around seals and gaskets.', 4000, 45, 'engine'],
  ],
  'Brakes & wheels': [
    ['Tire Rotation', 'Rotate tires and adjust pressures to specification.', 2500, 30, 'road'],
    ['Puncture Repair', 'Inspect and repair one eligible tread puncture.', 1800, 30],
    ['Wheel Balancing', 'Balance four wheels and check for vibration.', 4000, 60, 'road'],
    ['Tire Pressure Sensor Check', 'Scan TPMS sensors and check reported pressures.', 3500, 30, 'road'],
    ['Brake Fluid Change', 'Replace brake fluid and bleed the hydraulic system.', 6500, 60],
    ['Brake Pad Inspection', 'Measure pad thickness and check disc condition.', 3000, 30],
    ['Parking Brake Adjustment', 'Inspect the parking brake and adjust travel.', 3500, 45, 'road'],
    ['ABS Diagnostic', 'Read anti-lock brake faults and check wheel speed sensors.', 5500, 60],
    ['Wheel Bearing Inspection', 'Check bearing noise, roughness and play.', 3000, 45],
  ],
  'Steering & suspension': [
    ['Suspension Check', 'Inspect springs, dampers, bushes and mounting points.', 6500, 90],
    ['Steering System Check', 'Inspect steering play, linkages and rack condition.', 4500, 60, 'road'],
    ['Shock Absorber Test', 'Check damping, mounts and visible leaks.', 3500, 45],
    ['CV Joint Inspection', 'Check drive shaft joints, boots and grease leakage.', 3500, 45, 'road'],
    ['Chassis Inspection', 'Inspect underbody damage, corrosion and mounting points.', 5500, 60, 'road'],
  ],
  'Transmission & drivetrain': [
    ['Automatic Transmission Diagnostic', 'Check shift quality, fluid condition and fault codes.', 8500, 90, 'car-engine'],
    ['Manual Gearbox Check', 'Check gear engagement, noise and oil leaks.', 5000, 60, 'car-engine'],
    ['Clutch Inspection', 'Check pedal travel, engagement and clutch slip.', 4500, 60, 'engine'],
    ['Differential Service', 'Inspect seals and check gear oil condition and level.', 6500, 75, 'road'],
    ['Transfer Case Inspection', 'Check four-wheel drive engagement and transfer case leaks.', 6000, 60, '4wd'],
  ],
  'Cooling & AC': [
    ['AC Service', 'Check cooling performance, vents and refrigerant pressure.', 7500, 120, 'road'],
    ['AC Leak Test', 'Locate refrigerant leaks and inspect hoses and seals.', 5500, 60, 'road'],
    ['Cabin Filter Service', 'Inspect the cabin filter and clean the intake area.', 2500, 30, 'road'],
    ['AC Vent Sanitizing', 'Clean vents and treat odors in the ventilation system.', 4000, 45, 'road'],
    ['Radiator Flush', 'Flush the cooling circuit and refill coolant.', 8500, 90, 'car-engine'],
    ['Cooling System Pressure Test', 'Check the radiator, cap and hoses for leaks.', 4000, 45, 'car-engine'],
    ['Overheating Diagnostic', 'Test cooling fans, thermostat and coolant circulation.', 6500, 90, 'car-engine'],
  ],
  'Electrical & diagnostics': [
    ['Engine Diagnostic', 'Scan engine fault codes and review live readings.', 6500, 90, 'engine'],
    ['Battery Load Test', 'Test the low-voltage battery and terminal condition.', 2000, 30],
    ['Alternator Test', 'Measure charging output under electrical load.', 3000, 30, 'car-engine'],
    ['Starter Motor Check', 'Test cranking, cables and starter current draw.', 3500, 45, 'car-engine'],
    ['Headlight Alignment', 'Check lamp operation and adjust beam aim.', 2500, 30],
    ['Electrical Drain Diagnostic', 'Trace unexpected battery drain while parked.', 7500, 120],
    ['Lighting & Signal Check', 'Test headlights, brake lights, indicators and horn.', 1800, 30],
    ['Exhaust System Inspection', 'Check mounts, pipes and silencers for leaks or damage.', 3500, 45, 'engine'],
  ],
  'Hybrid & electric': [
    ['Hybrid System Service', 'Inspect hybrid battery performance and read system faults.', 18000, 120, 'hybrid'],
    ['Hybrid Battery Fan Cleaning', 'Clean battery cooling vents, fan and filter.', 8500, 90, 'hybrid'],
    ['EV Battery Health Report', 'Read available battery health data and cell balance.', 12000, 90, 'ev'],
    ['Charging Port Diagnostic', 'Inspect the charge inlet, locking mechanism and charging faults.', 8500, 60, 'ev'],
    ['Electric Drive Diagnostic', 'Scan motor and inverter systems for stored faults.', 9500, 90, 'ev'],
  ],
  'Cleaning & detailing': [
    ['Exterior Wash', 'Wash bodywork, wheels and exterior glass.', 2000, 30],
    ['Interior Vacuum & Wipe', 'Vacuum floors and seats and wipe cabin surfaces.', 3000, 45, 'road'],
    ['Full Interior Detailing', 'Deep clean seats, carpets, trim and dashboard.', 14000, 240, 'road'],
    ['Seat Shampoo', 'Shampoo fabric seats and extract dirt and moisture.', 7500, 120, 'road'],
    ['Wash & Wax', 'Wash the exterior and apply protective wax.', 5500, 90],
    ['Headlight Restoration', 'Polish cloudy headlight lenses and apply protection.', 6500, 90],
    ['Paint Polishing', 'Machine polish light swirls and surface marks.', 18000, 240, 'road'],
    ['Underbody Wash', 'Clean road dirt from the undercarriage and wheel arches.', 3500, 45, 'road'],
    ['Windshield Water Repellent', 'Clean the windshield and apply a water-repellent coating.', 3500, 45, 'road'],
  ],
  'Inspections': [
    ['Pre-Purchase Inspection', 'Review vehicle condition and provide a written findings list.', 12500, 120],
    ['Pre-Trip Safety Check', 'Check tires, lights, fluids, brakes and emergency equipment.', 4000, 45],
    ['Post-Accident Inspection', 'Document visible damage and identify areas needing further checks.', 8500, 90],
    ['Wiper & Washer Service', 'Check blades, washer jets, pump operation and fluid level.', 2000, 30, 'road'],
  ],
  'Motorcycles & scooters': [
    ['Chain Cleaning & Adjustment', 'Clean and lubricate the chain and set tension.', 2000, 30, 'bike'],
    ['Scooter CVT Inspection', 'Inspect belt wear, rollers and clutch condition.', 4500, 60, 'bike'],
    ['Fork & Steering Head Check', 'Inspect fork seals, steering bearings and alignment.', 3500, 45, 'bike'],
    ['Motorcycle Tune-Up', 'Check idle, throttle response, spark plug and controls.', 5500, 75, 'bike-engine'],
  ],
};

export const starterServices = Object.entries(groups).flatMap(([category, rows]) =>
  rows.map(([service_name, description, price, minutes, scope]) => ({
    category, scope, service_name, description, price,
    est_time: minutes < 60 ? minutes + ' min' : minutes === 60 ? '1 Hour' : minutes / 60 + ' Hours',
  })));

const key = name => name.trim().toLowerCase();
const metadata = new Map(starterServices.map(s => [key(s.service_name), s]));
for (const [name, category, scope] of [
  ['Tire Replacement (Set of 4)', 'Brakes & wheels', 'road'],
  ['Wheel Alignment & Balancing', 'Brakes & wheels', 'road'],
  ['Oil & Filter Change', 'Routine maintenance', 'engine'],
  ['Brake Inspection & Service', 'Brakes & wheels'],
  ['Full Diagnostic & Inspection', 'Inspections'],
  ['Battery & Electrical Check', 'Electrical & diagnostics'],
  ['Vehicle Paint & Body', 'Bodywork'], ['Full Body Repaint', 'Bodywork'],
  ['Oil Change', 'Routine maintenance', 'engine'], ['Brake Service', 'Brakes & wheels'],
  ['Engine Service', 'Routine maintenance', 'engine'],
  ['Full 4x4 Service', 'Transmission & drivetrain'],
  ['Suspension & Chassis Check', 'Steering & suspension'],
  ['Tire Rotation & Alignment', 'Brakes & wheels'],
  ['Full Service', 'Routine maintenance'], ['Air Suspension Diagnostic', 'Steering & suspension'],
]) metadata.set(key(name), { category, scope });

export function describeService(row) {
  return { ...row, category: metadata.get(key(row.service_name))?.category || 'Other services' };
}

// The vehicles this workshop services. Keep in step with client-app/src/vehicles.js.
export const vehicleTypes = ['car', 'suv', 'van', 'minivan', 'pickup'];
export const fuels = ['Petrol', 'Diesel', 'Hybrid', 'Plug-in hybrid', 'Electric', 'LPG', 'CNG', 'Hydrogen', 'Flex fuel', 'Biodiesel', 'Other'];
export const maxYear = () => new Date().getFullYear() + 1;

// Sri Lankan plates: modern "CAB-1234" with an optional province ("WP CAB-1234"),
// or the older numeric series "15-1234" (written "15 ශ්‍රී 1234"). Keep in step with client-app/src/vehicles.js.
const provinces = 'WP|CP|SP|NP|EP|NW|NC|UP|SG';
export function normalizePlate(input) {
  const s = String(input ?? '').toUpperCase().replace(/(\d)\s*(?:ශ්\u200D?රී|SRI)\s*(?=\d)/g, '$1-').trim();
  let m = new RegExp(`^(?:(${provinces})[\\s-]*)?([A-Z]{2,3})[\\s-]*(\\d{4})$`).exec(s);
  if (m) return `${m[1] ? m[1] + ' ' : ''}${m[2]}-${m[3]}`;
  m = /^(\d{1,3})(?:\s*-\s*|\s+)(\d{4})$/.exec(s);
  return m ? `${m[1]}-${m[2]}` : null;
}
export const plateHelp = 'Enter a Sri Lankan number plate such as CAB-1234, WP CAB-1234 or 15-1234.';

// Returns why a vehicle can't be serviced here, or '' when it can.
export function vehicleError({ type, model, fuel, year }) {
  if (!vehicleTypes.includes(type)) return 'Sorry, we only service cars, SUVs, vans and pickups.';
  if (!String(model ?? '').trim()) return 'Please select the vehicle model.';
  if (!fuels.includes(fuel)) return 'Please select the fuel type.';
  if (year !== undefined && !(Number.isInteger(year) && year >= 1950 && year <= maxYear()))
    return `Please enter a year between 1950 and ${maxYear()}.`;
  return '';
}

function applicable(scope, type, fuel) {
  const bike = ['motorcycle', 'scooter'].includes(type);
  const car = !bike && type !== 'three-wheeler';
  const engine = !['Electric', 'Hydrogen'].includes(fuel);
  const diesel = ['Diesel', 'Biodiesel'].includes(fuel);
  switch (scope) {
    case 'bike': return bike;
    case 'bike-engine': return bike && engine;
    case 'road': return car;
    case 'engine': return engine;
    case 'car-engine': return car && engine;
    case 'diesel': return diesel;
    case 'car-diesel': return car && diesel;
    case 'ev': return ['Electric', 'Plug-in hybrid'].includes(fuel);
    case 'hybrid': return ['Hybrid', 'Plug-in hybrid'].includes(fuel);
    case '4wd': return ['suv', 'pickup', 'truck'].includes(type);
    default: return true;
  }
}

export function servicesFor(rows, { model = '', type = '', fuel = '' }) {
  // Older model packages use shorter names for these general services.
  const aliases = new Map([
    ['oil change', 'oil & filter change'],
    ['brake service', 'brake inspection & service'],
    ['full service', 'full vehicle service'],
  ]);
  const result = new Map();
  for (const row of rows) {
    if (row.model && key(row.model) !== key(model)) continue;
    const name = key(row.service_name);
    if (!applicable(metadata.get(name)?.scope, type, fuel)) continue;
    const group = aliases.get(name) || name;
    if (row.model || !result.has(group)) result.set(group, describeService(row));
  }
  return [...result.values()].sort((a, b) => a.service_name.localeCompare(b.service_name));
}
