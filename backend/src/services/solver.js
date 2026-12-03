import * as math from 'mathjs';

const powerSymbols = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const allowedFunctions = new Set(['sin', 'cos', 'tan', 'sqrt', 'exp', 'log', 'abs', 'asin', 'acos', 'atan', 'sinh', 'cosh']);
const constants = { pi: Math.PI, e: Math.E };
const maxDegree = 12;

export function normalizeInput(raw) {
  return raw.trim().replace(/[−–]/g, '-').replace(/[×✕·]/g, '*').replace(/÷/g, '/')
    .replace(/π/g, 'pi').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, value => '^(' + [...value].map(char => powerSymbols[char]).join('') + ')')
    .replace(/\bln\s*(?=\()/g, 'log').replace(/\\,/g, ' ')
    .replace(/\\(?:left|right)\s*/g, '').replace(/\\(?:cdot|times)\b/g, '*')
    .replace(/\\(?:d?frac)\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '(($1)/($2))')
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, 'sqrt($1)').replace(/\^\{([^{}]+)\}/g, '^($1)')
    .replace(/\\(sin|cos|tan|exp|log|ln|pi)\b/g, (_, name) => name === 'ln' ? 'log' : name);
}

export function parseProblem(raw, topic = 'auto', variable = 'x') {
  const input = normalizeInput(raw);
  const definite = /^(?:\\int|∫|int(?=\s|_))\s*_\s*(?:\{([^{}]+)\}|([+-]?(?:\d+(?:\.\d*)?|\.\d+)))\s*\^\s*(?:\{([^{}]+)\}|\(([^()]+)\)|([+-]?(?:\d+(?:\.\d*)?|\.\d+)))\s*(.+?)\s*d\s*([a-z])$/i.exec(input);
  if (definite) return { topic: 'integrate', expression: definite[6].trim(), variable: definite[7], bounds: [definite[1] ?? definite[2], definite[3] ?? definite[4] ?? definite[5]] };
  const integral = /^(?:\\int|∫|int(?=\s|_)|integral\b)\s*(.+?)\s*d\s*([a-z])$/i.exec(input);
  if (integral) return { topic: 'integrate', expression: integral[1].trim(), variable: integral[2] };
  const derivative = /^(?:\(?\(?d\)?\s*\/\s*\(?d([a-z])\)?\)?|d\s*\/\s*d([a-z]))\s*(.+)$/i.exec(input);
  if (derivative) return { topic: 'differentiate', expression: derivative[3], variable: derivative[1] || derivative[2] };
  if (/^(?:\\int|∫|int(?=\s|_)|integral\b)/i.test(input)) throw new Error('Add the integration variable, for example int x^2 dx.');
  if (input.includes('=')) return { topic: 'equation', expression: input, variable };
  return { topic: ['differentiate', 'integrate', 'simplify'].includes(topic) ? topic : 'simplify', expression: input, variable };
}

export function parseExpression(text) {
  if (!text || text.length > 500) throw new Error('Enter an expression of 500 characters or fewer.');
  const node = math.parse(text);
  let count = 0;
  node.traverse(part => {
    if (++count > 150) throw new Error('This expression is too long to check.');
    if (part.isConstantNode && typeof part.value === 'number' && Number.isFinite(part.value) && Math.abs(part.value) <= 1e12) return;
    if (part.isSymbolNode && (/^[a-z]$/i.test(part.name) || Object.hasOwn(constants, part.name) || allowedFunctions.has(part.name))) return;
    if (part.isParenthesisNode) return;
    if (part.isOperatorNode && ['+', '-', '*', '/', '^'].includes(part.op)) {
      if (part.op === '^' && part.args[1]?.isConstantNode && Math.abs(part.args[1].value) > 100) throw new Error('Use powers between -100 and 100.');
      return;
    }
    if (part.isFunctionNode && part.fn.isSymbolNode && allowedFunctions.has(part.fn.name) && part.args.length === 1) return;
    throw new Error('This notation is outside the supported math inputs.');
  });
  return node;
}

