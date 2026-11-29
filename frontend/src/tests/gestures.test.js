import test from 'node:test';
import assert from 'node:assert/strict';
import {
  distance2D,
  computeHandScale,
  isFingerExtended,
  detectRawGesture,
  applyPointSmoothing,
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
  // 0: Wrist at (100, 300)
  lm[LANDMARK.WRIST] = { x: 100, y: 300 };
  
  // 4: Thumb tip
  lm[LANDMARK.THUMB_TIP] = { x: 100, y: 150 };

  // 8: Index tip placed pinchDist away from thumb tip
  lm[LANDMARK.INDEX_TIP] = { x: 100 + pinchDist, y: 150 };
  lm[LANDMARK.INDEX_PIP] = { x: 100, y: extendedFingers[0] ? 220 : 120 };

  // 9: Middle MCP to define hand scale
  lm[LANDMARK.MIDDLE_MCP] = { x: 100, y: 300 - scale };

  // 12: Middle tip & pip
  lm[LANDMARK.MIDDLE_TIP] = { x: 120, y: extendedFingers[1] ? 140 : 250 };
  lm[LANDMARK.MIDDLE_PIP] = { x: 120, y: 220 };

  // 16: Ring tip & pip
  lm[LANDMARK.RING_TIP] = { x: 140, y: extendedFingers[2] ? 140 : 250 };
  lm[LANDMARK.RING_PIP] = { x: 140, y: 220 };

  // 20: Pinky tip & pip
  lm[LANDMARK.PINKY_TIP] = { x: 160, y: extendedFingers[3] ? 150 : 260 };
  lm[LANDMARK.PINKY_PIP] = { x: 160, y: 230 };

  // Fill remaining slots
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

test('detectRawGesture: detects Pinch with correct hysteresis', () => {
  // Hand scale = 100.
  // Start threshold: < 0.25 * 100 = 25px
  // Release threshold: > 0.35 * 100 = 35px

  // Case 1: Pinch start at 20px
  const startPinchLm = createMockLandmarks({ pinchDist: 20, scale: 100 });
  const res1 = detectRawGesture(startPinchLm, false);
  assert.equal(res1.isPinching, true);
  assert.equal(res1.gesture, 'pinch');

  // Case 2: Hysteresis holds at 30px when already pinching
  const midPinchLm = createMockLandmarks({ pinchDist: 30, scale: 100 });
  const res2 = detectRawGesture(midPinchLm, true);
  assert.equal(res2.isPinching, true); // stays active due to hysteresis

  // Case 3: Releases at 40px (> 0.35)
  const releasePinchLm = createMockLandmarks({ pinchDist: 40, scale: 100 });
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

test('applyPointSmoothing: respects EMA equation and filters micro-jitter and glitch jumps', () => {
  const pPrev = { x: 100, y: 100 };

  // Sub-2px jitter should be ignored
  const jitter = { x: 101, y: 100.5 };
  const smoothedJitter = applyPointSmoothing(jitter, pPrev);
  assert.deepEqual(smoothedJitter, pPrev);

  // Large tracking glitch jump (>160px) should be rejected
  const glitch = { x: 350, y: 400 };
  const smoothedGlitch = applyPointSmoothing(glitch, pPrev);
  assert.deepEqual(smoothedGlitch, pPrev);

  // Normal valid movement (20px): p = p_prev + 0.35 * (raw - p_prev)
  const normalMove = { x: 120, y: 120 };
  const smoothed = applyPointSmoothing(normalMove, pPrev);
  // expected x = 100 + 0.35 * 20 = 107
  assert.equal(Math.round(smoothed.x), 107);
  assert.equal(Math.round(smoothed.y), 107);
});

test('GestureStateMachine: triggers Fist submit after 800ms hold', () => {
  let submitted = false;
  const sm = new GestureStateMachine({
    onFistSubmit: () => { submitted = true; }
  });

  const fist = createMockLandmarks({ extendedFingers: [false, false, false, false] });

  // Frame at 0ms
  sm.processFrame(fist, 1000);
  assert.equal(submitted, false);

  // Frame at 500ms
  sm.processFrame(fist, 1500);
  assert.equal(submitted, false);

  // Frame at 850ms (>= 800ms threshold)
  const out = sm.processFrame(fist, 1850);
  assert.equal(submitted, true);
  assert.equal(out.holdProgress, 1.0);
});

test('GestureStateMachine: triggers Palm erase after 600ms hold', () => {
  let erased = false;
  const sm = new GestureStateMachine({
    onPalmErase: () => { erased = true; }
  });

  const palm = createMockLandmarks({
    pinchDist: 80,
    extendedFingers: [true, true, true, true]
  });

  // Frame at 0ms
  sm.processFrame(palm, 1000);
  assert.equal(erased, false);

  // Frame at 400ms
  sm.processFrame(palm, 1400);
  assert.equal(erased, false);

  // Frame at 650ms (>= 600ms threshold)
  const out = sm.processFrame(palm, 1650);
  assert.equal(erased, true);
  assert.equal(out.holdProgress, 1.0);
});
