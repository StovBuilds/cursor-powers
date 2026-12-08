/*! Cursor Powers: Frost v1.0.0 | no dependencies
 * Ice crystals grow along the cursor's path, creep outward a little, then melt away.
 * A click sets off a frost burst: a ring of needles and a spray of crystals.
 *   <script src="frost.js" data-auto></script>
 *   CursorPowers.frost({ color: '#dff4ff', frequency: 16, intensity: 1 })
 * Returns { set(options), destroy() }.
 */
(function (root) {
  'use strict';
  var DEFAULTS = {
    color: '#dff4ff',      // crystal colour
    frequency: 16,         // px of cursor travel between crystals (lower = denser)
    intensity: 1,          // 0.3-2: crystal size, creep, burst size
    onClick: true,         // frost burst on click / tap
    edge: 'auto',          // 'auto' | 'dark' | 'none': outline that keeps crystals visible on light pages
    max: 320,              // crystal cap
    touch: false,
    respectReducedMotion: true,
    zIndex: 2147483000,
    maxDpr: 2
  };

  // ---- shared stage: one fixed canvas, pointer-events:none, sleeps when idle ----
  function stage(o, hooks) {
    var c = document.createElement('canvas'), ctx = c.getContext('2d');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:' + o.zIndex;
    var mqR = matchMedia('(prefers-reduced-motion: reduce)'), mqT = matchMedia('(hover: none) and (pointer: coarse)');
    var s = { ctx: ctx, w: 0, h: 0, dpr: 1, on: false, raf: 0, last: 0, wake: wake };
    function resize() {
      s.dpr = Math.min(o.maxDpr, root.devicePixelRatio || 1); s.w = innerWidth; s.h = innerHeight;
      c.width = Math.round(s.w * s.dpr); c.height = Math.round(s.h * s.dpr);
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0); wake();
    }
    function loop(t) {
      s.raf = 0; var dt = s.last ? Math.min(50, t - s.last) : 16; s.last = t;
      ctx.clearRect(0, 0, s.w, s.h);
      if (hooks.frame(ctx, dt, performance.now())) s.raf = requestAnimationFrame(loop); else s.last = 0;
    }
    function wake() { if (s.on && !s.raf && !document.hidden) s.raf = requestAnimationFrame(loop); }
    function ok(e) { return e.pointerType !== 'touch' || o.touch; }
    function move(e) { if (ok(e)) { hooks.move(e.clientX, e.clientY, performance.now()); wake(); } }
    function down(e) { if (ok(e)) { hooks.down(e.clientX, e.clientY, performance.now(), e.target); wake(); } }
    function leave(e) { if (!e.relatedTarget && hooks.leave) hooks.leave(); }
    function vis() { if (document.hidden) { cancelAnimationFrame(s.raf); s.raf = 0; s.last = 0; } else wake(); }
    var dead = false;
    function allowed() { return !dead && !(o.respectReducedMotion && mqR.matches) && (o.touch || !mqT.matches); }
    function sync() {
      var want = allowed(); if (want === s.on) return; s.on = want;
      var m = want ? 'addEventListener' : 'removeEventListener', p = { passive: true };
      root[m]('pointermove', move, p); root[m]('pointerdown', down, p); root[m]('resize', resize, p);
      document[m]('mouseout', leave, p); document[m]('visibilitychange', vis);
      if (want) { (document.body || document.documentElement).appendChild(c); resize(); if (hooks.start) hooks.start(); }
      else { cancelAnimationFrame(s.raf); s.raf = 0; c.remove(); if (hooks.stop) hooks.stop(); }
    }
    function mq(q, f) { q.addEventListener ? q.addEventListener('change', f) : q.addListener(f); }
    function unmq(q, f) { q.removeEventListener ? q.removeEventListener('change', f) : q.removeListener(f); }
    s.sync = sync; s.hooks = hooks;
    s.destroy = function () { dead = true; unmq(mqR, sync); unmq(mqT, sync); sync(); };
    mq(mqR, sync); mq(mqT, sync);
    return s;
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function isLightPage() {
    var els = [document.body, document.documentElement];
    for (var i = 0; i < els.length; i++) {
      if (!els[i]) continue;
      var m = getComputedStyle(els[i]).backgroundColor.match(/[\d.]+/g);
      if (m && (m.length < 4 || +m[3] > 0.5)) return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) > 150;
    }
    return true;
  }

  // one six-armed dendrite, drawn once into a sprite
  function drawCrystal(g, r, seed) {
    var rand = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    var br = [0.3 + rand() * 0.1, 0.52 + rand() * 0.1, 0.74 + rand() * 0.08], bl = [0.42, 0.32, 0.2];
    var thick = rand() < 0.5;
    g.beginPath();
    for (var a = 0; a < 6; a++) {
      var ang = a * Math.PI / 3, c = Math.cos(ang), s = Math.sin(ang);
      g.moveTo(0, 0); g.lineTo(c * r, s * r);
      for (var b = 0; b < 3; b++) {
        var bx = c * r * br[b], by = s * r * br[b], L = r * bl[b] * (0.8 + rand() * 0.4);
        for (var side = -1; side <= 1; side += 2) {
          var ba = ang + side * Math.PI / 3;
          g.moveTo(bx, by); g.lineTo(bx + Math.cos(ba) * L, by + Math.sin(ba) * L);
        }
      }
    }
    g.stroke();
    if (thick) {                                   // a small hexagonal plate at the centre
      g.beginPath();
      for (var h = 0; h <= 6; h++) { var ha = h * Math.PI / 3; h ? g.lineTo(Math.cos(ha) * r * 0.2, Math.sin(ha) * r * 0.2) : g.moveTo(r * 0.2, 0); }
      g.stroke();
    }
  }

  function frost(options) {
    var o = {}, k;
    for (k in DEFAULTS) o[k] = DEFAULTS[k];
    for (k in options || {}) o[k] = options[k];
    var flakes = [], rings = [], sprites = [], SZ = 56, px = -1, py = -1, acc = 0, S;

    function buildSprites() {
      sprites.length = 0;
      var dpr = S.dpr, edge = o.edge === 'dark' || (o.edge === 'auto' && isLightPage());
      for (var i = 0; i < 8; i++) {
        var c = document.createElement('canvas'); c.width = c.height = Math.ceil(SZ * dpr);
        var g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, SZ * dpr / 2, SZ * dpr / 2);
        g.lineCap = 'round'; g.lineJoin = 'round';
        if (edge) { g.strokeStyle = 'rgba(30,70,110,.55)'; g.lineWidth = 2.6; drawCrystal(g, SZ * 0.42, 1 + i * 977); }
        g.shadowColor = o.color; g.shadowBlur = 4; g.strokeStyle = o.color; g.lineWidth = 1.2;
        drawCrystal(g, SZ * 0.42, 1 + i * 977);
        sprites.push(c);
      }
    }

    function add(x, y, size, t, gen, delay) {
      if (flakes.length >= o.max) flakes.shift();
      flakes.push({ x: x, y: y, s: size, rot: rnd(0, 1.05), spin: rnd(-0.0004, 0.0004), t0: t + (delay || 0), gen: gen,
        grow: rnd(220, 340), hold: rnd(450, 850), melt: rnd(550, 800), spr: (Math.random() * 8) | 0, kids: false });
    }

    function burst(x, y, t) {
      var I = clamp(o.intensity, 0.4, 2);
      rings.push({ x: x, y: y, t0: t, life: 650, R: 85 * I });
      var n = Math.round(14 * I);
      for (var i = 0; i < n; i++) {
        var a = rnd(0, 6.283), d = rnd(14, 78) * I;
        add(x + Math.cos(a) * d, y + Math.sin(a) * d, rnd(0.35, 0.75) * I, t, 2, d * 3.2);
      }
    }

    S = stage(o, {
      move: function (x, y, t) {
        if (px < 0) { px = x; py = y; return; }
        var dx = x - px, dy = y - py, L = Math.hypot(dx, dy), gap = Math.max(4, o.frequency / clamp(o.intensity, 0.4, 2));
        acc += L;
        for (var n = 0; acc >= gap && n < 4; n++) {
          acc -= gap;
          var f = 1 - acc / (L || 1), j = rnd(-7, 7);
          add(px + dx * f - dy / (L || 1) * j, py + dy * f + dx / (L || 1) * j, rnd(0.25, 0.55) * clamp(o.intensity, 0.4, 2), t, 0);
        }
        if (acc > gap) acc = 0;
        px = x; py = y;
      },
      down: function (x, y, t) { px = x; py = y; if (o.onClick) burst(x, y, t); },
      start: buildSprites,
      stop: function () { flakes.length = rings.length = 0; },
      frame: function (ctx, dt, t) {
        if (!sprites.length) buildSprites();
        var i, dpr = S.dpr;
        for (i = rings.length - 1; i >= 0; i--) {
          var r = rings[i], q = (t - r.t0) / r.life; if (q >= 1) { rings.splice(i, 1); continue; }
          var e = 1 - Math.pow(1 - q, 3), R = r.R * e;
          var g = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, R + 1);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.75, o.color); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = (1 - q) * 0.22; ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(r.x, r.y, R + 1, 0, 6.283); ctx.fill();
          ctx.globalAlpha = (1 - q) * 0.9; ctx.strokeStyle = o.color; ctx.lineWidth = 1.1; ctx.beginPath();
          for (var nn = 0; nn < 28; nn++) {             // ice needles on the ring
            var a = nn / 28 * 6.283 + nn, l = 5 + (nn % 3) * 4;
            ctx.moveTo(r.x + Math.cos(a) * R, r.y + Math.sin(a) * R);
            ctx.lineTo(r.x + Math.cos(a) * (R + l), r.y + Math.sin(a) * (R + l));
          }
          ctx.stroke();
        }
        for (i = flakes.length - 1; i >= 0; i--) {
          var f = flakes[i], age = t - f.t0;
          if (age < 0) continue;                        // staggered burst crystals not born yet
          var end = f.grow + f.hold + f.melt; if (age > end) { flakes.splice(i, 1); continue; }
          var sc, al = 1, drip = 0;
          if (age < f.grow) sc = 1 - Math.pow(1 - age / f.grow, 2);
          else {
            sc = 1;
            if (!f.kids) {                              // frost creeps: a crystal may seed a neighbour
              f.kids = true;
              if (f.gen < 2 && Math.random() < 0.35 * clamp(o.intensity, 0.3, 2)) {
                var ka = rnd(0, 6.283), kd = rnd(10, 18) * f.s * 2.2;
                add(f.x + Math.cos(ka) * kd, f.y + Math.sin(ka) * kd, f.s * 0.65, t, f.gen + 1);
              }
            }
            var m = (age - f.grow - f.hold) / f.melt;
            if (m > 0) { al = 1 - m; sc = 1 - 0.3 * m; drip = m * m * 7; }
          }
          var s = SZ * f.s * sc, rot = f.rot + f.spin * age, cs = Math.cos(rot) * s / SZ / 1, sn = Math.sin(rot) * s / SZ;
          ctx.globalAlpha = al;
          ctx.setTransform(cs * dpr, sn * dpr, -sn * dpr, cs * dpr, f.x * dpr, (f.y + drip) * dpr);
          ctx.drawImage(sprites[f.spr], -SZ / 2, -SZ / 2, SZ, SZ);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1;
        return flakes.length > 0 || rings.length > 0;
      }
    });
    S.sync();

    return {
      set: function (opts) { for (var k in opts) o[k] = opts[k]; if (S.on) buildSprites(); },
      destroy: function () { S.destroy(); }
    };
  }

  root.CursorPowers = root.CursorPowers || {};
  root.CursorPowers.frost = frost;
  if (typeof module === 'object' && module.exports) module.exports = frost;
  var me = typeof document !== 'undefined' ? document.currentScript : null;
  if (me && me.hasAttribute('data-auto')) {
    var go = function () { frost({ color: me.dataset.color || DEFAULTS.color, frequency: +(me.dataset.frequency || DEFAULTS.frequency), intensity: +(me.dataset.intensity || 1) }); };
    document.body ? go() : document.addEventListener('DOMContentLoaded', go);
  }
})(typeof window !== 'undefined' ? window : globalThis);
