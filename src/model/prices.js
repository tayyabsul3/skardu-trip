// What things cost along the road, in rupees, like the markets of 2026
export const PRICES = {
  petrol: 350, // a litre
  chai: 100,
  stallChai: 150,
  pakora: 300,
  paratha: 280,
  karahi: 1400,
  naanChanay: 350,
  kebab: 850,
  biscuits: 250,
  lunchBox: 450,
  dryFruit: 1200,
  water: 120,
  fruit: 400,
  juice: 250,
  service: 800,
  air: 50,
  patch: 350,
  tuning: 1800,
  shave: 400,
  massage: 600,
  bath: 350,
  shawl: 3500,
  gloves: 900,
  raincoat: 2200,
  medicine: 650,
  hotel: 6000,
  dayRoom: 3000,
  mechanicCall: 1200,
  tow: 5500,
};
export const START_CASH = 40000;
export const rupees = (amount) => `Rs ${Math.round(amount).toLocaleString()}`;
