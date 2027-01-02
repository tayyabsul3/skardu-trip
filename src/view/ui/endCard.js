// The card at the end of the road: title, numbers, stamps and photos
import { STAMPS, titleOf } from '../../model/journal.js';

/** A round rubber stamp. */
export function stampPicture(place, day) {
  const { top, urdu, color } = STAMPS[place];
  const id = 'ring' + place.replace(/\W/g, '');
  return `<svg viewBox="0 0 200 200" role="img" aria-label="${place} stamp, day ${day}" style="color:${color}">
    <defs><path id="${id}" d="M100 172a72 72 0 1 1 .1 0"/></defs>
    <g fill="none" stroke="currentColor"><circle cx="100" cy="100" r="94" stroke-width="6"/><circle cx="100" cy="100" r="58" stroke-width="3"/>
    <path d="M58 118l24-34 14 18 13-22 33 38" stroke-width="5" stroke-linejoin="round"/></g>
    <g fill="currentColor" text-anchor="middle" font-weight="800">
    <text font-size="17" letter-spacing="1.5"><textPath href="#${id}" startOffset="50%">${top}</textPath></text>
    <text x="100" y="72" font-size="19">${urdu}</text><text x="100" y="142" font-size="16">DAY ${day}</text></g></svg>`;
}

const number = (value, name) => `<div><b>${value}</b><span>${name}</span></div>`;

/** stops: names of the places on this road. speed, distance: functions that write numbers in the player's units. */
export function endCard({ trip, bike, distance, speed, stops, pictures }) {
  const { stats, stamps } = trip;
  const { title, reason } = titleOf(stats);
  const possible = Object.keys(STAMPS).filter((place) => stops.includes(place) || stamps[place]);
  const row = possible.map((place) =>
    stamps[place] ? stampPicture(place, stamps[place]) : `<div class="missing">${place}<br>Next time</div>`,
  );
  const numbers = [
    number(speed(stats.topSpeed), 'top speed'),
    number(stats.falls, stats.falls === 1 ? 'fall' : 'falls'),
    number(stats.closest === null ? 'none' : `${Math.round(stats.closest * 100)} cm`, 'closest pass'),
    number(stats.kicks, stats.kicks === 1 ? 'kick landed' : 'kicks landed'),
    ...(stats.lifts ? [number(stats.lifts, stats.lifts === 1 ? 'person helped' : 'people helped')] : []),
    number(stats.chai, stats.chai === 1 ? 'cup of chai' : 'cups of chai'),
  ];
  const nights = trip.day - 1;
  return `<div class="post">
    <h2>${title}</h2>
    <p class="why">${reason[0].toUpperCase()}${reason.slice(1)}.</p>
    <p>${distance} to Skardu on a ${bike}, ${nights ? `${nights} ${nights > 1 ? 'nights' : 'night'} on the way` : 'all in one day'}.
      Rs ${Math.round(trip.cash).toLocaleString()} left for trout and apricots.</p>
    <div class="numbers">${numbers.join('')}</div>
    <h3>Stamps: ${Object.keys(stamps).length} of ${possible.length}</h3>
    <div class="stamps">${row.join('')}</div>
    ${pictures.length ? `<div class="shots">${pictures.join('')}</div>` : ''}
    <button class="big stay">Stay in Skardu</button>
    <button class="act again"><b>Plan another trip</b></button>
  </div>`;
}
