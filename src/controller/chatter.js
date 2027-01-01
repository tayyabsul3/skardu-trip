// What people on the road say, in Roman Urdu on the screen. They can also say it aloud, in Urdu or Hindi, but that is
// switched off for now, see SPOKEN
import { REMARKS } from '../model/remarks.js';
import { SET } from '../model/settings.js';
import { speak } from '../view/audio/voices.js';
import { toast } from '../view/ui/hud.js';

const SPOKEN = false; // the voices rest until there are good recordings

// [on screen, Urdu, Hindi, mood, only for this bike]. The first line of "cut" is cut-1: a clip of that name
// replaces the voice. Drivers only speak when you ride badly: kindly at first, then angrily.
const LINES = {
  cut: [
    [
      'Oye hero! Sheesha lag jata abhi!',
      'اوئے ہیرو! شیشہ لگ جاتا ابھی!',
      'ओए हीरो! शीशा लग जाता अभी!',
      'angry',
    ],
    [
      'Faasla rakho jani, warna pyar ho jaye ga!',
      'فاصلہ رکھو جانی، ورنہ پیار ہو جائے گا!',
      'फ़ासला रखो जानी, वरना प्यार हो जाएगा!',
      'sarcastic',
    ],
    [
      'Bhai jaan, itni bhi kya jaldi hai?',
      'بھائی جان، اتنی بھی کیا جلدی ہے؟',
      'भाई जान, इतनी भी क्या जल्दी है?',
      'warm',
    ],
    ['Oye, scene kya hai tera?', 'اوئے، سین کیا ہے تیرا؟', 'ओए, सीन क्या है तेरा?', 'angry'],
    ['Ki karda ain oye! Side de!', 'کی کردا ایں اوئے! سائیڈ دے!', 'की करदा ऐं ओए! साइड दे!', 'angry'],
    [
      'Beta, ammi ghar pe intezar kar rahi hain.',
      'بیٹا، امی گھر پہ انتظار کر رہی ہیں۔',
      'बेटा, अम्मी घर पे इंतज़ार कर रही हैं।',
      'warm',
    ],
    [
      'CG 125 hai bhai, jahaz nahi!',
      'سی جی ون ٹو فائیو ہے بھائی، جہاز نہیں!',
      'सी जी वन टू फ़ाइव है भाई, जहाज़ नहीं!',
      'sarcastic',
      'cg125',
    ],
  ],
  cutBig: [
    [
      'Dekh magar pyar se, takkar se nahi!',
      'دیکھ مگر پیار سے، ٹکر سے نہیں!',
      'देख मगर प्यार से, टक्कर से नहीं!',
      'sarcastic',
    ],
    [
      'Oye chhotay! Truck ke neeche aana hai?',
      'اوئے چھوٹے! ٹرک کے نیچے آنا ہے؟',
      'ओए छोटे! ट्रक के नीचे आना है?',
      'angry',
    ],
    ['Ustad se panga? Soch le!', 'استاد سے پنگا؟ سوچ لے!', 'उस्ताद से पंगा? सोच ले!', 'angry'],
    [
      'Puttar, maa ki dua ne bacha liya aaj.',
      'پتر، ماں کی دعا نے بچا لیا آج۔',
      'पुत्तर, माँ की दुआ ने बचा लिया आज।',
      'warm',
    ],
  ],
  wrongSide: [
    ['Oye! Apni side pe chal!', 'اوئے! اپنی سائیڈ پہ چل!', 'ओए! अपनी साइड पे चल!', 'angry'],
    [
      'Bhai saamne dekh, ghar jana hai mujhe!',
      'بھائی سامنے دیکھ، گھر جانا ہے مجھے!',
      'भाई सामने देख, घर जाना है मुझे!',
      'scared',
    ],
    ['Ulta kidhar ja raha hai yaar?', 'الٹا کدھر جا رہا ہے یار؟', 'उल्टा किधर जा रहा है यार?', 'sarcastic'],
    ['Sarak khareed li hai kya?', 'سڑک خرید لی ہے کیا؟', 'सड़क ख़रीद ली है क्या?', 'angry'],
    [
      'Haan ji haan, poori sarak aap ki hai!',
      'ہاں جی ہاں، پوری سڑک آپ کی ہے!',
      'हाँ जी हाँ, पूरी सड़क आप की है!',
      'sarcastic',
    ],
    ['Bhai jaan, side pe. Shabash!', 'بھائی جان، سائیڈ پہ۔ شاباش!', 'भाई जान, साइड पे। शाबाश!', 'warm'],
  ],
  bump: [
    ['Oye! Dent ke paise kaun dega?', 'اوئے! ڈینٹ کے پیسے کون دے گا؟', 'ओए! डेंट के पैसे कौन देगा?', 'angry'],
    ['Oye! Dekh ke chala yaar!', 'اوئے! دیکھ کے چلا یار!', 'ओए! देख के चला यार!', 'angry'],
    ['Naya paint tha bhai. Naya!', 'نیا پینٹ تھا بھائی۔ نیا!', 'नया पेंट था भाई। नया!', 'sarcastic'],
    [
      'Koi nahi yaar, ho jata hai. Dhyan se.',
      'کوئی نہیں یار، ہو جاتا ہے۔ دھیان سے۔',
      'कोई नहीं यार, हो जाता है। ध्यान से।',
      'warm',
    ],
    ['Brake naam ki cheez hai is mein?', 'بریک نام کی چیز ہے اس میں؟', 'ब्रेक नाम की चीज़ है इस में?', 'sarcastic'],
  ],
  crash: [
    ['Oye ki keeta ee! Meri gaadi!', 'اوئے کی کیتا ای! میری گاڑی!', 'ओए की कीता ई! मेरी गाड़ी!', 'angry'],
    [
      'Theek ho bhai? Koi paani pilao isay!',
      'ٹھیک ہو بھائی؟ کوئی پانی پلاؤ اسے!',
      'ठीक हो भाई? कोई पानी पिलाओ इसे!',
      'warm',
    ],
    ['Utho hero, film khatam!', 'اٹھو ہیرو، فلم ختم!', 'उठो हीरो, फ़िल्म ख़त्म!', 'sarcastic'],
    [
      'License toffee ke saath mila tha?',
      'لائسنس ٹافی کے ساتھ ملا تھا؟',
      'लाइसेंस टॉफ़ी के साथ मिला था?',
      'angry',
    ],
    [
      'Shukar karo helmet tha. Aaram se uthna.',
      'شکر کرو ہیلمٹ تھا۔ آرام سے اٹھنا۔',
      'शुकर करो हेलमेट था। आराम से उठना।',
      'warm',
    ],
  ],
  person: [
    ['Oye! Hum bhi insaan hain!', 'اوئے! ہم بھی انسان ہیں!', 'ओए! हम भी इंसान हैं!', 'angry'],
    [
      'Bhai jaan, dekh ke. Paidal hain hum.',
      'بھائی جان، دیکھ کے۔ پیدل ہیں ہم۔',
      'भाई जान, देख के। पैदल हैं हम।',
      'warm',
    ],
    [
      'Footpath pe bhi race lagani hai?',
      'فٹ پاتھ پہ بھی ریس لگانی ہے؟',
      'फ़ुटपाथ पे भी रेस लगानी है?',
      'sarcastic',
    ],
  ],
};
const PAUSE = {
  ...{ cut: 9, cutBike: 9, cutBig: 9, wrongSide: 7, person: 5, stall: 4, animal: 4 },
  ...{ horn: 10, tailgate: 10, blocking: 10, fastTown: 14, noLights: 12 },
}; // seconds before anyone speaks up again
const TEMPER_LASTS = 45; // seconds of good riding until the road forgives you

