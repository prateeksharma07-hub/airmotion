import * as math from 'mathjs';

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
  const fixedVals = [-2.5, -1.5, -0.75, 0.5, 1.25, 2.1, 2.8, -0.2, 1.8, -2.1];
  
  for (let i = 0; i < count; i++) {
    const scope = {};
    for (const v of varNames) {
      if (i < fixedVals.length) {
        scope[v] = fixedVals[i];
      } else {
        scope[v] = min + Math.random() * (max - min);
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
export function areExpressionsNumericallyEquivalent(expr1Str, expr2Str, customVars = null) {
  try {
    const compiled1 = math.compile(expr1Str);
    const compiled2 = math.compile(expr2Str);

    const vars1 = extractVariables(expr1Str);
    const vars2 = extractVariables(expr2Str);
    const allVars = customVars || Array.from(new Set([...vars1, ...vars2]));

    // If both are pure constants
    if (allVars.length === 0) {
      const val1 = compiled1.evaluate({});
      const val2 = compiled2.evaluate({});
      if (typeof val1 !== 'number' || typeof val2 !== 'number') return false;
      if (isNaN(val1) || isNaN(val2) || !isFinite(val1) || !isFinite(val2)) return false;
      const tol = 1e-6 * Math.max(1, Math.abs(val1), Math.abs(val2));
      return Math.abs(val1 - val2) <= tol;
    }

    const testPoints = generateTestPoints(allVars, 12);
    let validEvaluations = 0;

    for (const scope of testPoints) {
      try {
        const val1 = compiled1.evaluate(scope);
        const val2 = compiled2.evaluate(scope);

        // Skip non-numbers, NaN, or non-finite results (e.g. division by zero, domain error)
        if (typeof val1 !== 'number' || typeof val2 !== 'number') continue;
        if (isNaN(val1) || isNaN(val2) || !isFinite(val1) || !isFinite(val2)) continue;

        const tol = 1e-6 * Math.max(1, Math.abs(val1), Math.abs(val2));
        if (Math.abs(val1 - val2) > tol) {
          return false; // Clear mismatch
        }
        validEvaluations++;
      } catch {
        // Evaluation error for this point (e.g. sqrt(-x)), skip
        continue;
      }
    }

    // Require at least 5 valid points to declare equivalent
    return validEvaluations >= 5;
  } catch {
    return null; // parse or compile failed
  }
}

/**
 * Parse an equation string into left and right expressions: "L = R"
 */
export function parseEquation(eqStr) {
  if (!eqStr.includes('=')) return null;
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
export function verifyEquationStep(prevEqStr, currentEqStr, initialProblemStr = null) {
  try {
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
        const solVal = math.evaluate(solValueExpr);
        if (typeof solVal === 'number' && !isNaN(solVal)) {
          // Substitute into initial problem or prev equation
          const targetEq = parseEquation(initialProblemStr || prevEqStr);
          if (targetEq) {
            const leftVal = math.compile(targetEq.left).evaluate({ [varName]: solVal });
            const rightVal = math.compile(targetEq.right).evaluate({ [varName]: solVal });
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

    const fCompiled = math.compile(fStr);
    const gCompiled = math.compile(gStr);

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
    const trueDerivativeNode = math.derivative(originalExprStr, variable);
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
    const studentDerivNode = math.derivative(cleanStudentExpr, variable);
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
  currentLine
}) {
  if (!currentLine || !currentLine.trim()) {
    return { verdict: 'unverified', reason: 'Empty line' };
  }

  const topicKey = (topic || '').toLowerCase();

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
    return verifyDifferentiationStep(problem, currentLine, 'x');
  }

  // Topic D: Integrate
  if (topicKey === SUPPORTED_TOPICS.INTEGRATE) {
    return verifyIntegrationStep(problem, currentLine, 'x');
  }

  return { verdict: 'unverified', message: 'ye topic abhi supported nahi' };
}
