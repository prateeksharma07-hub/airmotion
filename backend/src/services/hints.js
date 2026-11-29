import { GoogleGenerativeAI } from '@google/generative-ai';

export const MISTAKE_TYPES = [
  'sign error',
  'arithmetic slip',
  'chain rule bhoola',
  '+C bhoola',
  'distribution error',
  'power rule error',
  'copy galat',
  'other'
];

/**
 * Heuristic mistake diagnosis when offline or fast response needed
 */
export function diagnoseMistakeRuleBased(prevLine = '', studentLine = '', reference = '', topic = '') {
  const p = (prevLine || '').toLowerCase();
  const s = (studentLine || '').toLowerCase();
  const r = (reference || '').toLowerCase();

  // 1. Check for +C missing in integration
  if (topic === 'integrate' || /int|∫/.test(p)) {
    if (!/\+\s*c\b/.test(s) && (/\+\s*c\b/.test(r) || !s.includes('c'))) {
      return {
        mistakeType: '+C bhoola',
        hint: 'Indefinite integration mein constant of integration (+C) lagana mat bhoolo!'
      };
    }
  }

  // 2. Check for power rule error in differentiation
  if (topic === 'differentiate') {
    // e.g. d/dx(x^3) -> 3x^3 instead of 3x^2, or x^2 -> 2x^2
    const powerMatchP = p.match(/\^(\d+)/);
    const powerMatchS = s.match(/\^(\d+)/);
    if (powerMatchP && powerMatchS && powerMatchP[1] === powerMatchS[1]) {
      return {
        mistakeType: 'power rule error',
        hint: 'Power rule mein exponent n * x^(n-1) hota hai, power 1 ghatana bhool gaye!'
      };
    }
  }

  // 3. Sign error check (+ vs -)
  const plusCountP = (p.match(/\+/g) || []).length;
  const minusCountP = (p.match(/-/g) || []).length;
  const plusCountS = (s.match(/\+/g) || []).length;
  const minusCountS = (s.match(/-/g) || []).length;

  if (plusCountP !== plusCountS || minusCountP !== minusCountS) {
    if (s.includes('-') && !r.includes('-')) {
      return {
        mistakeType: 'sign error',
        hint: 'Yahan sign galat hai: minus ki jagah plus aana chahiye tha.'
      };
    }
    if (s.includes('+') && r.includes('-')) {
      return {
        mistakeType: 'sign error',
        hint: 'Minus sign distribute karna bhool gaye ya sign flip nahi hua.'
      };
    }
  }

  // 4. Distribution error (bracket multiplication)
  if (p.includes('(') && !s.includes('(')) {
    return {
      mistakeType: 'distribution error',
      hint: 'Bracket ke bahar wale term ko andar ke har term se multiply karna zaroori hai.'
    };
  }

  // 5. Arithmetic slip
  return {
    mistakeType: 'arithmetic slip',
    hint: 'Step mein chhota sa calculation slip hua hai, numbers dhyan se check karo.'
  };
}

/**
 * AI-assisted mistake categorization and Hinglish hint
 */
export async function getMistakeHint({
  prevLine,
  studentLine,
  reference,
  topic,
  apiKey = process.env.GEMINI_API_KEY
}) {
  // If no API key, use rich rule-based fallback
  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY_HERE') {
    return diagnoseMistakeRuleBased(prevLine, studentLine, reference, topic);
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json'
      }
    });

    const prompt = `You are a supportive, sharp Indian Maths Teacher checking a student's handwritten step.
A step has been marked INCORRECT by the symbolic math engine.
Previous line: "${prevLine || 'None'}"
Student's incorrect line: "${studentLine}"
Correct reference: "${reference || 'Standard algebraic reduction'}"
Topic: "${topic || 'General math'}"

Pick EXACTLY ONE label from this list:
["sign error", "arithmetic slip", "chain rule bhoola", "+C bhoola", "distribution error", "power rule error", "copy galat", "other"]

Provide a friendly, direct 1-line hint in conversational Hinglish (Hindi written in Roman script) guiding the student on why this step failed, without revealing the entire final answer immediately.

Return JSON:
{
  "mistakeType": string,
  "hint": string
}`;

    const res = await model.generateContent(prompt);
    const text = res.response.text();
    const parsed = JSON.parse(text);

    // Validate mistakeType is from list
    if (!MISTAKE_TYPES.includes(parsed.mistakeType)) {
      parsed.mistakeType = 'other';
    }
    return parsed;
  } catch (err) {
    console.warn('Gemini hint generation failed, using rule-based diagnostic:', err.message);
    return diagnoseMistakeRuleBased(prevLine, studentLine, reference, topic);
  }
}
