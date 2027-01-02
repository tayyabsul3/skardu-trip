// The garage in the pause menu: change to another bike or car in the middle of a trip
import { canTune, rideSpec } from '../../model/garage.js';
import { $ } from '../../model/state.js';
import { RidePicker } from './ridePicker.js';

const keyOf = ({ bike, tint, tuned }) => [bike, tint, canTune(bike) && !!tuned].join();

let shut = null;
/** Closes the page without choosing. */
export const closeGarage = () => shut?.();

/** now: { bike, tint, tuned }. onTake(choice): the new ride. onBack(): nothing changes. */
export function openGarage(now, onTake, onBack) {
  closeGarage();
  const page = $('#garage');
  const choice = { bike: rideSpec(now).id, tint: now.tint, tuned: !!now.tuned };
  const picker = new RidePicker(choice);
  const before = document.activeElement;
  let frameRequest;

  const draw = () => {
    const pressed = page.contains(document.activeElement) && { ...document.activeElement.dataset };
    const scrolled = page.querySelector('.choose')?.scrollTop || 0;
    const same = keyOf(choice) === keyOf(now);
    page.innerHTML = `
      <div class="shown"><h1>Change vehicle</h1>${picker.standHtml()}${picker.paintHtml()}</div>
      <div class="choose">${picker.cardsHtml()}
        <div class="go"><button class="back" data-go="back">Back</button>
          <button class="big" data-go="take" ${same ? 'disabled' : ''}>${same ? 'This is your ride' : `Take the ${rideSpec(choice).name}`}</button></div>
      </div>`;
    picker.attach(page);
    page.querySelector('.choose').scrollTop = scrolled;
    const [name, value] = Object.entries(pressed || {})[0] || ['bike', choice.bike];
    page.querySelector(`[data-${name}="${value}"]`)?.focus({ preventScroll: true });
  };
  const paint = () => {
    frameRequest = requestAnimationFrame(paint);
    picker.draw();
  };
  // the keys of the ride must not reach the game, and Escape goes one page back
  const onKey = (event) => {
    event.stopImmediatePropagation();
    if (event.code !== 'Escape') return;
    event.preventDefault();
    closeGarage();
    onBack();
  };
  shut = () => {
    shut = null;
    cancelAnimationFrame(frameRequest);
    removeEventListener('keydown', onKey, true);
    picker.close();
    page.hidden = true;
    page.innerHTML = '';
    before?.focus?.({ preventScroll: true });
  };
  page.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { go } = button.dataset;
    if (go) {
      closeGarage();
      return go === 'take' ? onTake(choice) : onBack();
    }
    picker.pick(button.dataset);
    draw();
  };
  addEventListener('keydown', onKey, true);
  page.hidden = false;
  draw();
  paint();
}
