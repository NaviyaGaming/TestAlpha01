// Same file lives in client-app and admin-app; keep them in step.
// Base catalogue from Savage3D/car-makes-models-data (see public/car-models-LICENSE.txt).
import cars from './car-models.json' with { type: 'json' };

const local = {
    car: {
        "Toyota": ["Corolla","Prius","Aqua","Vitz","Camry","Axio","Premio","Allion","Yaris"],
        "Nissan": ["Sunny","Wingroad","Leaf","Sylphy","March","Bluebird"],
        "Honda": ["Civic","Fit","Accord","Grace","Insight","City"],
        "Suzuki": ["Alto","Swift","Wagon R","Baleno","K12"],
        "Mazda": ["3","6","Demio","Axela","CX-3"],
        "BMW": ["3 Series","5 Series","7 Series","M3","M5"],
        "Mercedes-Benz": ["A-Class","C-Class","E-Class","S-Class","CLA"],
        "Audi": ["A3","A4","A6","A8","RS3"],
        "Volkswagen": ["Polo","Golf","Passat","Jetta","Beetle"],
        "Mitsubishi": ["Lancer","Mirage","Lancer EX","Galant"],
        "Jaguar": ["XE","XF","XJ","F-Type"]
    },

    van: {
        "Toyota": ["Hiace","KDH","Hiace Grand Cabin","Estima","Voxy","Noah"],
        "Nissan": ["Caravan","Vanette","Elgrand","Serena"],
        "Suzuki": ["Every","APV"],
        "Mitsubishi": ["Grandis","Delica","Outlander"],
        "Mercedes-Benz": ["Sprinter","Vito","V-Class"],
        "Volkswagen": ["Transporter","Caddy","Multivan"]
    },

    suv: {
        "Toyota": ["Fortuner","RAV4","Land Cruiser","Prado","Rush","Harrier"],
        "Honda": ["CR-V","Vezel","HR-V","BR-V","Pilot"],
        "Nissan": ["X-Trail","Juke","Patrol","Terrano"],
        "Mitsubishi": ["Outlander","Pajero","Montero","ASX"],
        "Kia": ["Sportage","Sorento","Seltos"],
        "Hyundai": ["Tucson","Santa Fe","Creta","Palisade"],
        "Land Rover": ["Defender","Range Rover","Discovery","Evoque","Velar"],
        "BMW": ["X1","X3","X5","X6","X7"],
        "Audi": ["Q3","Q5","Q7","Q8"],
        "Jaguar": ["F-Pace","E-Pace","I-Pace"],
        "Jeep": ["Wrangler","Cherokee","Grand Cherokee"]
    },

    motorcycle: {
        "Honda": ["Dio","Hornet","CBR 250","Unicorn","Activa","CB350"],
        "Yamaha": ["FZ","R15","MT-15","Fazer","YZF-R1"],
        "Bajaj": ["Pulsar","Dominar","Discover","Avenger"],
        "Royal Enfield": ["Classic 350","Himalayan","Meteor 350","Interceptor 650"],
        "Suzuki": ["Gixxer","Access","V-Strom","GSX-R"],
        "TVS": ["Apache","Ntorq","Jupiter"],
        "KTM": ["Duke 200","Duke 390","Adventure 390"],
        "Kawasaki": ["Ninja 400","Z900","Versys 650"]
    },

    truck: {
        "Isuzu": ["N-Series","FRR","FTR","Elf"],
        "Tata": ["LPT","Ace","LPK","Xenon"],
        "Mitsubishi": ["Canter","Fighter","FK"],
        "UD": ["Quon","Kuzer","MK"],
        "Ashok Leyland": ["Comet","Husky","Captain"],
        "Mercedes-Benz": ["Atego","Actros","Arocs"]
    },

    bus: {
        "Toyota": ["Coaster","Hiace Commuter"],
        "Mitsubishi": ["Rosa","Aero","Fuso"],
        "Hyundai": ["County","Universe","Solati"],
        "Ashok Leyland": ["Viking","Leopard","Sunbeam"],
        "Isuzu": ["NQR Bus","FRR Bus"]
    }
};

