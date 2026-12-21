// A rotary slider. Its marker is painted from the carousel's actual spring position.
;(function () {
  const turnDelta = (from, to) => ((to - from + 540) % 360) - 180;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const stepAngle = (count, arc) => (arc[1] - arc[0]) / Math.max(1, count - 1);
  const angleAt = (position, count, arc) => arc[0] + position * stepAngle(count, arc);
  // Angle travels clockwise from twelve o'clock. The inner dead zone and
  // outer release zone keep vertical/radial slips from turning the knob.
  const gripAngle = (x, y, diameter) => {
    const radius = Math.hypot(x, y) / diameter;
    return radius < .115 || radius > 1.05 ? null : Math.atan2(x, -y) * 180 / Math.PI;
  };
  const gripDelta = (from, to) => {
    if (from === null || to === null) return 0;
    const delta = turnDelta(from, to);
    return Math.abs(delta) <= 88 ? delta : 0;
  };
  const nearestStop = (angle, count, arc) => {
    if (angle < arc[0] || angle > arc[1])
      return Math.abs(turnDelta(angle, arc[0])) < Math.abs(turnDelta(angle, arc[1])) ? 0 : count - 1;
    return clamp(Math.round((angle - arc[0]) / stepAngle(count, arc)), 0, count - 1);
  };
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

    function sample(e,g) {
      const x=e.clientX-g.x,y=e.clientY-g.y;
      return { x,y,angle:gripAngle(x,y,g.diameter) };
    }
    function travel(from,to,diameter) {
      const dx=to.x-from.x,dy=to.y-from.y,length=dx*dx+dy*dy;
      const closest=length?clamp(-(from.x*dx+from.y*dy)/length,0,1):0;
      const radius=Math.hypot(from.x+closest*dx,from.y+closest*dy)/diameter;
      // A chord crossing the middle is a reposition, not a sudden quarter-turn.
      const grip=clamp((radius-.115)/.13,0,1);
      return gripDelta(from.angle,to.angle)*grip*1.14;
    }

    knob.addEventListener('pointerdown', e => {
      if (count < 2 || !e.isPrimary || e.button !== 0 || gesture) return;
      const box = knob.getBoundingClientRect();
      const g = { id:e.pointerId, x:box.x + box.width / 2, y:box.y + box.height / 2,
        diameter:box.width, px:e.clientX, py:e.clientY, start:read(true), total:0, moved:false, slipped:false };
      g.last = sample(e,g);
      e.stopPropagation();
      gesture = g;
      knob.setPointerCapture(e.pointerId);
      knob.classList.add('is-turning');
      lightStop(-1);
    });
    knob.addEventListener('dragstart', e=>e.preventDefault());
    knob.addEventListener('pointermove', e => {
      const g = gesture;
      if (!g || e.pointerId !== g.id) return;
      e.stopPropagation();
      const samples = e.getCoalescedEvents?.();
      let goal=null;
      for (const point of samples?.length ? samples : [e]) {
        const now = sample(point,g);
        g.slipped ||= Math.hypot(point.clientX - g.px, point.clientY - g.py) > 4;
        const delta=travel(g.last,now,g.diameter);
        g.last=now;
        if(!delta)continue;
        g.total+=delta;
        g.moved ||= Math.abs(g.total) >= 2;
        if (!g.moved) continue;
        const degrees = stepAngle(count, arc);
        const bounded = clamp(g.start + g.total / degrees, 0, count - 1);
        g.total = (bounded - g.start) * degrees;
        goal=bounded;
      }
      if(goal!==null)seek(goal,true);
    });

    function finish(e) {
      const g = gesture;
      if (!g || e.pointerId !== g.id) return;
      e.stopPropagation();
      gesture = null;
      knob.classList.remove('is-turning');
      const hit = sample(e,g).angle;
      if (g.moved) seek(Math.round(read()));
      else if (e.type === 'pointerup' && !g.slipped && hit !== null) seek(nearestStop(hit, count, arc));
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
    return { reset, render, turning:()=>gesture!==null };
  }

  if (typeof module === 'object' && module.exports) module.exports = { turnDelta, stepAngle, angleAt, gripAngle, gripDelta, nearestStop };
  else window.archiveDial = createDial;
})();
