const templates = [
  ['0', [[.5,0],[.2,.1],[.06,.4],[.12,.77],[.36,1],[.64,.98],[.85,.7],[.88,.35],[.73,.07],[.5,0]]],
  ['1', [[0,0],[0,1]]],
  ['1', [[0,.22],[.28,0],[.26,1]]],
  ['1', [[0,.22],[.27,0],[.26,1],[.47,1]]],
  ['2', [[0,.17],[.18,0],[.47,.01],[.63,.19],[.54,.41],[.23,.66],[.01,.99],[.67,1]]],
  ['3', [[0,.12],[.26,0],[.54,.07],[.58,.24],[.35,.45],[.13,.47],[.44,.49],[.64,.69],[.58,.9],[.29,1],[0,.88]]],
  ['4', [[.45,0],[0,.56],[.7,.57],[.47,.55],[.48,1]]],
  ['5', [[.62,0],[.07,.02],[.04,.46],[.34,.39],[.58,.46],[.68,.66],[.57,.9],[.33,1],[0,.9]]],
  ['6', [[.57,.02],[.29,.13],[.1,.41],[.04,.72],[.14,.94],[.42,1],[.65,.85],[.66,.6],[.44,.47],[.17,.49],[.08,.67]]],
  ['7', [[0,0],[.7,0],[.31,.55],[.2,1]]],
  ['8', [[.29,.5],[.07,.22],[.14,.06],[.36,0],[.57,.06],[.64,.24],[.4,.49],[.12,.62],[.04,.84],[.21,1],[.51,.97],[.66,.78],[.55,.61],[.29,.5]]],
  ['9', [[.57,.46],[.36,.54],[.14,.49],[.02,.31],[.08,.11],[.29,0],[.53,.06],[.65,.26],[.6,.52],[.45,.76],[.25,1]]]
];
const sampleCount = 24;

function normalize(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const lengths = [0];
  points.forEach(({ x, y }, index) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    if (index) lengths.push(lengths[index - 1] + Math.hypot(x - points[index - 1].x, y - points[index - 1].y));
  });
  const size = Math.max(maxX - minX, maxY - minY);
  const length = lengths.at(-1);
  if (!size || !length) return null;
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
  let segment = 1;
  return Array.from({ length: sampleCount }, (_, index) => {
    const target = index * length / (sampleCount - 1);
    while (segment < lengths.length - 1 && lengths[segment] < target) segment++;
    const fraction = (target - lengths[segment - 1]) / (lengths[segment] - lengths[segment - 1] || 1);
    const previous = points[segment - 1], next = points[segment];
    return {
      x: (previous.x + (next.x - previous.x) * fraction - centerX) / size,
      y: (previous.y + (next.y - previous.y) * fraction - centerY) / size
    };
  });
}
const referenceDigits = templates.map(([digit, points]) => [digit, normalize(points.map(([x, y]) => ({ x, y })))]);

function distance(points, template, reverse = false) {
  return points.reduce((sum, point, index) => {
    const ref = template[reverse ? sampleCount - 1 - index : index];
    return sum + Math.hypot(point.x - ref.x, point.y - ref.y);
  }, 0) / sampleCount;
}

export function predictDigit(strokes) {
  if (strokes.length !== 1 || strokes[0].length < 5) return null;
  const stroke = strokes[0];
  const ys = stroke.map(point => point.y);
  if (Math.max(...ys) - Math.min(...ys) < 24) return null;
  const points = normalize(stroke);
  if (!points) return null;
  const scores = new Map();
  for (const [digit, template] of referenceDigits) {
    const error = Math.min(distance(points, template), distance(points, template, true));
    scores.set(digit, Math.min(scores.get(digit) ?? Infinity, error));
  }
  const [[digit, error], [, runnerUp]] = [...scores].sort((a, b) => a[1] - b[1]);
  return error <= 0.105 && runnerUp - error >= 0.025 ? digit : null;
}