const additions = {
  car: {
    Toyota: ['Raize', 'Wigo', 'Passo', 'Belta', 'Corolla Cross', 'Crown', 'GR86', 'bZ4X'],
    Honda: ['N-Box', 'N-WGN', 'Freed', 'Shuttle', 'Jade', 'WR-V'],
    Suzuki: ['Spacia', 'Celerio', 'Dzire', 'Hustler', 'Fronx', 'S-Presso'],
    'Maruti Suzuki': ['Alto 800', 'Alto K10', 'Swift', 'Baleno', 'Wagon R', 'Dzire', 'Brezza', 'Ertiga'],
    Perodua: ['Axia', 'Myvi', 'Viva', 'Bezza', 'Kancil', 'Ativa'],
    Micro: ['Panda', 'Panda Cross', 'Trend', 'MX7'],
    Hyundai: ['Ioniq 5', 'Ioniq 6', 'Exter', 'Aura'], Kia: ['EV3', 'EV6', 'EV9', 'K3', 'K5'],
    BYD: ['Dolphin', 'Seal', 'Atto 3', 'Atto 1', 'Seagull', 'Qin Plus', 'Han', 'Tang', 'Seal 5', 'Seal 6', 'Seal 7'],
    Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X', 'Cybertruck'],
    MG: ['MG4', 'MG5', 'ZS EV', 'Cyberster'], Tata: ['Tiago', 'Tigor', 'Altroz', 'Punch', 'Nexon', 'Nano'],
    Geely: ['Emgrand', 'Coolray', 'EX5'], Chery: ['Arrizo 5', 'Arrizo 8', 'Tiggo 7'],
    GAC: ['Aion Y', 'Aion S', 'Aion V'], Wuling: ['Air EV', 'Mini EV', 'Bingo'],
    NIO: ['ET5', 'ET7', 'ES6'], XPeng: ['P7', 'G6', 'G9'], Zeekr: ['001', '007', 'X'],
    Xiaomi: ['SU7', 'YU7'], Lucid: ['Air', 'Gravity'], VinFast: ['VF 3', 'VF 5', 'VF 8'],
    Genesis: ['G70', 'G80', 'G90'], Renault: ['Kwid', 'Triber'], Datsun: ['GO', 'red i-GO'],
    Daihatsu: ['Mira', 'Mira e:S', 'Move', 'Tanto', 'Boon', 'Cast', 'Sirion'], Proton: ['Saga', 'Persona', 'Iriz'],
    Changan: ['Alsvin', 'Eado'], 'Maruti Suzuki': ['Celerio', 'Ignis'],
  },
  suv: {
    Toyota: ['Raize', 'Corolla Cross', 'C-HR', 'Yaris Cross', 'Hilux Surf', 'Land Cruiser 250'],
    Suzuki: ['Jimny', 'Vitara', 'Grand Vitara', 'Brezza', 'Fronx'], Nissan: ['Magnite', 'Kicks', 'Qashqai'],
    Mahindra: ['Scorpio', 'Bolero', 'Thar', 'XUV700', 'XUV300', 'XUV 3XO'],
    Tata: ['Nexon', 'Safari', 'Harrier', 'Punch'], Ford: ['Everest', 'EcoSport', 'Bronco', 'Explorer'],
    BYD: ['Atto 3', 'Seal U', 'Sealion 7', 'Tang'], Haval: ['H6', 'Jolion'], Rivian: ['R1S'],
    Chery: ['Tiggo 4', 'Tiggo 7', 'Tiggo 8'], 'Li Auto': ['L6', 'L7', 'L8', 'L9'],
    Lexus: ['RX', 'NX', 'LX', 'GX'], Subaru: ['Forester', 'Outback', 'Crosstrek'],
    Daihatsu: ['Rocky', 'Terios'], Proton: ['X50', 'X70'], DFSK: ['Glory 580', 'Glory 500', 'Glory iX5'],
    Changan: ['CS35', 'CS55', 'CS75'], Geely: ['Coolray', 'Okavango'],
  },
  van: { Daihatsu: ['Hijet'], DFSK: ['C35', 'K01'], Toyota: ['TownAce', 'LiteAce', 'Alphard', 'Vellfire'], Honda: ['Stepwgn', 'Freed'], Ford: ['Transit', 'Transit Custom'], Tata: ['Winger', 'Magic'], Hyundai: ['Staria', 'H-1'] },
  pickup: { Toyota: ['Hilux', 'Tacoma', 'Tundra'], Ford: ['Ranger', 'F-150', 'Maverick'], Nissan: ['Navara', 'D21', 'Frontier'], Mitsubishi: ['L200', 'Triton'], Isuzu: ['D-Max'], Mazda: ['BT-50'], Rivian: ['R1T'], BYD: ['Shark 6'], RAM: ['1500', '2500'], Chevrolet: ['Colorado', 'Silverado'] },
  motorcycle: {
    Bajaj: ['CT 100', 'Platina', 'Pulsar NS200', 'Pulsar 150'], Honda: ['Super Cub', 'CB125', 'CBR150R', 'CBR600RR', 'Africa Twin'],
    Yamaha: ['MT-07', 'MT-09', 'YZF-R6', 'FZ-S'], Hero: ['Splendor', 'Hunk', 'Glamour', 'XPulse 200'],
    TVS: ['Apache RTR 160', 'Raider', 'Star City'], Ducati: ['Monster', 'Panigale V4', 'Multistrada'],
    'Harley-Davidson': ['Sportster', 'Fat Boy', 'Street Glide'], Triumph: ['Bonneville', 'Tiger', 'Speed 400'],
    BMW: ['G 310 R', 'R 1250 GS', 'S 1000 RR'], Aprilia: ['RS 457', 'RS 660', 'RSV4'],
  },
  scooter: { Honda: ['Dio', 'Activa', 'PCX', 'Click', 'Grazia'], Yamaha: ['Ray ZR', 'NMAX', 'Fascino', 'Aerox'], Suzuki: ['Access 125', 'Burgman Street'], TVS: ['Ntorq', 'Jupiter', 'iQube'], Vespa: ['Primavera', 'Sprint', 'GTS'], Ather: ['450X', 'Rizta'], Ola: ['S1', 'S1 Pro'] },
  'three-wheeler': { Bajaj: ['RE', 'RE 4S', 'Maxima', 'Compact'], TVS: ['King', 'King Deluxe'], Piaggio: ['Ape', 'Ape City'], Mahindra: ['Treo', 'Alfa'], Atul: ['Gem', 'Shakti'] },
  truck: { Hino: ['300', '500', '700'], Toyota: ['Dyna', 'ToyoAce'], Nissan: ['Atlas', 'Cabstar'], Suzuki: ['Carry'], Volvo: ['FH', 'FM', 'FL'], Scania: ['R-Series', 'P-Series'], MAN: ['TGX', 'TGS'], Foton: ['Aumark', 'Auman'] },
  bus: { Tata: ['Starbus', 'LP 1512'], Volvo: ['B7R', 'B11R'], Yutong: ['ZK6122', 'E12'], 'Lanka Ashok Leyland': ['Viking', 'Lynx'], 'Mercedes-Benz': ['Citaro', 'Tourismo'] },
  tractor: { 'Massey Ferguson': ['135', '240', '290'], 'John Deere': ['5050D', '5075E'], Mahindra: ['575 DI', '475 DI'], Kubota: ['L4508', 'MU5501'], 'New Holland': ['3630', '5510'] },
  'ATV / UTV': { Polaris: ['Sportsman', 'Ranger', 'RZR'], 'Can-Am': ['Outlander', 'Maverick'], Yamaha: ['Grizzly', 'Kodiak'] },
  minivan: { Toyota: ['Sienna', 'Noah', 'Voxy'], Honda: ['Odyssey', 'Freed'], Kia: ['Carnival'] },
  motorhome: { Winnebago: ['View', 'Travato'], Fiat: ['Ducato'], Ford: ['Transit'] },
  'heavy equipment': { JCB: ['3CX', '4CX'], Caterpillar: ['320', 'D6'], Komatsu: ['PC200', 'PC210'] },
};

