// Vehicle makes/models/year ranges (moved from the old services.js).
export const vehicleDatabase = {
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

export const yearRanges = {
    "Corolla": [1990,2026], "Prius": [1997,2026], "Aqua": [2011,2026],
    "Vitz": [1999,2019], "Camry": [1990,2026], "Axio": [2006,2026],
    "Premio": [2001,2021], "Allion": [2001,2021], "Yaris": [1999,2026],
    "Sunny": [1990,2026], "Wingroad": [1996,2018], "Leaf": [2010,2026],
    "Sylphy": [2000,2026], "March": [1992,2022], "Bluebird": [1990,2012],
    "Civic": [1990,2026], "Fit": [2001,2026], "Accord": [1990,2026],
    "Grace": [2014,2020], "Insight": [1999,2022], "City": [1996,2026],
    "Alto": [1990,2026], "Swift": [2004,2026], "Wagon R": [1993,2026],
    "Baleno": [1995,2026], "K12": [2000,2020], "3": [2003,2026],
    "6": [2002,2026], "Demio": [1996,2019], "Axela": [2003,2019],
    "CX-3": [2015,2026], "3 Series": [1990,2026], "5 Series": [1990,2026],
    "7 Series": [1990,2026], "M3": [1992,2026], "M5": [1990,2026],
    "A-Class": [1997,2026], "C-Class": [1993,2026], "E-Class": [1990,2026],
    "S-Class": [1990,2026], "CLA": [2013,2026], "A3": [1996,2026],
    "A4": [1994,2026], "A6": [1994,2026], "A8": [1994,2026],
    "RS3": [2011,2026], "Polo": [1990,2026], "Golf": [1990,2026],
    "Passat": [1990,2026], "Jetta": [1990,2026], "Beetle": [1998,2019],
    "Lancer": [1990,2017], "Mirage": [1991,2026], "Lancer EX": [2007,2017],
    "Galant": [1990,2012], "XE": [2015,2026], "XF": [2007,2026],
    "XJ": [1997,2019], "F-Type": [2013,2026],

    "Hiace": [1990,2026], "KDH": [2004,2020],
    "Hiace Grand Cabin": [2005,2026], "Estima": [1990,2019],
    "Voxy": [2001,2026], "Noah": [2001,2026], "Caravan": [1990,2026],
    "Vanette": [1990,2026], "Elgrand": [1997,2026], "Serena": [1991,2026],
    "Every": [1990,2026], "APV": [2004,2020], "Grandis": [2003,2011],
    "Delica": [1990,2026], "Outlander": [2005,2026], "Sprinter": [1995,2026],
    "Vito": [1996,2026], "V-Class": [1996,2026],
    "Transporter": [1990,2026], "Caddy": [1995,2026],
    "Multivan": [2003,2026],

    "Fortuner": [2005,2026], "RAV4": [1994,2026],
    "Land Cruiser": [1990,2026], "Prado": [1990,2026],
    "Rush": [2006,2026], "Harrier": [1997,2026], "CR-V": [1997,2026],
    "Vezel": [2013,2026], "HR-V": [1999,2026], "BR-V": [2015,2026],
    "Pilot": [2003,2026], "X-Trail": [2000,2026], "Juke": [2010,2019],
    "Patrol": [1990,2026], "Terrano": [1993,2006],
    "Pajero": [1990,2021], "Montero": [1990,2021], "ASX": [2010,2026],
    "Sportage": [1995,2026], "Sorento": [2002,2026], "Seltos": [2019,2026],
    "Tucson": [2004,2026], "Santa Fe": [2000,2026], "Creta": [2014,2026],
    "Palisade": [2018,2026], "Defender": [1990,2026],
    "Range Rover": [1990,2026], "Discovery": [1990,2026],
    "Evoque": [2011,2026], "Velar": [2017,2026], "X1": [2009,2026],
    "X3": [2003,2026], "X5": [1999,2026], "X6": [2008,2026],
    "X7": [2018,2026], "Q3": [2011,2026], "Q5": [2008,2026],
    "Q7": [2005,2026], "Q8": [2018,2026], "F-Pace": [2016,2026],
    "E-Pace": [2017,2026], "I-Pace": [2018,2026],
    "Wrangler": [1990,2026], "Cherokee": [1990,2026],
    "Grand Cherokee": [1993,2026],

    "Dio": [1990,2026], "Hornet": [1998,2026], "CBR 250": [2011,2026],
    "Unicorn": [2004,2026], "Activa": [2000,2026], "CB350": [2020,2026],
    "FZ": [2008,2026], "R15": [2008,2026], "MT-15": [2019,2026],
    "Fazer": [2001,2020], "YZF-R1": [1998,2026], "Pulsar": [2001,2026],
    "Dominar": [2016,2026], "Discover": [2004,2020], "Avenger": [2001,2026],
    "Classic 350": [2009,2026], "Himalayan": [2016,2026],
    "Meteor 350": [2020,2026], "Interceptor 650": [2018,2026],
    "Gixxer": [2014,2026], "Access": [2007,2026],
    "V-Strom": [2004,2026], "GSX-R": [1990,2026],
    "Apache": [2005,2026], "Ntorq": [2018,2026], "Jupiter": [2013,2026],
    "Duke 200": [2012,2026], "Duke 390": [2013,2026],
    "Adventure 390": [2019,2026], "Ninja 400": [2018,2026],
    "Z900": [2017,2026], "Versys 650": [2007,2026],

    "N-Series": [1990,2026], "FRR": [1990,2026], "FTR": [1990,2026],
    "Elf": [1990,2026], "LPT": [1990,2026], "Ace": [2005,2026],
    "LPK": [1990,2026], "Xenon": [2007,2020], "Canter": [1990,2026],
    "Fighter": [1990,2026], "FK": [1990,2026], "Quon": [2004,2026],
    "Kuzer": [2016,2026], "MK": [1990,2026], "Comet": [2000,2026],
    "Husky": [2000,2026], "Captain": [2010,2026], "Atego": [1998,2026],
    "Actros": [1996,2026], "Arocs": [2013,2026],

    "Coaster": [1990,2026], "Hiace Commuter": [1990,2026],
    "Rosa": [1990,2026], "Aero": [1990,2026], "Fuso": [1990,2026],
    "County": [1998,2026], "Universe": [2006,2026], "Solati": [2015,2026],
    "Viking": [1990,2026], "Leopard": [1990,2026], "Sunbeam": [1990,2026],
    "NQR Bus": [1990,2026], "FRR Bus": [1990,2026]
};

