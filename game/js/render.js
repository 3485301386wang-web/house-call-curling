/*
 * render.js — all canvas drawing: pebbled ice, house rings, granite
 * stones, brush trail and brooms, aiming preview and the on-rink score bug.
 */
'use strict';
window.Curling = window.Curling || {};

Curling.Render = (function () {
  var C = Curling.CONST;

  // Deterministic pebble speckle so the ice texture is stable frame to frame.
  var pebbles = [];
  (function () {
    var seed = 1234567;
    function rand() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
    for (var i = 0; i < 2600; i++) {
      pebbles.push({ x: rand() * C.WIDTH, y: rand() * C.HEIGHT, r: 0.6 + rand() * 1.5, a: 0.05 + rand() * 0.13 });
    }
  })();

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawIce(ctx) {
    var grad = ctx.createLinearGradient(0, 0, 0, C.HEIGHT);
    grad.addColorStop(0, '#eef7fd');
    grad.addColorStop(0.45, '#d9edf9');
    grad.addColorStop(1, '#c4e2f4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);

    // Subtle lengthwise sheen bands.
    for (var i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(120,180,225,0.08)';
      ctx.fillRect(i * C.WIDTH / 5, 0, C.WIDTH / 5, C.HEIGHT);
    }
    pebbles.forEach(function (p) {
      ctx.fillStyle = 'rgba(255,255,255,' + p.a + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    });

    // Sheet border and side lines.
    ctx.strokeStyle = 'rgba(21,74,122,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(C.SIDE_LEFT, 12, C.SIDE_RIGHT - C.SIDE_LEFT, C.HEIGHT - 24);
    ctx.fillStyle = 'rgba(21,74,122,0.10)';
    ctx.fillRect(0, 0, C.SIDE_LEFT, C.HEIGHT);
    ctx.fillRect(C.SIDE_RIGHT, 0, C.WIDTH - C.SIDE_RIGHT, C.HEIGHT);
  }

  function drawHouse(ctx) {
    var rings = [
      { r: C.RING_RADII[0], fill: '#2f6fd0' },
      { r: C.RING_RADII[1], fill: '#ffffff' },
      { r: C.RING_RADII[2], fill: '#d92b1f' },
      { r: C.RING_RADII[3], fill: '#ffffff' }
    ];
    rings.forEach(function (ring) {
      ctx.beginPath();
      ctx.arc(C.CENTRE_X, C.HOUSE_Y, ring.r, 0, Math.PI * 2);
      ctx.fillStyle = ring.fill;
      ctx.globalAlpha = ring.fill === '#ffffff' ? 0.92 : 0.82;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(21,74,122,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    // Button cross.
    ctx.strokeStyle = '#154a7a'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(C.CENTRE_X - 9, C.HOUSE_Y); ctx.lineTo(C.CENTRE_X + 9, C.HOUSE_Y);
    ctx.moveTo(C.CENTRE_X, C.HOUSE_Y - 9); ctx.lineTo(C.CENTRE_X, C.HOUSE_Y + 9);
    ctx.stroke();
  }

  function drawLines(ctx) {
    ctx.lineWidth = 3;
    // Back line and tee line.
    ctx.strokeStyle = 'rgba(21,74,122,0.65)';
    [C.BACK_LINE_Y, C.TEE_LINE_Y].forEach(function (y) {
      ctx.beginPath(); ctx.moveTo(C.SIDE_LEFT, y); ctx.lineTo(C.SIDE_RIGHT, y); ctx.stroke();
    });
    // Hog line (must be crossed) in red, with a label.
    ctx.strokeStyle = 'rgba(217,43,31,0.8)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(C.SIDE_LEFT, C.HOG_LINE_Y); ctx.lineTo(C.SIDE_RIGHT, C.HOG_LINE_Y); ctx.stroke();
    ctx.fillStyle = 'rgba(160,25,15,0.85)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('HOG LINE', C.SIDE_LEFT + 6, C.HOG_LINE_Y - 8);

    // Centre line.
    ctx.strokeStyle = 'rgba(21,74,122,0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(C.CENTRE_X, 14); ctx.lineTo(C.CENTRE_X, C.HEIGHT - 14); ctx.stroke();
    ctx.setLineDash([]);

    // Hack (delivery foothold).
    ctx.fillStyle = '#26455f';
    roundRect(ctx, C.CENTRE_X - 26, C.HACK_Y + 16, 52, 10, 5); ctx.fill();
    ctx.fillStyle = 'rgba(21,74,122,0.75)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HACK', C.CENTRE_X, C.HACK_Y + 44);
  }

  /* Frosty streaks left behind by the brushes. */
  function drawBrushTrail(ctx, trail) {
    trail.forEach(function (p) {
      var alpha = 0.2 * Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = 'rgba(255,255,255,' + alpha + ')';
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.9, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function drawStone(ctx, s, isActive) {
    var team = C.TEAMS[s.team];
    // Shadow.
    ctx.beginPath();
    ctx.ellipse(s.x + 3, s.y + 6, C.STONE_R * 1.02, C.STONE_R * 0.82, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,52,84,0.28)';
    ctx.fill();
    // Granite body.
    var grad = ctx.createRadialGradient(s.x - 6, s.y - 7, 3, s.x, s.y, C.STONE_R + 2);
    grad.addColorStop(0, '#f4f6f8');
    grad.addColorStop(0.55, '#c9d2da');
    grad.addColorStop(1, '#7e8b96');
    ctx.beginPath(); ctx.arc(s.x, s.y, C.STONE_R, 0, Math.PI * 2);
    ctx.fillStyle = grad; ctx.fill();
    ctx.strokeStyle = 'rgba(40,58,72,0.65)'; ctx.lineWidth = 1.4; ctx.stroke();
    // Running band.
    ctx.beginPath(); ctx.arc(s.x, s.y, C.STONE_R * 0.78, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(70,90,105,0.45)'; ctx.lineWidth = 2; ctx.stroke();
    // Coloured handle, rotating with the stone's spin.
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    var hg = ctx.createLinearGradient(-11, 0, 11, 0);
    hg.addColorStop(0, team.dark); hg.addColorStop(0.5, team.light); hg.addColorStop(1, team.colour);
    ctx.fillStyle = hg;
    roundRect(ctx, -11, -4.5, 22, 9, 4.5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    if (isActive) {
      ctx.beginPath(); ctx.arc(s.x, s.y, C.STONE_R + 5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,183,3,0.9)'; ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  /* Two brooms working the ice just ahead of a swept stone. */
  function drawBrooms(ctx, stone, time) {
    if (!stone) return;
    var speed = Math.hypot(stone.vx, stone.vy) || 1;
    var fx = stone.vx / speed, fy = stone.vy / speed;   // forward
    var px = -fy, py = fx;                              // sideways
    [-1, 1].forEach(function (side) {
      var sweep = Math.sin(time * 26 + (side > 0 ? Math.PI : 0)) * 9;
      var bx = stone.x + fx * 34 + px * (side * 31 + sweep);
      var by = stone.y + fy * 34 + py * (side * 31 + sweep);
      // Handle reaching up-sheet.
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + fx * 62 + px * side * 26, by + fy * 62 + py * side * 26);
      ctx.stroke();
      // Brush head with bristles.
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(Math.atan2(fy, fx) + Math.PI / 2);
      ctx.fillStyle = '#ffb703';
      roundRect(ctx, -17, -5, 34, 10, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(120,72,10,0.8)'; ctx.lineWidth = 1.4;
      for (var i = -14; i <= 14; i += 4) {
        ctx.beginPath(); ctx.moveTo(i, 5); ctx.lineTo(i, 10); ctx.stroke();
      }
      ctx.restore();
    });
    ctx.fillStyle = 'rgba(8,60,110,0.92)';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🧹 SWEEPING!', stone.x, stone.y - 52);
  }

  function drawPreview(ctx, points) {
    if (!points || points.length < 2) return;
    points.forEach(function (p, i) {
      if (i % 2) return;
      ctx.beginPath();
      ctx.arc(p.x, p.y, i === points.length - 1 ? 5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = p.hit ? 'rgba(217,43,31,0.95)' : 'rgba(255,140,0,0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1; ctx.stroke();
    });
    var end = points[points.length - 1];
    ctx.beginPath(); ctx.arc(end.x, end.y, C.STONE_R * 0.9, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,140,0,0.75)'; ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
  }

  /* Compact score bug burned into the rink so the state reads at a glance. */
  function drawScoreBug(ctx, state) {
    var text = 'END ' + state.end + '/' + C.ENDS +
      '   🔨 ' + (state.hammer === 'you' ? 'YOU' : 'AI') +
      '   YOU ' + state.score.you + ' — ' + state.score.ai + ' AI';
    ctx.font = '800 15px system-ui, sans-serif';
    var w = ctx.measureText(text).width + 30;
    ctx.fillStyle = 'rgba(8,28,50,0.86)';
    roundRect(ctx, (C.WIDTH - w) / 2, 16, w, 32, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(text, C.WIDTH / 2, 38);
  }

  function draw(ctx, state, time) {
    drawIce(ctx);
    drawHouse(ctx);
    drawLines(ctx);
    drawBrushTrail(ctx, state.brushTrail);
    if (state.phase === 'aim') drawPreview(ctx, state.preview);
    state.stones
      .filter(function (s) { return s.inPlay; })
      .slice()
      .sort(function (a, b) { return a.y - b.y; })
      .forEach(function (s) { drawStone(ctx, s, s === state.activeStone); });
    if (state.phase === 'aim') {
      var ready = Curling.Physics.makeStone(state.turn, C.CENTRE_X, C.HACK_Y);
      drawStone(ctx, ready, true);
    }
    if (state.sweeping && state.activeStone) drawBrooms(ctx, state.activeStone, time);
    drawScoreBug(ctx, state);
  }

  return { draw: draw };
})();