// The vehicles this workshop services. Keep in step with server/catalogue.js.
export const vehicleTypes = ['car', 'suv', 'van', 'minivan', 'pickup'];
const sort = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
const id = (make, model) => `${make}|${model}`.trim().toLowerCase();
const curatedIds = type => [local[type], additions[type]]
  .flatMap(source => Object.entries(source || {}).flatMap(([make, models]) => models.map(model => id(make, model))));
const carIds = new Set(curatedIds('car'));
const otherBodyIds = new Set(vehicleTypes.filter(t => t !== 'car').flatMap(curatedIds).filter(k => !carIds.has(k)));
const catalogue = new Map();
for (const type of vehicleTypes) {
  // ponytail: the imported data has no body style, so any model not listed here as an SUV, van or pickup counts as a car.
  const sources = type === 'car' ? [cars, local.car, additions.car] : [local[type], additions[type]];
  const byMake = new Map();
  for (const source of sources) {
    for (const [make, models] of Object.entries(source || {})) {
      const key = make.toLowerCase();
      const entry = byMake.get(key) || { make, models: new Map() };
      for (const model of models)
        if (type !== 'car' || !otherBodyIds.has(id(make, model))) entry.models.set(model.toLowerCase(), model);
      if (entry.models.size) byMake.set(key, entry);
    }
  }
  catalogue.set(type, byMake);
}

