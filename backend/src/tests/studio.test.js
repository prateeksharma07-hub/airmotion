import assert from 'node:assert/strict';
import test from 'node:test';
import { transcribeInk } from '../services/groq.js';
import { solveMath } from '../services/solver.js';
import { verifyStep } from '../verifier/verifier.js';

test('solves quadratic equations with two, one, and no real roots', () => {
  assert.deepEqual(solveMath('x^2 - 5x + 6 = 0').roots, [2, 3]);
  assert.deepEqual(solveMath('(2t-4)^2=0').roots, [2]);
  assert.equal(solveMath('x^2+1=0').answer, String.raw`x=\pm i`);
  assert.deepEqual(solveMath('x^2=0').roots, [0]);
});

test('solves indefinite and definite integrals and rejects a pole inside the interval', () => {
  assert.match(solveMath('int x^2 dx').answer, /\+C$/);
  assert.match(solveMath('∫ sin(2x) dx').answer, /cos/);
  assert.equal(solveMath('int_{0}^{2} (x^2+1) dx').answer, '\\frac{14}{3}');
  assert.equal(solveMath('int_{0}^{pi} sin(x) dx').numericAnswer, 2);
  assert.throws(() => solveMath('int_{-1}^{1} 1/x dx'), /undefined/);
});

test('teacher verifies original calculus notation and complete real root lists', () => {
  const check = (topic, problem, currentLine) => verifyStep({ topic, problem, currentLine }).verdict;
  assert.equal(check('differentiate', '\\frac{d}{dx}(3x^3 - 2x)', '9x^2 - 2'), 'correct');
  assert.equal(check('integrate', 'int 2t dt', 't^2 + C'), 'correct');
  assert.equal(check('integrate', 'int_{0}^{2} (x^2 + 1) dx', '14/3'), 'correct');
  assert.equal(check('simplify', 'sqrt(x-10)', 'sqrt(x-10)'), 'unverified');
  assert.equal(check('equation', 'x^2=9', 'x=3'), 'unverified');
  assert.equal(check('equation', 'x^2=9', 'x=3 or x=-3'), 'correct');
  assert.equal(check('equation', 'x^2=9', 'x=3,-4'), 'incorrect');
});

test('Groq accepts, validates, and returns a handwriting transcription', async () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAA=';
  const expected = { latex: 'x^2=4', mathjs: 'x^2=4', confidence: .95, ambiguous: [] };
  const data = await transcribeInk(image, { apiKey: 'fixture-only', fetchImpl: async (url, options) => {
    assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(JSON.parse(options.body).messages[0].content[1].image_url.url, image);
    return Response.json({ choices: [{ message: { content: JSON.stringify(expected) } }] });
  } });
  assert.deepEqual(data, { ...expected, source: 'groq' });
});

test('Groq quota or missing configuration leaves ink ungraded', async () => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAA=';
  await assert.rejects(transcribeInk(image, { apiKey: '' }), /disabled/);
  await assert.rejects(transcribeInk(image, {
    apiKey: 'fixture-only', fetchImpl: async () => new Response(null, { status: 429 })
  }), /rate limit/);
});
