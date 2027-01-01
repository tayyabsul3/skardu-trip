// The loading screen: a still picture, a milestone that counts up to Skardu, and a tip. It fades out on its own.
// start.js in public/ looks after it until the game itself runs
const TIPS = [
  'Geeli sarak pe brake mor se pehle lagao, mor mein nahi.',
  'Tyre phisle to handle dheela karo. Dobara pakar lega.',
  'Puncture ho jaye to ruk jao: kit, ustad ya tow truck.',
  'Overtake saaf ho to nitro bharta hai.',
  'Aage landslide ka board dikhe to raftaar kam karo.',
  'Z dabaye rakho: chai, radio, camera, sab aik jagah.',
  'Dukaan pe bhaao taav karo, 30% tak bach jata hai.',
  'Ustad se hawa bharwa lo, puncture kam honge.',
];
const screen = document.querySelector('#load');
const newTip = () =>
  (screen.querySelector('small').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]);
let shown = 0;
newTip();

/** text: what is being made. progress: 0 to 1, it never runs backwards. */
export function showProgress(text, progress) {
  if (screen.className) {
    screen.className = '';
    shown = 0;
    newTip();
  }
  shown = Math.max(shown, progress);
  screen.querySelector('p').textContent = text;
  screen.querySelector('output').textContent = `${Math.round(shown * 100)}%`;
  screen.style.setProperty('--done', shown);
  dispatchEvent(new Event('skardu:progress'));
}

export const endLoading = () => screen.classList.add('off');