export const fuels = ['Petrol', 'Diesel', 'Hybrid', 'Plug-in hybrid', 'Electric', 'LPG', 'CNG', 'Hydrogen', 'Flex fuel', 'Biodiesel', 'Other'];
const EV = ['Electric'], PHEV = ['Plug-in hybrid'], HEV = ['Hybrid'];
const electricMakes = ['tesla', 'lucid', 'rivian', 'nio', 'xpeng', 'zeekr', 'polestar', 'vinfast'];
// Models sold with only these fuels. Anything not listed keeps the full fuel list.
const fuelByModel = Object.fromEntries(Object.entries({
  Electric: ['Nissan|Leaf', 'Hyundai|Ioniq 5', 'Hyundai|Ioniq 6', 'Kia|EV3', 'Kia|EV6', 'Kia|EV9', 'MG|MG4', 'MG|ZS EV',
    'MG|Cyberster', 'Toyota|bZ4X', 'GAC|Aion Y', 'GAC|Aion S', 'GAC|Aion V', 'Wuling|Air EV', 'Wuling|Mini EV', 'Wuling|Bingo',
    'Xiaomi|SU7', 'Xiaomi|YU7', 'BYD|Dolphin', 'BYD|Seal', 'BYD|Atto 3', 'BYD|Atto 1', 'BYD|Seagull', 'BYD|Sealion 7',
    'Jaguar|I-Pace', 'Geely|EX5'],
  'Plug-in hybrid': ['BYD|Shark 6', 'BYD|Seal 5', 'Li Auto|L6', 'Li Auto|L7', 'Li Auto|L8', 'Li Auto|L9'],
  Hybrid: ['Toyota|Aqua', 'Honda|Insight'],
  'Hybrid,Plug-in hybrid': ['Toyota|Prius'],
  'Plug-in hybrid,Electric': ['BYD|Qin Plus', 'BYD|Han', 'BYD|Tang', 'BYD|Seal U', 'BYD|Seal 6', 'BYD|Seal 7'],
}).flatMap(([list, models]) => models.map(m => [m.toLowerCase(), list.split(',')])));

// Fuels a model can run on, or null when any fuel is possible.
export function fuelsFor(make = '', model = '') {
  if (electricMakes.includes(make.trim().toLowerCase())) return EV;
  return fuelByModel[id(make, model)] || null;
}

const label = t => t === 'suv' ? 'an SUV' : 'a ' + t;
// Returns why the make, model, body style and fuel don't go together, or ''.
export function vehicleProblem({ type, make = '', model = '', fuel, year }) {
  const known = vehicleTypes.filter(t => catalogue.get(t)?.get(make.trim().toLowerCase())?.models.has(model.trim().toLowerCase()));
  if (known.length && !known.includes(type))
    return `${make} ${model} is ${known.map(label).join(' or ')}, not ${label(type)}. Change the vehicle type.`;
  if (year && +year < firstYear(make, model)) return `${make} ${model} was first sold in ${firstYear(make, model)}. Check the year.`;
  const allowed = fuelsFor(make, model);
  if (fuel && allowed && !allowed.includes(fuel)) return `${make} ${model} runs on ${allowed.join(' or ')}, not ${fuel}.`;
  return '';
}

