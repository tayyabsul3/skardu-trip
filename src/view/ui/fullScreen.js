// Full screen on and off: the Enter key, the round button on screen and the settings row all end up here
import { $ } from '../../model/state.js';

export const isFullScreen = () => !!document.fullscreenElement;

/** Browsers only allow this straight after a key press or a click. */
export async function toggleFullScreen() {
  try {
    if (isFullScreen()) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    /* the browser said no: the game carries on in its window */
  }
}

/** watcher: called whenever full screen starts or ends, also when Esc ended it. */
export const onFullScreenChange = (watcher) => document.addEventListener('fullscreenchange', watcher);

const button = $('#fullSwitch');
button.onpointerdown = (event) => event.preventDefault(); // keep the keyboard on the ride
button.onclick = toggleFullScreen;
onFullScreenChange(() => button.classList.toggle('on', isFullScreen()));
