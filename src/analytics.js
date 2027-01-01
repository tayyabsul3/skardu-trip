// Counts visits and a few moments of the game with PostHog, without cookies.
// Never sent: names, room codes, voice, chat. Nothing is sent from your own computer or from test links.
// The website uses this file too, see tools/site.mjs

/** The project key of PostHog. It only allows sending, so it may be public. Empty: nothing is counted. */
const KEY = import.meta.env.VITE_POSTHOG_KEY || '';
const SERVER = import.meta.env.VITE_POSTHOG_HOST || 'https://eu.i.posthog.com';
const LIVE = ['tayyabsul3.github.io', 'skardu-trip.onrender.com'];
const MOST_ERRORS = 5; // from one visit

const query = new URLSearchParams(location.search);
const isTest = query.has('km') || query.has('test');
const isOn = !!KEY && !isTest && (LIVE.includes(location.hostname) || !!import.meta.env.VITE_POSTHOG_HOST);

/** Invite links hold the code of a room. Whoever has it can come in, so it is cut out of every address. */
const clean = (value) =>
  typeof value === 'string' ? value.replace(/([?&]room=)[^&#\s]*/gi, '$1hidden') : value;
function cleanEvent(event) {
  if (!event) return event;
  for (const group of [event.properties, event.$set, event.$set_once])
    for (const name in group) group[name] = clean(group[name]);
  return event;
}

// loaded after the page itself, so it never slows the start
const loading = isOn
  ? import('posthog-js/dist/module.slim.js')
      .then(({ default: posthog }) => {
        posthog.init(KEY, {
          api_host: SERVER,
          cookieless_mode: 'always',
          person_profiles: 'never',
          before_send: cleanEvent,
          capture_pageview: true,
          capture_pageleave: true,
          // only what is listed in this file's track() calls, nothing by itself
          autocapture: false,
          rageclick: false,
          capture_heatmaps: false,
          capture_dead_clicks: false,
          capture_performance: false,
          disable_session_recording: true,
          disable_surveys: true,
          disable_product_tours: true,
          disable_conversations: true,
          disable_external_dependency_loading: true,
          advanced_disable_flags: true,
        });
        return posthog;
      })
      .catch(() => null) // blocked or offline: the game does not care
  : Promise.resolve(null);
let ready = null;
loading.then((posthog) => (ready = posthog));

/** Something worth counting. details: plain numbers, words and yes or no. */
export function track(name, details = {}) {
  if (isOn) loading.then((posthog) => posthog?.capture(name, details));
}

/** The page is closing: what is not sent now is lost. */
export function trackLast(name, details = {}) {
  ready?.capture(name, details, { transport: 'sendBeacon', send_instantly: true });
}

let errors = 0;
function noteError(error) {
  if (!error || ++errors > MOST_ERRORS) return;
  const [, place = ''] = String(error.stack || '').match(/([\w-]+\.js:\d+:\d+)/) || [];
  track('error', { message: String(error.message || error).slice(0, 200), place });
}
addEventListener('error', (event) => noteError(event.error));
addEventListener('unhandledrejection', (event) => noteError(event.reason));

// links that ask to be counted, on the website: <a data-track="play clicked">
addEventListener('click', (event) => {
  const name = event.target.closest?.('[data-track]')?.dataset.track;
  if (name) trackLast(name);
});
