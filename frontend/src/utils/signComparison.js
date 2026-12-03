const sampleCount = 32;
const joints = [[1,2,3],[2,3,4],[5,6,7],[6,7,8],[9,10,11],[10,11,12],[13,14,15],[14,15,16],[17,18,19],[18,19,20]];
const subtract = (a, b) => a.map((value, index) => value - b[index]);
const length = vector => Math.hypot(...vector);
const unit = vector => {
  const size = length(vector);
  return size > 1e-5 ? vector.map(value => value / size) : [0, 0, 0];
};
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const cross = ([ax, ay, az], [bx, by, bz]) => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))));
const mix = (a, b, fraction) => a + (b - a) * fraction;
const average = items => items.reduce((sum, value) => sum + value, 0) / items.length;
const compareSides = (a, b) => a.side.localeCompare(b.side);

export function validateSignClip(input) {
  if (input?.version !== 1 || typeof input.title !== 'string' || !input.title.trim() || input.title.length > 70 ||
      !Array.isArray(input.frames) || input.frames.length < 12 || input.frames.length > 400) {
    throw new Error('Choose a SignMirror reference file with a complete recording.');
  }
  let previous = -1;
  for (const frame of input.frames) {
    if (!Number.isFinite(frame?.time) || frame.time < 0 || frame.time <= previous || frame.time > 12000 ||
        !Array.isArray(frame.hands) || frame.hands.length > 2) {
      throw new Error('This recording has invalid frame data.');
    }
    const seen = new Set();
    for (const hand of frame.hands) {
      if (!['Left', 'Right'].includes(hand?.side) || seen.has(hand.side) || !Array.isArray(hand.points) ||
          hand.points.length !== 21 || hand.points.some(point => !Array.isArray(point) || point.length !== 3 ||
            point.some(value => !Number.isFinite(value) || Math.abs(value) > 4))) {
        throw new Error('This recording has invalid hand landmarks.');
      }
      seen.add(hand.side);
    }
    previous = frame.time;
  }
  return input;
}

function resample(frames) {
  const start = frames[0].time, duration = frames.at(-1).time - start;
  let next = 1;
  return Array.from({ length: sampleCount }, (_, index) => {
    const time = start + duration * index / (sampleCount - 1);
    while (next < frames.length - 1 && frames[next].time < time) next++;
    const before = frames[next - 1], after = frames[next];
    const fraction = (time - before.time) / (after.time - before.time);
    return before.hands.map((hand, handIndex) => ({
      side: hand.side,
      points: hand.points.map((point, pointIndex) => point.map((value, axis) =>
        mix(value, after.hands[handIndex].points[pointIndex][axis], fraction)))
    }));
  });
}

export function prepareSignClip(input) {
  const clip = validateSignClip(input);
  const signatures = new Map();
  for (const frame of clip.frames) {
    const hands = frame.hands.filter(hand => length(subtract(hand.points[9], hand.points[0])) > .012).sort(compareSides);
    if (!hands.length) continue;
    const signature = hands.map(hand => hand.side).join(',');
    if (!signatures.has(signature)) signatures.set(signature, []);
    signatures.get(signature).push({ time: frame.time, hands });
  }
  const visible = [...signatures.values()].sort((a, b) => b.length - a.length)[0];
  const duration = clip.frames.at(-1).time - clip.frames[0].time;
  if (!visible || visible.length < 12 || visible.length / clip.frames.length < .72 || duration < 500 ||
      visible[0].time - clip.frames[0].time > 450 || clip.frames.at(-1).time - visible.at(-1).time > 450 ||
      visible.some((frame, index) => index > 0 && frame.time - visible[index - 1].time > 500)) {
    throw new Error('Keep the same hand or both hands visible from the start to the end of the recording.');
  }

  const sizes = visible.flatMap(frame => frame.hands.map(hand => length(subtract(hand.points[9], hand.points[0])))).sort((a, b) => a - b);
  const scale = sizes[Math.floor(sizes.length / 2)];
  const origin = [0, 1, 2].map(axis => average(visible[0].hands.map(hand => hand.points[0][axis])));
  return {
    title: clip.title, sides: visible[0].hands.map(hand => hand.side),
    frames: resample(visible).map(frame => frame.map(hand => ({
      side: hand.side,
      points: hand.points.map(point => subtract(point, origin).map(value => value / scale))
    })))
  };
}

