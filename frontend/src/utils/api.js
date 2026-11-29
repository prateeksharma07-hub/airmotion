const BASE_URL = '/api';

export async function readLineFromImage(imageBase64, directLatex = null) {
  const res = await fetch(`${BASE_URL}/read-line`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageBase64, directLatex })
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Failed to transcribe line');
  return data.data;
}

export async function verifyStepApi({ topic, problem, previousLine, currentLine }) {
  const res = await fetch(`${BASE_URL}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, problem, previousLine, currentLine })
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Failed to verify step');
  return data.data;
}

export async function getMistakeHintApi({ prevLine, studentLine, reference, topic }) {
  const res = await fetch(`${BASE_URL}/hint`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prevLine, studentLine, reference, topic })
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Failed to get hint');
  return data.data;
}

export async function saveAttemptApi(payload) {
  const res = await fetch(`${BASE_URL}/attempts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return res.json();
}

export async function getDeviceStatsApi(deviceId) {
  const res = await fetch(`${BASE_URL}/stats?deviceId=${encodeURIComponent(deviceId)}`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Failed to fetch stats');
  return data.data;
}

export async function getPracticeProblemApi(topic = 'equation', level = 'easy') {
  const res = await fetch(`${BASE_URL}/practice?topic=${topic}&level=${level}`);
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Failed to generate practice');
  return data.data;
}

export async function getSolveStepsApi(problem, topic) {
  const res = await fetch(`${BASE_URL}/solve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problem, topic })
  });
  const data = await res.json();
  if (!data.success) throw new Error(data.error || 'Failed to solve problem');
  return data.data;
}
