// Sign text and neon artwork
import { canvasTex } from '../engine/gfx.js';

export const URDU_FONT = '"Noto Nastaliq Urdu","Jameel Noori Nastaleeq","Geeza Pro",sans-serif';
export const URDU = {
  'Chakri Road': 'چکری روڈ',
  'Qasim Base': 'قاسم بیس',
  Saddar: 'صدر راولپنڈی',
  Tarnol: 'ترنول',
  Taxila: 'ٹیکسلا',
  'Hasan Abdal': 'حسن ابدال',
  Haripur: 'ہری پور',
  Havelian: 'حویلیاں',
  Abbottabad: 'ایبٹ آباد',
  Mansehra: 'مانسہرہ',
  Balakot: 'بالاکوٹ',
  Kaghan: 'کاغان',
  Naran: 'ناران',
  'Lulusar Lake': 'لولوسر جھیل',
  'Babusar Top': 'بابوسر ٹاپ',
  Battagram: 'بٹگرام',
  Besham: 'بشام',
  Dasu: 'داسو',
  Chilas: 'چلاس',
  'Raikot Bridge': 'رائیکوٹ پل',
  Jaglot: 'جگلوٹ',
  Astak: 'استک',
  Kachura: 'کچورا',
  Skardu: 'سکردو',
};

/** Text, tube colour, frame colour. The first eight are wide boards, the rest square blades. */
export const NEON = [
  ['CHAI  چائے', '#ff9a2e', '#ff3d6e'],
  ['MOBILE SHOP', '#2ee6ff', '#2e7bff'],
  ['KARAHI  کڑاہی', '#ff3b30', '#ffb02e'],
  ['BAKERY  بیکری', '#ff5fd2', '#ffd23b'],
  ['GENERAL STORE', '#5dff7a', '#2ee6ff'],
  ['HOTEL  ہوٹل', '#ff2ea6', '#38e8ff'],
  ['BIKE WORKS', '#ffd21f', '#ff4a2e'],
  ['MEDICAL  میڈیکل', '#38ffa0', '#38ffa0'],
  ['چائے', '#ff9a2e', '#ff3d6e'],
  ['✚', '#38ff8a', '#38ff8a'],
  ['24', '#2ee6ff', '#ff2ea6'],
  ['HAIR', '#ff3b5c', '#3b8cff'],
  ['مچھلی', '#38d6ff', '#38d6ff'],
  ['★', '#ffd21f', '#ff2ea6'],
  ['جوس', '#8dff3b', '#ff8a2e'],
  ['TEA', '#ff7a2e', '#ffd21f'],
];
export function neonAtlas() {
  return canvasTex(1024, 1024, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    NEON.forEach(([t, english, urdu], i) => {
      const wide = i < 8;
      const width = wide ? 512 : 256;
      const height = wide ? 128 : 256;
      const x = wide ? (i % 2) * 512 : ((i - 8) % 4) * 256;
      const y = wide ? Math.floor(i / 2) * 128 : 512 + Math.floor((i - 8) / 4) * 256;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, width, height);
      ctx.clip();
      const tube = (stroke, color, lineWidth) => {
        ctx.shadowColor = color;
        ctx.shadowBlur = 22;
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth + 3;
        stroke();
        stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.75)';
        ctx.lineWidth = lineWidth * 0.4;
        stroke();
      };
      tube(
        () => {
          ctx.beginPath();
          ctx.roundRect(x + 14, y + 14, width - 28, height - 28, wide ? 26 : 50);
          ctx.stroke();
        },
        urdu,
        5,
      );
      let fontSize = wide ? 60 : 104;
      ctx.font = `800 ${fontSize}px "Avenir Next",${URDU_FONT}`;
      while (ctx.measureText(t).width > width - 70)
        ctx.font = `800 ${(fontSize -= 4)}px "Avenir Next",${URDU_FONT}`;
      tube(() => ctx.strokeText(t, x + width / 2, y + height / 2 + 4), english, 4.5);
      ctx.restore();
    });
  });
}

