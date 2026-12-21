const { test } = require('node:test');
const assert = require('node:assert/strict');
const { turnDelta, stepAngle } = require('../assets/archive-dial.js');

test('rotary motion crosses the angle seam in either direction without jumping', () => {
  assert.equal(turnDelta(179, -179), 2);
  assert.equal(turnDelta(-179, 179), -2);
  assert.equal(turnDelta(-90, 0), 90);
  assert.equal(turnDelta(0, -90), -90);
});

test('dial detents match item count and remain usable in a small album', () => {
  assert.equal(stepAngle(2), 60);
  assert.equal(stepAngle(6), 60);
  assert.equal(stepAngle(12), 30);
  assert.equal(stepAngle(30), 12);
});

test('album ticks are equally spaced on the inclusive 8-to-4 arc for any count', () => {
  const { angleAt } = require('../assets/archive-dial.js');
  const arc = [-120,120];
  assert.equal(angleAt(0, 1, arc), -120);
  for (const count of [2, 4, 6, 9, 30]) {
    const marks = Array.from({length:count}, (_, i) => angleAt(i, count, arc));
    assert.equal(marks[0], -120);
    assert.ok(Math.abs(marks[count - 1] - 120) < 1e-9);
    for (let i = 1; i < count; i++) assert.ok(Math.abs(marks[i] - marks[i-1] - 240 / (count - 1)) < 1e-9);
  }
});

test('album light fills and retracts across the fixed arc with the fractional dial position', () => {
  const { ringFill } = require('../assets/archive-dial.js');
  for (const count of [2, 4, 6, 9, 30]) {
    const last = count - 1;
    assert.equal(ringFill(-1, count), 0);
    assert.equal(ringFill(0, count), 0);
    assert.equal(ringFill(last / 4, count), 25);
    assert.equal(ringFill(last / 2, count), 50);
    assert.equal(ringFill(last, count), 100);
    assert.equal(ringFill(last + 1, count), 100);
  }
  assert.equal(ringFill(0, 1), 0);
});
