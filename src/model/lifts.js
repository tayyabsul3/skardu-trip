// People who ask for a lift, and parcels that have to go up the road.
// look: see seatedPerson(). wants: what keeps them happy, see controller/jobs.js. pay: rupees for each kilometre
export const RIDERS = {
  student: {
    name: 'Bilal',
    look: { seed: 11, bags: '#2f4a7a' },
    wants: 'time',
    pay: 32,
    ask: 'Bhai paper hai mera! Time pe pohancha do, please.',
    story: [
      'Bilal: "Raat bhar parha hai, ab bas pohanch jaun."',
      'Bilal: "Engineering kar raha hun. Skardu ka pehla bridge main banaunga."',
    ],
    happy: 'Bilal: "Time se pehle! Aap hero ho bhai."',
    sad: 'Bilal: "Paper shuru ho gaya... chalo, supply de dunga."',
  },
  baba: {
    name: 'Rehmat Baba',
    look: { seed: 23, shawl: '#6b5a44' },
    wants: 'slow',
    pay: 30,
    ask: 'Beta, aaram se chalna. Haddiyan purani hain.',
    story: [
      'Baba: "1978 mein yeh sarak banti dekhi thi maine."',
      'Baba: "Pehle Pindi jaane mein chaar din lagte thay, beta."',
    ],
    happy: 'Baba: "Jeetay raho beta. Yeh akhrot rakh lo."',
    sad: 'Baba: "Beta, agli baar bus mein jaunga."',
  },
  doctor: {
    name: 'Dr Sana',
    look: { seed: 37, shawl: '#4d6b70', scarf: '#d8cfc0', bags: '#a33228' },
    wants: 'time',
    pay: 45,
    ask: 'Gaon mein dawaiyan pohanchani hain. Jaldi, magar salamat.',
    story: [
      'Dr Sana: "Aagay do ghante tak koi clinic nahi hai."',
      'Dr Sana: "Teen saal se yahin hun. Ab Lahore mein saans nahi aati."',
    ],
    happy: 'Dr Sana: "Bohat shukriya. Dawai waqt par pohanch gayi."',
    sad: 'Dr Sana: "Der ho gayi, par pohanch to gaye."',
  },
  eggs: {
    name: 'Gul Khan',
    look: { seed: 41, scarf: '#8b2f2a', bags: '#b99b6b' },
    wants: 'eggs',
    pay: 26,
    ask: '60 anday hain saath. Har jhatka mujhe lagega!',
    story: [
      'Gul Khan: "Desi anday hain. Har murgi ka naam pata hai."',
      'Gul Khan: "Speed breaker se pehle bata dena, main tokri utha lunga."',
    ],
    happy: 'Gul Khan: "Aik bhi zyada nahi toota. Yeh lo, do anday aap ke."',
    sad: 'Gul Khan: "Anday nahi, omelette pohanchaya hai tum ne."',
  },
  soldier: {
    name: 'Sajid',
    look: { seed: 53, shawl: '#5b6147', bags: '#4b5236' },
    wants: 'time',
    pay: 30,
    ask: 'Chhutti mili hai, das din ki. Beti ki salgirah hai aaj.',
    story: [
      'Sajid: "Chhe mahine baad ghar ja raha hun."',
      'Sajid: "Gurya li hai us ke liye. Bag mein hai, dabana mat."',
    ],
    happy: 'Sajid: "Cake abhi kata nahi! Andar aao, chai pi ke jana."',
    sad: 'Sajid: "So gayi hogi ab. Subah mil lunga."',
  },
  painter: {
    name: 'Ustad Noor',
    look: { seed: 67, shawl: '#7a3b2b', bags: '#20698a' },
    wants: 'slow',
    pay: 34,
    ask: 'Truck paint karta hun. Aahista chalo to nazara bhi dekh lein.',
    story: [
      'Ustad Noor: "Us truck ka mor maine banaya tha. Bees rang hain us mein."',
      'Ustad Noor: "Tumhari gaari par bhi likh dun? Jalne walay ka munh kala."',
    ],
    happy: 'Ustad Noor: "Kya safar tha! Agli dafa tumhara naam likhunga, muft."',
    sad: 'Ustad Noor: "Bhai, rang hil gaye saare."',
  },
};
export const PARCELS = [
  ['mithai', 'Mithai for a wedding'],
  ['medicine', 'Medicine for the clinic'],
  ['parts', 'Jeep parts for a workshop'],
  ['wool', 'A bundle of Hunza wool'],
  ['post', 'A sack of letters'],
];
export const EGGS = 60;
export const PARCEL_PAY = 24; // rupees for each kilometre
