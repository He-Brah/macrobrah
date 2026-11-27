// MacroBrah's page dots, as in the app (DotGravity, DotRipple, PaperBackground): a faint field of
// dots behind the page that bend toward a finger (or the mouse) like gravity, light up softly under
// it, and spring back when it lifts. Tapping the trident on the home page sends a ripple through
// them, like touching the stone. Written by hand, with the app's numbers; nothing is loaded from
// anywhere else, stored, or sent.
//
// It only watches: it never takes a touch, a click, or a scroll. With Reduce Motion the dots stay
// still and only the light under the finger fades in and out. Without this script the page keeps
// its plain dots from the stylesheet.
(() => {
  "use strict";

  // The app's numbers (DotGravity, PageDotsLayer, DotRipple.drop).
  const SPACING = 12, REACH = 90, FARTHEST = 24, GLOW_REACH = 64, BRIGHTEST = 0.6;
  const DOT = "rgba(58, 58, 60, 0.85)", LIGHT = [245, 245, 247];
  const DROP = { reach: 340, width: 18, rings: 2, gap: 56, falloff: 0.5, lift: 7, growth: 1.4, easeIn: 0.08, glow: 0.85, seconds: 2.6 };

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.className = "dots";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  document.documentElement.classList.add("live-dots");
  const context = canvas.getContext("2d");

  let width = 0, height = 0, ratio = 1;
  // The finger, where it is and where it's heading, and how strongly it pulls (a spring, so it
  // overshoots a little as the dots spring back, like the app).
  const finger = { x: 0, y: 0, toX: 0, toY: 0, down: false, pull: 0, speed: 0, glow: 0 };
  let ripple = null;
  let frame = 0, last = 0;

  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, 3);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    draw();
  }

  // A spring as SwiftUI describes one: how long it takes to settle, and how bouncy it is.
  function spring(response, damping, dt) {
    const omega = (2 * Math.PI) / response;
    const target = finger.down ? 1 : 0;
    finger.speed += (omega * omega * (target - finger.pull) - 2 * damping * omega * finger.speed) * dt;
    finger.pull += finger.speed * dt;
  }

  function step(dt) {
    const moves = !reduceMotion.matches;
    // Quick while the finger is down; a softer, bouncier spring back when it lifts.
    if (moves) {
      finger.down ? spring(0.3, 0.7, dt) : spring(0.7, 0.45, dt);
    } else {
      finger.pull = 0;
      finger.speed = 0;
    }
    const follow = 1 - Math.exp(-dt / 0.05);
    finger.x += (finger.toX - finger.x) * follow;
    finger.y += (finger.toY - finger.y) * follow;
    // The light fades in quickly and out over most of a second.
    const glowTarget = finger.down ? 1 : 0;
    finger.glow += (glowTarget - finger.glow) * (1 - Math.exp(-dt / (finger.down ? 0.08 : 0.3)));
    if (ripple) {
      ripple.time += dt;
      if (ripple.time >= DROP.seconds) ripple = null;
    }
  }

  function isSettled() {
    return !finger.down && Math.abs(finger.pull) < 0.002 && Math.abs(finger.speed) < 0.002 && finger.glow < 0.004 && !ripple;
  }

  // How much a dot at `distance` is on the ripple's rings, 0 to 1 (DotRipple.strength).
  function rippleStrength(distance) {
    const t = ripple.time / DROP.seconds;
    const progress = 1 - Math.pow(1 - t, 2);
    if (progress <= 0 || progress >= 1) return 0;
    const front = ripple.start + (DROP.reach - ripple.start) * progress;
    let total = 0, strength = 1;
    for (let ring = 0; ring < DROP.rings; ring++) {
      const radius = front - ring * DROP.gap;
      if (radius > 0) {
        const offset = (distance - radius) / DROP.width;
        total += strength * Math.exp(-offset * offset);
      }
      strength *= DROP.falloff;
    }
    return Math.min(1, total * Math.min(1, progress / DROP.easeIn) * (1 - progress));
  }

  function draw() {
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const pull = finger.pull, glow = finger.glow;
    const near = (3 * REACH) * (3 * REACH);
    const lit = [];
    context.fillStyle = DOT;
    context.beginPath();
    for (let y = SPACING / 2; y < height; y += SPACING) {
      for (let x = SPACING / 2; x < width; x += SPACING) {
        let px = x, py = y, scale = 1, light = 0;
        const dx = finger.x - x, dy = finger.y - y;
        const squared = dx * dx + dy * dy;
        if (squared < near) {
          if (pull !== 0) {
            const distance = Math.sqrt(squared);
            const closeness = Math.exp(-squared / (REACH * REACH)) * pull;
            const shift = Math.min(FARTHEST * closeness, distance * 0.45);
            if (distance > 0.001) {
              px += (dx / distance) * shift;
              py += (dy / distance) * shift;
            }
            scale += 0.5 * closeness;
          }
          if (glow > 0.003) light = BRIGHTEST * Math.min(glow, 1) * Math.exp(-squared / (GLOW_REACH * GLOW_REACH));
        }
        if (ripple) {
          const rx = px - ripple.x, ry = py - ripple.y;
          const distance = Math.sqrt(rx * rx + ry * ry);
          const strength = rippleStrength(distance);
          if (strength > 0.001 && distance > 0.001) {
            const lift = DROP.lift * strength;
            px += (rx / distance) * lift;
            py += (ry / distance) * lift;
            scale *= 1 + DROP.growth * strength;
            light += DROP.glow * strength;
          }
        }
        const radius = 0.9 * Math.max(scale, 0.2);
        context.moveTo(px + radius, py);
        context.arc(px, py, radius, 0, Math.PI * 2);
        if (light > 0.02) lit.push(px, py, radius, Math.min(1, light));
      }
    }
    context.fill();
    for (let i = 0; i < lit.length; i += 4) {
      context.fillStyle = `rgba(${LIGHT[0]}, ${LIGHT[1]}, ${LIGHT[2]}, ${lit[i + 3]})`;
      context.beginPath();
      context.arc(lit[i], lit[i + 1], lit[i + 2], 0, Math.PI * 2);
      context.fill();
    }
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    step(dt);
    draw();
    frame = isSettled() ? 0 : requestAnimationFrame(tick);
  }

  function wake() {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function press(x, y) {
    // Starts where the finger is, rather than sweeping over from the last touch.
    if (Math.abs(finger.pull) < 0.01 && finger.glow < 0.01) {
      finger.x = x;
      finger.y = y;
    }
    finger.toX = x;
    finger.toY = y;
    finger.down = true;
    wake();
  }

  function move(x, y) {
    finger.toX = x;
    finger.toY = y;
    if (finger.down) wake();
  }

  function lift() {
    finger.down = false;
    wake();
  }

  // Touches: watched only (passive), so scrolling and taps work as always.
  const options = { passive: true };
  window.addEventListener("touchstart", (event) => press(event.touches[0].clientX, event.touches[0].clientY), options);
  window.addEventListener("touchmove", (event) => move(event.touches[0].clientX, event.touches[0].clientY), options);
  window.addEventListener("touchend", (event) => { if (event.touches.length === 0) lift(); }, options);
  window.addEventListener("touchcancel", lift, options);

  // A mouse pulls the dots while it's over the page, so they're felt without clicking.
  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    finger.down ? move(event.clientX, event.clientY) : press(event.clientX, event.clientY);
  }, options);
  document.documentElement.addEventListener("mouseleave", lift, options);
  window.addEventListener("blur", lift);

  // The trident on the home page, like the app's stone: a small breath and a ripple through the
  // dots. Decoration: nothing changes.
  const trident = document.querySelector(".home .icon");
  if (trident) {
    trident.addEventListener("click", () => {
      if (reduceMotion.matches) return;
      const box = trident.getBoundingClientRect();
      ripple = { x: box.left + box.width / 2, y: box.top + box.height / 2, start: box.width * 0.45, time: 0 };
      trident.classList.remove("breath");
      void trident.offsetWidth;
      trident.classList.add("breath");
      wake();
    });
  }

  window.addEventListener("resize", resize);
  reduceMotion.addEventListener("change", () => { finger.pull = 0; finger.speed = 0; wake(); });
  resize();
})();
