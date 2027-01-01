// More of what people shout, on screen only: kind -> mood -> lines. The first lines, with a voice, are in
// src/controller/chatter.js. Nobody says anything to a rider who rides well.
export const REMARKS = {
  cut: {
    angry: [
      'Oye sheeshay mein dekh ke nikla kar!',
      'Andha hai kya? Gaadi nazar nahi aati?',
      'Oye, meri side ka sheesha wapis kar!',
      'Aaja, agle signal pe baat karte hain!',
    ],
    sarcastic: [
      'Wah ji wah, Dhoom 4 ki shooting hai?',
      'Thora aur paas aa jate, chai pila deta.',
      'Itna qareeb? Rishta pakka samjhoon?',
      'Jani, race akele hi jeet gaye. Mubarak!',
    ],
    warm: ['Beta, aaram se. Skardu kahin nahi ja raha.', 'Der se pohancho, magar pohancho zaroor.'],
  },
  cutBike: {
    angry: ['Oye, handle se handle maarega?', 'Abay paer bacha mera!', 'Meri bike ko haath na lagana, oye!'],
    sarcastic: ['Race lagani hai? Pehle petrol dalwa do.', 'Peeche baith jao, itna hi shauq hai to.'],
    warm: ['Yaar, hum dono ke do hi pahiye hain. Dhyan se.', 'Bhai, peeche bachay baithay hain. Aahista.'],
  },
  cutBig: {
    angry: [
      'Oye machhar! Side pe ho!',
      'Brake lagne mein aadha kilometer lagta hai mujhe!',
      'Horn nahi suna? Bees ton hai peeche!',
    ],
    sarcastic: ['Jaldi mein ho? Upar jane ki?', 'Truck ke peeche likha parha tha? Faasla!'],
    warm: ['Chhotay ustad, bara truck dekh ke chalo.', 'Puttar, mujhe tum nazar hi nahi aate wahan.'],
  },
  wrongSide: {
    angry: ['Oye ulti khopri! Seedha ho!', 'Hatt ja saamne se!', 'One way ka matlab pata hai?'],
    sarcastic: [
      'London samajh liya hai kya? Wahan bhi left hai!',
      'Main hi ghalat hoon, aap aate raho.',
      'Shortcut mila hai ya rasta bhool gaye?',
    ],
    scared: ['Oye oye oye! Bachao!', 'Ya Allah khair! Ye kidhar se aa gaya!'],
    warm: ['Beta, left pe. Hamesha left pe.'],
  },
  bump: {
    angry: ['Rok! Rok idhar! Neeche utar!', 'Bumper ka paisa nikaal!', 'Puri sarak chhor ke mujhe hi maara?'],
    sarcastic: [
      'Haath milana tha to ruk jate.',
      'Light theek thi, ab nahi hai. Shukriya.',
      'Parking sensor lagwa lo, jani.',
    ],
    warm: ['Chalo jaan bachi. Gaadi ka kya hai.', 'Khair hai beta, purani gaadi hai.'],
  },
  crash: {
    angry: ['Mobile chala raha tha kya?', 'Ab police bulaon ya sulah karni hai?'],
    sarcastic: ['Uth ja, sarak garam hai.', 'Landing achi thi. Jahaz kahan hai?', 'Das mein se saat number.'],
    warm: [
      'Hilna mat! Haddi check karo pehle.',
      'Shukar hai bach gaya. Paani piyo.',
      'Ammi ko mat batana, bas aaram se jao.',
    ],
  },
  person: {
    angry: ['Oye! Aankhen bike pe rakh aaye ho?', 'Bande ko to chhor do!', 'Chappal utaroon?'],
    sarcastic: ['Seedha dukaan mein aana tha?', 'Ghar tak chhor do, ab takkar maar hi di.'],
    warm: ['Aahista puttar, bachay khelte hain yahan.', 'Koi baat nahi, bas dekh ke.'],
  },
  stall: {
    angry: [
      'Oye meri rehri! Saara maal gir gaya!',
      'Tamatar ke paise de ke ja!',
      'Subah se boni bhi nahi hui thi!',
    ],
    sarcastic: ['Sahab, kharidari utar ke karte hain.', 'Drive through nahi hai ye!'],
    warm: ['Chalo, do kilo le lo, hisaab barabar.'],
  },
  animal: {
    angry: ['Oye! Bakri hai meri, speed breaker nahi!', 'Is ki qeemat pata hai tujhe?'],
    sarcastic: ['Us ne horn to diya tha: main main!', 'Jaanwar sarak pe hai ya bike pe?'],
    warm: ['Bezubaan hai bechara. Dekh ke chalo.'],
  },
  horn: {
    angry: ['Bas kar! Kaan phaar diye!', 'Horn pe baith gaya hai kya?', 'Oye, ur ke jaoon kya?'],
    sarcastic: [
      'Baraat kidhar hai bhai?',
      'Achi dhun hai. Dosri wali bhi sunao.',
      'Horn se sarak nahi khulti, jani.',
    ],
    warm: ['Beta, sab ko jaldi hai. Sabar.'],
  },
  tailgate: {
    angry: ['Peeche hat! Bumper mein ghusna hai?', 'Oye, brake maaroon kya?'],
    sarcastic: ['Dhakka laga rahe ho ya saath chal rahe ho?', 'Number plate yaad ho gayi? Ab peeche ho.'],
    warm: ['Thora faasla beta. Brake achanak lagti hai.'],
  },
  blocking: {
    angry: [
      'Oye hat! Sarak pe charpai bichani hai?',
      'Side pe khara ho, rasta de!',
      'Chalna hai to chal, warna hat!',
    ],
    sarcastic: [
      'Selfie ho gayi? Ab chalein?',
      'Yahan naka laga hai kya?',
      'Parking bohat achi hai. Beech sarak mein!',
    ],
    warm: ['Bike kharab hai bhai? Side pe laga lo.', 'Khair to hai? Dhakka lagaoon?'],
  },
  fastTown: {
    angry: ['Oye aahista! Bazaar hai, motorway nahi!', 'Bachay hain yahan! Slow kar!'],
    sarcastic: ['Aag lagi hai kahin?', 'Rocket aaya, rocket gaya!', 'Chai thandi ho rahi thi kya?'],
    warm: ['Aahista puttar, sab ka mohalla hai.', 'Jaldi ka kaam shaitan ka, beta.'],
  },
  noLights: {
    angry: ['Oye, light jala! Bhoot hai kya?', 'Andhere mein maroge aur maaroge!'],
    sarcastic: ['Bijli ka bill bacha rahe ho?', 'Jin samjha tha main to!'],
    scared: ['Ya Allah! Ye kahan se nikla!'],
    warm: ['Beta, headlight on kar lo. Raat hai.'],
  },
};
