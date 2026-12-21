// A rotary slider. Its marker is painted from the carousel's actual spring position.
;(function () {
  const turnDelta = (from, to) => ((to - from + 540) % 360) - 180;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const stepAngle = (count, arc) => (arc[1] - arc[0]) / Math.max(1, count - 1);
  const angleAt = (position, count, arc) => arc[0] + position * stepAngle(count, arc);
  const number = n => String(n).padStart(2, '0');

  function createDial(root, { arc, prefix, read, seek, name, onTurning }) {
    const knob = root.querySelector('[role=slider]');
    const caption = root.querySelector('.dial-readout');
    const ticks = knob.querySelector('.dial-ticks');
    const stops = [];
    let lit = -1;
    function lightStop(next) {
      if (lit === next) return;
      stops[lit]?.classList.remove('is-lit');
      stops[next]?.classList.add('is-lit');
      lit = next;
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
      root.hidden = count < 1;
      knob.setAttribute('aria-disabled', String(count < 2));
      knob.tabIndex = count < 2 ? -1 : 0;
      lit = -1;
      stops.length = 0;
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
      knob.setAttribute('aria-valuemax', String(Math.max(1, count)));
    }

    function render(position, index, settled) {
      if (!count) return;
      const place = clamp(position, 0, count - 1);
      lightStop(settled && !gesture && Number.isInteger(place) ? place : -1);
      const degrees = angleAt(place, count, arc).toFixed(2) + 'deg';
      if (degrees !== turn) {
        knob.style.setProperty('--dial-turn', degrees);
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
      lightStop(-1);
      onTurning();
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
      onTurning();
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

  if (typeof module === 'object' && module.exports) module.exports = { turnDelta, stepAngle, angleAt };
  else window.archiveDial = createDial;
})();