// Sri Lankan plates: modern "CAB-1234" with an optional province ("WP CAB-1234"),
// or the older numeric series "15-1234" (written "15 ශ්‍රී 1234"). Keep in step with server/catalogue.js.
const provinces = 'WP|CP|SP|NP|EP|NW|NC|UP|SG';
export function normalizePlate(input) {
  const s = String(input ?? '').toUpperCase().replace(/(\d)\s*(?:ශ්\u200D?රී|SRI)\s*(?=\d)/g, '$1-').trim();
  let m = new RegExp(`^(?:(${provinces})[\\s-]*)?([A-Z]{2,3})[\\s-]*(\\d{4})$`).exec(s);
  if (m) return `${m[1] ? m[1] + ' ' : ''}${m[2]}-${m[3]}`;
  m = /^(\d{1,3})(?:\s*-\s*|\s+)(\d{4})$/.exec(s);
  return m ? `${m[1]}-${m[2]}` : null;
}

// Put known matches for the body style first, then offer the broader catalogue
// because the imported data does not distinguish body styles.
function preferredFirst(items, preferred) {
  const keys = new Set(preferred.map(value => value.toLowerCase()));
  return items.sort((a, b) => Number(keys.has(b.toLowerCase())) - Number(keys.has(a.toLowerCase())) || sort(a, b));
}

// Brands sold new or commonly imported reconditioned in Sri Lanka, most common first.
// Others can still be typed in. Tiles show the first few for the chosen body style.
const sriLankaMakes = ['Toyota', 'Suzuki', 'Honda', 'Nissan', 'Mitsubishi', 'Mazda', 'Daihatsu', 'Perodua', 'Micro',
  'Hyundai', 'Kia', 'BYD', 'Maruti Suzuki', 'Tata', 'Mahindra', 'Mercedes-Benz', 'BMW', 'Audi', 'Volkswagen',
  'Land Rover', 'Lexus', 'Subaru', 'Isuzu', 'Ford', 'MG', 'Proton', 'Renault', 'Datsun', 'Peugeot', 'Chery',
  'DFSK', 'Changan', 'Geely', 'Haval', 'Jaguar', 'Porsche', 'Volvo', 'MINI', 'Jeep', 'Ssangyong', 'Tesla', 'Chevrolet'];
const rank = new Map(sriLankaMakes.map((make, i) => [make.toLowerCase(), i]));

// Brands for one body style, or for every style when type is ''.
export function makesFor(type) {
  const names = new Map((type ? [type] : vehicleTypes).flatMap(t => [...(catalogue.get(t)?.values() || [])])
    .map(entry => [entry.make.toLowerCase(), entry.make]));
  return [...names.values()].filter(make => rank.has(make.toLowerCase()))
    .sort((a, b) => rank.get(a.toLowerCase()) - rank.get(b.toLowerCase()));
}

// A brand's models with the body styles each is listed under, for one style or all ('').
export function modelTypes(make, type) {
  const byModel = new Map();
  for (const t of type ? [type] : vehicleTypes)
    for (const model of modelsFor(t, make)) {
      const entry = byModel.get(model.toLowerCase()) || { model, types: [] };
      entry.types.push(t);
      byModel.set(model.toLowerCase(), entry);
    }
  return [...byModel.values()];
}

// Brand logo from the open car-logos-dataset; the UI falls back to initials when one is missing.
export const logoUrl = make =>
  `https://cdn.jsdelivr.net/gh/filippofilip95/car-logos-dataset@master/logos/thumb/${make.toLowerCase().replace(/\s+/g, '-')}.png`;

// First year each brand or model was sold, so a 1990 Tesla or a 2005 Aqua can't be picked.
// ponytail: launch years only for brands and models where an old year is plainly wrong; others start at 1950.
const firstYearByMake = { tesla: 2008, byd: 2005, perodua: 1994, proton: 1985, micro: 2000, chery: 1999, geely: 1998,
  haval: 2013, changan: 1996, dfsk: 2003, lexus: 1989, 'maruti suzuki': 1983 };
