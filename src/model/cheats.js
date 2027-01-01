// The cheat codes. Type one while you ride. The same list stands on the website, in site/index.html
// The first three letters of a code must do nothing bad as keys: no C E F G M P Q R T V X Y

/**
 * text: what the screen says. alone: not with friends, because it changes what they see too.
 * flag: stays on until you type it again. flags that cannot be on together share a name: [name, value].
 */
export const CHEATS = {
  LABALAB: { name: 'Full tank', text: 'Tanki labalab bhar gayi.' },
  JAADUICHAI: { name: 'Warm, fed and rested', text: 'Jaadui chai! Sardi, bhook, thakan sab khatam.' },
  LAKHPATI: { name: 'Rs 100,000', text: 'Jeb mein aik lakh aa gaya.' },
  HAWAIJAHAZ: {
    name: 'Much faster bike, endless nitro',
    text: 'Bike hawai jahaz ban gayi.',
    flag: ['fast', true],
  },
  LOHAPEHLWAN: {
    name: 'You never fall off',
    text: 'Loha pehlwan. Ab koi nahi gira sakta.',
    flag: ['iron', true],
    alone: true,
  },
  UDANKHATOLA: {
    name: 'Jump with the horn key',
    text: 'Udan khatola! Horn dabao aur uro.',
    flag: ['jump', true],
    alone: true,
  },
  KHAALISARAK: { name: 'Empty road', text: 'Poori sarak aap ki.', flag: ['traffic', 0], alone: true },
  JALDIWALE: {
    name: 'Everyone drives like mad',
    text: 'Sab ko jaldi hai. Bach ke!',
    flag: ['rush', 1.9],
    alone: true,
  },
  AAHISTA: { name: 'Slow motion', text: 'Aahista, aahista.', flag: ['pace', 0.45], alone: true },
  JHATPATDIN: { name: 'Days fly past', text: 'Din jhat pat guzrenge.', flag: ['clock', 10], alone: true },
  SUBAHSAWERE: { name: 'Sunrise', text: 'Subah ho gayi.', hour: 5.6, alone: true },
  SHAAMDHALE: { name: 'Sunset', text: 'Shaam dhal rahi hai.', hour: 18.4, alone: true },
  KAALIRAAT: { name: 'Midnight', text: 'Kaali raat.', hour: 0, alone: true },
  KHULAMAUSAM: { name: 'Clear sky', text: 'Mausam khul gaya.', weather: 'clear', alone: true },
  BHAARITOOFAN: { name: 'Thunderstorm', text: 'Toofan aa gaya!', weather: 'storm', alone: true },
  ZIADABARF: { name: 'Snow', text: 'Barf hi barf.', weather: 'snow', alone: true },
  JALDIPOHNCHO: { name: 'Jump to the next town', text: 'Agla sheher aa gaya.', alone: true },
  SABBAND: { name: 'All cheats off', text: 'Saare cheat band.' },
};

const LONGEST = Math.max(...Object.keys(CHEATS).map((code) => code.length));
const SURE = 3; // letters after which you are clearly typing a code, not riding

/** Reads typed letters. Returns { code } for a finished cheat, { typing } when the letter belongs to one. */
export function codeReader(pause = 1.5) {
  let typed = '';
  let last = -Infinity;
  return (letter, time) => {
    typed = (time - last > pause ? '' : typed) + letter.toUpperCase();
    typed = typed.slice(-LONGEST);
    last = time;
    const code = Object.keys(CHEATS).find((entry) => typed.endsWith(entry));
    if (code) typed = '';
    const begun = (length) => Object.keys(CHEATS).some((entry) => entry.startsWith(typed.slice(-length)));
    let typing = !!code;
    for (let length = typed.length; length > SURE && !typing; length--) typing = begun(length);
    return { code, typing };
  };
}