function describeFrame(frame) {
  return frame.map(({ points }) => ({
    wrist: points[0].slice(0, 2),
    fingers: joints.map(([a, b, c]) => angle(subtract(points[a], points[b]), subtract(points[c], points[b])) / Math.PI),
    pinch: length(subtract(points[4], points[8])) / Math.max(.05, length(subtract(points[9], points[0]))),
    palm: subtract(points[9], points[0]),
    normal: cross(subtract(points[5], points[0]), subtract(points[17], points[0]))
  }));
}

function frameDifference(reference, attempt) {
  const parts = reference.map((hand, index) => {
    const other = attempt[index];
    return {
      shape: .8 * average(hand.fingers.map((finger, joint) => Math.abs(finger - other.fingers[joint]))) + .1 * Math.abs(hand.pinch - other.pinch),
      path: length(subtract(hand.wrist, other.wrist)),
      angle: (.55 * angle(hand.palm, other.palm) + .45 * angle(hand.normal, other.normal)) / Math.PI
    };
  });
  return ['shape', 'path', 'angle'].map(key => average(parts.map(part => part[key])));
}

function align(reference, attempt) {
  const referenceFeatures = reference.map(describeFrame);
  const attemptFeatures = attempt.map(describeFrame);
  const diffs = referenceFeatures.map(frame => attemptFeatures.map(other => frameDifference(frame, other)));
  const cost = Array.from({ length: sampleCount + 1 }, () => new Float64Array(sampleCount + 1).fill(Infinity));
  cost[0][0] = 0;
  for (let i = 1; i <= sampleCount; i++) {
    for (let j = Math.max(1, i - 8); j <= Math.min(sampleCount, i + 8); j++) {
      const [shape, path, angle] = diffs[i - 1][j - 1];
      cost[i][j] = shape * 2 + path * .45 + angle + .006 * Math.abs(i - j) +
        Math.min(cost[i - 1][j - 1], cost[i - 1][j] + .045, cost[i][j - 1] + .045);
    }
  }
  const aligned = [];
  let i = sampleCount, j = sampleCount;
  while (i && j) {
    aligned.push({ reference: reference[i - 1], attempt: attempt[j - 1], difference: diffs[i - 1][j - 1] });
    const diagonal = cost[i - 1][j - 1], above = cost[i - 1][j] + .045, left = cost[i][j - 1] + .045;
    if (diagonal <= above && diagonal <= left) { i--; j--; }
    else if (above <= left) i--;
    else j--;
  }
  return aligned.reverse();
}

export function compareSignClips(referenceClip, attemptClip) {
  const reference = prepareSignClip(referenceClip);
  const attempt = prepareSignClip(attemptClip);
  if (reference.sides.length !== attempt.sides.length) {
    throw new Error('This reference uses ' + (reference.sides.length === 2 ? 'two hands' : 'one hand') + '. Match that setup and try again.');
  }
  const mirrored = reference.sides.length === 1 && reference.sides[0] !== attempt.sides[0];
  const attemptFrames = mirrored ? attempt.frames.map(([hand]) => [{
    side: reference.sides[0], points: hand.points.map(([x, y, z]) => [-x, y, z])
  }]) : attempt.frames;
  const pairs = align(reference.frames, attemptFrames);
  const metrics = [
    { key: 'shape', title: 'Hand shape', hint: 'Watch the fingers in the reference. Match the bends and the gap between thumb and index.', sensitivity: 3.8 },
    { key: 'path', title: 'Wrist path', hint: 'Follow the blue wrist trail. Focus on direction and distance before adjusting speed.', sensitivity: 1.25 },
    { key: 'angle', title: 'Palm angle', hint: 'Compare the hand outlines at the same point in the movement. Match which way the palm faces.', sensitivity: 2.8 }
  ].map(({ sensitivity, ...metric }, index) => ({
    ...metric, score: Math.max(0, Math.round(100 * (1 - average(pairs.map(pair => pair.difference[index])) * sensitivity)))
  }));
  const weakest = metrics.reduce((lowest, metric) => metric.score < lowest.score ? metric : lowest);
  const metricIndex = metrics.indexOf(weakest);
  const inspection = pairs.reduce((best, pair, index) =>
    pair.difference[metricIndex] > pairs[best].difference[metricIndex] ? index : best, 0);
  return { metrics, weakest, mirrored, inspection, pairs };
}
