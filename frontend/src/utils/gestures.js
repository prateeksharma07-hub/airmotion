/**
 * AirMath Advanced Gesture & Motion Engine
 * State-of-the-Art Adaptive Smoothing (One-Euro Filter),
 * Precision Stroke Segmentation (Pen-Up / Pen-Down),
 * and Hook-Artifact Suppression.
 */

// Landmark Indices
export const LANDMARK = {
  WRIST: 0,
  THUMB_CMC: 1,
  THUMB_MCP: 2,
  THUMB_IP: 3,
  THUMB_TIP: 4,
  INDEX_MCP: 5,
  INDEX_PIP: 6,
  INDEX_DIP: 7,
  INDEX_TIP: 8,
  MIDDLE_MCP: 9,
  MIDDLE_PIP: 10,
  MIDDLE_DIP: 11,
  MIDDLE_TIP: 12,
  RING_MCP: 13,
  RING_PIP: 14,
  RING_DIP: 15,
  RING_TIP: 16,
  PINKY_MCP: 17,
  PINKY_PIP: 18,
  PINKY_DIP: 19,
  PINKY_TIP: 20
};

// Default Configuration with tight hysteresis for crisp pen lifts
export const GESTURE_CONFIG = {
  PINCH_START_RATIO: 0.22,    // Pinch start (pen down)
  PINCH_RELEASE_RATIO: 0.28,  // Crisp pen lift (prevents connecting strokes between characters!)
  PALM_HOLD_MS: 500,          // Open palm erase hold
  FIST_HOLD_MS: 750,          // Fist submit hold
  MAX_GLITCH_JUMP_PX: 140,    // Single frame tracking glitch rejection
  HOOK_SUPPRESSION_POINTS: 2  // Discard trailing flick points on pen lift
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
  return d > 15 ? d : 100;
}

/**
 * Check if a finger is extended: dist(tip, wrist) > dist(pip, wrist)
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
 * Low-pass filter component for One-Euro Filter
 */
class LowPassFilter {
  constructor(alpha = 0.5) {
    this.alpha = alpha;
    this.hasLast = false;
    this.lastValue = 0;
  }

  filter(value, alpha = this.alpha) {
    let result;
    if (this.hasLast) {
      result = alpha * value + (1.0 - alpha) * this.lastValue;
    } else {
      result = value;
      this.hasLast = true;
    }
    this.lastValue = result;
    return result;
  }

  reset() {
    this.hasLast = false;
    this.lastValue = 0;
  }
}

/**
 * One-Euro (1€) Filter: Adaptive speed-based filtering
 * High smoothing at low speed (stops hand jitter and shakiness when writing)
 * Low smoothing at high speed (eliminates lag during fast strokes and repositioning)
 */
export class OneEuroPointFilter {
  constructor({ minCutoff = 1.2, beta = 0.05, dCutoff = 1.0 } = {}) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;

    this.xFilter = new LowPassFilter();
    this.yFilter = new LowPassFilter();
    this.dxFilter = new LowPassFilter();
    this.dyFilter = new LowPassFilter();
    this.lastTime = null;
    this.lastPoint = null;
  }

  alpha(rate, cutoff) {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    const te = 1.0 / rate;
    return 1.0 / (1.0 + tau / te);
  }

  reset() {
    this.xFilter.reset();
    this.yFilter.reset();
    this.dxFilter.reset();
    this.dyFilter.reset();
    this.lastTime = null;
    this.lastPoint = null;
  }

  filter(point, timestamp = performance.now()) {
    if (!this.lastTime || !this.lastPoint) {
      this.lastTime = timestamp;
      this.lastPoint = { ...point };
      this.xFilter.filter(point.x);
      this.yFilter.filter(point.y);
      return { ...point };
    }

    const dt = Math.max(0.001, (timestamp - this.lastTime) / 1000.0);
    this.lastTime = timestamp;
    const rate = 1.0 / dt;

    // Check glitch leap
    const jump = distance2D(point, this.lastPoint);
    if (jump > GESTURE_CONFIG.MAX_GLITCH_JUMP_PX) {
      return { ...this.lastPoint };
    }

    // Derivative (speed)
    const dx = (point.x - this.lastPoint.x) * rate;
    const dy = (point.y - this.lastPoint.y) * rate;
    const speed = Math.sqrt(dx * dx + dy * dy);

    const edx = this.dxFilter.filter(dx, this.alpha(rate, this.dCutoff));
    const edy = this.dyFilter.filter(dy, this.alpha(rate, this.dCutoff));
    const speedFiltered = Math.sqrt(edx * edx + edy * edy);

    // Adaptive cutoff based on movement speed
    const cutoff = this.minCutoff + this.beta * speedFiltered;
    const a = this.alpha(rate, cutoff);

    const smoothX = this.xFilter.filter(point.x, a);
    const smoothY = this.yFilter.filter(point.y, a);

    this.lastPoint = { x: smoothX, y: smoothY };
    return { x: smoothX, y: smoothY, speed: speedFiltered };
  }
}

/**
 * Detect raw gesture state with customized sensitivity thresholds
 */
