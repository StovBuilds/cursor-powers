/*! Cursor Powers: Web Slinger v1.0.0 | no dependencies
 * Every few seconds (and on click) a silk line shoots from the cursor, sticks to the
 * nearest button, link or screen edge, wobbles on the tether, then goes slack and fades.
 *   <script src="web-slinger.js" data-auto></script>                       (defaults)
 *   CursorPowers.webSlinger({ color: '#eef1f6', frequency: 2600, intensity: 1 })
 * Returns { set(options), destroy() }.
 */
(function (root) {
  'use strict';
  var DEFAULTS = {
    color: '#eef1f6',      // strand colour
    frequency: 2600,       // ms between automatic shots (0 = only on click)
    intensity: 1,          // 0.3-2: strand weight, reach, splat size
    reach: 420,            // px: how far a strand looks for a target
    onClick: true,         // shoot on every click / tap
    targets: 'a[href], button, [role="button"], input, select, textarea, summary, [data-power-target]',
    maxChecks: 300,        // most on-screen targets measured per shot (big pages stay fast)
    touch: false,          // run on touch-only devices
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

  // Targets on screen, kept by an IntersectionObserver so a page with thousands of links
  // never measures them all: the list is rebuilt only when the DOM changes, and at most
  // o.maxChecks on-screen elements are measured per shot.
  function pool(o, reachOf) {
    var all = [], seen = new Set(), dirty = true, io = null, mo = null, sel = '', fresh = false;
    function rebuild() {
      dirty = false; sel = o.targets;
      if (io) io.disconnect();
      seen.clear(); all = Array.prototype.slice.call(document.querySelectorAll(sel));
      if (!('IntersectionObserver' in root)) { all.forEach(function (el) { seen.add(el); }); return; }
      var m = Math.round(reachOf()) + 'px';
      fresh = true;
      io = new IntersectionObserver(function (es) {
        fresh = false;
        for (var i = 0; i < es.length; i++) es[i].isIntersecting ? seen.add(es[i].target) : seen.delete(es[i].target);
      }, { rootMargin: m });
      for (var i = 0; i < all.length; i++) io.observe(all[i]);
    }
    function list() {
      if (dirty || sel !== o.targets) rebuild();
      if (!mo && 'MutationObserver' in root) { mo = new MutationObserver(function () { dirty = true; }); mo.observe(document.body || document.documentElement, { childList: true, subtree: true }); }
      var out = [], cap = o.maxChecks > 0 ? o.maxChecks : Infinity;
      if (fresh) return all.slice(0, cap);    // observer has not reported yet (first shot after a rebuild)
      seen.forEach(function (el) { if (out.length < cap && el.isConnected) out.push(el); });
      return out;
    }
    return { list: list, stop: function () { if (io) io.disconnect(); if (mo) mo.disconnect(); io = mo = null; dirty = true; } };
  }

  function webSlinger(options) {
    var o = {}, k;
    for (k in DEFAULTS) o[k] = DEFAULTS[k];
    for (k in options || {}) o[k] = options[k];
    var targets = pool(o, function () { return o.reach * clamp(o.intensity, 0.5, 1.6); });
    var lines = [], px = -1, py = -1, lastMove = 0, inside = false, timer = 0, S;

    // nearest point on the nearest visible target, or on the nearest screen edge
    function anchorFor(x, y, skip) {
      var els = targets.list(), best = null, reach = o.reach * clamp(o.intensity, 0.5, 1.6), bd = reach * reach;
      for (var i = 0; i < els.length; i++) {
        var el = els[i]; if (skip && (el === skip || el.contains(skip))) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > S.h || r.right < 0 || r.left > S.w) continue;
        var ax = clamp(x, r.left + 3, r.right - 3), ay = clamp(y, r.top + 3, r.bottom - 3);
        var d = (ax - x) * (ax - x) + (ay - y) * (ay - y);
        if (d < 1600 || d > bd) continue;           // too close to see, or out of reach
        bd = d; best = { x: ax, y: ay };
      }
      if (best) return best;
      var e = [[x, 0, y], [x, S.h, S.h - y], [0, y, x], [S.w, y, S.w - x]].sort(function (a, b) { return a[2] - b[2]; })[0];
      return { x: e[0] === x ? x + rnd(-60, 60) : e[0], y: e[1] === y ? y + rnd(-60, 60) : e[1] };
    }

    function shoot(x, y, t, skip) {
      if (lines.length >= 4) lines.shift();
      var a = anchorFor(x, y, skip), d = Math.hypot(a.x - x, a.y - y);
      var spokes = [], n = 6 + (Math.random() * 3 | 0);
      for (var i = 0; i < n; i++) spokes.push([i / n * Math.PI * 2 + rnd(-0.3, 0.3), rnd(0.6, 1)]);
      lines.push({ sx: x, sy: y, ax: a.x, ay: a.y, nx: x, ny: y, t0: t, shoot: clamp(d / 2.4, 90, 220),
        hold: rnd(650, 900), fade: 520, amp: clamp(d * 0.08, 6, 22), ph: rnd(0, 6.28), spokes: spokes });
    }

    function schedule() {
      clearTimeout(timer);
      if (!o.frequency || !S.on) return;
      timer = setTimeout(function () {
        var t = performance.now();
        if (inside && !document.hidden && t - lastMove < 5000) { shoot(px, py, t); S.wake(); }
        schedule();
      }, o.frequency * rnd(0.75, 1.25));
    }

    function strand(ctx, x0, y0, x1, y1, bend, sag, w, a) {
      var mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
      var cx = mx - dy / L * bend, cy = my + dx / L * bend + sag;
      ctx.globalAlpha = a; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
      // a second, finer twisted thread
      ctx.globalAlpha = a * 0.55; ctx.lineWidth = w * 0.45;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx - dy / L * 3, cy + dx / L * 3, x1, y1); ctx.stroke();
    }

    function splat(ctx, l, k, a) {
      var r = 11 * clamp(o.intensity, 0.5, 1.8) * k, i, sp, pts = [];
      ctx.globalAlpha = a * 0.9; ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (i = 0; i < l.spokes.length; i++) {
        sp = l.spokes[i];
        var ex = l.ax + Math.cos(sp[0]) * r * sp[1], ey = l.ay + Math.sin(sp[0]) * r * sp[1];
        ctx.moveTo(l.ax, l.ay); ctx.lineTo(ex, ey);
        pts.push([l.ax + Math.cos(sp[0]) * r * sp[1] * 0.55, l.ay + Math.sin(sp[0]) * r * sp[1] * 0.55]);
      }
      ctx.stroke();
      ctx.globalAlpha = a * 0.6; ctx.lineWidth = 0.7; ctx.beginPath();
      for (i = 0; i <= pts.length; i++) { sp = pts[i % pts.length]; i ? ctx.lineTo(sp[0], sp[1]) : ctx.moveTo(sp[0], sp[1]); }
      ctx.stroke();
    }

    S = stage(o, {
      move: function (x, y, t) { px = x; py = y; lastMove = t; inside = true; },
      leave: function () { inside = false; },
      down: function (x, y, t, target) { px = x; py = y; inside = true; if (o.onClick) shoot(x, y, t, target && target.closest && target.closest(o.targets)); },
      start: schedule,
      stop: function () { clearTimeout(timer); lines.length = 0; targets.stop(); },
      frame: function (ctx, dt, t) {
        var W = 2.2 * clamp(o.intensity, 0.4, 2);
        ctx.strokeStyle = o.color; ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 3;
        for (var i = lines.length - 1; i >= 0; i--) {
          var l = lines[i], age = t - l.t0;
          if (age < l.shoot) {                       // tip in flight
            var p = 1 - Math.pow(1 - age / l.shoot, 3);
            var tx = l.sx + (l.ax - l.sx) * p, ty = l.sy + (l.ay - l.sy) * p;
            strand(ctx, px, py, tx, ty, Math.sin(age * 0.05) * 4, 0, W, 1);
            continue;
          }
          var stuck = age - l.shoot, end = l.hold + l.fade;
          if (stuck > end) { lines.splice(i, 1); continue; }
          if (stuck < l.hold) { l.nx = px; l.ny = py; }   // tethered to the cursor
          var slack = Math.max(0, stuck - l.hold) / l.fade;
          var bend = l.amp * Math.sin(stuck * 0.028 + l.ph) * Math.exp(-stuck / 380);
          strand(ctx, l.nx, l.ny, l.ax, l.ay, bend, slack * slack * 40, W * (1 - slack * 0.4), 1 - slack);
          splat(ctx, l, Math.min(1, stuck / 110), 1 - slack);
        }
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
        return lines.length > 0;
      }
    });
    S.sync();

    return {
      set: function (opts) { for (var k in opts) o[k] = opts[k]; schedule(); },
      fire: function () { if (S.on && px >= 0) { shoot(px, py, performance.now()); S.wake(); } },
      destroy: function () { clearTimeout(timer); S.destroy(); }
    };
  }

  root.CursorPowers = root.CursorPowers || {};
  root.CursorPowers.webSlinger = webSlinger;
  if (typeof module === 'object' && module.exports) module.exports = webSlinger;
  var me = typeof document !== 'undefined' ? document.currentScript : null;
  if (me && me.hasAttribute('data-auto')) {
    var go = function () { webSlinger({ color: me.dataset.color || DEFAULTS.color, frequency: +(me.dataset.frequency || DEFAULTS.frequency), intensity: +(me.dataset.intensity || 1) }); };
    document.body ? go() : document.addEventListener('DOMContentLoaded', go);
  }
})(typeof window !== 'undefined' ? window : globalThis);
