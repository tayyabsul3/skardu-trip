// What a trip is remembered for: stamps from the viewpoints, numbers, and the title on the final card
export const STAMPS = {
  Taxila: { top: 'GANDHARA', urdu: 'ٹیکسلا', color: '#7a4a1e' },
  Besham: { top: 'ABASEEN', urdu: 'بشام', color: '#1f5a6b' },
  'Lulusar Lake': { top: 'LULUSAR 3,410 m', urdu: 'لولوسر', color: '#17608a' },
  'Babusar Top': { top: 'BABUSAR 4,173 m', urdu: 'بابوسر ٹاپ', color: '#8a2a1e' },
  'Raikot Bridge': { top: 'NANGA PARBAT VIEW', urdu: 'نانگا پربت', color: '#3a4a7a' },
  Jaglot: { top: 'THREE RANGES', urdu: 'تین پہاڑی سلسلے', color: '#5a3a6a' },
  Katpana: { top: 'COLD DESERT', urdu: 'کٹپنا', color: '#a3762a' },
  Satpara: { top: 'SATPARA TROUT', urdu: 'سدپارہ', color: '#1d6a86' },
  Kharpocho: { top: 'KHARPOCHO FORT', urdu: 'کھرپوچو', color: '#6b4326' },
  Deosai: { top: 'DEOSAI 4,114 m', urdu: 'دیوسائی', color: '#4b7a2e' },
  Kachura: { top: 'KACHURA LAKES', urdu: 'کچورا', color: '#1f6a48' },
};

export const newStats = () => ({
  falls: 0,
  topSpeed: 0, // km/h on the speedometer
  kicks: 0, // that landed
  knocked: 0, // friends who fell because of you
  closest: null, // metres between you and a passing vehicle
  offRoad: 0, // metres
  chai: 0,
  lifts: 0, // people and parcels brought where they had to go
  rocks: 0, // seconds of moving rocks
});

/** Best fitting title first. Each is [test, title, reason]. */
const TITLES = [
  [(s) => s.knocked >= 3, 'Room ka Badmash', (s) => `${s.knocked} doston ko gira diya`],
  [(s) => s.lifts >= 4, 'Sarak ka Farishta', (s) => `${s.lifts} logon ke kaam aaye`],
  [(s) => s.falls >= 12, 'Zameen ka Aashiq', (s) => `${s.falls} dafa sarak ko gale lagaya`],
  [
    (s) => s.closest !== null && s.closest < 0.12,
    'Truck ka Saala',
    () => 'itna qareeb koi rishtedar hi jata hai',
  ],
  [(s) => s.topSpeed >= 125, 'Pindi ka Rocket', (s) => `${Math.round(s.topSpeed)} ki raftaar`],
  [(s) => s.offRoad > 6000, 'Khet ka Sher', () => 'sarak bas mashwara thi'],
  [(s) => s.chai >= 8, 'Chai ka Mureed', (s) => `${s.chai} cup, aur ginti jaari hai`],
  [(s) => s.rocks > 40, 'Pahar ka Mazdoor', () => 'landslide apne haathon se hatayi'],
  [(s) => s.falls === 0, 'Ammi ka Achha Bacha', () => 'aik dafa bhi nahi gire'],
  [() => true, 'Sidha Saadha Musafir', () => 'aaram se gaye, aaram se pohanche'],
];

/** The title of this trip: { title, reason }. */
export function titleOf(stats) {
  const [, title, reason] = TITLES.find(([test]) => test(stats));
  return { title, reason: reason(stats) };
}