const add = (left, right, scale = 1) => Array.from({ length: Math.max(left.length, right.length) }, (_, index) => (left[index] ?? 0) + scale * (right[index] ?? 0));
function multiply(left, right) {
  if (left.length + right.length - 2 > maxDegree) throw new Error('Polynomial degree is too high.');
  const values = Array(left.length + right.length - 1).fill(0);
  left.forEach((a, i) => right.forEach((b, j) => { values[i + j] += a * b; }));
  return values;
}

function coefficients(node, variable) {
  if (node.isParenthesisNode) return coefficients(node.content, variable);
  if (node.isConstantNode) return [node.value];
  if (node.isSymbolNode && node.name === variable) return [0, 1];
  if (node.isSymbolNode && Object.hasOwn(constants, node.name)) return [constants[node.name]];
  if (!node.isOperatorNode) throw new Error('This rule needs a polynomial in ' + variable + '.');
  const [leftNode, rightNode] = node.args;
  const left = coefficients(leftNode, variable);
  if (!rightNode) return node.op === '-' ? left.map(value => -value) : left;
  const right = coefficients(rightNode, variable);
  switch (node.op) {
    case '+': return add(left, right);
    case '-': return add(left, right, -1);
    case '*': return multiply(left, right);
    case '/':
      if (right.length === 1 && right[0] !== 0) return left.map(value => value / right[0]);
      break;
    case '^':
      if (right.length === 1 && Number.isInteger(right[0]) && right[0] >= 0 && right[0] <= maxDegree) {
        return Array.from({ length: right[0] }).reduce(values => multiply(values, left), [1]);
      }
      break;
  }
  throw new Error('This rule needs a polynomial in ' + variable + '.');
}

function polynomial(node, variable) {
  const values = coefficients(node, variable);
  if (values.some(value => !Number.isFinite(value))) throw new Error('The coefficients are too large.');
  while (values.length > 1 && values.at(-1) === 0) values.pop();
  return values;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) throw new Error('The calculated result is outside the supported range.');
  return Number(value.toPrecision(12)).toString();
}

function formatAnswer(value) {
  if (!Number.isFinite(value)) return formatNumber(value);
  const fraction = math.fraction(value);
  if (fraction.d > 1n && fraction.d <= 1000n && Math.abs(Number(fraction) - value) < 1e-12) {
    return (value < 0 ? '-' : '') + '\\frac{' + fraction.n + '}{' + fraction.d + '}';
  }
  return formatNumber(value);
}

function toTex(node) {
  return node.toTex({ parenthesis: 'auto', implicit: 'hide' });
}

function polynomialTex(values, variable) {
  const terms = values.map((value, degree) => {
    if (value === 0) return '';
    const symbol = degree === 0 ? '' : variable + (degree > 1 ? '^{' + degree + '}' : '');
    const magnitude = symbol && Math.abs(value) === 1 ? '' : formatNumber(Math.abs(value));
    return (value < 0 ? '-' : '+') + magnitude + symbol;
  }).reverse().filter(Boolean);
  return terms.join('').replace(/^\+/, '') || '0';
}

