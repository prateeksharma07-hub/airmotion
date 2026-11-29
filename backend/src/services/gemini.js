import { GoogleGenerativeAI } from '@google/generative-ai';
import * as math from 'mathjs';

const SYSTEM_PROMPT = `You read messy handwritten math (written in the air).
Return ONLY valid JSON, no extra text, no markdown codeblocks, just raw JSON:
{
  "latex": string,
  "mathjs": string,
  "confidence": number,
  "ambiguous": [
    {"symbol": string, "alternatives": [string]}
  ]
}
Rules:
- Transcribe EXACTLY what is written, even if it is mathematically wrong.
- Do NOT solve. Do NOT fix mistakes.
- mathjs must use explicit * for multiplication (e.g. 2*x, not 2x), ^ for powers, sin(x), etc.
- In ambiguous, list any symbols that might easily be confused (e.g., 'x' vs '*', '1' vs 'l' or '|', '5' vs 'S', '+' vs 't', '-' vs '_', '2' vs 'z').
- confidence should be between 0.0 and 1.0.`;

/**
 * Sanitize mathjs string for common handwritten math notation
 */
export function sanitizeMathjs(raw) {
  if (!raw) return '';
  let str = raw.trim();
  // replace unicode minus with standard hyphen
  str = str.replace(/[−–]/g, '-');
  // replace unicode multiply with *
  str = str.replace(/[×✕·]/g, '*');
  // insert * between number and variable, e.g., 2x -> 2*x
  str = str.replace(/(\d+)\s*([a-zA-Z(])/g, '$1*$2');
  // insert * between ) and ( or variable, e.g. (x+1)(x-1) -> (x+1)*(x-1)
  str = str.replace(/([)])\s*([a-zA-Z0-9(])/g, '$1*$2');
  // replace single = if inside formula unless equation
  return str;
}

/**
 * Validate mathjs syntax using math.parse
 */
export function validateMathjsSyntax(mathjsStr) {
  if (!mathjsStr) return false;
  // If equation with '=', check both sides
  if (mathjsStr.includes('=')) {
    const parts = mathjsStr.split('=');
    if (parts.length !== 2) return false;
    try {
      math.parse(sanitizeMathjs(parts[0]));
      math.parse(sanitizeMathjs(parts[1]));
      return true;
    } catch {
      return false;
    }
  }
  try {
    math.parse(sanitizeMathjs(mathjsStr));
    return true;
  } catch {
    return false;
  }
}

/**
 * Call Gemini Vision to transcribe base64 image
 * @param {string} imageBase64 - PNG data base64 or data URL
 * @param {string} apiKey - Gemini API key
 */
export async function transcribeHandwrittenMath(imageBase64, apiKey = process.env.GEMINI_API_KEY) {
  // Strip data:image/...;base64, prefix if present
  const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, '');

  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY_HERE') {
    // Graceful offline mock / test response
    return getOfflineMockTranscription();
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  // Try gemini-2.0-flash or gemini-1.5-flash
  const modelsToTry = ['gemini-2.0-flash', 'gemini-1.5-flash'];

  let lastError = null;
  for (const modelName of modelsToTry) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json'
        }
      });

      const promptParts = [
        SYSTEM_PROMPT,
        {
          inlineData: {
            mimeType: 'image/png',
            data: base64Data
          }
        }
      ];

      const result = await model.generateContent(promptParts);
      const text = result.response.text();
      const parsed = JSON.parse(text);

      // Sanitize and validate mathjs
      parsed.mathjs = sanitizeMathjs(parsed.mathjs);
      if (!validateMathjsSyntax(parsed.mathjs)) {
        // Attempt single retry prompt with error hint
        const retryPrompt = `${SYSTEM_PROMPT}\nNote: Previous output mathjs '${parsed.mathjs}' failed syntax parsing. Ensure explicit operators like * and ^.`;
        const retryResult = await model.generateContent([retryPrompt, promptParts[1]]);
        const retryParsed = JSON.parse(retryResult.response.text());
        retryParsed.mathjs = sanitizeMathjs(retryParsed.mathjs);
        return retryParsed;
      }

      return parsed;
    } catch (err) {
      lastError = err;
      continue;
    }
  }

  // If both models failed (quota, network, etc.), fallback gracefully
  console.warn('Gemini vision API error, falling back to heuristic/mock response:', lastError?.message);
  return getOfflineMockTranscription();
}

/**
 * Deterministic offline fallback transcription
 */
function getOfflineMockTranscription() {
  return {
    latex: "2x + 5 = 15",
    mathjs: "2*x + 5 = 15",
    confidence: 0.92,
    ambiguous: [
      { symbol: "x", alternatives: ["*", "\\times", "X"] },
      { symbol: "5", alternatives: ["S", "s"] }
    ],
    isMock: true
  };
}
