/*
 * audio.js — tiny WebAudio sound effects, synthesised at runtime.
 * No audio files, no network. Everything is created after a user gesture
 * so browsers do not block the AudioContext.
 */
'use strict';
window.Curling = window.Curling || {};

Curling.Audio = (function () {
  var ctx = null;
  var master = null;
  var slideGain = null;
  var enabled = true;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);

    // Looping filtered noise for the stone sliding on pebbled ice.
    var len = ctx.sampleRate * 2;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.6;
    slideGain = ctx.createGain(); slideGain.gain.value = 0;
    src.connect(filter); filter.connect(slideGain); slideGain.connect(master);
    src.start();
    return true;
  }

  function setSlide(speed, sweeping) {
    if (!ctx || !enabled) return;
    var target = Math.min(0.22, speed / 2600) * (sweeping ? 1.5 : 1);
    slideGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  }

  function click(impact) {
    if (!enabled || !ensure()) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1900 + Math.random() * 500, t);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
    gain.gain.setValueAtTime(Math.min(0.5, impact / 500), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + 0.13);
  }

  function chime(good) {
    if (!enabled || !ensure()) return;
    var notes = good ? [659, 880, 1175] : [392, 330];
    notes.forEach(function (freq, i) {
      var t = ctx.currentTime + i * 0.11;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain); gain.connect(master);
      osc.start(t); osc.stop(t + 0.36);
    });
  }

  return {
    ensure: ensure,
    setSlide: setSlide,
    click: click,
    chime: chime,
    setEnabled: function (on) {
      enabled = on;
      if (!on && slideGain) slideGain.gain.value = 0;
    },
    isEnabled: function () { return enabled; }
  };
})();
