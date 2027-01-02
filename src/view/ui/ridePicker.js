// Choosing a bike or car: the model on its stand, its qualities, stock or modified, and the paint.
// Used by the trip planner and by the garage in the pause menu
import { RIDES, canTune } from '../../model/garage.js';
import { Showroom, qualities } from './showroom.js';

export const TINT = [
  ...['#b3141a', '#1b2f9c', '#15171b', '#0d5a44'],
  ...['#c9c5b8', '#c96a12', '#eeeeea', '#8d9296'],
];
const TUNED_NOTE = {
  alto: 'Lowered, turbo, loud pipe',
  revo: 'Lifted, mud tyres, light bar',
  civic: 'Wide body, big wing, turbo',
};
const RIDE_KEY = 'skardu-last-ride';

/** What you rode last time is chosen again. */
export function lastRide() {
  try {
    const { bike, tint, tuned } = JSON.parse(localStorage.getItem(RIDE_KEY)) || {};
    if (RIDES[bike] && TINT.includes(tint)) return { bike, tint, tuned: tuned === true };
  } catch {
    // never saved, or written by something else
  }
  return { bike: 'cg125', tint: TINT[0], tuned: false };
}
export const rememberRide = ({ bike, tint, tuned }) =>
  localStorage.setItem(RIDE_KEY, JSON.stringify({ bike, tint, tuned }));

export class RidePicker {
  /** choice: { bike, tint, tuned }, changed when something is picked. */
  constructor(choice) {
    this.choice = choice;
    this.showroom = new Showroom();
    // the turning model keeps its canvas while the page around it is written again
    const stand = (this.stand = document.createElement('canvas'));
    Object.assign(stand, { width: 768, height: 400 });
    stand.setAttribute('aria-label', 'Your ride. Drag to turn it');
    const { showroom } = this;
    stand.onpointerdown = (event) => {
      showroom.held = true;
      stand.setPointerCapture(event.pointerId);
    };
    stand.onpointermove = (event) => showroom.held && showroom.drag(event.movementX);
    stand.onpointerup = stand.onpointercancel = () => (showroom.held = false);
  }

  /** The model, what it can do, and stock or modified. */
  standHtml() {
    const { choice } = this;
    const option = (value, label, note, on) =>
      `<button class="opt ${on ? 'on' : ''}" data-tuned="${value}" aria-pressed="${!!on}"><b>${label}</b><span>${note}</span></button>`;
    const bars = qualities(choice).map(
      ([label, share, text]) =>
        `<div><span>${label}</span><i><b style="width:${Math.round(share * 100)}%"></b></i><em>${text}</em></div>`,
    );
    return `<div class="stand"></div><div class="bars4">${bars.join('')}</div>
      ${canTune(choice.bike) ? `<div class="opts">${option('', 'Stock', 'As it left the showroom', !choice.tuned)}${option('yes', 'Modified', TUNED_NOTE[choice.bike], choice.tuned)}</div>` : ''}`;
  }

  cardsHtml() {
    const { choice } = this;
    const cards = (kind, title) =>
      `<h3>${title}</h3><div class="rides">${Object.entries(RIDES)
        .filter(([, ride]) => ride.kind === kind)
        .map(
          ([id, { name, tag }]) =>
            `<button class="ride ${choice.bike === id ? 'on' : ''}" data-bike="${id}" aria-pressed="${choice.bike === id}"><img data-picture="${id}" alt=""><b>${name}</b><span>${tag}</span></button>`,
        )
        .join('')}</div>`;
    return cards('bike', 'Bikes') + cards('car', 'Cars');
  }

  paintHtml() {
    return `<div class="sw">${TINT.map((color) => `<button data-tint="${color}" class="${this.choice.tint === color ? 'on' : ''}" style="background:${color}" aria-label="Paint ${color}"></button>`).join('')}</div>`;
  }

  /** After the page was written: puts the model on its stand. */
  attach(page) {
    this.page = page;
    page.querySelector('.stand').append(this.stand);
  }

  /** data: the dataset of the button that was pressed. */
  pick({ bike, tuned, tint }) {
    const { choice } = this;
    if (bike) choice.bike = bike;
    if (tuned !== undefined) choice.tuned = !!tuned;
    if (tint) choice.tint = tint;
  }

  /** Every frame. */
  draw() {
    this.showroom.draw(this.stand, this.choice, this.page.querySelectorAll('[data-picture]'));
  }

  close() {
    this.showroom.close();
  }
}