/** Painted boards: text, second line, background, letters. Four across in the atlas, BOARD_ROWS down. */
export const BOARDS = [
  ['المدینہ سویٹس', 'AL-MADINA SWEETS', '#b3201b', '#ffe9a8'],
  ['خان کلاتھ ہاؤس', 'KHAN CLOTH HOUSE', '#144a8c', '#ffffff'],
  ['بسم اللہ جنرل سٹور', 'BISMILLAH STORE', '#0d6b3a', '#fff4c2'],
  ['پنجاب ٹائر شاپ', 'PUNJAB TYRE SHOP', '#e2b31a', '#1a1a1a'],
  ['پاک موبائل', 'PAK MOBILE ZONE', '#5b2180', '#ffffff'],
  ['نیو میڈیکل سٹور', 'NEW MEDICAL STORE', '#f2f0e8', '#0b7a3d'],
  ['شاہین الیکٹرک', 'SHAHEEN ELECTRIC', '#ca4a12', '#ffffff'],
  ['مدینہ ہوٹل', 'MADINA HOTEL', '#0f7f86', '#ffffff'],
  ['ٹیکسلا سنگ تراش', 'TAXILA STONE CRAFT', '#e8e0cc', '#6b2e14'],
  ['ماربل ہاؤس', 'MARBLE HOUSE', '#39424c', '#f3e8c8'],
  ['سٹیل فرنس', 'STEEL FURNACE', '#1d3557', '#f2f2f2'],
  ['فلور ملز', 'FLOUR MILLS', '#f0ece0', '#174a86'],
  ['سیمنٹ ورکس', 'CEMENT WORKS', '#0b5a34', '#ffffff'],
  ['چونا فیکٹری', 'LIME FACTORY', '#d8d4c8', '#8b1e1e'],
  ['ٹرک باڈی میکر', 'TRUCK BODY MAKER', '#c21f3a', '#ffe14d'],
  ['ویلڈنگ ورکس', 'WELDING WORKS', '#2b2f33', '#ffb52e'],
  ['ماؤنٹین ویو ہوٹل', 'MOUNTAIN VIEW HOTEL', '#0f5132', '#ffffff'],
  ['ڈرائی فروٹ', 'DRY FRUIT SHOP', '#8a4b1f', '#ffe9b0'],
  ['گرم شالیں', 'WARM SHAWLS', '#8c1d4f', '#ffffff'],
  ['ٹراؤٹ فش پوائنٹ', 'TROUT FISH POINT', '#0e5f9c', '#fff27a'],
  ['جیپ اڈا', 'JEEP ADDA', '#d9a214', '#201a10'],
  ['ٹورسٹ ان', 'TOURIST INN', '#a3261b', '#ffffff'],
  ['ریور سائیڈ ہوٹل', 'RIVERSIDE HOTEL', '#1b6f73', '#ffffff'],
  ['دیامر ہوٹل', 'DIAMER HOTEL', '#7a4a1e', '#fff0c9'],
  ['قراقرم ٹائر', 'KARAKORAM TYRES', '#23313d', '#ffcf3a'],
  ['انڈس سٹور', 'INDUS STORE', '#0c6470', '#ffffff'],
  ['بلتی دستکاری', 'BALTI HANDICRAFTS', '#7b2430', '#ffe7bd'],
  ['خوبانی شاپ', 'APRICOT SHOP', '#e08a1c', '#3a1c06'],
  ['قیمتی پتھر', 'GEMS & MINERALS', '#34307a', '#ffffff'],
  ['کے ٹو ٹریکنگ', 'K2 TREKKING GEAR', '#0b4f8a', '#ffffff'],
  ['سکردو بیکرز', 'SKARDU BAKERS', '#c2452d', '#fff3d2'],
  ['سدپارہ ہوٹل', 'SADPARA HOTEL', '#1f6b45', '#fff6da'],
  ['الرحمان اسٹیٹ', 'AL-REHMAN ESTATE', '#0d4f8b', '#ffe14d'],
  ['پلاٹ برائے فروخت', 'PLOT FOR SALE', '#f4f1e6', '#b3201b'],
  ['بلڈنگ میٹریل', 'BUILDING MATERIAL', '#d9781f', '#1a1a1a'],
  ['پوٹھوہار ریسٹورنٹ', 'POTHOHAR RESTAURANT', '#7b1e1e', '#ffe9b0'],
  ['گلشنِ پنڈی', 'GULSHAN-E-PINDI', '#16403a', '#f2d58a'],
  ['صدر بک ہاؤس', 'SADDAR BOOK HOUSE', '#23407a', '#ffffff'],
  ['پبلک سکول', 'PUBLIC SCHOOL', '#1f7a4d', '#ffffff'],
  ['گندھارا آرٹ', 'GANDHARA ART', '#5b4630', '#f3e0b5'],
  ['اباسین ہوٹل', 'ABASEEN HOTEL', '#1d5a4a', '#ffffff'],
  ['چپلی کباب', 'CHAPLI KABAB', '#8c2418', '#ffe39a'],
  ['ہزارہ سویٹس', 'HAZARA SWEETS', '#efe9da', '#a3261b'],
  ['ریشم پلازہ', 'RESHAM PLAZA', '#1f6a48', '#ffffff'],
  ['وادی کاٹیجز', 'WADI COTTAGES', '#5a3a22', '#ffe9b0'],
  ['پائن ہوٹل', 'PINE TOP HOTEL', '#23462f', '#ffffff'],
  ['رینٹ اے جیپ', 'RENT A JEEP', '#e2b31a', '#1a1a1a'],
  ['پشاوری قہوہ', 'QEHWA & KARAHI', '#24303c', '#ffcf6a'],
];
export const BOARD_ROWS = BOARDS.length / 4;
export function boardAtlas() {
  return canvasTex(2048, BOARD_ROWS * 128, (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    BOARDS.forEach(([urdu, english, background, letters], i) => {
      const x = (i % 4) * 512;
      const y = Math.floor(i / 4) * 128;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, 512, 128);
      ctx.clip();
      ctx.fillStyle = background;
      ctx.fillRect(x, y, 512, 128);
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      ctx.fillRect(x, y, 512, 46);
      ctx.strokeStyle = letters;
      ctx.lineWidth = 5;
      ctx.strokeRect(x + 7, y + 7, 498, 114);
      ctx.fillStyle = letters;
      ctx.font = `bold 46px ${URDU_FONT}`;
      ctx.fillText(urdu, x + 256, y + 46, 470);
      ctx.font = '800 29px "Avenir Next Condensed","Arial Narrow",Arial,sans-serif';
      ctx.fillText(english, x + 256, y + 97, 470);
      ctx.restore();
      // years of dust and rain
      for (let mark = 0; mark < 26; mark++) {
        const at = (mark * 137 + i * 61) % 512;
        ctx.fillStyle = `rgba(70,55,35,${0.03 + (mark % 5) * 0.012})`;
        ctx.fillRect(x + at, y, 2 + (mark % 4) * 3, 128);
      }
    });
  });
}
