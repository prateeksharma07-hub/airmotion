import * as math from 'mathjs';

function randInt(min, max, avoidZero = true) {
  let val = 0;
  while (val === 0 && avoidZero) {
    val = Math.floor(Math.random() * (max - min + 1)) + min;
  }
  return val;
}

export function generatePracticeProblem(topic = 'equation', level = 'easy') {
  const t = topic.toLowerCase();

  // TOPIC A: Simplify / Expand
  if (t === 'simplify') {
    if (level === 'easy') {
      const a = randInt(2, 6);
      const b = randInt(1, 9);
      const c = randInt(1, 5);
      return {
        id: `simp_e_${Date.now()}`,
        topic: 'simplify',
        level: 'easy',
        title: 'Linear Distribution & Combine',
        latex: `${a}(x + ${b}) + ${c}x`,
        mathjs: `${a}*(x + ${b}) + ${c}*x`,
        targetSolution: `${a + c}*x + ${a * b}`,
        instructions: 'Bracket kholo aur like terms ko add karo.'
      };
    } else {
      // (x + a)(x + b)
      const a = randInt(-5, 5);
      const b = randInt(1, 6);
      const aSign = a >= 0 ? `+ ${a}` : `- ${Math.abs(a)}`;
      return {
        id: `simp_m_${Date.now()}`,
        topic: 'simplify',
        level: 'medium',
        title: 'Quadratic Binomial Expansion',
        latex: `(x ${aSign})(x + ${b})`,
        mathjs: `(x + ${a}) * (x + ${b})`,
        targetSolution: `x^2 + ${a + b}*x + ${a * b}`,
        instructions: 'FOIL method use karke bracket multiply karo.'
      };
    }
  }

  // TOPIC B: Equation Solve
  if (t === 'equation') {
    if (level === 'easy') {
      // a*x + b = c
      const a = randInt(2, 5);
      const xSol = randInt(1, 8);
      const b = randInt(1, 9);
      const c = a * xSol + b;
      return {
        id: `eq_e_${Date.now()}`,
        topic: 'equation',
        level: 'easy',
        title: 'Linear One-Step Equation',
        latex: `${a}x + ${b} = ${c}`,
        mathjs: `${a}*x + ${b} = ${c}`,
        targetSolution: `x = ${xSol}`,
        instructions: 'x ko isolate karke solution nikalo.'
      };
    } else {
      // a*x + b = c*x + d
      const a = randInt(3, 6);
      const c = randInt(1, 2);
      const xSol = randInt(2, 7);
      const b = randInt(1, 5);
      const d = (a - c) * xSol + b;
      return {
        id: `eq_m_${Date.now()}`,
        topic: 'equation',
        level: 'medium',
        title: 'Linear Equation with Variables on Both Sides',
        latex: `${a}x + ${b} = ${c}x + ${d}`,
        mathjs: `${a}*x + ${b} = ${c}*x + ${d}`,
        targetSolution: `x = ${xSol}`,
        instructions: 'Variable terms ko left aur constants ko right transfer karo.'
      };
    }
  }

  // TOPIC C: Differentiate
  if (t === 'differentiate') {
    const a = randInt(2, 6);
    const n = level === 'easy' ? randInt(2, 3) : randInt(3, 5);
    const b = randInt(2, 7);
    const derivative = math.derivative(`${a}*x^${n} + ${b}*x`, 'x').toString();
    return {
      id: `diff_${level}_${Date.now()}`,
      topic: 'differentiate',
      level,
      title: 'Polynomial Differentiation',
      latex: `\\frac{d}{dx}\\left(${a}x^{${n}} + ${b}x\\right)`,
      mathjs: `${a}*x^${n} + ${b}*x`,
      targetSolution: derivative,
      instructions: 'Power rule d/dx(x^n) = n*x^(n-1) lagao.'
    };
  }

  // TOPIC D: Integrate
  if (t === 'integrate') {
    const a = randInt(2, 6);
    const n = level === 'easy' ? 2 : 3;
    const b = randInt(2, 8);
    return {
      id: `int_${level}_${Date.now()}`,
      topic: 'integrate',
      level,
      title: 'Basic Polynomial Integration',
      latex: `\\int (${a}x + ${b}) \\, dx`,
      mathjs: `${a}*x + ${b}`,
      targetSolution: `${a / 2}*x^2 + ${b}*x + C`,
      instructions: 'Integral rule lagao aur aakhri mein + C lagana mat bhoolna!'
    };
  }

  // Default fallback
  return generatePracticeProblem('equation', 'easy');
}
