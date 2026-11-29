import { Router } from 'express';
import { z } from 'zod';
import { transcribeHandwrittenMath } from '../services/gemini.js';
import { verifyStep } from '../verifier/verifier.js';
import { getMistakeHint } from '../services/hints.js';
import { generatePracticeProblem } from '../services/practice.js';
import { saveAttempt, getDeviceStats } from '../services/db.js';
import * as math from 'mathjs';

export const apiRouter = Router();

// Validation Schemas
const ReadLineSchema = z.object({
  image: z.string().min(10, 'Valid base64 image data is required')
});

const VerifySchema = z.object({
  topic: z.string().default('simplify'),
  problem: z.string().optional(),
  previousLine: z.string().optional(),
  currentLine: z.string().min(1, 'Current line expression is required')
});

const HintSchema = z.object({
  prevLine: z.string().optional(),
  studentLine: z.string().min(1),
  reference: z.string().optional(),
  topic: z.string().optional()
});

const AttemptSchema = z.object({
  deviceId: z.string().min(1),
  topic: z.string(),
  problemLatex: z.string(),
  score: z.number().default(0),
  lines: z.array(z.object({
    latex: z.string(),
    mathjs: z.string(),
    verdict: z.string(),
    mistakeType: z.string().optional(),
    hint: z.string().optional()
  }))
});

/**
 * POST /api/read-line
 * Transcribes handwritten math stroke image
 */
apiRouter.post('/read-line', async (req, res) => {
  try {
    const { image } = ReadLineSchema.parse(req.body);
    const result = await transcribeHandwrittenMath(image);
    return res.json({
      success: true,
      data: result
    });
  } catch (err) {
    console.error('Error in /read-line:', err.message);
    return res.status(400).json({
      success: false,
      error: err.message
    });
  }
});

/**
 * POST /api/verify
 * Symbolic and numeric verifier for step validity
 */
apiRouter.post('/verify', async (req, res) => {
  try {
    const payload = VerifySchema.parse(req.body);
    const verdict = verifyStep(payload);
    return res.json({
      success: true,
      data: verdict
    });
  } catch (err) {
    console.error('Error in /verify:', err.message);
    return res.status(400).json({
      success: false,
      error: err.message
    });
  }
});

/**
 * POST /api/hint
 * Categorizes mistake into fixed list and provides Hinglish teacher hint
 */
apiRouter.post('/hint', async (req, res) => {
  try {
    const payload = HintSchema.parse(req.body);
    const diagnosis = await getMistakeHint(payload);
    return res.json({
      success: true,
      data: diagnosis
    });
  } catch (err) {
    console.error('Error in /hint:', err.message);
    return res.status(400).json({
      success: false,
      error: err.message
    });
  }
});

/**
 * POST /api/attempts
 * Saves student attempt and step verdicts to DB
 */
apiRouter.post('/attempts', async (req, res) => {
  try {
    const payload = AttemptSchema.parse(req.body);
    const saved = await saveAttempt(payload);
    return res.json({
      success: true,
      data: saved
    });
  } catch (err) {
    console.error('Error in /attempts:', err.message);
    return res.status(400).json({
      success: false,
      error: err.message
    });
  }
});

/**
 * GET /api/stats?deviceId=
 * Fetches mistake frequency and practice statistics
 */
apiRouter.get('/stats', async (req, res) => {
  try {
    const deviceId = req.query.deviceId;
    if (!deviceId) {
      return res.status(400).json({ success: false, error: 'deviceId query param required' });
    }
    const stats = await getDeviceStats(deviceId);
    return res.json({
      success: true,
      data: stats
    });
  } catch (err) {
    console.error('Error in /stats:', err.message);
    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/**
 * GET /api/practice?topic=&level=
 * Procedural problem generator
 */
apiRouter.get('/practice', (req, res) => {
  try {
    const topic = req.query.topic || 'equation';
    const level = req.query.level || 'easy';
    const problem = generatePracticeProblem(topic, level);
    return res.json({
      success: true,
      data: problem
    });
  } catch (err) {
    console.error('Error in /practice:', err.message);
    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

/**
 * POST /api/solve
 * Solve mode: returns step-by-step breakdown using math engine + Hinglish hints
 */
apiRouter.post('/solve', (req, res) => {
  try {
    const { problem, topic } = req.body;
    if (!problem) {
      return res.status(400).json({ success: false, error: 'Problem expression required' });
    }

    const steps = [];
    const t = (topic || 'simplify').toLowerCase();

    if (t === 'differentiate') {
      const deriv = math.derivative(problem, 'x').toString();
      steps.push({
        latex: problem,
        explanation: 'Diya gaya expression jise x ke respect mein differentiate karna hai.'
      });
      steps.push({
        latex: deriv,
        explanation: 'Power rule aur standard calculus rules lagakar derivative nikaala.'
      });
    } else if (t === 'equation' && problem.includes('=')) {
      const parts = problem.split('=');
      steps.push({
        latex: problem,
        explanation: 'Diya gaya equation.'
      });
      steps.push({
        latex: `(${parts[0].trim()}) - (${parts[1].trim()}) = 0`,
        explanation: 'Right hand side ke terms ko left hand side shift kiya.'
      });
      try {
        const simplified = math.simplify(`(${parts[0].trim()}) - (${parts[1].trim()})`).toString();
        steps.push({
          latex: `${simplified} = 0`,
          explanation: 'Like terms ko combine karke simplify kiya.'
        });
      } catch {
        // ignore
      }
    } else {
      steps.push({
        latex: problem,
        explanation: 'Diya gaya expression.'
      });
      try {
        const simplified = math.simplify(problem).toString();
        steps.push({
          latex: simplified,
          explanation: 'Algebraic terms ko simplify kiya.'
        });
      } catch {
        // ignore
      }
    }

    return res.json({
      success: true,
      data: { steps }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});