/** Every line for a kind of bad riding: { id, text, mood }, some with a voice and some for one bike only. */
function linesFor(kind) {
  const voiced = (LINES[kind] || []).map(([text, urdu, hindi, mood, only], i) => ({
    ...{ id: `${kind}-${i + 1}`, text, urdu, hindi, mood, only },
  }));
  const more = Object.entries(REMARKS[kind] || {}).flatMap(([mood, texts]) =>
    texts.map((text) => ({ id: text, text, mood })),
  );
  return [...voiced, ...more];
}

const recent = {}; // kind -> the lines heard last, so they do not repeat soon
let quietUntil = 0;
let temper = 0; // how many times you rode badly lately
let lastFault = -TEMPER_LASTS;

/** Someone you annoyed says a line. Remarks are spaced out so they do not get tiring. */
export function say(kind, duration = 2400, bike) {
  const now = performance.now() / 1000;
  if (PAUSE[kind] && now < quietUntil) return;
  quietUntil = now + (PAUSE[kind] || 4);
  temper = now - lastFault > TEMPER_LASTS ? 1 : temper + 1;
  lastFault = now;
  const angry = Math.random() < (temper > 2 ? 0.8 : 0.25);
  const all = linesFor(kind).filter(({ only }) => !only || only === bike);
  const heard = (recent[kind] ||= []);
  const possible = all.filter(({ id }) => !heard.includes(id));
  const fitting = possible.filter(({ mood }) => (mood === 'angry') === angry);
  const choices = fitting.length ? fitting : possible;
  const line = choices[Math.floor(Math.random() * choices.length)];
  heard.push(line.id);
  if (heard.length > all.length / 2) heard.shift();
  toast(line.text, duration);
  if (SPOKEN && line.urdu && SET.voices && SET.effectsOn && !(SET.bgmute && document.hidden))
    speak(line, (SET.master / 100) * Math.min(1, SET.fx / 100));
}
