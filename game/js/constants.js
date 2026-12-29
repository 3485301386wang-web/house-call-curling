/*
 * constants.js — shared geometry and tuning for House Call.
 * The sheet uses a fixed logical coordinate system (440 x 780); the canvas
 * is scaled by CSS, so physics and rendering never depend on window size.
 */
'use strict';
window.Curling = window.Curling || {};

Curling.CONST = {
  WIDTH: 440,
  HEIGHT: 780,

  // Sheet markings (logical pixels, origin top-left, house at the top).
  CENTRE_X: 220,
  HOUSE_Y: 152,          // button (centre of the house)
  HOUSE_R: 118,          // outer (12-foot) ring
  RING_RADII: [118, 79, 40, 15], // 12ft, 8ft, 4ft, button
  BACK_LINE_Y: 34,
  TEE_LINE_Y: 152,
  HOG_LINE_Y: 308,
  SIDE_LEFT: 38,
  SIDE_RIGHT: 402,
  HACK_Y: 706,           // delivery point

  STONE_R: 17,

  // Match shape.
  ENDS: 3,
  STONES_PER_END: 6,     // per team

  // Physics tuning. Friction is a constant deceleration, so a draw to the
  // button needs v = sqrt(2 * a * d) which the AI and preview both rely on.
  FRICTION: 56,          // px/s^2 on clean ice
  SWEPT_FRICTION: 0.52,  // multiplier while sweeping
  CURL_ACCEL: 15,        // max lateral acceleration at full spin, px/s^2
  SWEPT_CURL: 0.42,      // sweeping also straightens the stone
  RESTITUTION: 0.94,     // stone-on-stone bounciness
  STOP_SPEED: 4,         // below this a stone is considered stopped

  // Throw controls: power 5..100 maps to launch speed.
  MIN_SPEED: 150,
  SPEED_PER_POWER: 4.6,

  TEAMS: {
    you: { name: 'YOU', colour: '#d92b1f', light: '#ff8a7a', dark: '#8f1409' },
    ai:  { name: 'RIVAL AI', colour: '#1450c8', light: '#7ab8ff', dark: '#0a2f73' }
  }
};

Curling.powerToSpeed = function (power) {
  var C = Curling.CONST;
  return C.MIN_SPEED + power * C.SPEED_PER_POWER;
};
Curling.speedToPower = function (speed) {
  var C = Curling.CONST;
  return (speed - C.MIN_SPEED) / C.SPEED_PER_POWER;
};
