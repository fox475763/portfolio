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
