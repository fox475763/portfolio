const { test } = require('node:test');
const assert = require('node:assert/strict');
const { turnDelta, angleAt } = require('../assets/archive-dial.js');

test('rotary motion crosses the angle seam in either direction without jumping', () => {
  assert.equal(turnDelta(179, -179), 2);
  assert.equal(turnDelta(-179, 179), -2);
  assert.equal(turnDelta(-90, 0), 90);
  assert.equal(turnDelta(0, -90), -90);
});

test('album ticks are equally spaced on the inclusive 8-to-4 arc for any count', () => {
  const arc = [-120,120];
  assert.equal(angleAt(0, 1, arc), -120);
  for (const count of [2, 4, 6, 9, 30]) {
    const marks = Array.from({length:count}, (_, i) => angleAt(i, count, arc));
    assert.equal(marks[0], -120);
    assert.ok(Math.abs(marks[count - 1] - 120) < 1e-9);
    for (let i = 1; i < count; i++) assert.ok(Math.abs(marks[i] - marks[i-1] - 240 / (count - 1)) < 1e-9);
  }
});

test('the circular grip ignores center crossings, radial shifts, and far outside motion', () => {
  const {gripAngle, gripDelta} = require('../assets/archive-dial.js');
  assert.equal(gripAngle(0,-40,100),0);
  assert.equal(gripAngle(40,0,100),90);
  assert.equal(gripAngle(0,10,100),null);
  assert.equal(gripAngle(0,80,100),180);
  assert.equal(gripAngle(0,106,100),null);
  assert.equal(gripDelta(gripAngle(0,-30,100),gripAngle(0,-55,100)),0);
  assert.equal(gripDelta(gripAngle(0,-40,100),null),0);
  assert.equal(gripDelta(null,gripAngle(40,0,100)),0);
  assert.equal(gripDelta(0,140),0);
  assert.equal(gripDelta(-122,-77),45);
  assert.equal(gripDelta(179,-179),2);
});

test('a rim tap selects the closest stop without wrapping the album order', () => {
  const {nearestStop} = require('../assets/archive-dial.js');
  const arc=[-120,120];
  assert.equal(nearestStop(-125,6,arc),0);
  assert.equal(nearestStop(-25,6,arc),2);
  assert.equal(nearestStop(130,6,arc),5);
});
