/*
 * physics.js — stone motion: ice friction, curl, sweeping and collisions.
 * Pure logic with no DOM access, so the AI can run the same simulation
 * headlessly when it plans a shot.
 */
'use strict';
window.Curling = window.Curling || {};

(function () {
  var C = Curling.CONST;

  function makeStone(team, x, y) {
    return {
      team: team, x: x, y: y, vx: 0, vy: 0,
      spin: 0,            // -1..1, positive curls right
      angle: 0,           // handle rotation, for drawing
      moving: false,
      touched: false,     // has made contact with another stone
      inPlay: true,
      id: Math.random().toString(36).slice(2, 9)
    };
  }

  function speedOf(s) { return Math.hypot(s.vx, s.vy); }

  /*
   * Advance every stone by dt seconds.
   * opts.sweepingTeam: team currently brushing (only its moving stones
   * benefit). opts.onCollide(a, b, impactSpeed) is called for sound/particles.
   * Returns true while anything is still moving.
   */
  function step(stones, dt, opts) {
    opts = opts || {};
    var sub = Math.max(1, Math.ceil(dt / (1 / 240)));
    var h = dt / sub;
    for (var k = 0; k < sub; k++) {
      for (var i = 0; i < stones.length; i++) {
        var s = stones[i];
        if (!s.inPlay || !s.moving) continue;
        var speed = speedOf(s);
        if (speed <= 0) { s.moving = false; continue; }

        var swept = opts.sweepingTeam === s.team;
        var friction = C.FRICTION * (swept ? C.SWEPT_FRICTION : 1);

        // Curl: lateral acceleration, stronger as the stone slows down.
        // Right-hand normal of the velocity gives the curl direction.
        var nx = -s.vy / speed, ny = s.vx / speed;
        var curlScale = Math.min(1.7, Math.max(0.3, 190 / (speed + 70)));
        var curl = s.spin * C.CURL_ACCEL * curlScale * (swept ? C.SWEPT_CURL : 1);
        s.vx += nx * curl * h;
        s.vy += ny * curl * h;

        // Friction opposes motion; never let it reverse the stone.
        var newSpeed = Math.max(0, speedOf(s) - friction * h);
        if (newSpeed < C.STOP_SPEED) {
          s.vx = 0; s.vy = 0; s.moving = false;
        } else {
          var scale = newSpeed / speedOf(s);
          s.vx *= scale; s.vy *= scale;
        }

        s.x += s.vx * h;
        s.y += s.vy * h;
        s.angle += s.spin * 2.4 * h * Math.min(1, speedOf(s) / 220);

        // Crossing a side or back line takes the stone out immediately,
        // instead of letting it slide off the sheet for several seconds.
        if (isOutOfPlay(s)) {
          s.inPlay = false;
          s.moving = false;
          s.vx = 0; s.vy = 0;
          if (opts.onOut) opts.onOut(s);
        }
      }
      collide(stones, opts.onCollide);
    }
    return stones.some(function (s) { return s.inPlay && s.moving; });
  }

  /* Equal-mass elastic collisions with a little energy loss. */
  function collide(stones, onCollide) {
    var minDist = C.STONE_R * 2;
    for (var i = 0; i < stones.length; i++) {
      for (var j = i + 1; j < stones.length; j++) {
        var a = stones[i], b = stones[j];
        if (!a.inPlay || !b.inPlay) continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var dist = Math.hypot(dx, dy);
        if (dist === 0 || dist >= minDist) continue;

        var ux = dx / dist, uy = dy / dist;
        // Separate overlapping stones so they never stick together.
        var overlap = (minDist - dist) / 2;
        a.x -= ux * overlap; a.y -= uy * overlap;
        b.x += ux * overlap; b.y += uy * overlap;

        var rel = (a.vx - b.vx) * ux + (a.vy - b.vy) * uy;
        if (rel <= 0) continue; // already moving apart
        var impulse = rel * (1 + C.RESTITUTION) / 2;
        a.vx -= impulse * ux; a.vy -= impulse * uy;
        b.vx += impulse * ux; b.vy += impulse * uy;
        a.moving = speedOf(a) >= C.STOP_SPEED;
        b.moving = speedOf(b) >= C.STOP_SPEED;
        // A struck stone keeps a little of the shooter's rotation.
        if (!b.moving) b.spin = a.spin * 0.4;
        if (!a.moving) a.spin = b.spin * 0.4;
        a.touched = b.touched = true;
        if (onCollide) onCollide(a, b, rel);
      }
    }
  }

  /* A stone is out if it crosses a side line or the back line. */
  function isOutOfPlay(s) {
    return s.x < C.SIDE_LEFT || s.x > C.SIDE_RIGHT || s.y < C.BACK_LINE_Y;
  }

  /*
   * Simulate a lone stone's path for the aiming preview.
   * Stops at the first existing stone it would touch.
   */
  function previewPath(angle, power, spin, stones) {
    var ghost = makeStone('you', C.CENTRE_X, C.HACK_Y);
    var speed = Curling.powerToSpeed(power);
    ghost.vx = Math.sin(angle) * speed;
    ghost.vy = -Math.cos(angle) * speed;
    ghost.spin = spin;
    ghost.moving = true;
    var points = [{ x: ghost.x, y: ghost.y }];
    for (var t = 0; t < 900 && ghost.moving; t++) {
      step([ghost], 1 / 60, {});
      if (t % 4 === 0) points.push({ x: ghost.x, y: ghost.y });
      for (var i = 0; i < stones.length; i++) {
        var s = stones[i];
        if (s.inPlay && Math.hypot(s.x - ghost.x, s.y - ghost.y) < C.STONE_R * 2) {
          points.push({ x: ghost.x, y: ghost.y, hit: s });
          return points;
        }
      }
      if (isOutOfPlay(ghost)) break;
    }
    points.push({ x: ghost.x, y: ghost.y });
    return points;
  }

  /*
   * Score an end: the team with the stone closest to the button scores one
   * point per stone closer than the opponent's best. Only stones touching
   * the house count. Returns { you: n, ai: n, shotTeam }.
   */
  function scoreEnd(stones) {
    var inHouse = stones.filter(function (s) {
      return s.inPlay &&
        Math.hypot(s.x - C.CENTRE_X, s.y - C.HOUSE_Y) <= C.HOUSE_R + C.STONE_R;
    }).map(function (s) {
      return { team: s.team, d: Math.hypot(s.x - C.CENTRE_X, s.y - C.HOUSE_Y) };
    }).sort(function (a, b) { return a.d - b.d; });

    var result = { you: 0, ai: 0, shotTeam: null };
    if (!inHouse.length) return result;
    result.shotTeam = inHouse[0].team;
    for (var i = 0; i < inHouse.length; i++) {
      if (inHouse[i].team !== result.shotTeam) break;
      result[result.shotTeam]++;
    }
    return result;
  }

  Curling.Physics = {
    makeStone: makeStone,
    step: step,
    speedOf: speedOf,
    isOutOfPlay: isOutOfPlay,
    previewPath: previewPath,
    scoreEnd: scoreEnd
  };
})();
