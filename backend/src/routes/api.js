import { Router } from 'express';
import { z } from 'zod';
import { transcribeInk, visionModel } from '../services/groq.js';
import { normalizeInput, solveMath } from '../services/solver.js';
import { verifyStep } from '../verifier/verifier.js';
import { getMistakeHint } from '../services/hints.js';
import { generatePracticeProblem } from '../services/practice.js';
import { saveAttempt, getDeviceStats, isSupabaseConfigured } from '../services/db.js';

export const apiRouter = Router();

// Validation Schemas
const ReadLineSchema = z.object({
  image: z.string().max(2000000).optional(),
  directLatex: z.string().trim().max(500).optional() // Allow direct typed step fallback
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
  reference: z.string().nullish(),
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
    mistakeType: z.string().nullish(),
    hint: z.string().nullish()
  }))
});

/**
 * POST /api/read-line
 * Transcribes handwritten math stroke image
 */
apiRouter.post('/read-line', async (req, res) => {
  try {
    const { image, directLatex } = ReadLineSchema.parse(req.body);

    if (directLatex?.trim()) {
      const mathjs = normalizeInput(directLatex);
      return res.json({ success: true, data: { latex: directLatex.trim(), mathjs, confidence: 1, ambiguous: [], source: 'typed' } });
    }
    if (!image) throw new Error('Draw or type some math first.');
    const result = await transcribeInk(image);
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
    const { problem, topic, variable } = z.object({
      problem: z.string().trim().min(1).max(500),
      topic: z.enum(['auto', 'simplify', 'equation', 'differentiate', 'integrate']).default('auto'),
      variable: z.string().regex(/^[a-z]$/).default('x')
    }).parse(req.body);
    return res.json({ success: true, data: solveMath(problem, topic, variable) });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

apiRouter.get('/config/status', (req, res) => {
  res.json({
    success: true,
    data: {
      hasGroqKey: Boolean(process.env.GROQ_API_KEY?.trim()),
      visionModel: visionModel(),
      storageMode: isSupabaseConfigured ? 'supabase' : 'local_json'
    }
  });
});
