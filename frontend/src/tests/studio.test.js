import assert from 'node:assert/strict';
import test from 'node:test';
import { predictDigit } from '../utils/digitPreview.js';
import { mapVideoLandmarks, OneEuroPointFilter } from '../utils/gestures.js';

const path = Array.from({ length: 16 }, (_, index) => ({ x: 100 + index * .15, y: 100 + index * 3.4 }));

test('previews a single vertical one in either pen direction', () => {
  assert.equal(predictDigit([path]), '1');
  assert.equal(predictDigit([path.slice().reverse()]), '1');
  assert.equal(predictDigit([path.slice(0, 4)]), null);
  assert.equal(predictDigit([path, path]), null);
  assert.equal(predictDigit([path.map(({ x, y }) => ({ x: y, y: x }))]), null);
});

test('aligns hand points with the mirrored object-cover video crop', () => {
  const points = mapVideoLandmarks([{ x: .25, y: .5 }, { x: .5, y: .25 }], 400, 400, 1600, 900);
  assert.ok(Math.abs(points[0].x - 377.7778) < .001);
  assert.equal(points[0].y, 200);
  assert.equal(points[1].x, 200);
  assert.equal(points[1].y, 100);
});

test('rejects an isolated tracking jump and recovers from a persistent one', () => {
  const filter = new OneEuroPointFilter();
  filter.filter({ x: 65, y: 30 }, 0);
  assert.equal(filter.filter({ x: 320, y: 30 }, 16).ignored, true);
  const settled = filter.filter({ x: 322, y: 31 }, 32);
  assert.equal(settled.reacquired, true);
  assert.equal(settled.x, 322);
});
