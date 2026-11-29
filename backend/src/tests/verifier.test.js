import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyStep, areExpressionsNumericallyEquivalent } from '../verifier/verifier.js';

test('Topic A (Simplify): correctly verifies algebraic expansion', () => {
  const result = verifyStep({
    topic: 'simplify',
    problem: '(x + 2)^2',
    currentLine: 'x^2 + 4*x + 4'
  });
  assert.equal(result.verdict, 'correct');
});

test('Topic A (Simplify): catches distribution / sign mistake', () => {
  const result = verifyStep({
    topic: 'simplify',
    problem: '(x + 2)^2',
    currentLine: 'x^2 + 2*x + 4' // Student forgot factor of 2 in middle term
  });
  assert.equal(result.verdict, 'incorrect');
});

test('Topic B (Equation): verifies valid equation transformations', () => {
  const step1 = verifyStep({
    topic: 'equation',
    problem: '2*x + 5 = 15',
    currentLine: '2*x = 10'
  });
  assert.equal(step1.verdict, 'correct');

  const step2 = verifyStep({
    topic: 'equation',
    problem: '2*x + 5 = 15',
    previousLine: '2*x = 10',
    currentLine: 'x = 5'
  });
  assert.equal(step2.verdict, 'correct');
});

test('Topic B (Equation): catches invalid arithmetic in equation', () => {
  const result = verifyStep({
    topic: 'equation',
    problem: '2*x + 5 = 15',
    currentLine: '2*x = 20' // added 5 instead of subtracting
  });
  assert.equal(result.verdict, 'incorrect');
});

test('Topic B (Equation): catches wrong final root', () => {
  const result = verifyStep({
    topic: 'equation',
    problem: '2*x + 5 = 15',
    currentLine: 'x = 7'
  });
  assert.equal(result.verdict, 'incorrect');
});

test('Topic C (Differentiate): verifies accurate polynomial derivative', () => {
  const result = verifyStep({
    topic: 'differentiate',
    problem: 'x^3 + 5*x',
    currentLine: '3*x^2 + 5'
  });
  assert.equal(result.verdict, 'correct');
});

test('Topic C (Differentiate): flags wrong power rule derivative', () => {
  const result = verifyStep({
    topic: 'differentiate',
    problem: 'x^3 + 5*x',
    currentLine: '3*x^3 + 5'
  });
  assert.equal(result.verdict, 'incorrect');
});

test('Topic C (Differentiate): marks intermediate d/dx notation as unverified (grey/amber)', () => {
  const result = verifyStep({
    topic: 'differentiate',
    problem: 'x^3 + 5*x',
    currentLine: 'd/dx(x^3) + d/dx(5*x)'
  });
  assert.equal(result.verdict, 'unverified');
});

test('Topic D (Integrate): verifies correct anti-derivative with +C', () => {
  const result = verifyStep({
    topic: 'integrate',
    problem: '2*x + 3',
    currentLine: 'x^2 + 3*x + C'
  });
  assert.equal(result.verdict, 'correct');
});

test('Topic D (Integrate): catches incorrect integration calculation', () => {
  const result = verifyStep({
    topic: 'integrate',
    problem: '2*x + 3',
    currentLine: '2*x^2 + 3*x + C'
  });
  assert.equal(result.verdict, 'incorrect');
});

test('Unsupported topic reports clear message and never false accuses', () => {
  const result = verifyStep({
    topic: 'matrices',
    problem: 'det(A)',
    currentLine: '0'
  });
  assert.equal(result.verdict, 'unverified');
  assert.equal(result.isUnsupportedTopic, true);
  assert.equal(result.message, 'ye topic abhi supported nahi');
});