const firstYearByModel = Object.fromEntries(Object.entries({
  1966: 'Toyota|Corolla, Nissan|Sunny', 1967: 'Toyota|Hiace', 1979: 'Suzuki|Alto', 1982: 'Toyota|Camry, Mitsubishi|Pajero, Mitsubishi|Montero',
  1983: 'Suzuki|Swift, Ford|Ranger, Land Rover|Defender', 1989: 'Land Rover|Discovery', 1990: 'Toyota|Prado',
  1993: 'Suzuki|Wagon R, Kia|Sportage', 1994: 'Toyota|RAV4', 1995: 'Honda|CR-V', 1996: 'Toyota|Premio, Audi|A3',
  1997: 'Toyota|Prius, Toyota|Harrier', 1998: 'Honda|HR-V', 1999: 'Toyota|Vitz, Toyota|Yaris, Honda|Insight, BMW|X5',
  2000: 'Nissan|X-Trail, Mahindra|Bolero', 2001: 'Toyota|Allion, Toyota|Voxy, Toyota|Noah, Honda|Fit, Mitsubishi|Outlander',
  2002: 'Toyota|Alphard, Mahindra|Scorpio', 2003: 'BMW|X3', 2004: 'Toyota|KDH, Toyota|Passo, Hyundai|Tucson',
  2005: 'Toyota|Fortuner, Toyota|Belta, Perodua|Myvi, Mitsubishi|Triton', 2006: 'Toyota|Axio, Toyota|Rush',
  2008: 'Toyota|Vellfire, Honda|Freed, Micro|Panda, Tata|Nano, BMW|X6, Audi|Q5', 2009: 'BMW|X1',
  2010: 'Nissan|Leaf, Nissan|Juke, Mitsubishi|ASX, Micro|Trend', 2011: 'Toyota|Aqua, Honda|N-Box, Micro|MX7, Land Rover|Evoque, Audi|Q3',
  2013: 'Honda|Vezel, Honda|N-WGN, Suzuki|Spacia, Toyota|Wigo', 2014: 'Honda|Grace, Suzuki|Hustler, Hyundai|Creta, Perodua|Axia, Lexus|NX',
  2015: 'Honda|Shuttle, Tesla|Model X, Jaguar|XE', 2016: 'Toyota|C-HR, Suzuki|Brezza, Perodua|Bezza, Nissan|Kicks, Jaguar|F-Pace, Honda|BR-V',
  2017: 'Tesla|Model 3, Tata|Nexon, Land Rover|Velar, Honda|WR-V', 2018: 'Hyundai|Palisade, Jaguar|I-Pace, BMW|X7, Audi|Q8, Chery|Tiggo 8, Geely|Coolray',
  2019: 'Toyota|Raize, Kia|Seltos, MG|ZS EV, Suzuki|S-Presso, Mahindra|XUV300, Tata|Harrier', 2020: 'Toyota|Corolla Cross, Toyota|Yaris Cross, Tesla|Model Y, Nissan|Magnite, Haval|Jolion, Tata|Altroz',
  2021: 'Hyundai|Ioniq 5, Hyundai|Staria, Kia|EV6, BYD|Dolphin, Tata|Punch, Mahindra|XUV700, Perodua|Ativa, Ford|Maverick',
  2022: 'Hyundai|Ioniq 6, Toyota|bZ4X, BYD|Atto 3, BYD|Seal, MG|MG4', 2023: 'Kia|EV9, BYD|Seagull, BYD|Seal U, Suzuki|Fronx, Hyundai|Exter, Tesla|Cybertruck',
  2024: 'Kia|EV3, BYD|Sealion 7, BYD|Shark 6, BYD|Seal 5, Toyota|Land Cruiser 250, Mahindra|XUV 3XO, Geely|EX5', 2025: 'BYD|Atto 1',
}).flatMap(([year, models]) => models.split(', ').map(m => [m.toLowerCase(), +year])));

export const latestYear = () => new Date().getFullYear();
export function firstYear(make = '', model = '') {
  return firstYearByModel[id(make, model)] || firstYearByMake[make.trim().toLowerCase()] || 1950;
}
export function yearsFor(make, model) {
  const years = [];
  for (let y = latestYear(); y >= firstYear(make, model); y--) years.push(String(y));
  return years;
}

export function modelsFor(type, make) {
  const entry = catalogue.get(type)?.get(make.trim().toLowerCase());
  if (!entry) return [];
  const preferred = [local[type], additions[type]].flatMap(source => source?.[entry.make] || []);
  return preferredFirst([...entry.models.values()], preferred);
}
