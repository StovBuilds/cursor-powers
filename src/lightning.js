/*! Cursor Powers: Lightning v1.0.0 | no dependencies
 * A crackling lightning trail follows the cursor; small arcs jump to nearby links and
 * buttons; a click discharges a burst.
 *   <script src="lightning.js" data-auto></script>
 *   CursorPowers.lightning({ color: '#9ec9ff', frequency: 700, intensity: 1 })
 * Returns { set(options), destroy() }.
 */
(function (root) {
  'use strict';
  var DEFAULTS = {
    color: '#9ec9ff',      // glow colour (the core is always near-white)
    frequency: 700,        // ms between arcs to nearby targets (0 = no arcs)
    intensity: 1,          // 0.3-2: jaggedness, thickness, arc range, burst size
    arcRange: 170,         // px: how close a target must be for an arc
    onClick: true,         // discharge burst on click / tap
    blend: 'auto',         // 'auto' | 'light' (additive, dark pages) | 'normal' (light pages)
    targets: 'a[href], button, [role="button"], input, select, textarea, summary, [data-power-target]',
    maxChecks: 300,        // most on-screen targets measured per shot (big pages stay fast)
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

  // midpoint displacement: a jagged path from (x1,y1) to (x2,y2)
  function bolt(out, x1, y1, x2, y2, disp, minSeg) {
    var L = Math.hypot(x2 - x1, y2 - y1);
    if (L < minSeg || disp < 1) { out.push(x2, y2); return out; }
    var mx = (x1 + x2) / 2 + (Math.random() - 0.5) * disp * (y1 - y2) / L * 2;
    var my = (y1 + y2) / 2 + (Math.random() - 0.5) * disp * (x2 - x1) / L * 2;
    bolt(out, x1, y1, mx, my, disp / 2, minSeg);
    return bolt(out, mx, my, x2, y2, disp / 2, minSeg);
  }

  function isLightPage() {
    var els = [document.body, document.documentElement];
    for (var i = 0; i < els.length; i++) {
      if (!els[i]) continue;
      var m = getComputedStyle(els[i]).backgroundColor.match(/[\d.]+/g);
      if (m && (m.length < 4 || +m[3] > 0.5)) return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) > 150;
    }
    return true;
  }

  function lightning(options) {
    var o = {}, k;
    for (k in DEFAULTS) o[k] = DEFAULTS[k];
    for (k in options || {}) o[k] = options[k];
    var targets = pool(o, function () { return o.arcRange * clamp(o.intensity, 0.5, 1.6); });
    var trail = [], paths = [], arcs = [], sparks = [], flashes = [];
    var px = -1, py = -1, lastMove = 0, lastArc = 0, regen = 0, additive = true, S;

    function nearestTarget(x, y) {
      var els = targets.list(), best = null, R = o.arcRange * clamp(o.intensity, 0.5, 1.6), bd = R * R;
      for (var i = 0; i < els.length; i++) {
        var r = els[i].getBoundingClientRect();
        if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > S.h || r.right < 0 || r.left > S.w) continue;
        var ax = clamp(x, r.left, r.right), ay = clamp(y, r.top, r.bottom), d = (ax - x) * (ax - x) + (ay - y) * (ay - y);
        if (d < 400 || d > bd) continue;              // cursor already on it, or too far
        bd = d; best = { x: ax, y: ay, r: r, el: els[i] };
      }
      return best;
    }

    function spark(x, y, n, speed) {
      for (var i = 0; i < n && sparks.length < 120; i++) {
        var a = rnd(0, 6.283), v = rnd(0.15, 0.5) * speed;
        sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(180, 380), age: 0 });
      }
    }

    function arcTo(x, y, t) {
      var tg = nearestTarget(x, y); if (!tg) return;
      var rad = parseFloat(getComputedStyle(tg.el).borderTopLeftRadius) || 0;
      arcs.push({ tx: tg.x, ty: tg.y, r: tg.r, rad: Math.min(rad, tg.r.height / 2), t0: t, life: rnd(180, 260), pts: null, next: 0 });
      spark(tg.x, tg.y, 6, 1);
    }

    function burst(x, y, t) {
      var n = 5 + Math.round(2 * o.intensity);
      for (var i = 0; i < n; i++) {
        var a = i / n * 6.283 + rnd(-0.4, 0.4), L = rnd(55, 120) * clamp(o.intensity, 0.5, 1.8);
        arcs.push({ fx: x, fy: y, tx: x + Math.cos(a) * L, ty: y + Math.sin(a) * L, t0: t, life: rnd(160, 260), pts: null, next: 0, free: true });
      }
      flashes.push({ x: x, y: y, t0: t, life: 260 });
      spark(x, y, 16, 1.6);
    }

    function stroke(ctx, pts, alpha, w) {
      if (pts.length < 4 || alpha <= 0) return;
      ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
      for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      if (additive) {
        ctx.strokeStyle = o.color;
        ctx.globalAlpha = alpha * 0.22; ctx.lineWidth = w * 5; ctx.stroke();
        ctx.globalAlpha = alpha * 0.7; ctx.lineWidth = w * 2; ctx.stroke();
        ctx.strokeStyle = '#f4f9ff'; ctx.globalAlpha = alpha; ctx.lineWidth = w * 0.8; ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(16,24,48,1)'; ctx.globalAlpha = alpha * 0.35; ctx.lineWidth = w * 3; ctx.stroke();
        ctx.strokeStyle = o.color; ctx.globalAlpha = alpha; ctx.lineWidth = w * 1.6; ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = alpha; ctx.lineWidth = w * 0.6; ctx.stroke();
      }
    }

    function buildTrail() {
      paths.length = 0;
      if (trail.length < 2) return;
      var I = clamp(o.intensity, 0.3, 2), pts = [trail[0].x, trail[0].y];
      for (var i = 1; i < trail.length; i++) {
        var a = trail[i - 1], b = trail[i], L = Math.hypot(b.x - a.x, b.y - a.y);
        bolt(pts, a.x, a.y, b.x, b.y, Math.min(22, L * 0.45) * I, 6);
        if (L > 12 && Math.random() < 0.22 * I) {        // a short fork
          var ang = Math.atan2(b.y - a.y, b.x - a.x) + (Math.random() < 0.5 ? 1 : -1) * rnd(0.5, 1.2), fl = rnd(12, 30) * I;
          paths.push({ pts: bolt([b.x, b.y], b.x, b.y, b.x + Math.cos(ang) * fl, b.y + Math.sin(ang) * fl, fl * 0.4, 5), k: i / trail.length });
        }
      }
      paths.unshift({ pts: pts, k: 1 });
    }

    S = stage(o, {
      move: function (x, y, t) {
        px = x; py = y; lastMove = t;
        trail.push({ x: x, y: y, t: t }); if (trail.length > 32) trail.shift();
        if (o.frequency && t - lastArc > o.frequency) { lastArc = t; arcTo(x, y, t); }
      },
      down: function (x, y, t) { px = x; py = y; if (o.onClick) burst(x, y, t); },
      start: function () { additive = o.blend === 'light' || (o.blend === 'auto' && !isLightPage()); },
      stop: function () { trail.length = arcs.length = sparks.length = flashes.length = 0; targets.stop(); },
      frame: function (ctx, dt, t) {
        var I = clamp(o.intensity, 0.3, 2), W = 2.1 * I, i;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
        while (trail.length && t - trail[0].t > 320) trail.shift();
        if ((regen -= dt) <= 0) { regen = 33; buildTrail(); }   // re-crackle ~30 times a second
        var idle = clamp((t - lastMove - 120) / 220, 0, 1);
        for (i = 0; i < paths.length; i++) stroke(ctx, paths[i].pts, (1 - idle) * (0.45 + 0.55 * paths[i].k), i ? W * 0.6 : W);

        for (i = arcs.length - 1; i >= 0; i--) {
          var a = arcs[i], age = t - a.t0; if (age > a.life) { arcs.splice(i, 1); continue; }
          var fx = a.free ? a.fx : px, fy = a.free ? a.fy : py, L = Math.hypot(a.tx - fx, a.ty - fy);
          if (age >= a.next) { a.next = age + 45; a.pts = bolt([fx, fy], fx, fy, a.tx, a.ty, L * 0.35 * I, 5); }
          var al = 1 - age / a.life;
          stroke(ctx, a.pts, al, W * 0.8);
          if (a.r) {                                     // the target glows for a moment
            ctx.strokeStyle = o.color; ctx.globalAlpha = al * 0.5; ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect ? ctx.roundRect(a.r.left - 2, a.r.top - 2, a.r.width + 4, a.r.height + 4, a.rad + 2) : ctx.rect(a.r.left - 2, a.r.top - 2, a.r.width + 4, a.r.height + 4);
            ctx.stroke();
          }
        }

        for (i = flashes.length - 1; i >= 0; i--) {
          var f = flashes[i], fa = (t - f.t0) / f.life; if (fa >= 1) { flashes.splice(i, 1); continue; }
          var R = 70 * I * (0.4 + fa), g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
          g.addColorStop(0, o.color); g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = (1 - fa) * (additive ? 0.5 : 0.25); ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, 6.283); ctx.fill();
        }

        ctx.strokeStyle = additive ? '#f4f9ff' : o.color; ctx.lineWidth = 1.2;
        for (i = sparks.length - 1; i >= 0; i--) {
          var p = sparks[i]; p.age += dt; if (p.age > p.life) { sparks.splice(i, 1); continue; }
          p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 0.0006 * dt;
          ctx.globalAlpha = 1 - p.age / p.life;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 18, p.y - p.vy * 18); ctx.stroke();
        }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        return idle < 1 || arcs.length > 0 || sparks.length > 0 || flashes.length > 0;
      }
    });
    S.sync();

    return {
      set: function (opts) { for (var k in opts) o[k] = opts[k]; if (S.hooks) S.hooks.start(); },
      destroy: function () { S.destroy(); }
    };
  }

  root.CursorPowers = root.CursorPowers || {};
  root.CursorPowers.lightning = lightning;
  if (typeof module === 'object' && module.exports) module.exports = lightning;
  var me = typeof document !== 'undefined' ? document.currentScript : null;
  if (me && me.hasAttribute('data-auto')) {
    var go = function () { lightning({ color: me.dataset.color || DEFAULTS.color, frequency: +(me.dataset.frequency || DEFAULTS.frequency), intensity: +(me.dataset.intensity || 1) }); };
    document.body ? go() : document.addEventListener('DOMContentLoaded', go);
  }
})(typeof window !== 'undefined' ? window : globalThis);
