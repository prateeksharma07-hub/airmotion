import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = process.env.AIR_MATH_DATA_DIR || path.resolve(__dirname, '../../data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

// Ensure data folder exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Local fallback store initialization
function loadLocalStore() {
  if (fs.existsSync(STORE_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
    } catch {
      // ignore
    }
  }
  const initial = { devices: {}, attempts: [], lines: [] };
  fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
  return initial;
}

function saveLocalStore(data) {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Error saving local store:', err);
  }
}

// Check for Supabase configuration
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey && !supabaseUrl.includes('example.com'));

let supabase = null;
if (isSupabaseConfigured) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey);
    console.log('Connected to Supabase PostgreSQL database.');
  } catch (err) {
    console.warn('Failed to initialize Supabase, fallback to local JSON database:', err.message);
  }
} else {
  console.log('Using local persistent file storage for devices, attempts, and lines (Zero-config mode).');
}

/**
 * Register or ensure device exists
 */
export async function getOrCreateDevice(deviceId) {
  const now = new Date().toISOString();
  if (supabase) {
    try {
      const { data } = await supabase
        .from('devices')
        .select('*')
        .eq('id', deviceId)
        .single();
      if (data) return data;
      const { data: inserted } = await supabase
        .from('devices')
        .insert([{ id: deviceId, created_at: now }])
        .select()
        .single();
      return inserted;
    } catch {
      // Fallback to local
    }
  }

  const store = loadLocalStore();
  if (!store.devices[deviceId]) {
    store.devices[deviceId] = { id: deviceId, created_at: now };
    saveLocalStore(store);
  }
  return store.devices[deviceId];
}

/**
 * Save an attempt with its lines
 */
export async function saveAttempt({ deviceId, topic, problemLatex, score = 0, lines = [] }) {
  const attemptId = `att_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date().toISOString();

  await getOrCreateDevice(deviceId);

  if (supabase) {
    try {
      const { error: attemptError } = await supabase.from('attempts').insert([{
        id: attemptId,
        device_id: deviceId,
        topic,
        problem_latex: problemLatex,
        score,
        created_at: now
      }]);

      if (attemptError) throw attemptError;
      if (lines.length > 0) {
        const lineRows = lines.map((l, idx) => ({
          id: `line_${attemptId}_${idx}`,
          attempt_id: attemptId,
          idx,
          latex: l.latex,
          mathjs: l.mathjs,
          verdict: l.verdict,
          mistake_type: l.mistakeType || null,
          hint: l.hint || null
        }));
        const { error: lineError } = await supabase.from('lines').insert(lineRows);
        if (lineError) throw lineError;
      }
      return { id: attemptId, success: true };
    } catch (err) {
      console.warn('Supabase insert failed, saving to local store:', err.message);
    }
  }

  const store = loadLocalStore();
  const attemptRecord = {
    id: attemptId,
    device_id: deviceId,
    topic,
    problem_latex: problemLatex,
    score,
    created_at: now
  };
  store.attempts.push(attemptRecord);

  lines.forEach((l, idx) => {
    store.lines.push({
      id: `line_${attemptId}_${idx}`,
      attempt_id: attemptId,
      idx,
      latex: l.latex,
      mathjs: l.mathjs,
      verdict: l.verdict,
      mistake_type: l.mistakeType || null,
      hint: l.hint || null
    });
  });

  saveLocalStore(store);
  return { id: attemptId, success: true };
}

/**
 * Get stats and mistake patterns for device
 */
export async function getDeviceStats(deviceId) {
  if (supabase) {
    try {
      const { data: attempts } = await supabase
        .from('attempts')
        .select('*')
        .eq('device_id', deviceId)
        .order('created_at', { ascending: false });

      const { data: lines } = await supabase
        .from('lines')
        .select('*');

      return computeStatsFromRecords(attempts || [], lines || [], deviceId);
    } catch {
      // Fallback
    }
  }

  const store = loadLocalStore();
  const userAttempts = store.attempts.filter(a => a.device_id === deviceId);
  const userAttemptIds = new Set(userAttempts.map(a => a.id));
  const userLines = store.lines.filter(l => userAttemptIds.has(l.attempt_id));

  return computeStatsFromRecords(userAttempts, userLines, deviceId);
}

function computeStatsFromRecords(attempts, lines, deviceId) {
  const mistakeCounts = {};
  let totalLines = 0;
  let correctLines = 0;
  let incorrectLines = 0;

  for (const line of lines) {
    totalLines++;
    if (line.verdict === 'correct') correctLines++;
    if (line.verdict === 'incorrect') {
      incorrectLines++;
      const m = line.mistake_type || 'other';
      mistakeCounts[m] = (mistakeCounts[m] || 0) + 1;
    }
  }

  const accuracy = totalLines > 0 ? Math.round((correctLines / totalLines) * 100) : 0;

  return {
    deviceId,
    totalAttempts: attempts.length,
    totalLines,
    correctLines,
    incorrectLines,
    accuracy,
    mistakePatterns: mistakeCounts,
    recentAttempts: attempts.slice(0, 10)
  };
}