function solveEquation(expression, defaultVariable) {
  const sides = expression.split('=');
  if (sides.length !== 2) throw new Error('Enter an equation with exactly one equals sign.');
  const left = parseExpression(sides[0].trim());
  const right = parseExpression(sides[1].trim());
  const variables = new Set();
  for (const side of [left, right]) side.traverse(node => {
    if (node.isSymbolNode && /^[a-z]$/i.test(node.name) && !Object.hasOwn(constants, node.name)) variables.add(node.name);
  });
  if (variables.size > 1) throw new Error('The equation solver supports one unknown at a time.');
  const variable = [...variables][0] || defaultVariable;
  const values = polynomial(parseExpression('(' + sides[0] + ')-(' + sides[1] + ')'), variable);
  const [c = 0, b = 0, a = 0] = values;
  const steps = [
    { latex: toTex(left) + '=' + toTex(right), explanation: 'Read the original equation.' },
    { latex: polynomialTex(values, variable) + '=0', explanation: 'Move all terms to one side and combine like terms.' }
  ];
  if (values.length > 3) throw new Error('Solve mode supports equations up to degree two.');
  if (a === 0 && b === 0) {
    const answer = c === 0 ? variable + '\\in\\mathbb{R}' : '\\varnothing';
    return { answer, steps: [...steps, { latex: answer, explanation: c === 0 ? 'Both sides agree for every real number.' : 'This equation has no solution.' }] };
  }
  if (a === 0) {
    const root = b === 0 || c === 0 ? 0 : -c / b;
    const answer = variable + '=' + formatAnswer(root);
    return { answer, roots: [root], steps: [...steps, { latex: answer, explanation: 'Isolate the unknown by dividing by its coefficient.' }] };
  }

  const d = b * b - 4 * a * c;
  if (!Number.isFinite(d)) throw new Error('The discriminant is outside the supported range.');
  steps.push({ latex: '\\Delta=b^2-4ac=' + formatNumber(d), explanation: 'The discriminant determines the number of real roots.' });
  steps.push({ latex: variable + '=\\frac{-b\\pm\\sqrt{\\Delta}}{2a}', explanation: 'Apply the quadratic formula.' });
  const plot = { coefficients: [c, b, a], variable };
  if (d < 0) {
    const real = -b / (2 * a);
    const imaginary = Math.sqrt(-d) / Math.abs(2 * a);
    const answer = variable + '=' + (real ? formatNumber(real) : '') + '\\pm ' + (imaginary === 1 ? '' : formatNumber(imaginary)) + 'i';
    return { answer, plot, steps: [...steps, { latex: answer, explanation: 'The roots are a complex conjugate pair.' }] };
  }
  const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(d));
  const roots = (d === 0 ? [-b / (2 * a)] : [q / a, c / q])
    .map(root => root === 0 ? 0 : root)
    .sort((first, second) => first - second);
  const irrational = [a, b, c, d].every(Number.isSafeInteger) && !Number.isInteger(Math.sqrt(d));
  const answer = variable + '=' + (irrational
    ? '\\frac{' + formatNumber(-b) + '\\pm\\sqrt{' + formatNumber(d) + '}}{' + formatNumber(2 * a) + '}'
    : roots.map(formatAnswer).join(',\\quad '));
  const approximate = irrational ? ' Approximate roots: ' + roots.map(formatNumber).join(', ') + '.' : '';
  return { answer, roots, plot, steps: [...steps, { latex: answer, explanation: (d === 0 ? 'Both branches give the same repeated root.' : 'Evaluate both branches to find the two real roots.') + approximate }] };
}

function integralOf(node, variable) {
  if (node.isParenthesisNode) return integralOf(node.content, variable);
  const expression = '(' + node.toString() + ')';
  let values;
  try { values = polynomial(node, variable); } catch { /* Try the elementary rules below. */ }
  if (values) return values.map((coefficient, power) => '(' + coefficient + '/' + (power + 1) + ')*' + variable + '^' + (power + 1)).join('+');

  if (node.isOperatorNode && ['+', '-'].includes(node.op)) {
    const args = node.args.map(arg => '(' + integralOf(arg, variable) + ')');
    return args.length === 1 ? node.op + args[0] : args.join(node.op);
  }
  if (node.isOperatorNode && node.op === '*') {
    for (const [factor, rest] of [[node.args[0], node.args[1]], [node.args[1], node.args[0]]]) {
      let constant;
      try { constant = polynomial(factor, variable); } catch { continue; }
      if (constant.length === 1) return '(' + constant[0] + ')*(' + integralOf(rest, variable) + ')';
    }
  }
  if (node.isOperatorNode && node.op === '/') {
    const [numerator, denominator] = node.args.map(arg => polynomial(arg, variable));
    if (denominator.length === 1 && denominator[0] !== 0) return '(' + integralOf(node.args[0], variable) + ')/(' + denominator[0] + ')';
    if (numerator.length === 1 && denominator.length === 2) {
      const arg = node.args[1].toString();
      return '(' + numerator[0] + '/' + denominator[1] + ')*log(abs(' + arg + '))';
    }
  }
  if (node.isFunctionNode) {
    const functions = { sin: '-cos', cos: 'sin', exp: 'exp' };
    const arg = node.args[0];
    const slope = polynomial(arg, variable);
    const rule = functions[node.fn.name];
    if (rule && slope.length === 2) return rule + '(' + arg.toString() + ')/(' + slope[1] + ')';
    if (node.fn.name === 'sqrt' && slope.length === 2) return '(2/(3*(' + slope[1] + ')))*(' + arg.toString() + ')^(3/2)';
  }
  throw new Error('No supported integration rule was found for ' + expression + '.');
}

