/*
 * game.js — match controller: turns, ends, hammer, input, sweeping,
 * scoring and the demo scenes used for screenshots (?demo=cover|aim|sweep|score).
 */
'use strict';
(function () {
  var C = Curling.CONST;
  var P = Curling.Physics;

  var canvas = document.getElementById('rink');
  var ctx = canvas.getContext('2d');
  var els = {
    banner: document.getElementById('banner'),
    endLabel: document.getElementById('end-label'),
    hammerLabel: document.getElementById('hammer-label'),
    scoreYou: document.getElementById('score-you'),
    scoreAi: document.getElementById('score-ai'),
    stonesYou: document.getElementById('stones-you'),
    stonesAi: document.getElementById('stones-ai'),
    turnLabel: document.getElementById('turn-label'),
    power: document.getElementById('power'),
    powerOut: document.getElementById('power-out'),
    spin: document.getElementById('spin'),
    spinOut: document.getElementById('spin-out'),
    throwBtn: document.getElementById('throw-btn'),
    sweepBtn: document.getElementById('sweep-btn'),
    sweepFill: document.getElementById('sweep-fill'),
    restartBtn: document.getElementById('restart-btn'),
    soundBtn: document.getElementById('sound-btn')
  };

  var state = null;
  var sweepHeld = false;
  var lastTime = performance.now();

  function other(team) { return team === 'you' ? 'ai' : 'you'; }

  function newMatch() {
    state = {
      stones: [], brushTrail: [], preview: [],
      score: { you: 0, ai: 0 },
      end: 1, hammer: 'you', turn: 'ai',
      throwIndex: 0, phase: 'aim',
      aimAngle: 0.02, activeStone: null,
      sweeping: false, sweepStamina: 100,
      aiPlan: null, aiTimer: 0, bannerTimer: 0, demo: false
    };
    startEnd();
  }

  function startEnd() {
    state.stones = [];
    state.brushTrail = [];
    state.throwIndex = 0;
    state.activeStone = null;
    state.turn = other(state.hammer); // non-hammer throws first
    state.phase = 'aim';
    updateHud();
    maybeAiTurn();
  }

  function throwsTotal() { return C.STONES_PER_END * 2; }
  function stonesLeft(team) {
    var thrown = state.stones.filter(function (s) { return s.team === team; }).length;
    return Math.max(0, C.STONES_PER_END - thrown);
  }

  function showBanner(text, seconds) {
    els.banner.textContent = text;
    els.banner.classList.remove('hidden');
    state.bannerTimer = seconds || 2.2;
  }
  function hideBanner() { els.banner.classList.add('hidden'); }

  function pips(left) {
    var html = '';
    for (var i = 0; i < C.STONES_PER_END; i++) {
      html += '<span class="pip' + (i < left ? '' : ' spent') + '">●</span>';
    }
    return html;
  }

  function updateHud() {
    els.endLabel.textContent = 'END ' + state.end + ' / ' + C.ENDS;
    els.hammerLabel.textContent = '🔨 HAMMER: ' + (state.hammer === 'you' ? 'YOU' : 'RIVAL AI');
    els.scoreYou.textContent = state.score.you;
    els.scoreAi.textContent = state.score.ai;
    els.stonesYou.innerHTML = pips(stonesLeft('you'));
    els.stonesAi.innerHTML = pips(stonesLeft('ai'));
    els.powerOut.textContent = els.power.value;
    var spin = Number(els.spin.value);
    els.spinOut.textContent = (spin > 0 ? '+' : '') + spin;
    els.sweepFill.style.width = state.sweepStamina + '%';

    var yourAim = state.phase === 'aim' && state.turn === 'you' && !state.demo;
    els.throwBtn.disabled = !yourAim;
    els.power.disabled = els.spin.disabled = !yourAim;
    els.sweepBtn.disabled = !(state.phase === 'moving' &&
      state.activeStone && state.activeStone.team === 'you');
    els.sweepBtn.classList.toggle('sweeping', state.sweeping);

    if (state.phase === 'over') {
      els.turnLabel.textContent = 'Match over — press New match to play again.';
    } else if (state.phase === 'moving') {
      els.turnLabel.textContent = state.activeStone && state.activeStone.team === 'you'
        ? 'Your stone is sliding — hold Sweep to brush it farther!'
        : 'Rival stone sliding…';
    } else if (state.turn === 'you') {
      els.turnLabel.textContent = 'Your throw — aim with the mouse, set power & curl.';
    } else {
      els.turnLabel.textContent = 'Rival AI is lining up' +
        (state.aiPlan ? ' a ' + state.aiPlan.label.toLowerCase() + '…' : '…');
    }
    refreshPreview();
  }

  function refreshPreview() {
    if (state.phase !== 'aim') { state.preview = []; return; }
    if (state.turn === 'ai' && state.aiPlan) {
      state.preview = P.previewPath(state.aiPlan.angle, state.aiPlan.power,
        state.aiPlan.spin, state.stones);
    } else if (state.turn === 'you') {
      state.preview = P.previewPath(state.aimAngle, Number(els.power.value),
        Number(els.spin.value) / 100, state.stones);
    } else {
      state.preview = [];
    }
  }

  function throwStone(team, angle, power, spin) {
    var stone = P.makeStone(team, C.CENTRE_X, C.HACK_Y);
    var speed = Curling.powerToSpeed(power);
    stone.vx = Math.sin(angle) * speed;
    stone.vy = -Math.cos(angle) * speed;
    stone.spin = spin;
    stone.moving = true;
    state.stones.push(stone);
    state.activeStone = stone;
    state.phase = 'moving';
    state.preview = [];
    Curling.Audio.ensure();
    updateHud();
  }

  function maybeAiTurn() {
    if (state.demo || state.phase !== 'aim' || state.turn !== 'ai') return;
    state.aiPlan = Curling.AI.planShot({
      stones: state.stones,
      stonesLeftAi: stonesLeft('ai'),
      stonesLeftYou: stonesLeft('you')
    });
    state.aiTimer = 1.0;
    updateHud();
  }

  function settleThrow() {
    var thrown = state.activeStone;
    var notes = state.outNote ? [state.outNote] : [];
    state.outNote = null;
    state.stones.forEach(function (s) {
      if (s.inPlay && P.isOutOfPlay(s)) { s.inPlay = false; notes.push('Out of play!'); }
    });
    // Hog-line rule: an untouched stone that stops short is removed.
    if (thrown && thrown.inPlay && !thrown.touched && thrown.y > C.HOG_LINE_Y) {
      thrown.inPlay = false;
      notes.push('Hog-line violation — stone removed.');
    }
    state.activeStone = null;
    state.sweeping = false;
    Curling.Audio.setSlide(0, false);
    state.throwIndex++;

    if (state.throwIndex >= throwsTotal()) { finishEnd(); return; }
    state.turn = other(state.turn);
    state.phase = 'aim';
    if (notes.length) els.turnLabel.textContent = notes[0];
    updateHud();
    if (notes.length) els.turnLabel.textContent = notes[0] + ' ' + els.turnLabel.textContent;
    maybeAiTurn();
  }

  function finishEnd() {
    var result = P.scoreEnd(state.stones);
    state.score.you += result.you;
    state.score.ai += result.ai;
    var text;
    if (result.shotTeam === 'you') text = '🔴 You score ' + result.you + '!';
    else if (result.shotTeam === 'ai') text = '🔵 Rival scores ' + result.ai + '!';
    else text = 'Blank end — no score.';
    Curling.Audio.chime(result.shotTeam === 'you');
    showBanner(text, 2.6);

    // Hammer passes to the team that did not score; blank end keeps it.
    if (result.shotTeam) state.hammer = other(result.shotTeam);

    var matchDone = state.end >= C.ENDS && state.score.you !== state.score.ai;
    updateHud();
    if (matchDone) {
      state.phase = 'over';
      var won = state.score.you > state.score.ai;
      setTimeout(function () {
        showBanner(won ? '🏆 YOU WIN ' + state.score.you + ' — ' + state.score.ai
                       : 'Rival wins ' + state.score.ai + ' — ' + state.score.you, 6);
        updateHud();
      }, 2700);
    } else {
      if (state.end >= C.ENDS) showBanner('Tied — extra end!', 2.6);
      state.end++;
      state.phase = 'between';
      setTimeout(function () { hideBanner(); startEnd(); }, 2700);
    }
    updateHud();
  }

  function spawnBrushTrail(stone, dt) {
    var speed = P.speedOf(stone) || 1;
    var fx = stone.vx / speed, fy = stone.vy / speed;
    var px = -fy, py = fx;
    var count = Math.max(1, Math.round(dt * 90));
    for (var i = 0; i < count; i++) {
      var side = Math.random() < 0.5 ? -1 : 1;
      state.brushTrail.push({
        x: stone.x + fx * (26 + Math.random() * 22) + px * side * (14 + Math.random() * 20),
        y: stone.y + fy * (26 + Math.random() * 22) + py * side * (14 + Math.random() * 20),
        life: 1.5, maxLife: 1.5,
        size: 5 + Math.random() * 7,
        rot: Math.atan2(fy, fx)
      });
    }
    if (state.brushTrail.length > 420) {
      state.brushTrail.splice(0, state.brushTrail.length - 420);
    }
  }

  function aiShouldSweep(stone) {
    if (!stone || stone.team !== 'ai' || !stone.moving) return false;
    var speed = P.speedOf(stone);
    var stopDistance = speed * speed / (2 * C.FRICTION);
    var projectedY = stone.y - stopDistance * 0.92;
    return stone.y > C.HOUSE_Y + 30 && projectedY > C.HOUSE_Y + 26 && speed < 240;
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0 && state.phase !== 'over') hideBanner();
    }
    state.brushTrail.forEach(function (p) { p.life -= dt; });
    state.brushTrail = state.brushTrail.filter(function (p) { return p.life > 0; });

    if (state.phase === 'aim' && state.turn === 'ai' && !state.demo) {
      state.aiTimer -= dt;
      if (state.aiTimer <= 0 && state.aiPlan) {
        var plan = state.aiPlan;
        state.aiPlan = null;
        throwStone('ai', plan.angle, plan.power, plan.spin);
      }
    }

    if (state.phase === 'moving') {
      var wantSweep = state.activeStone && state.activeStone.team === 'you'
        ? sweepHeld && state.sweepStamina > 0
        : aiShouldSweep(state.activeStone);
      state.sweeping = !!wantSweep;
      if (state.sweeping && state.activeStone.team === 'you') {
        state.sweepStamina = Math.max(0, state.sweepStamina - dt * 30);
      } else {
        state.sweepStamina = Math.min(100, state.sweepStamina + dt * 16);
      }
      if (state.sweeping && state.activeStone) spawnBrushTrail(state.activeStone, dt);

      var stillMoving = P.step(state.stones, dt, {
        sweepingTeam: state.sweeping && state.activeStone ? state.activeStone.team : null,
        onCollide: function (a, b, impact) { Curling.Audio.click(impact); },
        onOut: function () { state.outNote = 'Out of play!'; }
      });
      var fastest = Math.max.apply(null, state.stones.map(function (s) {
        return s.inPlay ? P.speedOf(s) : 0;
      }).concat([0]));
      Curling.Audio.setSlide(fastest, state.sweeping);
      els.sweepFill.style.width = state.sweepStamina + '%';
      els.sweepBtn.classList.toggle('sweeping', state.sweeping);
      if (!stillMoving) settleThrow();
    }

    Curling.Render.draw(ctx, state, now / 1000);
    requestAnimationFrame(frame);
  }

  /* ---------------- input ---------------- */
  function canvasPoint(event) {
    var rect = canvas.getBoundingClientRect();
    var clientX = event.touches ? event.touches[0].clientX : event.clientX;
    var clientY = event.touches ? event.touches[0].clientY : event.clientY;
    return {
      x: (clientX - rect.left) * C.WIDTH / rect.width,
      y: (clientY - rect.top) * C.HEIGHT / rect.height
    };
  }
  function aimAt(point) {
    if (state.phase !== 'aim' || state.turn !== 'you' || state.demo) return;
    var angle = Math.atan2(point.x - C.CENTRE_X, C.HACK_Y - point.y);
    state.aimAngle = Math.max(-0.32, Math.min(0.32, angle));
    refreshPreview();
  }
  canvas.addEventListener('mousemove', function (e) { aimAt(canvasPoint(e)); });
  canvas.addEventListener('touchstart', function (e) { aimAt(canvasPoint(e)); }, { passive: true });
  canvas.addEventListener('touchmove', function (e) { aimAt(canvasPoint(e)); e.preventDefault(); }, { passive: false });

  [els.power, els.spin].forEach(function (input) {
    input.addEventListener('input', updateHud);
  });
  els.throwBtn.addEventListener('click', function () {
    if (state.phase === 'aim' && state.turn === 'you' && !state.demo) {
      throwStone('you', state.aimAngle, Number(els.power.value), Number(els.spin.value) / 100);
    }
  });
  function setSweep(on) { sweepHeld = on; }
  els.sweepBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); setSweep(true); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (type) {
    els.sweepBtn.addEventListener(type, function () { setSweep(false); });
  });
  els.restartBtn.addEventListener('click', function () { hideBanner(); newMatch(); });
  els.soundBtn.addEventListener('click', function () {
    var on = !Curling.Audio.isEnabled();
    Curling.Audio.setEnabled(on);
    els.soundBtn.textContent = on ? '🔊 Sound on' : '🔇 Sound off';
    els.soundBtn.setAttribute('aria-pressed', String(on));
  });

  document.addEventListener('keydown', function (e) {
    if (state.demo) return;
    if (e.key === 'ArrowLeft') { state.aimAngle = Math.max(-0.32, state.aimAngle - 0.008); refreshPreview(); }
    else if (e.key === 'ArrowRight') { state.aimAngle = Math.min(0.32, state.aimAngle + 0.008); refreshPreview(); }
    else if (e.key === 'ArrowUp') { els.power.value = Math.min(100, Number(els.power.value) + 1); updateHud(); }
    else if (e.key === 'ArrowDown') { els.power.value = Math.max(5, Number(els.power.value) - 1); updateHud(); }
    else if (e.key === 'a' || e.key === 'A') { els.spin.value = Math.max(-100, Number(els.spin.value) - 5); updateHud(); }
    else if (e.key === 'd' || e.key === 'D') { els.spin.value = Math.min(100, Number(els.spin.value) + 5); updateHud(); }
    else if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      if (state.phase === 'aim' && state.turn === 'you') els.throwBtn.click();
    }
    else if (e.key === 's' || e.key === 'S') setSweep(true);
  });
  document.addEventListener('keyup', function (e) {
    if (e.key === 's' || e.key === 'S') setSweep(false);
  });

  /* ---------------- demo scenes for screenshots ---------------- */
  function demoStone(team, x, y, angle) {
    var s = P.makeStone(team, x, y);
    s.angle = angle || 0;
    s.touched = true;
    state.stones.push(s);
    return s;
  }
  function seedTrail(x, y, length) {
    for (var i = 0; i < 130; i++) {
      var t = i / 130;
      state.brushTrail.push({
        x: x + Math.sin(t * 5) * 16 + (Math.random() - 0.5) * 46,
        y: y + t * length + (Math.random() - 0.5) * 12,
        life: 1.5 - t * 0.7, maxLife: 1.5,
        size: 6 + Math.random() * 7, rot: -Math.PI / 2
      });
    }
  }
  function setupDemo(name) {
    newMatch();
    state.demo = true;
    state.end = 2;
    state.score = { you: 3, ai: 2 };
    state.hammer = 'you';
    state.stones = [];
    // A believable mid-end house: both colours counting, guards out front.
    demoStone('ai', C.CENTRE_X + 34, C.HOUSE_Y - 22, 0.7);
    demoStone('you', C.CENTRE_X - 26, C.HOUSE_Y + 30, -0.5);
    demoStone('you', C.CENTRE_X + 72, C.HOUSE_Y + 52, 1.9);
    demoStone('ai', C.CENTRE_X - 84, C.HOUSE_Y - 40, 2.6);
    demoStone('ai', C.CENTRE_X - 38, C.HOUSE_Y + 178, 0.2); // guard
    demoStone('you', C.CENTRE_X + 52, C.HOUSE_Y + 205, -1.2); // guard

    if (name === 'aim') {
      state.phase = 'aim'; state.turn = 'you';
      state.aimAngle = -0.055;
      els.power.value = 21; els.spin.value = 45;
    } else if (name === 'score') {
      state.phase = 'between'; state.turn = 'you';
      demoStone('you', C.CENTRE_X + 8, C.HOUSE_Y + 6, 0.4);
      showBanner('🔴 You score 2!', 9999);
    } else { // cover / sweep: a red stone running with brushes on it
      state.phase = 'moving'; state.turn = 'you';
      var runner = demoStone('you', C.CENTRE_X - 18, 468, 0.9);
      runner.vx = 14; runner.vy = -150; runner.moving = true; runner.spin = 0.4;
      state.activeStone = runner;
      state.sweeping = true;
      seedTrail(runner.x, runner.y - 30, 190);
      els.turnLabel.textContent = 'Your stone is sliding — hold Sweep to brush it farther!';
    }
    updateHud();
    if (name === 'cover' || name === 'sweep') {
      els.sweepBtn.disabled = false;
      els.sweepBtn.classList.add('sweeping');
      els.turnLabel.textContent = 'Your stone is sliding — hold Sweep to brush it farther!';
    }
    if (name === 'score') showBanner('🔴 You score 2!', 9999);
  }

  var demo = new URLSearchParams(window.location.search).get('demo');
  if (demo) setupDemo(demo); else newMatch();
  requestAnimationFrame(frame);
})();
