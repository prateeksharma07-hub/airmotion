import assert from 'node:assert/strict';
import test from 'node:test';
import { compareSignClips, prepareSignClip } from '../utils/signComparison.js';
import { createSignSample } from '../utils/signSample.js';

test('the same gesture matches at a different scale, origin, and recording speed', () => {
  const reference = createSignSample();
  const attempt = structuredClone(reference);
  for (const frame of attempt.frames) {
    frame.time *= 1.5;
    for (const hand of frame.hands) hand.points = hand.points.map(([x, y, z]) => [x * .7 + .14, y * .7 + .22, z * .7]);
  }
  assert.deepEqual(compareSignClips(reference, attempt).metrics.map(metric => metric.score), [100, 100, 100]);
});

test('the sample identifies a shortened wrist path while preserving hand shape', () => {
  const comparison = compareSignClips(createSignSample(), createSignSample('attempt'));
  assert.equal(comparison.metrics[0].score, 100);
  assert.equal(comparison.weakest.key, 'path');
  assert.ok(comparison.weakest.score < 50);
  assert.ok(comparison.pairs[comparison.inspection].attempt.length === 1);
});

test('a mirrored one-hand recording can be compared and two hands remain distinct', () => {
  const reference = createSignSample();
  const attempt = structuredClone(reference);
  for (const frame of attempt.frames) {
    frame.hands[0].side = 'Left';
    frame.hands[0].points = frame.hands[0].points.map(([x, y, z]) => [1 - x, y, z]);
  }
  const oneHand = compareSignClips(reference, attempt);
  assert.equal(oneHand.mirrored, true);
  assert.deepEqual(oneHand.metrics.map(metric => metric.score), [100, 100, 100]);

  for (const [index, frame] of attempt.frames.entries()) frame.hands.push(reference.frames[index].hands[0]);
  assert.equal(prepareSignClip(attempt).sides.length, 2);
  assert.deepEqual(compareSignClips(attempt, attempt).metrics.map(metric => metric.score), [100, 100, 100]);
  assert.throws(() => compareSignClips(reference, attempt), /one hand/);
});

test('tracking gaps and malformed imports are rejected before scoring', () => {
  const clip = createSignSample();
  for (let index = 12; index < 28; index++) clip.frames[index].hands = [];
  assert.throws(() => prepareSignClip(clip), /visible/);
  clip.frames[4].hands[0].points[0][0] = Infinity;
  assert.throws(() => prepareSignClip(clip), /invalid hand landmarks/);
});
