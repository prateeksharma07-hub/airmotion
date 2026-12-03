import { z } from 'zod';
import { parseExpression, parseProblem } from './solver.js';

export const visionModel = () => process.env.GROQ_VISION_MODEL?.trim() || 'qwen/qwen3.8-27b';

const transcriptionSchema = z.object({
  latex: z.string().trim().min(1).max(500),
  mathjs: z.string().trim().min(1).max(500),
  confidence: z.number().min(0).max(1),
  ambiguous: z.array(z.object({
    symbol: z.string().min(1).max(12),
    alternatives: z.array(z.string().min(1).max(12)).max(3)
  })).max(5).default([])
});

const prompt = [
  'Transcribe the handwritten math visible in this image. Preserve mistakes and never solve it.',
  'Return a JSON object with latex, mathjs, confidence (0 to 1), and ambiguous (array of {symbol, alternatives}).',
  'Keep explicit multiplication in mathjs, e.g. 2*x. Write indefinite integrals as int (x^2) dx and definite integrals as int_{0}^{2} (x^2) dx.',
  'Write derivatives as d/dx (x^2). latex should render correctly in KaTeX. Mark uncertain characters with plausible alternatives.',
  'If the image is unreadable, return empty strings and confidence 0.'
].join(' ');

export async function transcribeInk(image, { apiKey = process.env.GROQ_API_KEY, model = visionModel(), fetchImpl = fetch } = {}) {
  if (!apiKey?.trim()) throw new Error('Groq handwriting is disabled. Use typed math or accept a local digit preview.');
  if (!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(image)) throw new Error('Draw a line before scanning.');
  let response;
  try {
    response = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: image } }] }],
        ...(model.startsWith('qwen/') ? { reasoning_effort: 'none' } : {}),
        temperature: 0.1,
        max_completion_tokens: 500,
        response_format: { type: 'json_object' }
      }),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    throw new Error('Groq took too long or could not be reached. Your ink is still on the board.');
  }
  if (response.status === 429) throw new Error('Groq rate limit reached. You can still type the expression or retry later.');
  if (!response.ok) throw new Error('Groq could not read the ink. Check your server vision configuration or type the expression.');
  try {
    const body = await response.json();
    const result = transcriptionSchema.parse(JSON.parse(body.choices[0].message.content));
    const parsed = parseProblem(result.mathjs);
    const expressions = parsed.topic === 'equation' ? parsed.expression.split('=') : [parsed.expression, ...(parsed.bounds || [])];
    if (parsed.topic === 'equation' && expressions.length !== 2) throw new Error('Invalid equation');
    expressions.forEach(part => parseExpression(part.trim()));
    return { ...result, source: 'groq' };
  } catch {
    throw new Error('The handwriting was uncertain. Try scanning again or type the expression.');
  }
}
