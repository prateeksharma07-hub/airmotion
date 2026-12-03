import * as math from 'mathjs';
import { normalizeInput, parseExpression, parseProblem, solveMath } from '../services/solver.js';

/**
 * AirMath Symbolic & Numeric Equivalence Verifier
 * Golden rule: AI = eyes, Math engine = judge.
 */

// Supported topics enum
export const SUPPORTED_TOPICS = {
  SIMPLIFY: 'simplify',
  EQUATION: 'equation',
  DIFFERENTIATE: 'differentiate',
  INTEGRATE: 'integrate'
};

/**
 * Extract free variables from a mathjs expression node or string
 * @param {string|math.MathNode} expr
 * @returns {string[]} sorted array of variable names (excluding known constants e, pi, i)
 */
export function extractVariables(expr) {
  try {
    const node = typeof expr === 'string' ? math.parse(expr) : expr;
    const vars = new Set();
    node.traverse((n) => {
      if (n.isSymbolNode && !['e', 'pi', 'i', 'Infinity', 'NaN'].includes(n.name)) {
        // Also exclude function names if parent is FunctionNode
        vars.add(n.name);
      }
    });
    // Filter out functions
    const actualVars = [];
    for (const v of vars) {
      if (typeof math[v] !== 'function') {
        actualVars.push(v);
      }
    }
    return actualVars.sort();
  } catch {
    return [];
  }
}

/**
 * Generate test points for variables within [-3, 3] avoiding trivial 0 if needed
 */
function generateTestPoints(varNames, count = 10, range = [-3, 3]) {
  const points = [];
  const [min, max] = range;
  
  // deterministic seed points + random points for stability & coverage
  const fixedVals = [-2.5, -1.5, -0.75, 0, 0.5, 1.25, 2.1, 2.8, -0.2, 1.8, -2.1, 2.5];
  
  for (let i = 0; i < count; i++) {
    const scope = {};
    for (const [index, variable] of varNames.entries()) {
      if (i < fixedVals.length) {
        scope[variable] = fixedVals[(i + 5 * index) % fixedVals.length];
      } else {
        scope[variable] = min + Math.random() * (max - min);
      }
    }
    points.push(scope);
  }
  return points;
}

/**
 * Test numeric equivalence between two expressions over free variables
 * Tolerance: |a - b| <= 1e-6 * max(1, |a|, |b|)
 * Minimum 5 valid evaluations required
 */
const compileExpression = expression => parseExpression(normalizeInput(expression)).compile();

