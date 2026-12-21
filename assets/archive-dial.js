// A rotary slider. Its marker is painted from the carousel's actual spring position.
;(function () {
  const turnDelta = (from, to) => ((to - from + 540) % 360) - 180;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const stepAngle = (count, arc) => arc ? (arc[1] - arc[0]) / Math.max(1, count - 1) : 360 / Math.max(6, count);
  const angleAt = (position, count, arc) => (arc?.[0] ?? -37) + position * stepAngle(count, arc);
  const ringArc = ([start, end]) => {
    const point = degrees => {
      const rad = degrees * Math.PI / 180;
      return [50 + 42.2 * Math.sin(rad), 50 - 42.2 * Math.cos(rad)].map(n => n.toFixed(3)).join(' ');
    };
    return 'M ' + point(start) + ' A 42.2 42.2 0 ' + (end - start > 180 ? 1 : 0) + ' 1 ' + point(end);
  };
  const ringFill = (position, count) => 100 * clamp(position / Math.max(1, count - 1), 0, 1);
  const number = n => String(n).padStart(2, '0');

  function createDial(root, { arc, prefix, read, seek, name }) {
    const knob = root.querySelector('[role=slider]');
    const caption = root.querySelector('.dial-readout');
    const needle = arc && knob.querySelector('.dial-needle-mark');
    const ticks = arc && knob.querySelector('.dial-ticks');
    const ring = arc && knob.querySelector('.dial-light-ring');
    const light = ring && ring.querySelector('.dial-light-progress');
    if (ring) for (const path of ring.querySelectorAll('path')) path.setAttribute('d', ringArc(arc));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let stops = [], lastPosition = null, lastDetent = -1, pulse = [];
    const flashFrames = [
      {backgroundColor:'#fff',boxShadow:'0 0 4px 1px #b9ebff,0 0 7px 1px #46baff'},
      {backgroundColor:'#383934',boxShadow:'none'}
    ];

    function flashTick(position) {
      if (lastPosition === position) return;
      const next = lastPosition === null ? Math.round(position)
        : position >= lastPosition ? Math.floor(position + .025) : Math.ceil(position - .025);
      if (next !== lastDetent && next >= 0 && next < count) {
        stops[lastDetent]?.classList.remove('is-at-detent');
        stops[next]?.classList.add('is-at-detent');
        if (lastPosition !== null && !reduced.matches && needle?.animate) {
          for (const animation of pulse) animation.cancel();
          pulse = [stops[next], needle].map(el => el.animate(flashFrames, { duration:390, easing:'ease-out' }));
        }
        lastDetent = next;
      }
      lastPosition = position;
    }
    let count = 0, gesture = null, shown = -1, turn = '', wheelRemainder = 0, wheelTime = 0;

    function reset(nextCount) {
      const pointer = gesture?.id;
      gesture = null;
      if (pointer != null && knob.hasPointerCapture(pointer)) knob.releasePointerCapture(pointer);
      knob.classList.remove('is-turning');
      count = nextCount;
      shown = -1;
      turn = '';
      wheelRemainder = wheelTime = 0;
      root.hidden = count < (arc ? 1 : 2);
      knob.setAttribute('aria-disabled', String(count < 2));
      knob.tabIndex = count < 2 ? -1 : 0;
      lastPosition = null;
      lastDetent = -1;
      for (const animation of pulse) animation.cancel();
      pulse = [];
      if (ticks) {
        stops = [];
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < count; i++) {
          const tick = document.createElement('span'), mark = document.createElement('i');
          tick.className = 'dial-tick';
          tick.style.setProperty('--tick-turn', angleAt(i, count, arc) + 'deg');
          tick.append(mark);
          fragment.append(tick);
          stops.push(mark);
        }
        ticks.replaceChildren(fragment);
      }
      knob.setAttribute('aria-valuemax', String(Math.max(1, count)));
    }

    function render(position, index) {
      if (!count) return;
      const place = arc ? clamp(position, 0, count - 1) : position;
      if (arc) flashTick(place);
      const degrees = angleAt(place, count, arc).toFixed(2) + 'deg';
      if (degrees !== turn) {
        knob.style.setProperty('--dial-turn', degrees);
        if (light) {
          // A tiny lit cap marks the starting stop; the rest follows the spring.
          light.setAttribute('stroke-dasharray', Math.max(.15, ringFill(place, count)).toFixed(2) + ' 100');
        }
        turn = degrees;
      }
      if (index === shown) return;
      shown = index;
      knob.setAttribute('aria-valuenow', index + 1);
      knob.setAttribute('aria-valuetext', name(index) + ', ' + (index + 1) + ' / ' + count);
      caption.textContent = prefix + ' ' + number(index + 1) + ' / ' + number(count);
    }

    function stepBy(amount) {
      seek(Math.round(read()) + amount);
    }

    function angle(e, g) {
      const x = e.clientX - g.x, y = e.clientY - g.y;
      return Math.hypot(x, y) < g.deadZone ? null : Math.atan2(y, x) * 180 / Math.PI;
    }

    knob.addEventListener('pointerdown', e => {
      if (count < 2 || !e.isPrimary || e.button !== 0 || gesture) return;
      e.stopPropagation();
      const box = knob.getBoundingClientRect();
      const g = gesture = { id:e.pointerId, x:box.x + box.width / 2, y:box.y + box.height / 2,
        deadZone:box.width * .2, start:read(), total:0, moved:false };
      g.last = angle(e, g);
      knob.setPointerCapture(e.pointerId);
      knob.classList.add('is-turning');
    });
    knob.addEventListener('pointermove', e => {
      const g = gesture;
      if (!g || e.pointerId !== g.id) return;
      e.stopPropagation();
      const now = angle(e, g);
      if (now !== null && g.last !== null) {
        g.total += turnDelta(g.last, now);
        g.moved ||= Math.abs(g.total) >= 5;
        if (g.moved) {
          const degrees = stepAngle(count, arc);
          const next = g.start + g.total / degrees;
          const bounded = clamp(next, 0, count - 1);
          if (next !== bounded) g.total = (bounded - g.start) * degrees;
          seek(bounded);
        }
      }
      g.last = now;
    });

    function finish(e) {
      const g = gesture;
      if (!g || e.pointerId !== g.id) return;
      e.stopPropagation();
      gesture = null;
      knob.classList.remove('is-turning');
      if (g.moved) seek(Math.round(read()));
      else if (e.type === 'pointerup' && Math.abs(e.clientX - g.x) > g.deadZone / 2)
        stepBy(Math.sign(e.clientX - g.x));
    }
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) knob.addEventListener(event, finish);

    knob.addEventListener('wheel', e => {
      if (count < 2 || e.ctrlKey || e.metaKey) return;
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!delta) return;
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now(), pixels = delta * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 80 : 1);
      if (now - wheelTime > 140 || Math.sign(wheelRemainder) !== Math.sign(pixels)) wheelRemainder = 0;
      wheelTime = now;
      wheelRemainder += pixels;
      if (Math.abs(wheelRemainder) >= 24) {
        stepBy(Math.sign(wheelRemainder));
        wheelRemainder = 0;
      }
    }, {passive:false});

    knob.addEventListener('keydown', e => {
      const steps = { ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1, PageDown:-3, PageUp:3 };
      if (count < 2 || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!Object.hasOwn(steps, e.key) && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Home' || e.key === 'End') seek(e.key === 'Home' ? 0 : count - 1);
      else stepBy(steps[e.key]);
    });
    return { reset, render };
  }

  if (typeof module === 'object' && module.exports) module.exports = { turnDelta, stepAngle, angleAt, ringFill };
  else window.archiveDial = createDial;
})();
