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
  },
  suv: {
    Toyota: ['Raize', 'Corolla Cross', 'C-HR', 'Yaris Cross', 'Hilux Surf', 'Land Cruiser 250'],
    Suzuki: ['Jimny', 'Vitara', 'Grand Vitara', 'Brezza', 'Fronx'], Nissan: ['Magnite', 'Kicks', 'Qashqai'],
    Mahindra: ['Scorpio', 'Bolero', 'Thar', 'XUV700', 'XUV300', 'XUV 3XO'],
    Tata: ['Nexon', 'Safari', 'Harrier', 'Punch'], Ford: ['Everest', 'EcoSport', 'Bronco', 'Explorer'],
    BYD: ['Atto 3', 'Seal U', 'Sealion 7', 'Tang'], Haval: ['H6', 'Jolion'], Rivian: ['R1S'],
    Chery: ['Tiggo 4', 'Tiggo 7', 'Tiggo 8'], 'Li Auto': ['L6', 'L7', 'L8', 'L9'],
    Lexus: ['RX', 'NX', 'LX', 'GX'], Subaru: ['Forester', 'Outback', 'Crosstrek'],
  },
  van: { Toyota: ['TownAce', 'LiteAce', 'Alphard', 'Vellfire'], Honda: ['Stepwgn', 'Freed'], Ford: ['Transit', 'Transit Custom'], Tata: ['Winger', 'Magic'], Hyundai: ['Staria', 'H-1'] },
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

export const vehicleTypes = [...Object.keys(additions), 'Other'];
const sort = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
const passenger = ['car', 'suv', 'van', 'pickup', 'minivan'];
const catalogue = new Map();
for (const type of vehicleTypes) {
  if (passenger.includes(type) && catalogue.has('car')) {
    catalogue.set(type, catalogue.get('car'));
    continue;
  }
  const byMake = new Map();
  const sources = passenger.includes(type) ? [cars, ...passenger.flatMap(t => [local[t], additions[t]])]
    : [local[type], additions[type]];
  for (const source of sources) {
    for (const [make, models] of Object.entries(source || {})) {
      const key = make.toLowerCase();
      const entry = byMake.get(key) || { make, models: new Map() };
      for (const model of models) entry.models.set(model.toLowerCase(), model);
      byMake.set(key, entry);
    }
  }
  catalogue.set(type, byMake);
}

// Put known matches for the body style first, then offer the broader catalogue
// because the imported data does not distinguish body styles.
function preferredFirst(items, preferred) {
  const keys = new Set(preferred.map(value => value.toLowerCase()));
  return items.sort((a, b) => Number(keys.has(b.toLowerCase())) - Number(keys.has(a.toLowerCase())) || sort(a, b));
}

export function makesFor(type) {
  const names = [...(catalogue.get(type)?.values() || [])].map(entry => entry.make);
  return preferredFirst(names, Object.keys({ ...local[type], ...additions[type] }));
}

export function modelsFor(type, make) {
  const entry = catalogue.get(type)?.get(make.trim().toLowerCase());
  if (!entry) return [];
  const preferred = [local[type], additions[type]].flatMap(source => source?.[entry.make] || []);
  return preferredFirst([...entry.models.values()], preferred);
}
