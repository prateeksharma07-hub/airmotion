import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Router } from 'express';
import { z } from 'zod';
import { transcribeHandwrittenMath } from '../services/gemini.js';
import { verifyStep } from '../verifier/verifier.js';
import { getMistakeHint } from '../services/hints.js';
import { generatePracticeProblem } from '../services/practice.js';
import { saveAttempt, getDeviceStats } from '../services/db.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import * as math from 'mathjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ENV_FILE_PATH = path.resolve(__dirname, '../../.env');

export const apiRouter = Router();

// Validation Schemas
const ReadLineSchema = z.object({
  image: z.string().min(10, 'Valid base64 image data is required'),
  directLatex: z.string().optional() // Allow direct typed step fallback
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
    const { image, directLatex } = ReadLineSchema.parse(req.body);

    if (directLatex && directLatex.trim()) {
      let mathjsStr = directLatex.trim();
      // Basic sanitize
      mathjsStr = mathjsStr.replace(/[×✕·]/g, '*').replace(/[−–]/g, '-');
      mathjsStr = mathjsStr.replace(/(\d+)\s*([a-zA-Z(])/g, '$1*$2');
      return res.json({
        success: true,
        data: {
          latex: directLatex.trim(),
          mathjs: mathjsStr,
          confidence: 1.0,
          ambiguous: []
        }
      });
    }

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

/**
 * GET /api/config/status
 * Reports current system status, API key presence, and device info
 */
apiRouter.get('/config/status', (req, res) => {
  const key = process.env.GEMINI_API_KEY;
  const hasValidKey = Boolean(key && key.trim() !== '' && key !== 'YOUR_GEMINI_API_KEY_HERE');

  res.json({
    success: true,
    data: {
      hasGeminiKey: hasValidKey,
      keyMasked: hasValidKey ? `${key.substring(0, 6)}...${key.substring(key.length - 4)}` : null,
      visionModel: 'gemini-2.0-flash / gemini-1.5-flash',
      storageMode: process.env.SUPABASE_URL ? 'supabase' : 'local_json'
    }
  });
});

/**
 * POST /api/config/key
 * Saves Gemini API Key into environment and .env file directly from UI
 */
apiRouter.post('/config/key', async (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length < 15) {
      return res.status(400).json({
        success: false,
        error: 'Please enter a valid Gemini API key (starts with AIzaSy...)'
      });
    }

    const trimmedKey = apiKey.trim();

    // Verify key by making a test call
    try {
      const genAI = new GoogleGenerativeAI(trimmedKey);
      const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
      await model.generateContent('ping');
    } catch (testErr) {
      return res.status(400).json({
        success: false,
        error: `API Key verification failed: ${testErr.message}`
      });
    }

    // Update runtime env
    process.env.GEMINI_API_KEY = trimmedKey;

    // Update .env file
    try {
      let envContent = '';
      if (fs.existsSync(ENV_FILE_PATH)) {
        envContent = fs.readFileSync(ENV_FILE_PATH, 'utf-8');
      }

      if (envContent.includes('GEMINI_API_KEY=')) {
        envContent = envContent.replace(/GEMINI_API_KEY=.*/g, `GEMINI_API_KEY=${trimmedKey}`);
      } else {
        envContent += `\nGEMINI_API_KEY=${trimmedKey}\n`;
      }

      fs.writeFileSync(ENV_FILE_PATH, envContent, 'utf-8');
    } catch (fileErr) {
      console.warn('Could not write to .env file, active in runtime only:', fileErr.message);
    }

    return res.json({
      success: true,
      message: 'Gemini API Key successfully verified and saved!'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
});