function solveIntegral(node, variable, bounds) {
  const antiderivative = math.simplify(integralOf(node, variable));
  const primitive = toTex(antiderivative);
  const notation = '\\int' + (bounds ? '_{' + bounds[0] + '}^{' + bounds[1] + '}' : '') + ' ' + toTex(node) + '\\,d' + variable;
  const steps = [
    { latex: notation, explanation: 'Identify the integrand and the variable of integration.' },
    { latex: primitive + '+C', explanation: 'Apply the supported integration rules term by term to obtain an antiderivative.' }
  ];
  if (!bounds) return { answer: primitive + '+C', steps };
  const numericBounds = bounds.map(bound => parseExpression(bound).evaluate({}));
  if (numericBounds.some(bound => !Number.isFinite(bound))) throw new Error('Use two finite real bounds.');
  const [lower, upper] = numericBounds;
  const derivativeInput = node.compile();
  let polynomialInput = false;
  try { polynomial(node, variable); polynomialInput = true; } catch { /* Require explicit domain checks for other rules. */ }
  if (!polynomialInput) {
    let continuous = true;
    node.traverse(part => {
      if (part.isOperatorNode && part.op === '/') {
        try {
          const [intercept, slope] = polynomial(part.args[1], variable);
          if (slope) {
            const zero = -intercept / slope;
            if (zero >= Math.min(lower, upper) && zero <= Math.max(lower, upper)) continuous = false;
          } else if (intercept === 0) continuous = false;
        } catch { continuous = false; }
      }
    });
    const middle = (lower + upper) / 2;
    if (!continuous || [lower, middle, upper].some(value => !Number.isFinite(derivativeInput.evaluate({ [variable]: value })))) {
      throw new Error('The integrand is undefined on part of the interval.');
    }
  }
  const evaluate = antiderivative.compile();
  const numericAnswer = evaluate.evaluate({ [variable]: upper }) - evaluate.evaluate({ [variable]: lower });
  const answer = formatAnswer(numericAnswer);
  steps.push({ latex: '\\left[' + primitive + '\\right]_{' + formatNumber(lower) + '}^{' + formatNumber(upper) + '}=' + answer, explanation: 'Evaluate the antiderivative at the upper bound and subtract its value at the lower bound.' });
  return { answer, steps, numericAnswer };
}

export function solveMath(problem, topic = 'auto', variable = 'x') {
  const parsed = parseProblem(problem, topic, variable);
  const { expression, variable: symbol } = parsed;
  if (parsed.topic === 'equation') return { topic: parsed.topic, ...solveEquation(expression, symbol) };
  const node = parseExpression(expression);
  if (parsed.topic === 'integrate') return { topic: parsed.topic, ...solveIntegral(node, symbol, parsed.bounds) };
  if (parsed.topic === 'differentiate') {
    const answer = toTex(math.derivative(node, symbol));
    return { topic: parsed.topic, answer, steps: [
      { latex: '\\frac{d}{d' + symbol + '}\\left(' + toTex(node) + '\\right)', explanation: 'Differentiate with respect to ' + symbol + '.' },
      { latex: answer, explanation: 'Apply the differentiation rules and simplify.' }
    ] };
  }
  const answer = toTex(math.simplify(node));
  return { topic: parsed.topic, answer, steps: [
    { latex: toTex(node), explanation: 'Start with the original expression.' },
    { latex: answer, explanation: 'Simplify using symbolic algebra.' }
  ] };
}
