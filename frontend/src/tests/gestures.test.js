import test from 'node:test';
import assert from 'node:assert/strict';
import {
  distance2D,
  computeHandScale,
  isFingerExtended,
  detectRawGesture,
  OneEuroPointFilter,
  GestureStateMachine,
  LANDMARK
} from '../utils/gestures.js';

// Helper to create synthetic 21 landmarks
function createMockLandmarks({
  pinchDist = 80,
  extendedFingers = [true, true, true, true],
  scale = 100
} = {}) {
  const lm = [];
  lm[LANDMARK.WRIST] = { x: 100, y: 300 };
  lm[LANDMARK.THUMB_TIP] = { x: 100, y: 150 };
  lm[LANDMARK.INDEX_TIP] = { x: 100 + pinchDist, y: 150 };
  lm[LANDMARK.INDEX_PIP] = { x: 100, y: extendedFingers[0] ? 220 : 120 };
  lm[LANDMARK.MIDDLE_MCP] = { x: 100, y: 300 - scale };
  lm[LANDMARK.MIDDLE_TIP] = { x: 120, y: extendedFingers[1] ? 140 : 250 };
  lm[LANDMARK.MIDDLE_PIP] = { x: 120, y: 220 };
  lm[LANDMARK.RING_TIP] = { x: 140, y: extendedFingers[2] ? 140 : 250 };
  lm[LANDMARK.RING_PIP] = { x: 140, y: 220 };
  lm[LANDMARK.PINKY_TIP] = { x: 160, y: extendedFingers[3] ? 150 : 260 };
  lm[LANDMARK.PINKY_PIP] = { x: 160, y: 230 };

  for (let i = 0; i < 21; i++) {
    if (!lm[i]) lm[i] = { x: 100, y: 200 };
  }
  return lm;
}

test('distance2D: computes standard Euclidean metric', () => {
  const d = distance2D({ x: 0, y: 0 }, { x: 3, y: 4 });
  assert.equal(d, 5);
});

test('computeHandScale: accurately derives wrist-to-middle-MCP distance', () => {
  const lm = createMockLandmarks({ scale: 120 });
  const s = computeHandScale(lm);
  assert.equal(Math.round(s), 120);
});

test('isFingerExtended: true when tip is further from wrist than PIP', () => {
  const lm = createMockLandmarks({ extendedFingers: [true, false, false, false] });
  const isExt = isFingerExtended(lm, LANDMARK.INDEX_TIP, LANDMARK.INDEX_PIP);
  assert.equal(isExt, true);
});

test('detectRawGesture: detects Pinch with crisp pen lift hysteresis', () => {
  // Scale = 100.
  // Start threshold = 0.22 * 100 = 22px
  // Release threshold = 0.28 * 100 = 28px

  // Case 1: Pinch start at 18px (< 22px)
  const startPinchLm = createMockLandmarks({ pinchDist: 18, scale: 100 });
  const res1 = detectRawGesture(startPinchLm, false);
  assert.equal(res1.isPinching, true);
  assert.equal(res1.gesture, 'pinch');

  // Case 2: Hysteresis holds at 25px when already pinching (< 28px)
  const midPinchLm = createMockLandmarks({ pinchDist: 25, scale: 100 });
  const res2 = detectRawGesture(midPinchLm, true);
  assert.equal(res2.isPinching, true);

  // Case 3: Prompt pen lift at 32px (> 28px)
  const releasePinchLm = createMockLandmarks({ pinchDist: 32, scale: 100 });
  const res3 = detectRawGesture(releasePinchLm, true);
  assert.equal(res3.isPinching, false);
});

test('detectRawGesture: detects Open Palm when 4 fingers extended and not pinching', () => {
  const palm = createMockLandmarks({
    pinchDist: 80,
    extendedFingers: [true, true, true, true],
    scale: 100
  });
  const res = detectRawGesture(palm, false);
  assert.equal(res.isOpenPalm, true);
  assert.equal(res.gesture, 'open_palm');
});

test('detectRawGesture: detects Fist when all 4 fingers folded', () => {
  const fist = createMockLandmarks({
    pinchDist: 60,
    extendedFingers: [false, false, false, false],
    scale: 100
  });
  const res = detectRawGesture(fist, false);
  assert.equal(res.isFist, true);
  assert.equal(res.gesture, 'fist');
});

test('OneEuroPointFilter: filters noise while retaining fast tracking', () => {
  const filter = new OneEuroPointFilter();
  const p1 = filter.filter({ x: 100, y: 100 }, 1000);
  assert.equal(p1.x, 100);
  assert.equal(p1.y, 100);

  // Minor jitter point
  const p2 = filter.filter({ x: 101, y: 100.5 }, 1016);
  assert.ok(Math.abs(p2.x - 100) < 1);
});

test('GestureStateMachine: submits once as soon as a closed fist is stable', () => {
  let submissions = 0;
  const sm = new GestureStateMachine({
    onFistSubmit: () => { submissions++; }
  });

  const fist = createMockLandmarks({ extendedFingers: [false, false, false, false] });
  const open = createMockLandmarks();

  sm.processFrame(fist, 1000);
  sm.processFrame(fist, 1079);
  assert.equal(submissions, 0);

  sm.processFrame(fist, 1080);
  sm.processFrame(fist, 1400);
  assert.equal(submissions, 1);

  sm.processFrame(open, 1500);
  sm.processFrame(fist, 1516);
  sm.processFrame(fist, 1596);
  assert.equal(submissions, 2);
});

test('GestureStateMachine: an inking pinch ends before a tucked fist submits', () => {
  const actions = [];
  const sm = new GestureStateMachine({
    onPinchStart: () => actions.push('start'),
    onPinchEnd: () => actions.push('end'),
    onFistSubmit: () => actions.push('submit')
  });
  const pinch = createMockLandmarks({ pinchDist: 12, extendedFingers: [false, false, false, false] });
  const fist = [...pinch];
  fist[LANDMARK.THUMB_TIP] = { x: 103, y: 235 };
  fist[LANDMARK.INDEX_TIP] = { x: 108, y: 238 };

  sm.processFrame(pinch, 1000);
  sm.processFrame(pinch, 1100);
  assert.deepEqual(actions, ['start']);

  sm.processFrame(fist, 1116);
  sm.processFrame(fist, 1196);
  assert.deepEqual(actions, ['start', 'end', 'submit']);
});

test('GestureStateMachine: triggers spatial palm erase at hand position', () => {
  let eraseData = null;
  const sm = new GestureStateMachine({
    onSpatialErase: (data) => { eraseData = data; }
  });

  const palm = createMockLandmarks({
    pinchDist: 80,
    extendedFingers: [true, true, true, true]
  });

  sm.processFrame(palm, 1000);
  assert.ok(eraseData !== null);
  assert.ok(typeof eraseData.x === 'number');
  assert.ok(typeof eraseData.y === 'number');
  assert.ok(eraseData.radius > 20);
});
