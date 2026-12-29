/*
 * ai.js — the rival skip. It reads the house, picks a shot type
 * (draw / guard / takeout), then searches angle, power and curl by
 * simulating candidates with the real physics before throwing.
 */
'use strict';
window.Curling = window.Curling || {};

Curling.AI = (function () {
  var C = Curling.CONST;
  var P = Curling.Physics;

  function cloneStones(stones) {
    return stones.map(function (s) {
      var c = P.makeStone(s.team, s.x, s.y);
      c.vx = s.vx; c.vy = s.vy; c.spin = s.spin;
      c.moving = s.moving; c.inPlay = s.inPlay; c.touched = s.touched;
      return c;
    });
  }

  function distToButton(s) {
    return Math.hypot(s.x - C.CENTRE_X, s.y - C.HOUSE_Y);
  }

  /* How good is a resulting position for the AI? Higher is better. */
  function evaluate(stones) {
    var score = P.scoreEnd(stones);
    var value = (score.ai - score.you) * 120;
    var bestAi = 999, bestYou = 999, aiInHouse = 0;
    stones.forEach(function (s) {
      if (!s.inPlay) return;
      var d = distToButton(s);
      if (s.team === 'ai') { bestAi = Math.min(bestAi, d); if (d <= C.HOUSE_R) aiInHouse++; }
      else bestYou = Math.min(bestYou, d);
    });
    value += Math.min(bestYou, 260) * 0.35;   // push the player away
    value -= Math.min(bestAi, 260) * 0.45;    // get close ourselves
    value += aiInHouse * 9;
    return value;
  }

  function simulate(stones, angle, power, spin) {
    var sim = cloneStones(stones);
    var stone = P.makeStone('ai', C.CENTRE_X, C.HACK_Y);
    var speed = Curling.powerToSpeed(power);
    stone.vx = Math.sin(angle) * speed;
    stone.vy = -Math.cos(angle) * speed;
    stone.spin = spin;
    stone.moving = true;
    sim.push(stone);
    for (var t = 0; t < 420; t++) {
      if (!P.step(sim, 1 / 30, {})) break;
    }
    sim.forEach(function (s) { if (P.isOutOfPlay(s)) s.inPlay = false; });
    return sim;
  }

  /*
   * Plan one AI throw.
   * context: { stones, stonesLeftAi, stonesLeftYou }
   * Returns { angle, power, spin, label }.
   */
  function planShot(context) {
    var stones = context.stones.filter(function (s) { return s.inPlay; });
    var score = P.scoreEnd(stones);
    var playerShot = stones
      .filter(function (s) { return s.team === 'you' && distToButton(s) <= C.HOUSE_R + C.STONE_R; })
      .sort(function (a, b) { return distToButton(a) - distToButton(b); })[0];

    var label = 'Draw';
    var targetX = C.CENTRE_X, targetY = C.HOUSE_Y;
    var powerRange = [16, 34];

    if (playerShot && score.shotTeam === 'you') {
      label = 'Takeout';
      targetX = playerShot.x; targetY = playerShot.y;
      powerRange = [42, 78];
    } else if (score.shotTeam === 'ai' && context.stonesLeftYou > 0 &&
               context.stonesLeftAi > 1 && Math.random() < 0.55) {
      label = 'Guard';
      targetX = C.CENTRE_X + (Math.random() < 0.5 ? -46 : 46);
      targetY = C.HOUSE_Y + 168;
      powerRange = [12, 24];
    } else if (playerShot) {
      // Draw around the player's stone, to the other side of the button.
      targetX = C.CENTRE_X + (playerShot.x <= C.CENTRE_X ? 42 : -42);
      targetY = C.HOUSE_Y + 18;
    }

    var baseAngle = Math.atan2(targetX - C.CENTRE_X, C.HACK_Y - targetY);
    var best = null;

    for (var ai = -3; ai <= 3; ai++) {
      for (var pi = 0; pi <= 6; pi++) {
        var power = powerRange[0] + (powerRange[1] - powerRange[0]) * pi / 6;
        [-0.55, 0, 0.55].forEach(function (spin) {
          var angle = baseAngle + ai * 0.016;
          var value = evaluate(simulate(stones, angle, power, spin));
          // Slight preference for the intended shot shape.
          if (label === 'Guard') value += 6;
          if (!best || value > best.value) {
            best = { angle: angle, power: power, spin: spin, value: value };
          }
        });
      }
    }

    // Human-ish execution error so the AI is beatable.
    best.angle += (Math.random() - 0.5) * 0.009;
    best.power += (Math.random() - 0.5) * 2.4;
    best.spin = Math.max(-1, Math.min(1, best.spin + (Math.random() - 0.5) * 0.12));
    best.label = label;
    return best;
  }

  return { planShot: planShot };
})();
