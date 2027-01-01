// Runs before the game, in any browser however old. When the game cannot start it says why, instead of loading forever
(function () {
  var SLOW = 15000; // milliseconds without any news
  var started = false;
  var last = Date.now();
  window.addEventListener('skardu:progress', function () {
    started = true;
    last = Date.now();
  });

  function screen() {
    return document.getElementById('load');
  }
  function stop(message, hint) {
    var load = screen();
    if (!load || /failed/.test(load.className)) return;
    load.className = 'failed';
    load.querySelector('p').textContent = message;
    load.querySelector('small').textContent = hint;
    var again = document.createElement('button');
    again.textContent = 'Try again';
    again.onclick = function () {
      location.reload();
    };
    load.querySelector('.status').appendChild(again);
  }

  window.skarduStop = stop;

  function webgl() {
    try {
      var canvas = document.createElement('canvas');
      var gl = canvas.getContext('webgl2');
      if (!gl) return false;
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext(); // give the graphics card back
      return true;
    } catch (error) {
      return false;
    }
  }

  function check() {
    if (!('noModule' in HTMLScriptElement.prototype) || !window.Promise || !Array.prototype.at)
      return stop(
        'This browser is too old for the game.',
        'Please update it. Safari 15.4, Edge 92, Chrome 92 or Firefox 90 and newer all work.',
      );
    if (!webgl())
      return stop(
        '3D graphics are switched off in this browser.',
        /Edg\//.test(navigator.userAgent)
          ? 'In Edge open Settings, System and performance, turn on "Use graphics acceleration when available", and restart Edge.'
          : 'Turn on hardware or graphics acceleration in the browser settings and restart it.',
      );
  }

  // a file that did not arrive, or an error before the game could show its own message
  window.addEventListener(
    'error',
    function (event) {
      var from = event.target;
      if (from && from.tagName === 'SCRIPT')
        stop('The game could not be downloaded.', 'Check your internet connection, then try again.');
      else if (!started && event.message) {
        check(); // the better explanation, if there is one
        stop('The game could not start.', event.message);
      }
    },
    true,
  );

  document.addEventListener('DOMContentLoaded', check);
  setInterval(function () {
    var load = screen();
    if (!load || load.className || Date.now() - last < SLOW) return;
    load.querySelector('small').textContent = 'Your internet is slow right now. Still loading, please wait.';
  }, 1000);
})();