function evaluateReal(compiled, scope) {
  try {
    const result = compiled.evaluate(scope);
    return typeof result === 'number' && Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

export function areExpressionsNumericallyEquivalent(expr1Str, expr2Str, customVars = null) {
  try {
    const compiled1 = compileExpression(expr1Str);
    const compiled2 = compileExpression(expr2Str);

    const vars1 = extractVariables(expr1Str);
    const vars2 = extractVariables(expr2Str);
    const allVars = customVars || Array.from(new Set([...vars1, ...vars2]));

    // If both are pure constants
    if (allVars.length === 0) {
      const val1 = compiled1.evaluate({});
      const val2 = compiled2.evaluate({});
      if (!Number.isFinite(val1) || !Number.isFinite(val2)) return null;
      const tol = 1e-6 * Math.max(1, Math.abs(val1), Math.abs(val2));
      return Math.abs(val1 - val2) <= tol;
    }

    const testPoints = generateTestPoints(allVars, 12);
    let validEvaluations = 0;

    let domainMismatch = false;

    for (const scope of testPoints) {
      const val1 = evaluateReal(compiled1, scope);
      const val2 = evaluateReal(compiled2, scope);
      if (val1 === null || val2 === null) {
        domainMismatch ||= val1 !== val2;
        continue;
      }
      const tol = 1e-6 * Math.max(1, Math.abs(val1), Math.abs(val2));
      if (Math.abs(val1 - val2) > tol) return false;
      validEvaluations++;
    }

    return validEvaluations >= 5 && !domainMismatch ? true : null;
  } catch {
    return null; // parse or compile failed
  }
}

/**
 * Parse an equation string into left and right expressions: "L = R"
 */
export function parseEquation(eqStr) {
  if (typeof eqStr !== 'string' || !eqStr.includes('=')) return null;
  const parts = eqStr.split('=');
  if (parts.length !== 2) return null;
  const left = parts[0].trim();
  const right = parts[1].trim();
  if (!left || !right) return null;
  return { left, right };
}

/**
 * Verify step for Topic (B): Equation solving
 * f = L - R, g = L2 - R2
 * If f/g is constant across all valid points, step is algebraically valid.
 * Or if student reaches "x = num", substitute back into original problem.
 */
function verifyRootList(initialEquation, currentLine) {
  const final = /^([a-z])\s*=\s*(.+)$/i.exec(currentLine);
  if (!final) return null;
  const [, variable, answers] = final;
  const values = answers.split(/\s*(?:,|;|\bor\b)\s*/i).map(part => {
    const assignment = /^([a-z])\s*=\s*(.+)$/i.exec(part);
    if (assignment && assignment[1] !== variable) return null;
    try { return evaluateReal(compileExpression(assignment?.[2] || part), {}); } catch { return null; }
  });
  if (values.some(value => value === null)) return null;
  let result;
  try { result = solveMath(initialEquation, 'equation', variable); } catch { return null; }
  if (!result.roots?.length) return null;
  const equation = parseEquation(initialEquation);
  if ([...extractVariables(equation.left), ...extractVariables(equation.right)].some(name => name !== variable)) return null;
  const matches = (a, b) => Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(a), Math.abs(b));
  if (values.some(value => !result.roots.some(root => matches(value, root)))) return { verdict: 'incorrect', reference: result.roots.join(', ') };
  if (result.roots.some(root => !values.some(value => matches(value, root)))) {
    return { verdict: 'unverified', reason: 'That is a valid root. List both roots to complete the quadratic.' };
  }
  return { verdict: 'correct' };
}

export function verifyEquationStep(prevEqStr, currentEqStr, initialProblemStr = null) {
  try {
    const rootList = verifyRootList(initialProblemStr || prevEqStr, currentEqStr);
    if (rootList) return rootList;
    const prev = parseEquation(prevEqStr);
    const curr = parseEquation(currentEqStr);

    if (!prev || !curr) {
      return { verdict: 'unverified', reason: 'Equation must contain exactly one "="' };
    }

    // Check if current is final solution form "x = <number>"
    const isSolutionForm = /^([a-zA-Z])\s*=\s*([+-]?\d+(?:\.\d+)?|\([+-]?\d+\/\d+\)|\d+\/\d+)$/.exec(curr.left + '=' + curr.right) ||
                           /^([a-zA-Z])\s*=\s*(.+)$/.exec(curr.left + '=' + curr.right);
    
    if (isSolutionForm) {
      const varName = isSolutionForm[1];
      const solValueExpr = isSolutionForm[2];
      try {
        const solVal = evaluateReal(compileExpression(solValueExpr), {});
        if (solVal !== null) {
          // Substitute into initial problem or prev equation
          const targetEq = parseEquation(initialProblemStr || prevEqStr);
          if (targetEq) {
            const leftVal = compileExpression(targetEq.left).evaluate({ [varName]: solVal });
            const rightVal = compileExpression(targetEq.right).evaluate({ [varName]: solVal });
            const tol = 1e-5 * Math.max(1, Math.abs(leftVal), Math.abs(rightVal));
            if (Math.abs(leftVal - rightVal) <= tol) {
              return { verdict: 'correct', details: `Solution ${varName} = ${solVal} satisfies equation.` };
            } else {
              return { verdict: 'incorrect', details: `Solution ${varName} = ${solVal} does NOT satisfy ${targetEq.left} = ${targetEq.right}` };
            }
          }
        }
      } catch {
        // Proceed with general ratio test if substitution fails
      }
    }

    // General equivalence test: f = (L1 - R1), g = (L2 - R2)
    const fStr = `(${prev.left}) - (${prev.right})`;
    const gStr = `(${curr.left}) - (${curr.right})`;

    const fCompiled = compileExpression(fStr);
    const gCompiled = compileExpression(gStr);

    const allVars = Array.from(new Set([...extractVariables(fStr), ...extractVariables(gStr)]));
    if (allVars.length === 0) {
      const fVal = fCompiled.evaluate({});
      const gVal = gCompiled.evaluate({});
      if (Math.abs(fVal) < 1e-6 && Math.abs(gVal) < 1e-6) return { verdict: 'correct' };
      if (Math.abs(fVal - gVal) < 1e-6) return { verdict: 'correct' };
      return { verdict: 'incorrect' };
    }

    const testPoints = generateTestPoints(allVars, 12);
    let ratio = null;
    let validCount = 0;

    for (const scope of testPoints) {
      try {
        const fVal = fCompiled.evaluate(scope);
        const gVal = gCompiled.evaluate(scope);

        if (!isFinite(fVal) || isNaN(fVal) || !isFinite(gVal) || isNaN(gVal)) continue;

        // If both are near zero, equation holds identically
        if (Math.abs(fVal) < 1e-7 && Math.abs(gVal) < 1e-7) {
          validCount++;
          continue;
        }

        // If one is near zero but not the other, false equivalence!
        if (Math.abs(fVal) < 1e-7 || Math.abs(gVal) < 1e-7) {
          return { verdict: 'incorrect', reason: 'Zero mismatch across equation transformations' };
        }

        const currentRatio = fVal / gVal;
        if (ratio === null) {
          ratio = currentRatio;
        } else {
          const tol = 1e-4 * Math.max(1, Math.abs(ratio), Math.abs(currentRatio));
          if (Math.abs(ratio - currentRatio) > tol) {
            return { verdict: 'incorrect', reason: 'Transformation is not algebraically equivalent' };
          }
        }
        validCount++;
      } catch {
        continue;
      }
    }

    if (validCount >= 5) {
      return { verdict: 'correct' };
    }
    return { verdict: 'unverified', reason: 'Insufficient valid evaluation points' };
  } catch (err) {
    return { verdict: 'unverified', reason: err.message };
  }
}

/**
 * Verify step for Topic (C): Differentiation
 * User enters expression or result.
 * True derivative: math.derivative(originalExpr, 'x')
 * Lines with intermediate notation (like d/dx or u, v substitutions) marked unverified (amber/grey)
 */
export function verifyDifferentiationStep(originalExprStr, currentLineStr, variable = 'x') {
  try {
    // If student writes "d/dx" or contains prime notation or step hints, mark unverified
    if (/d\/d[a-zA-Z]|\bfrac\{d\}\{d|[']|let\s+[uv]/.test(currentLineStr)) {
      return {
        verdict: 'unverified',
        reason: 'Intermediate notation (d/dx, u, v) skipped for final evaluation'
      };
    }

    // Clean if student wrote "dy/dx = ..." or "f'(x) = ..."
    let cleanStudentExpr = currentLineStr;
    if (cleanStudentExpr.includes('=')) {
      const parts = cleanStudentExpr.split('=');
      cleanStudentExpr = parts[parts.length - 1].trim();
    }

    // Calculate true derivative
    const trueDerivativeNode = math.derivative(parseExpression(originalExprStr), variable);
    const trueDerivativeStr = trueDerivativeNode.toString();

    // Compare numerically
    const eq = areExpressionsNumericallyEquivalent(trueDerivativeStr, cleanStudentExpr, [variable]);
    if (eq === true) {
      return { verdict: 'correct', reference: trueDerivativeStr };
    }
    if (eq === false) {
      return { verdict: 'incorrect', reference: trueDerivativeStr };
    }
    return { verdict: 'unverified', reason: 'Could not reliably verify derivative step' };
  } catch (err) {
    return { verdict: 'unverified', reason: err.message };
  }
}

/**
 * Verify step for Topic (D): Basic Integration
 * Strip "+ C" or "+ c" from student's answer, then differentiate it.
 * Compare the derivative with the original integrand.
 */
export function verifyIntegrationStep(integrandExprStr, currentLineStr, variable = 'x') {
  try {
    // Clean if student wrote "= ..." or "I = ..."
    let cleanStudentExpr = currentLineStr;
    if (cleanStudentExpr.includes('=')) {
      const parts = cleanStudentExpr.split('=');
      cleanStudentExpr = parts[parts.length - 1].trim();
    }

    // Student must not have integral sign in final answer
    if (/int|integral|∫/.test(cleanStudentExpr)) {
      return {
        verdict: 'unverified',
        reason: 'Line still contains integral sign'
      };
    }

    // Check if student included constant of integration (+ C or + c)
    const hasConstantOfIntegration = /\s*[+\-]\s*[cC]\s*$/.test(cleanStudentExpr) || /\b[cC]\b/.test(cleanStudentExpr);
    if (!hasConstantOfIntegration) {
      return {
        verdict: 'incorrect',
        mistakeType: '+C bhoola',
        hint: 'Indefinite integration mein constant of integration (+C) lagana mat bhoolo!',
        reference: `Integral of ${integrandExprStr} + C`
      };
    }

    // Remove "+ C" or "- C" or "+c" at end for derivative check
    cleanStudentExpr = cleanStudentExpr.replace(/\s*[+\-]\s*[cC]\s*$/, '').trim();

    // Differentiate student's proposed answer
    const studentDerivNode = math.derivative(parseExpression(cleanStudentExpr), variable);
    const studentDerivStr = studentDerivNode.toString();

    // Compare student derivative with original integrand
    const eq = areExpressionsNumericallyEquivalent(studentDerivStr, integrandExprStr, [variable]);
    if (eq === true) {
      return { verdict: 'correct', reference: `Integral of ${integrandExprStr}` };
    }
    if (eq === false) {
      return { verdict: 'incorrect', reference: `Derivative of answer is ${studentDerivStr}, does not match integrand ${integrandExprStr}` };
    }
    return { verdict: 'unverified', reason: 'Could not reliably verify integration step' };
  } catch (err) {
    return { verdict: 'unverified', reason: err.message };
  }
}

/**
 * Universal Step Verifier matching Spec Section 7
 * 3 verdicts:
 *   - 'correct' (✓ sahi - green)
 *   - 'incorrect' (✗ galat - red: only when clearly failed)
 *   - 'unverified' (? verify nahi ho paya - amber: fallback for doubt/unsupported)
 */
export function verifyStep({
  topic = SUPPORTED_TOPICS.SIMPLIFY,
  problem,
  previousLine,
  currentLine,
  variable = 'x'
}) {
  if (!currentLine || !currentLine.trim()) {
    return { verdict: 'unverified', reason: 'Empty line' };
  }

  const topicKey = (topic || '').toLowerCase();
  currentLine = normalizeInput(currentLine);

  // Guard: Unsupported topic check
  if (!Object.values(SUPPORTED_TOPICS).includes(topicKey)) {
    return {
      verdict: 'unverified',
      isUnsupportedTopic: true,
      message: 'ye topic abhi supported nahi'
    };
  }

  // Topic A: Simplify / Expand
  if (topicKey === SUPPORTED_TOPICS.SIMPLIFY) {
    const compareWith = previousLine || problem;
    if (!compareWith) {
      return { verdict: 'unverified', reason: 'No prior expression to compare against' };
    }
    const eq = areExpressionsNumericallyEquivalent(compareWith, currentLine);
    if (eq === true) return { verdict: 'correct' };
    if (eq === false) return { verdict: 'incorrect' };
    return { verdict: 'unverified', reason: 'Numerical equivalence check inconclusive' };
  }

  // Topic B: Equation
  if (topicKey === SUPPORTED_TOPICS.EQUATION) {
    const compareWith = previousLine || problem;
    return verifyEquationStep(compareWith, currentLine, problem);
  }

  // Topic C: Differentiate
  if (topicKey === SUPPORTED_TOPICS.DIFFERENTIATE) {
    try {
      const parsed = parseProblem(problem || '', topicKey, variable);
      const completed = /^(?:d\s*\/\s*d[a-z]|\(\(d\)\/\(d[a-z]\)\))\s*=\s*(.+)$/i.exec(currentLine);
      return verifyDifferentiationStep(parsed.expression, completed?.[1] || currentLine, parsed.variable);
    } catch (error) {
      return { verdict: 'unverified', reason: error.message };
    }
  }

  // Topic D: Integrate
  if (topicKey === SUPPORTED_TOPICS.INTEGRATE) {
    try {
      const parsed = parseProblem(problem || '', topicKey, variable);
      if (parsed.bounds) {
        const { numericAnswer } = solveMath(problem, topicKey, variable);
        const candidate = currentLine.split('=').at(-1).trim();
        const value = evaluateReal(compileExpression(candidate), {});
        if (value === null) return { verdict: 'unverified', reason: 'Enter the value of the definite integral.' };
        return { verdict: Math.abs(value - numericAnswer) <= 1e-6 * Math.max(1, Math.abs(numericAnswer)) ? 'correct' : 'incorrect', reference: String(numericAnswer) };
      }
      return verifyIntegrationStep(parsed.expression, currentLine, parsed.variable);
    } catch (error) {
      return { verdict: 'unverified', reason: error.message };
    }
  }

  return { verdict: 'unverified', message: 'ye topic abhi supported nahi' };
}