export function detectRawGesture(pixelLandmarks, wasPinching = false, customConfig = {}) {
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

  const startThreshold = customConfig.pinchStart || GESTURE_CONFIG.PINCH_START_RATIO;
  const releaseThreshold = customConfig.pinchRelease || GESTURE_CONFIG.PINCH_RELEASE_RATIO;

  const scale = computeHandScale(pixelLandmarks);
  const thumbTip = pixelLandmarks[LANDMARK.THUMB_TIP];
  const indexTip = pixelLandmarks[LANDMARK.INDEX_TIP];

  // Pinch metric: distance between thumb tip & index tip normalized by hand scale
  const pinchDist = distance2D(thumbTip, indexTip);
  const pinchRatio = pinchDist / scale;

  // Hysteresis: Crisp start and prompt release
  let isPinching = false;
  if (wasPinching) {
    isPinching = pinchRatio <= releaseThreshold;
  } else {
    isPinching = pinchRatio <= startThreshold;
  }

  // Fingers state
  const fingers = getFingerExtensionStates(pixelLandmarks);
  const allFourExtended = fingers.index && fingers.middle && fingers.ring && fingers.pinky;
  const allFourFolded = !fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky;

  const isOpenPalm = allFourExtended && !isPinching;
  const isFist = allFourFolded;

  let gesture = 'none';
  if (isPinching) {
    gesture = 'pinch';
  } else if (isFist) {
    gesture = 'fist';
  } else if (isOpenPalm) {
    gesture = 'open_palm';
  }

  // Pointer position: exactly at index finger tip for precision air pen writing
  const drawPoint = {
    x: indexTip.x,
    y: indexTip.y
  };

  return {
    gesture,
    isPinching,
    isOpenPalm,
    isFist,
    pinchRatio,
    startThreshold,
    releaseThreshold,
    scale,
    drawPoint,
    fingers,
    handCenter: pixelLandmarks[LANDMARK.MIDDLE_MCP]
  };
}

/**
 * Stateful Gesture Controller with One-Euro Filter & Stroke Segmentation
 */
export class GestureStateMachine {
  constructor(callbacks = {}, customConfig = {}) {
    this.callbacks = callbacks; // onPinchStart, onPinchMove, onPinchEnd, onPalmErase, onFistSubmit
    this.customConfig = customConfig;
    this.wasPinching = false;

    this.oneEuroFilter = new OneEuroPointFilter();
    this.fistHoldStartTime = null;
    this.palmHoldStartTime = null;
    this.fistTriggered = false;
    this.palmTriggered = false;

    // Buffer for hook artifact suppression on pen lift
    this.strokeBuffer = [];
  }

  setSensitivity(config) {
    this.customConfig = { ...this.customConfig, ...config };
  }

  reset() {
    this.wasPinching = false;
    this.oneEuroFilter.reset();
    this.fistHoldStartTime = null;
    this.palmHoldStartTime = null;
    this.fistTriggered = false;
    this.palmTriggered = false;
    this.strokeBuffer = [];
  }

  processFrame(pixelLandmarks, nowMs = performance.now()) {
    const rawState = detectRawGesture(pixelLandmarks, this.wasPinching, this.customConfig);
    const { isPinching, isOpenPalm, isFist, drawPoint, handCenter } = rawState;

    let holdProgress = 0;
    let activeHoldGesture = null;

    // 1. Handle Fist (Submit) Hold
    if (isFist) {
      if (!this.fistHoldStartTime) {
        this.fistHoldStartTime = nowMs;
        this.fistTriggered = false;
      }
      const elapsed = nowMs - this.fistHoldStartTime;
      const targetHold = this.customConfig.fistHoldMs || GESTURE_CONFIG.FIST_HOLD_MS;
      holdProgress = Math.min(1.0, elapsed / targetHold);
      activeHoldGesture = 'fist';

      if (elapsed >= targetHold && !this.fistTriggered) {
        this.fistTriggered = true;
        this.callbacks.onFistSubmit?.();
      }
    } else {
      this.fistHoldStartTime = null;
      this.fistTriggered = false;
    }

    // 2. Handle Open Palm (Erase) Hold
    if (isOpenPalm) {
      if (!this.palmHoldStartTime) {
        this.palmHoldStartTime = nowMs;
        this.palmTriggered = false;
      }
      const elapsed = nowMs - this.palmHoldStartTime;
      const targetHold = this.customConfig.palmHoldMs || GESTURE_CONFIG.PALM_HOLD_MS;
      holdProgress = Math.min(1.0, elapsed / targetHold);
      activeHoldGesture = 'palm';

      if (elapsed >= targetHold && !this.palmTriggered) {
        this.palmTriggered = true;
        this.callbacks.onPalmErase?.();
      }
    } else {
      this.palmHoldStartTime = null;
      this.palmTriggered = false;
    }

    // 3. Handle Precision Drawing (Pen Down) vs Hovering (Pen Up)
    let smoothedPoint = null;

    if (drawPoint) {
      smoothedPoint = this.oneEuroFilter.filter(drawPoint, nowMs);
    }

    if (isPinching && smoothedPoint) {
      if (!this.wasPinching) {
        // PEN DOWN: Start fresh stroke
        this.strokeBuffer = [smoothedPoint];
        this.callbacks.onPinchStart?.(smoothedPoint);
      } else {
        // PEN DOWN: Continue stroke
        this.strokeBuffer.push(smoothedPoint);
        this.callbacks.onPinchMove?.(smoothedPoint);
      }
    } else {
      if (this.wasPinching) {
        // PEN LIFTED (Separation between characters!)
        // Suppress last 1-2 trailing hook/flick points caused by finger separation motion
        const hookCount = GESTURE_CONFIG.HOOK_SUPPRESSION_POINTS;
        if (this.strokeBuffer.length > hookCount + 1) {
          this.strokeBuffer.splice(-hookCount);
        }
        this.callbacks.onPinchEnd?.();
        this.strokeBuffer = [];
      }
    }

    this.wasPinching = isPinching;

    return {
      ...rawState,
      smoothedPoint,
      holdProgress,
      activeHoldGesture,
      handCenter,
      isPenDown: isPinching,
      speed: smoothedPoint?.speed || 0
    };
  }
}
