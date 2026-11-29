/**
 * AirMath Pure Gesture Engine
 * Follows exact rules from Spec Section 4
 */

// Landmark Indices
export const LANDMARK = {
  WRIST: 0,
  THUMB_TIP: 4,
  INDEX_PIP: 6,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_TIP: 12,
  RING_PIP: 14,
  RING_TIP: 16,
  PINKY_PIP: 18,
  PINKY_TIP: 20
};

// Thresholds
export const GESTURE_CONFIG = {
  PINCH_START_RATIO: 0.25,
  PINCH_RELEASE_RATIO: 0.35,
  PALM_HOLD_MS: 600,
  FIST_HOLD_MS: 800,
  EMA_ALPHA: 0.35,
  MIN_MOVE_PX: 2,
  MAX_GLITCH_JUMP_PX: 160
};

/**
 * 2D Euclidean distance between two points in pixel space
 */
export function distance2D(p1, p2) {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Convert normalized landmarks (0..1) to pixel coordinates
 * Applies mirror flip (x = 1 - x) if isMirrored is true
 */
export function normalizeToPixels(landmarks, width, height, isMirrored = true) {
  if (!landmarks || landmarks.length === 0) return [];
  return landmarks.map(lm => ({
    x: isMirrored ? (1 - lm.x) * width : lm.x * width,
    y: lm.y * height,
    z: lm.z || 0
  }));
}

/**
 * Calculate hand scale = distance(wrist, middle_finger_MCP)
 */
export function computeHandScale(pixelLandmarks) {
  if (!pixelLandmarks || pixelLandmarks.length <= LANDMARK.MIDDLE_MCP) return 100;
  const wrist = pixelLandmarks[LANDMARK.WRIST];
  const middleMcp = pixelLandmarks[LANDMARK.MIDDLE_MCP];
  const d = distance2D(wrist, middleMcp);
  return d > 10 ? d : 100; // prevent division by zero or tiny jitter
}

/**
 * Check if a finger is extended: dist(tip, wrist) > dist(pip, wrist)
 * Independent of hand orientation
 */
export function isFingerExtended(pixelLandmarks, tipIndex, pipIndex) {
  const wrist = pixelLandmarks[LANDMARK.WRIST];
  const tip = pixelLandmarks[tipIndex];
  const pip = pixelLandmarks[pipIndex];
  return distance2D(tip, wrist) > distance2D(pip, wrist);
}

/**
 * Analyze all finger extension states
 */
export function getFingerExtensionStates(pixelLandmarks) {
  return {
    index: isFingerExtended(pixelLandmarks, LANDMARK.INDEX_TIP, LANDMARK.INDEX_PIP),
    middle: isFingerExtended(pixelLandmarks, LANDMARK.MIDDLE_TIP, LANDMARK.MIDDLE_PIP),
    ring: isFingerExtended(pixelLandmarks, LANDMARK.RING_TIP, LANDMARK.RING_PIP),
    pinky: isFingerExtended(pixelLandmarks, LANDMARK.PINKY_TIP, LANDMARK.PINKY_PIP)
  };
}

/**
 * Core pure function: Detect raw gesture state from landmarks
 * @param {Array} pixelLandmarks - 21 hand landmarks in pixel coordinates
 * @param {boolean} wasPinching - Previous pinch state for hysteresis
 */
export function detectRawGesture(pixelLandmarks, wasPinching = false) {
  if (!pixelLandmarks || pixelLandmarks.length < 21) {
    return {
      gesture: 'none',
      isPinching: false,
      isOpenPalm: false,
      isFist: false,
      pinchRatio: 1,
      scale: 100,
      drawPoint: null
    };
  }

  const scale = computeHandScale(pixelLandmarks);
  const thumbTip = pixelLandmarks[LANDMARK.THUMB_TIP];
  const indexTip = pixelLandmarks[LANDMARK.INDEX_TIP];

  // Pinch check: distance(thumb_tip, index_tip) / scale
  const pinchDist = distance2D(thumbTip, indexTip);
  const pinchRatio = pinchDist / scale;

  // Hysteresis: < 0.25 to start, > 0.35 to release
  let isPinching = false;
  if (wasPinching) {
    isPinching = pinchRatio <= GESTURE_CONFIG.PINCH_RELEASE_RATIO;
  } else {
    isPinching = pinchRatio <= GESTURE_CONFIG.PINCH_START_RATIO;
  }

  // Fingers extended state
  const fingers = getFingerExtensionStates(pixelLandmarks);
  const allFourExtended = fingers.index && fingers.middle && fingers.ring && fingers.pinky;
  const allFourFolded = !fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky;

  // Open Palm: 4 fingers extended and NOT pinching
  const isOpenPalm = allFourExtended && !isPinching;

  // Fist: all 4 fingers folded
  const isFist = allFourFolded;

  let gesture = 'none';
  if (isPinching) {
    gesture = 'pinch';
  } else if (isFist) {
    gesture = 'fist';
  } else if (isOpenPalm) {
    gesture = 'open_palm';
  }

  // Drawing point is the index tip (or midpoint between thumb & index tip during pinch)
  const drawPoint = {
    x: (thumbTip.x + indexTip.x) / 2,
    y: (thumbTip.y + indexTip.y) / 2
  };

  return {
    gesture,
    isPinching,
    isOpenPalm,
    isFist,
    pinchRatio,
    scale,
    drawPoint,
    fingers,
    handCenter: pixelLandmarks[LANDMARK.MIDDLE_MCP]
  };
}

/**
 * Exponential Moving Average (EMA) smoothing for drawing points
 * p = p_prev + 0.35 * (raw - p_prev)
 */
export function applyPointSmoothing(rawPoint, prevSmoothedPoint) {
  if (!prevSmoothedPoint) return { ...rawPoint };

  const dx = rawPoint.x - prevSmoothedPoint.x;
  const dy = rawPoint.y - prevSmoothedPoint.y;
  const moveDist = Math.sqrt(dx * dx + dy * dy);

  // Ignore glitch jump (too large single frame leap)
  if (moveDist > GESTURE_CONFIG.MAX_GLITCH_JUMP_PX) {
    return { ...prevSmoothedPoint };
  }

  // Ignore sub-2px micro jitter
  if (moveDist < GESTURE_CONFIG.MIN_MOVE_PX) {
    return { ...prevSmoothedPoint };
  }

  const alpha = GESTURE_CONFIG.EMA_ALPHA;
  return {
    x: prevSmoothedPoint.x + alpha * (rawPoint.x - prevSmoothedPoint.x),
    y: prevSmoothedPoint.y + alpha * (rawPoint.y - prevSmoothedPoint.y)
  };
}

/**
 * Stateful Gesture Controller: manages hold timers for Fist (800ms) and Palm (600ms)
 */
export class GestureStateMachine {
  constructor(callbacks = {}) {
    this.callbacks = callbacks; // onPinchStart, onPinchMove, onPinchEnd, onPalmErase, onFistSubmit
    this.wasPinching = false;
    this.prevSmoothedPoint = null;

    this.fistHoldStartTime = null;
    this.palmHoldStartTime = null;
    this.fistTriggered = false;
    this.palmTriggered = false;
  }

  reset() {
    this.wasPinching = false;
    this.prevSmoothedPoint = null;
    this.fistHoldStartTime = null;
    this.palmHoldStartTime = null;
    this.fistTriggered = false;
    this.palmTriggered = false;
  }

  processFrame(pixelLandmarks, nowMs = performance.now()) {
    const rawState = detectRawGesture(pixelLandmarks, this.wasPinching);
    const { gesture, isPinching, isOpenPalm, isFist, drawPoint, handCenter } = rawState;

    let holdProgress = 0;
    let activeHoldGesture = null;

    // Handle Fist (Submit) Hold
    if (isFist) {
      if (!this.fistHoldStartTime) {
        this.fistHoldStartTime = nowMs;
        this.fistTriggered = false;
      }
      const elapsed = nowMs - this.fistHoldStartTime;
      holdProgress = Math.min(1.0, elapsed / GESTURE_CONFIG.FIST_HOLD_MS);
      activeHoldGesture = 'fist';

      if (elapsed >= GESTURE_CONFIG.FIST_HOLD_MS && !this.fistTriggered) {
        this.fistTriggered = true;
        this.callbacks.onFistSubmit?.();
      }
    } else {
      this.fistHoldStartTime = null;
      this.fistTriggered = false;
    }

    // Handle Open Palm (Erase) Hold
    if (isOpenPalm) {
      if (!this.palmHoldStartTime) {
        this.palmHoldStartTime = nowMs;
        this.palmTriggered = false;
      }
      const elapsed = nowMs - this.palmHoldStartTime;
      holdProgress = Math.min(1.0, elapsed / GESTURE_CONFIG.PALM_HOLD_MS);
      activeHoldGesture = 'palm';

      if (elapsed >= GESTURE_CONFIG.PALM_HOLD_MS && !this.palmTriggered) {
        this.palmTriggered = true;
        this.callbacks.onPalmErase?.();
      }
    } else {
      this.palmHoldStartTime = null;
      this.palmTriggered = false;
    }

    // Handle Drawing (Pinch)
    let smoothedPoint = null;
    if (isPinching && drawPoint) {
      smoothedPoint = applyPointSmoothing(drawPoint, this.prevSmoothedPoint);
      this.prevSmoothedPoint = smoothedPoint;

      if (!this.wasPinching) {
        this.callbacks.onPinchStart?.(smoothedPoint);
      } else {
        this.callbacks.onPinchMove?.(smoothedPoint);
      }
    } else {
      if (this.wasPinching) {
        this.callbacks.onPinchEnd?.();
      }
      this.prevSmoothedPoint = null;
    }

    this.wasPinching = isPinching;

    return {
      ...rawState,
      smoothedPoint,
      holdProgress,
      activeHoldGesture,
      handCenter
    };
  }
}
